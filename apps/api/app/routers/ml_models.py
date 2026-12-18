"""Modèles de Machine Learning enregistrés : entraînement, liste, suppression et prédictions sur de nouvelles données.

Sécurité : un modèle est un fichier joblib (pickle), qui peut exécuter du code au chargement. On ne recharge donc
QUE des fichiers écrits par l'application, dont la signature HMAC-SHA256 (clé SECRET_KEY) est vérifiée avant
chargement. Aucun import de modèle fourni par un utilisateur n'est possible.
"""
import hashlib
import hmac
import io
import logging
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Literal

import numpy as np
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from datainsight_engine import __version__ as ENGINE_VERSION
from datainsight_engine.hypothesis import AnalysisInputError
from datainsight_engine.i18n import T, TF
from datainsight_engine.prediction import dump_model, fit_final, fit_model, load_model, predict
from datainsight_engine.transforms import TransformError

from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..jsonutil import to_jsonable
from ..db import SessionLocal
from ..models import Analysis, Dataset, Project, TrainedModel, User
from ..plans import limits_for
from ..quotas import check_analysis_allowed
from ..services import load_dataframe
from ..storage import get_storage

router = APIRouter(tags=["models"])
log = logging.getLogger("datainsight.models")
PREVIEW_ROWS = 50


class TrainIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=200)
    task: Literal["regression", "classification"]
    target: str = Field(min_length=1, max_length=200)
    features: list[str] = Field(min_length=1, max_length=50)
    algorithm: Literal["linear", "logistic", "random_forest", "decision_tree"]
    test_size: float = Field(0.2, gt=0.05, lt=0.5)
    random_state: int = Field(42, ge=0, le=2147483647)
    cv_folds: int = Field(3, ge=2, le=10)


class PredictIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dataset_id: str = Field(min_length=1, max_length=36)


def _sign(data: bytes) -> str:
    return hmac.new(get_settings().secret_key.encode(), data, hashlib.sha256).hexdigest()


def _out(m: TrainedModel) -> dict:
    return {"id": m.id, "name": m.name, "task": m.task, "algorithm": m.algorithm, "target": m.target,
            "features": m.features, "feature_schema": m.feature_schema, "metrics": m.metrics,
            "project_id": m.project_id, "dataset_id": m.dataset_id, "analysis_id": m.analysis_id,
            "engine_version": m.engine_version, "created_at": m.created_at.isoformat() if m.created_at else None}


def _summary_metrics(evaluation: dict) -> dict:
    """Garde les indicateurs lisibles (le détail complet reste dans l'analyse associée)."""
    keep = ("metrics", "cross_validation", "n_train", "n_test", "n_final_training", "feature_importance", "classes")
    return to_jsonable({k: evaluation[k] for k in keep if k in evaluation})


# --- Entraînement en arrière-plan ---------------------------------------------------------------------------------
# Une forêt aléatoire peut demander plusieurs minutes sur une petite machine (offre gratuite de Render) : la requête
# HTTP dépasserait le délai du proxy (504). La requête crée donc une tâche et répond tout de suite ; le navigateur
# interroge ensuite /model-jobs/{id}. Les tâches sont gardées en mémoire (une instance) pendant une heure.
_JOBS: dict[str, dict] = {}
_JOBS_LOCK = threading.Lock()
_JOB_TTL = 3600


def _same_params(a: Analysis, body: TrainIn) -> bool:
    p = a.params or {}
    return (p.get("target") == body.target and list(p.get("features") or []) == list(body.features)
            and p.get("algorithm") == body.algorithm and float(p.get("test_size", 0.2)) == body.test_size
            and int(p.get("random_state", 42)) == body.random_state and int(p.get("cv_folds", 3)) == body.cv_folds)


def _train(db, user: User, dataset_id: str, body: TrainIn) -> dict:
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    org = get_org(db, user)
    kind = "ml_regression" if body.task == "regression" else "ml_classification"
    # Évaluation déjà faite avec exactement les mêmes réglages (bouton « Entraîner le modèle ») : on la réutilise.
    previous = next((a for a in db.scalars(select(Analysis).where(Analysis.dataset_id == ds.id, Analysis.kind == kind)
                                           .order_by(Analysis.created_at.desc()).limit(20)).all()
                     if _same_params(a, body) and (a.transform_steps_snapshot or []) == (ds.transform_steps or [])
                     and isinstance(a.result, dict) and "metrics" in a.result), None)
    if previous is not None:
        if kind not in limits_for(org.plan).kinds:
            check_analysis_allowed(db, org, kind)  # renvoie le message habituel
    else:
        check_analysis_allowed(db, org, kind)  # même droit et même quota que l'entraînement classique
    df = load_dataframe(ds)
    if previous is not None:
        model, schema, n = fit_final(df, body.task, body.target, body.features, body.algorithm, body.random_state)
        evaluation = {**previous.result, "n_final_training": n, "feature_schema": schema}
    else:
        model, evaluation = fit_model(df, body.task, body.target, body.features, body.algorithm,
                                      body.test_size, body.random_state, body.cv_folds)
    data = dump_model(model)

    if previous is not None:
        a = previous
    else:
        params = body.model_dump(exclude={"name", "task"})
        a = Analysis(organization_id=org.id, project_id=ds.project_id, dataset_id=ds.id, kind=kind, params=params,
                     result=to_jsonable(evaluation), transform_steps_snapshot=ds.transform_steps,
                     engine_version=ENGINE_VERSION, created_by=user.id)
        db.add(a)
        db.flush()
        audit(db, "analysis.run", user, analysis_id=a.id, kind=kind, model=True)
    m = TrainedModel(organization_id=org.id, project_id=ds.project_id, dataset_id=ds.id, analysis_id=a.id,
                     name=body.name.strip(), task=body.task, algorithm=body.algorithm, target=body.target,
                     features=body.features, feature_schema=evaluation.get("feature_schema", {}),
                     metrics=_summary_metrics(evaluation), storage_key="", signature=_sign(data),
                     engine_version=ENGINE_VERSION, created_by=user.id)
    db.add(m)
    db.flush()
    m.storage_key = f"{org.id}/models/{m.id}.joblib"
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "model.joblib"
        p.write_bytes(data)
        get_storage().save(m.storage_key, p)
    audit(db, "model.trained", user, model_id=m.id, kind=kind, reused_evaluation=previous is not None)
    db.commit()
    return _out(m)


def _run_job(job_id: str, user_id: str, dataset_id: str, body: TrainIn) -> None:
    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        model = _train(db, user, dataset_id, body)
        update = {"status": "done", "model": model}
    except HTTPException as e:
        db.rollback()
        detail = e.detail if isinstance(e.detail, str) else (e.detail or {}).get("message", T("Entraînement impossible"))
        update = {"status": "error", "error": detail, "code": e.status_code}
    except (AnalysisInputError, TransformError, ValueError, np.linalg.LinAlgError) as e:
        db.rollback()
        update = {"status": "error", "error": TF("Entraînement impossible : {0}", e), "code": 422}
    except Exception:
        db.rollback()
        log.exception("Erreur inattendue pendant l'entraînement")
        update = {"status": "error", "error": "Erreur interne pendant l'entraînement", "code": 500}
    finally:
        db.close()
    with _JOBS_LOCK:
        _JOBS[job_id].update(update, finished=time.time())


@router.post("/datasets/{dataset_id}/models", status_code=202)
def train_model(dataset_id: str, body: TrainIn, user: CurrentUser, db: DB):
    """Lance l'entraînement et répond aussitôt avec l'identifiant de la tâche (202)."""
    get_owned(db, Dataset, dataset_id, user.organization_id)
    org = get_org(db, user)
    kind = "ml_regression" if body.task == "regression" else "ml_classification"
    if kind not in limits_for(org.plan).kinds:
        check_analysis_allowed(db, org, kind)
    if body.target in body.features:
        raise HTTPException(422, "La variable cible ne peut pas être aussi une variable explicative.")
    now = time.time()
    with _JOBS_LOCK:
        for k in [k for k, j in _JOBS.items() if now - j["created"] > _JOB_TTL]:
            del _JOBS[k]
        if any(j["org"] == org.id and j["status"] == "pending" for j in _JOBS.values()):
            raise HTTPException(409, "Un modèle est déjà en cours d'entraînement dans cet espace. Patientez quelques instants.")
        job_id = str(uuid.uuid4())
        _JOBS[job_id] = {"org": org.id, "status": "pending", "created": now}
    from datainsight_engine.i18n import lang, using_lang
    job_lang = lang()

    def run():
        with using_lang(job_lang):
            _run_job(job_id, user.id, dataset_id, body)
    threading.Thread(target=run, daemon=True).start()
    return {"job_id": job_id, "status": "pending"}


@router.get("/model-jobs/{job_id}")
def model_job(job_id: str, user: CurrentUser):
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
        if not job or job["org"] != user.organization_id:
            raise HTTPException(404, T("Tâche introuvable (elle a peut-être expiré, ou le serveur a redémarré)."))
        out = {k: v for k, v in job.items() if k in ("status", "model", "error", "code")}
    out["elapsed_seconds"] = round((job.get("finished") or time.time()) - job["created"])
    return out


@router.get("/projects/{project_id}/models")
def list_models(project_id: str, user: CurrentUser, db: DB):
    get_owned(db, Project, project_id, user.organization_id)
    rows = db.scalars(select(TrainedModel).where(TrainedModel.project_id == project_id,
                                                 TrainedModel.organization_id == user.organization_id)
                      .order_by(TrainedModel.created_at.desc())).all()
    return [_out(m) for m in rows]


@router.get("/models/{model_id}")
def get_model(model_id: str, user: CurrentUser, db: DB):
    return _out(get_owned(db, TrainedModel, model_id, user.organization_id))


@router.delete("/models/{model_id}", status_code=204)
def delete_model(model_id: str, user: CurrentUser, db: DB):
    m = get_owned(db, TrainedModel, model_id, user.organization_id)
    delete_model_file(m)
    audit(db, "model.deleted", user, model_id=m.id)
    db.delete(m)
    db.commit()


def delete_model_file(m: TrainedModel) -> None:
    if m.storage_key:
        try:
            get_storage().delete(m.storage_key)
        except Exception:  # fichier déjà absent : rien à faire
            log.warning("Fichier de modèle introuvable : %s", m.storage_key)


def _load_verified(m: TrainedModel):
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "model.joblib"
        try:
            get_storage().fetch(m.storage_key, p)
        except FileNotFoundError:
            raise HTTPException(410, "Le fichier du modèle est introuvable. Ré-entraînez le modèle.")
        data = p.read_bytes()
    if not hmac.compare_digest(_sign(data), m.signature):
        log.error("Signature invalide pour le modèle %s : chargement refusé", m.id)
        raise HTTPException(409, T("Le fichier du modèle a été modifié ou la clé du serveur a changé : ré-entraînez le modèle."))
    try:
        return load_model(data)
    except Exception:  # ex. mise à jour de scikit-learn incompatible avec un ancien fichier
        log.exception("Chargement impossible du modèle %s", m.id)
        raise HTTPException(409, "Ce modèle a été créé avec une version précédente du moteur : ré-entraînez-le.")


def _predict(db, user, model_id: str, dataset_id: str):
    m = get_owned(db, TrainedModel, model_id, user.organization_id)
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    org = get_org(db, user)
    kind = "ml_regression" if m.task == "regression" else "ml_classification"
    if kind not in limits_for(org.plan).kinds:
        raise HTTPException(403, {"code": "feature_not_in_plan",
                                  "message": TF("Les prédictions ne sont pas incluses dans l'offre {0}.", org.plan)})
    model = _load_verified(m)
    try:
        df = load_dataframe(ds)
        out, info = predict(model, df, m.task, m.features, m.feature_schema)
    except (AnalysisInputError, TransformError, ValueError) as e:
        raise HTTPException(422, TF("Prédiction impossible : {0}", e))
    except Exception:
        log.exception("Erreur inattendue pendant la prédiction")
        raise HTTPException(500, "Erreur interne pendant la prédiction")
    audit(db, "model.predicted", user, model_id=m.id, dataset_id=ds.id, rows=info["n_rows"])
    db.commit()
    return m, ds, out, info


@router.post("/models/{model_id}/predict")
def predict_preview(model_id: str, body: PredictIn, user: CurrentUser, db: DB):
    m, ds, out, info = _predict(db, user, model_id, body.dataset_id)
    new_cols = [c for c in out.columns if c == "prediction" or c == "probabilite_max" or c.startswith("proba_")]
    shown = [c for c in m.features if c in out.columns][:6] + new_cols
    head = out[shown].head(PREVIEW_ROWS).replace([np.inf, -np.inf], np.nan)
    rows = to_jsonable(head.astype(object).where(head.notna(), None).to_dict(orient="records"))
    return {"model_id": m.id, "dataset_id": ds.id, "dataset_name": ds.name, "columns": shown, "rows": rows,
            "info": to_jsonable(info)}


@router.get("/models/{model_id}/predict.csv")
def predict_csv(model_id: str, user: CurrentUser, db: DB, dataset_id: str = Query(min_length=1, max_length=36)):
    m, ds, out, _ = _predict(db, user, model_id, dataset_id)
    from ..reports.render import csv_safe
    buf = io.StringIO()
    out.rename(columns=csv_safe).map(csv_safe).to_csv(buf, index=False)
    safe = "".join(ch if (ch.isascii() and ch.isalnum()) or ch in "-_" else "_" for ch in f"predictions_{m.name}_{ds.name}")[:120]
    # BOM UTF-8 : Excel ouvre correctement les accents
    return Response(("﻿" + buf.getvalue()).encode("utf-8"), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{safe}.csv"'})
