import logging

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import func, select

from datainsight_engine import __version__ as ENGINE_VERSION
from datainsight_engine.hypothesis import AnalysisInputError
from datainsight_engine.transforms import TransformError

from ..ai.assistant import tokens_used_this_month
from ..analysis_registry import REGISTRY
from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..jsonutil import to_jsonable
from ..models import Analysis, Dataset, Project
from ..plans import limits_for
from ..quotas import analyses_this_month, check_analysis_allowed
from ..schemas import AnalysisIn, AnalysisOut
from datainsight_engine.i18n import T, TF

router = APIRouter(tags=["analyses"])
log = logging.getLogger("datainsight.analyses")


@router.get("/analyses/kinds")
def list_kinds(user: CurrentUser, db: DB):
    org = get_org(db, user)
    allowed = limits_for(org.plan).kinds
    return [{"kind": k, "available_in_plan": k in allowed} for k in REGISTRY]


def _run(db, user, ds: Dataset, kind: str, raw_params: dict) -> Analysis:
    from ..services import load_dataframe
    org = get_org(db, user)
    if kind not in REGISTRY:
        raise HTTPException(404, TF("Analyse inconnue : {0}", kind))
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
        raise HTTPException(422, TF("Calcul impossible : {0}", e))
    except Exception:
        log.exception("Erreur inattendue pendant l'analyse %s", kind)
        raise HTTPException(500, T("Erreur interne pendant le calcul"))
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


@router.post("/datasets/{dataset_id}/auto-analysis")
def auto_analysis(dataset_id: str, user: CurrentUser, db: DB):
    """« Analyser mon fichier » : diagnostic automatique (règles fixes, sans IA). Les analyses lancées sont
    enregistrées dans le projet et comptent dans le quota mensuel."""
    from .. import auto_analysis as A
    from ..services import load_dataframe
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    org = get_org(db, user)
    try:
        df = load_dataframe(ds)
    except (TransformError, ValueError) as e:
        raise HTTPException(422, TF("Lecture du fichier impossible : {0}", e))
    return A.run(db, user, org, ds, df)


class DesignFactor(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    low: float | str
    high: float | str


class DesignIn(BaseModel):
    factors: list[DesignFactor] = Field(min_length=2, max_length=7)
    replicates: int = Field(1, ge=1, le=10)
    center_points: int = Field(0, ge=0, le=10)


@router.post("/doe/design")
def doe_design(body: DesignIn, user: CurrentUser, db: DB):
    """Génère un plan factoriel complet 2^k à réaliser (ordre d'essai aléatoire). Rien n'est enregistré."""
    from datainsight_engine import doe
    from ..plans import limits_for, lowest_plan_for
    org = get_org(db, user)
    if "doe_factorial" not in limits_for(org.plan).kinds:
        raise HTTPException(403, {"code": "plan_required", "message": TF("Les plans d'expériences sont inclus à partir de l'offre {0}.", lowest_plan_for('doe_factorial'))})
    try:
        return doe.full_factorial([f.model_dump() for f in body.factors], body.replicates, body.center_points)
    except AnalysisInputError as e:
        raise HTTPException(422, str(e))


class AccuracyPlanIn(BaseModel):
    method_type: str = Field("indirect", pattern="^(direct|indirect)$")
    K: int = Field(3, ge=2, le=15)
    I: int = Field(3, ge=2, le=20)
    J: int = Field(3, ge=2, le=10)
    K_cal: int = Field(2, ge=2, le=10)
    J_cal: int = Field(2, ge=1, le=10)
    unit: str = Field("", max_length=40)
    method: str = Field("", max_length=200)
    material: str = Field("", max_length=200)
    demo: str | None = Field(None, pattern="^(feinberg|nacl)$")


@router.post("/accuracy/plan")
def accuracy_plan(body: AccuracyPlanIn, user: CurrentUser, db: DB):
    """Classeur Excel du plan de validation à remplir (ou jeu de démonstration). Rien n'est enregistré."""
    import base64
    from datainsight_engine.validation_plan import plan_workbook
    from ..plans import lowest_plan_for
    org = get_org(db, user)
    if "accuracy_profile" not in limits_for(org.plan).kinds:
        raise HTTPException(403, {"code": "plan_required", "message": TF("Le profil d'exactitude est inclus à partir de l'offre {0}.", lowest_plan_for("accuracy_profile"))})
    try:
        data = plan_workbook(**body.model_dump())
    except AnalysisInputError as e:
        raise HTTPException(422, str(e))
    name = f"profil-exactitude-{body.demo}.xlsx" if body.demo else "plan-validation.xlsx"
    return {"filename": name, "content": base64.b64encode(data).decode()}


@router.get("/usage-templates")
def usage_templates(user: CurrentUser):
    """Modèles d'analyse par usage (ventes, qualité, enquêtes, finances, RH) et les rôles de colonnes attendus."""
    from ..usage_templates import public_list
    return public_list()


@router.post("/datasets/{dataset_id}/usage-templates/{template_id}")
def run_usage_template(dataset_id: str, template_id: str, body: dict, user: CurrentUser, db: DB):
    """Exécute un modèle par usage. Corps : {"roles": {"montant": "ventes", "groupes": ["region"], ...}}."""
    from .. import usage_templates as U
    from ..services import load_dataframe
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    org = get_org(db, user)
    roles = body.get("roles") if isinstance(body, dict) else None
    if not isinstance(roles, dict):
        raise HTTPException(422, T("Corps attendu : {\"roles\": {...}}"))
    try:
        df = load_dataframe(ds)
    except (TransformError, ValueError) as e:
        raise HTTPException(422, TF("Lecture du fichier impossible : {0}", e))
    return U.run(db, user, org, ds, df, template_id, roles)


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
    from .shares import revoke_for
    a = get_owned(db, Analysis, analysis_id, user.organization_id)
    revoke_for(db, "analysis", a.id)
    db.delete(a)
    db.commit()


@router.get("/usage")
def usage(user: CurrentUser, db: DB):
    org = get_org(db, user)
    lim = limits_for(org.plan)
    n_proj = db.scalar(select(func.count()).select_from(Project).where(Project.organization_id == org.id))
    n_ds = db.scalar(select(func.count()).select_from(Dataset).where(Dataset.organization_id == org.id))
    n_models = db.scalar(select(func.count()).select_from(Analysis).where(
        Analysis.organization_id == org.id, Analysis.kind.like("ml\\_%", escape="\\"))) or 0
    n_analyses = db.scalar(select(func.count()).select_from(Analysis).where(Analysis.organization_id == org.id)) or 0
    return {"plan": org.plan, "analyses_total": n_analyses, "models_trained": n_models,
            "projects": {"used": n_proj, "limit": lim.max_projects},
            "datasets": {"used": n_ds, "limit": lim.max_datasets},
            "analyses_this_month": {"used": analyses_this_month(db, org), "limit": lim.max_analyses_per_month},
            "max_file_mb": lim.max_file_mb, "can_export_reports": lim.can_export_reports,
            "ai_tokens_per_month": {"used": tokens_used_this_month(db, org.id), "limit": lim.ai_tokens_per_month}}


ACTIVITY_LABELS = {
    "project.created": "Projet créé", "project.deleted": "Projet supprimé", "dataset.uploaded": "Fichier importé",
    "dataset.deleted": "Jeu de données supprimé", "dataset.transformed": "Transformation appliquée",
    "analysis.run": "Analyse exécutée", "report.created": "Rapport généré", "ai.message": "Question à l'assistant IA",
    "ai.consent_given": "Consentement IA donné", "ai.consent_revoked": "Consentement IA retiré",
    "organization.updated": "Paramètres de l'espace modifiés", "auth.password_changed": "Mot de passe modifié",
    "billing.plan_activated": "Pass activé", "billing.plan_expired": "Pass expiré : retour à l'offre gratuite",
    "billing.payment_failed": "Échec de paiement",
}


@router.get("/activity")
def activity(user: CurrentUser, db: DB, limit: int = 15):
    """Dernières activités de l'organisation (journal d'audit, événements lisibles uniquement)."""
    from ..models import AuditLog
    rows = db.scalars(select(AuditLog).where(AuditLog.organization_id == user.organization_id,
                                             AuditLog.event.in_(list(ACTIVITY_LABELS)))
                      .order_by(AuditLog.created_at.desc()).limit(min(max(limit, 1), 50))).all()
    return [{"event": r.event, "label": T(ACTIVITY_LABELS[r.event]), "kind": (r.detail or {}).get("kind"),
             "format": (r.detail or {}).get("format"), "created_at": r.created_at.isoformat()} for r in rows]


@router.get("/plans")
def public_plans():
    """Limites des offres (public : affichées sur la page d'accueil). Source unique : plans.py."""
    from ..plans import PLANS
    return [{"plan": name, "max_projects": l.max_projects, "max_datasets": l.max_datasets, "max_file_mb": l.max_file_mb,
             "max_analyses_per_month": l.max_analyses_per_month, "ai_tokens_per_month": l.ai_tokens_per_month,
             "can_export_reports": l.can_export_reports, "max_members": l.max_members,
             "hypothesis_tests": "ttest_independent" in l.kinds, "multivariate": "pca_analysis" in l.kinds, "pls": "pls_regression" in l.kinds, "machine_learning": "ml_regression" in l.kinds,
             "forecasting": "forecast" in l.kinds, "pareto": "pareto" in l.kinds,
             "quality_tools": "control_chart" in l.kinds, "doe": "doe_factorial" in l.kinds,
             "method_validation": {"accuracy_profile", "gage_rr"} <= l.kinds,
             "n_methods": len(l.kinds)} for name, l in PLANS.items()]
