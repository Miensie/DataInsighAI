from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Analysis, Dataset, Organization, Project
from .plans import limits_for
from datainsight_engine.i18n import T, TF


def _deny(message: str, code: str = "plan_limit"):
    raise HTTPException(403, {"code": code, "message": message})


def check_project_quota(db: Session, org: Organization) -> None:
    n = db.scalar(select(func.count()).select_from(Project).where(Project.organization_id == org.id))
    if n >= limits_for(org.plan).max_projects:
        _deny(TF("Limite de projets atteinte pour l'offre {0}.", org.plan))


def check_dataset_quota(db: Session, org: Organization) -> None:
    n = db.scalar(select(func.count()).select_from(Dataset).where(Dataset.organization_id == org.id))
    if n >= limits_for(org.plan).max_datasets:
        _deny(TF("Limite de jeux de données atteinte pour l'offre {0}.", org.plan))


def max_file_bytes(org: Organization) -> int:
    return limits_for(org.plan).max_file_mb * 1024 * 1024


def analyses_this_month(db: Session, org: Organization) -> int:
    now = datetime.now(timezone.utc)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return db.scalar(select(func.count()).select_from(Analysis)
                     .where(Analysis.organization_id == org.id, Analysis.created_at >= start)) or 0


def check_analysis_allowed(db: Session, org: Organization, kind: str) -> None:
    lim = limits_for(org.plan)
    if kind not in lim.kinds:
        _deny(TF("L'analyse « {0} » n'est pas incluse dans l'offre {1}.", kind, org.plan), "feature_not_in_plan")
    if analyses_this_month(db, org) >= lim.max_analyses_per_month:
        _deny(T("Quota mensuel d'analyses atteint."), "quota_exceeded")
