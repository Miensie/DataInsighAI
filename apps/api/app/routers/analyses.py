import logging

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import ValidationError
from sqlalchemy import func, select

from datainsight_engine import __version__ as ENGINE_VERSION
from datainsight_engine.hypothesis import AnalysisInputError
from datainsight_engine.transforms import TransformError

from ..analysis_registry import REGISTRY
from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..jsonutil import to_jsonable
from ..models import Analysis, Dataset, Project
from ..plans import effective_plan, limits_for
from ..quotas import analyses_this_month, check_analysis_allowed
from ..schemas import AnalysisIn, AnalysisOut

router = APIRouter(tags=["analyses"])
log = logging.getLogger("datainsight.analyses")


@router.get("/analyses/kinds")
def list_kinds(user: CurrentUser, db: DB):
    org = get_org(db, user)
    allowed = limits_for(effective_plan(org.plan, org.plan_expires_at)).kinds
    return [{"kind": k, "available_in_plan": k in allowed} for k in REGISTRY]


def _run(db, user, ds: Dataset, kind: str, raw_params: dict) -> Analysis:
    from ..services import load_dataframe
    org = get_org(db, user)
    if kind not in REGISTRY:
        raise HTTPException(404, f"Analyse inconnue : {kind}")
    check_analysis_allowed(db, org, kind)  # quotas et droits vérifiés côté serveur
    model, fn = REGISTRY[kind]
    try:
        params = model.model_validate(raw_params)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_context=False, include_input=False))
    try:
        df = load_dataframe(ds)
        result = fn(df, params)
    except (AnalysisInputError, TransformError, ValueError, np.linalg.LinAlgError) as e:
        raise HTTPException(422, f"Calcul impossible : {e}")
    except Exception:
        log.exception("Erreur inattendue pendant l'analyse %s", kind)
        raise HTTPException(500, "Erreur interne pendant le calcul")
    a = Analysis(organization_id=org.id, project_id=ds.project_id, dataset_id=ds.id, kind=kind,
                 params=params.model_dump(), result=to_jsonable(result),
                 transform_steps_snapshot=ds.transform_steps, engine_version=ENGINE_VERSION, created_by=user.id)
    db.add(a)
    db.flush()
    audit(db, "analysis.run", user, analysis_id=a.id, kind=kind)
    db.commit()
    return a


@router.post("/datasets/{dataset_id}/analyses", response_model=AnalysisOut, status_code=201)
def run_analysis(dataset_id: str, body: AnalysisIn, user: CurrentUser, db: DB):
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    return _run(db, user, ds, body.kind, body.params)


@router.get("/projects/{project_id}/analyses", response_model=list[AnalysisOut])
def list_analyses(project_id: str, user: CurrentUser, db: DB):
    get_owned(db, Project, project_id, user.organization_id)
    return db.scalars(select(Analysis).where(Analysis.project_id == project_id, Analysis.organization_id == user.organization_id)
                      .order_by(Analysis.created_at.desc())).all()


@router.get("/analyses/{analysis_id}", response_model=AnalysisOut)
def get_analysis(analysis_id: str, user: CurrentUser, db: DB):
    return get_owned(db, Analysis, analysis_id, user.organization_id)


@router.post("/analyses/{analysis_id}/duplicate", response_model=AnalysisOut, status_code=201)
def duplicate_analysis(analysis_id: str, user: CurrentUser, db: DB):
    """Relance l'analyse avec les mêmes paramètres (compte dans le quota)."""
    a = get_owned(db, Analysis, analysis_id, user.organization_id)
    ds = get_owned(db, Dataset, a.dataset_id, user.organization_id)
    return _run(db, user, ds, a.kind, a.params)


@router.delete("/analyses/{analysis_id}", status_code=204)
def delete_analysis(analysis_id: str, user: CurrentUser, db: DB):
    a = get_owned(db, Analysis, analysis_id, user.organization_id)
    db.delete(a)
    db.commit()


@router.get("/usage")
def usage(user: CurrentUser, db: DB):
    org = get_org(db, user)
    plan = effective_plan(org.plan, org.plan_expires_at)
    lim = limits_for(plan)
    n_proj = db.scalar(select(func.count()).select_from(Project).where(Project.organization_id == org.id))
    n_ds = db.scalar(select(func.count()).select_from(Dataset).where(Dataset.organization_id == org.id))
    return {"plan": plan,
            "plan_expires_at": org.plan_expires_at if plan != "FREE" else None,
            "projects": {"used": n_proj, "limit": lim.max_projects},
            "datasets": {"used": n_ds, "limit": lim.max_datasets},
            "analyses_this_month": {"used": analyses_this_month(db, org), "limit": lim.max_analyses_per_month},
            "max_file_mb": lim.max_file_mb, "can_export_reports": lim.can_export_reports,
            "ai_tokens_per_month": {"used": 0, "limit": lim.ai_tokens_per_month, "status": "assistant IA non implémenté"}}
