import os
import re
import tempfile
import uuid
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query, UploadFile
from sqlalchemy import select

from datainsight_engine.io import ALLOWED_EXTENSIONS, UnsupportedFormat, normalize_column_names, read_table
from datainsight_engine.profiling import preview, profile_dataframe
from datainsight_engine.transforms import TransformError, apply_steps

from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..jsonutil import to_jsonable
from ..models import Dataset, Project
from ..quotas import check_dataset_quota, max_file_bytes
from ..schemas import DatasetOut, TransformIn
from ..services import load_dataframe
from ..storage import get_storage
from datainsight_engine.i18n import T, TF

router = APIRouter(tags=["datasets"])
_MAGIC = {".xlsx": b"PK\x03\x04", ".parquet": b"PAR1"}


def _safe_name(name: str) -> str:
    base = os.path.basename(name or "fichier")
    return re.sub(r"[^\w.\- ]", "_", base)[:200] or "fichier"


@router.post("/projects/{project_id}/datasets", response_model=DatasetOut, status_code=201)
def upload_dataset(project_id: str, file: UploadFile, user: CurrentUser, db: DB):
    org = get_org(db, user)
    project = get_owned(db, Project, project_id, user.organization_id)
    check_dataset_quota(db, org)

    filename = _safe_name(file.filename or "")
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(415, TF("Format non pris en charge ({0}). Formats : {1}", ext or T('sans extension'), sorted(ALLOWED_EXTENSIONS)))

    limit = max_file_bytes(org)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / f"upload{ext}"
        size = 0
        with open(path, "wb") as out:
            while chunk := file.file.read(1024 * 1024):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(413, TF("Fichier trop volumineux (maximum {0} Mo pour l'offre {1}).", limit // (1024 * 1024), org.plan))
                out.write(chunk)
        if size == 0:
            raise HTTPException(422, T("Fichier vide"))
        magic = _MAGIC.get(ext)
        if magic and path.read_bytes()[:4] != magic:
            raise HTTPException(422, T("Le contenu du fichier ne correspond pas à son extension."))
        try:
            df = normalize_column_names(read_table(path, get_settings().max_rows))
        except UnsupportedFormat as e:
            raise HTTPException(422, str(e))
        except Exception:
            raise HTTPException(422, T("Fichier illisible ou corrompu."))
        if df.shape[1] == 0 or df.shape[0] == 0:
            raise HTTPException(422, T("Le fichier ne contient aucune donnée exploitable."))
        profile = to_jsonable(profile_dataframe(df))
        key = f"{org.id}/{project.id}/{uuid.uuid4()}{ext}"
        get_storage().save(key, path)

    ds = Dataset(organization_id=org.id, project_id=project.id, name=Path(filename).stem[:255],
                 original_filename=filename, extension=ext, storage_key=key, size_bytes=size,
                 n_rows=int(df.shape[0]), n_cols=int(df.shape[1]), profile=profile, transform_steps=[])
    db.add(ds)
    db.flush()
    audit(db, "dataset.uploaded", user, dataset_id=ds.id, size=size)
    db.commit()
    return ds


@router.get("/projects/{project_id}/datasets", response_model=list[DatasetOut])
def list_datasets(project_id: str, user: CurrentUser, db: DB):
    get_owned(db, Project, project_id, user.organization_id)
    return db.scalars(select(Dataset).where(Dataset.project_id == project_id, Dataset.organization_id == user.organization_id)
                      .order_by(Dataset.created_at.desc())).all()


@router.get("/datasets/{dataset_id}")
def get_dataset(dataset_id: str, user: CurrentUser, db: DB):
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    return {**DatasetOut.model_validate(ds).model_dump(mode="json"), "profile": ds.profile}


@router.get("/datasets/{dataset_id}/profile")
def current_profile(dataset_id: str, user: CurrentUser, db: DB, transformed: bool = True):
    """Profil de l'état courant (après transformations) ou de l'original (transformed=false)."""
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    if not transformed:
        return ds.profile
    return to_jsonable(profile_dataframe(load_dataframe(ds)))


@router.get("/datasets/{dataset_id}/preview")
def preview_dataset(dataset_id: str, user: CurrentUser, db: DB, rows: int = Query(50, ge=1, le=200), transformed: bool = True):
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    df = load_dataframe(ds, apply=transformed)
    return {"n_rows": int(df.shape[0]), "n_cols": int(df.shape[1]), "columns": [str(c) for c in df.columns],
            "rows": to_jsonable(preview(df, rows)), "transformed": transformed}


@router.post("/datasets/{dataset_id}/transforms")
def add_transforms(dataset_id: str, body: TransformIn, user: CurrentUser, db: DB):
    """Ajoute des étapes au journal (après validation à blanc). Le fichier d'origine n'est jamais modifié."""
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    new_steps = [s.model_dump() for s in body.steps]
    try:
        df = apply_steps(load_dataframe(ds, apply=False), [*ds.transform_steps, *new_steps])
    except TransformError as e:
        raise HTTPException(422, str(e))
    except Exception:
        raise HTTPException(422, T("Transformation impossible sur ces données."))
    ds.transform_steps = [*ds.transform_steps, *new_steps]
    audit(db, "dataset.transformed", user, dataset_id=ds.id, ops=[s["op"] for s in new_steps])
    db.commit()
    return {"transform_steps": ds.transform_steps, "n_rows": int(df.shape[0]), "n_cols": int(df.shape[1]),
            "profile": to_jsonable(profile_dataframe(df))}


@router.delete("/datasets/{dataset_id}/transforms/last")
def undo_last_transform(dataset_id: str, user: CurrentUser, db: DB):
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    if not ds.transform_steps:
        raise HTTPException(409, T("Aucune transformation à annuler"))
    ds.transform_steps = ds.transform_steps[:-1]
    audit(db, "dataset.transform_undone", user, dataset_id=ds.id)
    db.commit()
    return {"transform_steps": ds.transform_steps}


@router.delete("/datasets/{dataset_id}", status_code=204)
def delete_dataset(dataset_id: str, user: CurrentUser, db: DB):
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    get_storage().delete(ds.storage_key)
    from sqlalchemy import delete
    from ..models import AIConversation, AIMessage
    conv_ids = select(AIConversation.id).where(AIConversation.dataset_id == ds.id)
    db.execute(delete(AIMessage).where(AIMessage.conversation_id.in_(conv_ids)))
    db.execute(delete(AIConversation).where(AIConversation.dataset_id == ds.id))
    audit(db, "dataset.deleted", user, dataset_id=ds.id)
    db.delete(ds)
    db.commit()
