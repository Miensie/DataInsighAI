from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Analysis, Dataset, Organization, Project
from .plans import effective_plan, limits_for


def _deny(message: str, code: str = "plan_limit"):
    raise HTTPException(403, {"code": code, "message": message})


def check_project_quota(db: Session, org: Organization) -> None:
    n = db.scalar(select(func.count()).select_from(Project).where(Project.organization_id == org.id))
    plan = effective_plan(org.plan, org.plan_expires_at)
    if n >= limits_for(plan).max_projects:
        _deny(f"Limite de projets atteinte pour l'offre {plan}.")


def check_dataset_quota(db: Session, org: Organization) -> None:
    n = db.scalar(select(func.count()).select_from(Dataset).where(Dataset.organization_id == org.id))
    plan = effective_plan(org.plan, org.plan_expires_at)
    if n >= limits_for(plan).max_datasets:
        _deny(f"Limite de jeux de données atteinte pour l'offre {plan}.")


def max_file_bytes(org: Organization) -> int:
    plan = effective_plan(org.plan, org.plan_expires_at)
    return limits_for(plan).max_file_mb * 1024 * 1024


def analyses_this_month(db: Session, org: Organization) -> int:
    now = datetime.now(timezone.utc)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return db.scalar(select(func.count()).select_from(Analysis)
                     .where(Analysis.organization_id == org.id, Analysis.created_at >= start)) or 0


def check_analysis_allowed(db: Session, org: Organization, kind: str) -> None:
    plan = effective_plan(org.plan, org.plan_expires_at)
    lim = limits_for(plan)
    if kind not in lim.kinds:
        _deny(f"L'analyse « {kind} » n'est pas incluse dans l'offre {plan}.", "feature_not_in_plan")
    if analyses_this_month(db, org) >= lim.max_analyses_per_month:
        _deny("Quota mensuel d'analyses atteint.", "quota_exceeded")
