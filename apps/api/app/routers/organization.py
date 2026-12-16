"""Paramètres de l'organisation : nom et logo (utilisés dans les rapports)."""
import io
import tempfile
from pathlib import Path

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select

from ..deps import DB, CurrentUser, audit, get_org
from ..models import User
from ..storage import get_storage
from .reports import load_logo
from datainsight_engine.i18n import T, TF

router = APIRouter(prefix="/organization", tags=["organization"])
MAX_LOGO = 512 * 1024


def _owner(user):
    if user.role != "owner":
        raise HTTPException(403, T("Seul le propriétaire de l'espace peut modifier ces paramètres."))


@router.get("")
def get_organization(user: CurrentUser, db: DB):
    org = get_org(db, user)
    n = db.scalar(select(func.count()).select_from(User).where(User.organization_id == org.id))
    return {"id": org.id, "name": org.name, "plan": org.plan, "has_logo": bool(org.logo_key), "members": n,
            "is_owner": user.role == "owner", "ai_consent": org.ai_consent_at is not None}


class OrgIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=200)


@router.patch("")
def update_organization(body: OrgIn, user: CurrentUser, db: DB):
    _owner(user)
    org = get_org(db, user)
    org.name = body.name.strip()
    audit(db, "organization.updated", user)
    db.commit()
    return get_organization(user, db)


@router.put("/logo")
def upload_logo(file: UploadFile, user: CurrentUser, db: DB):
    _owner(user)
    data = file.file.read(MAX_LOGO + 1)
    if len(data) > MAX_LOGO:
        raise HTTPException(413, T("Logo trop volumineux (512 Ko maximum)."))
    from PIL import Image, UnidentifiedImageError
    try:
        img = Image.open(io.BytesIO(data))
        fmt = img.format
        img.verify()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(422, T("Fichier image invalide."))
    if fmt not in ("PNG", "JPEG"):
        raise HTTPException(422, T("Formats acceptés : PNG ou JPEG."))
    org = get_org(db, user)
    key = f"{org.id}/branding/logo"
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "logo"
        p.write_bytes(data)
        get_storage().save(key, p)
    org.logo_key = key
    audit(db, "organization.logo_updated", user)
    db.commit()
    return {"has_logo": True}


@router.get("/logo")
def get_logo(user: CurrentUser, db: DB):
    data = load_logo(get_org(db, user))
    if not data:
        raise HTTPException(404, T("Aucun logo"))
    return Response(data, media_type="image/png" if data[:4] == b"\x89PNG" else "image/jpeg")


@router.delete("/logo", status_code=204)
def delete_logo(user: CurrentUser, db: DB):
    _owner(user)
    org = get_org(db, user)
    if org.logo_key:
        get_storage().delete(org.logo_key)
        org.logo_key = None
        db.commit()
