"""Rapports : génération à partir d'analyses enregistrées, stockage, liste, téléchargement, suppression."""
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..models import Analysis, Dataset, Project, Report
from ..plans import limits_for
from ..reports.doc import DatasetSection, ReportDoc, Table, analysis_section
from ..reports.render import RENDERERS
from ..storage import get_storage
from datainsight_engine.i18n import T, TF

router = APIRouter(tags=["reports"])


class ReportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=1, max_length=200)
    objective: str = Field("", max_length=4000)
    conclusion: str = Field("", max_length=8000)
    analysis_ids: list[str] = Field(min_length=1, max_length=30)
    format: Literal["pdf", "docx", "xlsx", "csv"]


def _out(r: Report) -> dict:
    return {"id": r.id, "project_id": r.project_id, "title": r.title, "format": r.format, "size_bytes": r.size_bytes,
            "analysis_ids": r.analysis_ids, "created_at": r.created_at.isoformat()}


def _describe_step(s: dict) -> str:
    params = ", ".join(f"{k}={v}" for k, v in (s.get("params") or {}).items())
    return f"{s.get('op', '?')}({params})"


def load_logo(org) -> bytes | None:
    if not org.logo_key:
        return None
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "logo"
        try:
            get_storage().fetch(org.logo_key, p)
        except FileNotFoundError:
            return None
        return p.read_bytes()


def build_doc(db, user, org, project: Project, analyses: list[Analysis], body: ReportIn) -> ReportDoc:
    from ..services import load_dataframe
    from ..reports.figures import figures_for  # import tardif : matplotlib (et son cache de polices) seulement à la 1re génération
    from datainsight_engine.profiling import profile_dataframe
    frames, ds_sections = {}, []
    for ds_id in dict.fromkeys(a.dataset_id for a in analyses):
        ds = db.get(Dataset, ds_id)
        df = load_dataframe(ds)
        frames[ds_id] = df
        prof = profile_dataframe(df)
        ds_sections.append(DatasetSection(
            ds.name, ds.original_filename, int(df.shape[0]), int(df.shape[1]),
            [_describe_step(s) for s in ds.transform_steps or []],
            Table([T("Variable"), T("Type"), "Manquants (%)", T("Valeurs uniques")],
                  [[c["name"], c["kind"], c["pct_missing"], c["n_unique"]] for c in prof["columns"]], T("Variables"))))
    sections = []
    for a in analyses:
        df = frames.get(a.dataset_id)
        # Les figures utilisent l'état ACTUEL des données ; si les transformations ont changé depuis l'analyse,
        # on n'affiche pas de graphique construit à partir des données (seuls ceux issus du résultat restent).
        same_state = (a.transform_steps_snapshot or []) == (db.get(Dataset, a.dataset_id).transform_steps or [])
        sections.append(analysis_section(a, figures_for(a.kind, a.params or {}, a.result or {}, df if same_state else None)))
    limits = [T("Les résultats dépendent de la qualité et de la représentativité des données importées."),
              T("Les p-values ne mesurent pas l'importance pratique d'un effet : se référer aux tailles d'effet.")]
    if len(analyses) > 1:
        limits.append(TF("{0} analyses sont présentées : multiplier les tests augmente le risque de faux positifs.", len(analyses)))
    return ReportDoc(title=body.title, organization=org.name, project=project.name,
                     author=user.full_name or user.email, date=datetime.now(timezone.utc), objective=body.objective,
                     conclusion=body.conclusion, datasets=ds_sections, analyses=sections, logo_png=load_logo(org),
                     general_limits=limits)


def make_report(db, user, org, project: Project, body: ReportIn) -> Report:
    """Génère, stocke et enregistre un rapport (utilisé aussi pour refaire un rapport sur le fichier suivant)."""
    if not limits_for(org.plan).can_export_reports:
        raise HTTPException(403, {"code": "feature_not_in_plan",
                                  "message": TF("L'export de rapports n'est pas inclus dans l'offre {0}.", org.plan)})
    ids = list(dict.fromkeys(body.analysis_ids))
    found = {a.id: a for a in db.scalars(select(Analysis).where(
        Analysis.id.in_(ids), Analysis.project_id == project.id, Analysis.organization_id == org.id))}
    if len(found) != len(ids):
        raise HTTPException(404, T("Une ou plusieurs analyses sont introuvables dans ce projet."))
    analyses = [found[i] for i in ids]
    doc = build_doc(db, user, org, project, analyses, body)
    render, _ = RENDERERS[body.format]
    data = render(doc)
    rep = Report(organization_id=org.id, project_id=project.id, title=body.title, format=body.format,
                 analysis_ids=ids, options={"objective": body.objective, "conclusion": body.conclusion},
                 storage_key="", size_bytes=len(data), created_by=user.id)
    db.add(rep)
    db.flush()
    rep.storage_key = f"{org.id}/reports/{rep.id}.{body.format}"
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "r"
        p.write_bytes(data)
        get_storage().save(rep.storage_key, p)
    audit(db, "report.created", user, report_id=rep.id, format=body.format)
    db.commit()
    return rep


@router.post("/projects/{project_id}/reports", status_code=201)
def create_report(project_id: str, body: ReportIn, user: CurrentUser, db: DB):
    project = get_owned(db, Project, project_id, user.organization_id)
    return _out(make_report(db, user, get_org(db, user), project, body))


@router.get("/reports")
def list_reports(user: CurrentUser, db: DB, project_id: str | None = None):
    q = select(Report).where(Report.organization_id == user.organization_id)
    if project_id:
        q = q.where(Report.project_id == project_id)
    return [_out(r) for r in db.scalars(q.order_by(Report.created_at.desc()).limit(200))]


@router.get("/reports/{report_id}/download")
def download_report(report_id: str, user: CurrentUser, db: DB):
    r = get_owned(db, Report, report_id, user.organization_id)
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "r"
        get_storage().fetch(r.storage_key, p)
        data = p.read_bytes()
    safe = "".join(ch if ch.isalnum() or ch in " -_" else "_" for ch in r.title).strip() or "rapport"
    from urllib.parse import quote
    return Response(data, media_type=RENDERERS[r.format][1], headers={
        "Content-Disposition": f"attachment; filename=\"rapport.{r.format}\"; filename*=UTF-8''{quote(safe)}.{r.format}"})


@router.delete("/reports/{report_id}", status_code=204)
def delete_report(report_id: str, user: CurrentUser, db: DB):
    from .shares import revoke_for
    r = get_owned(db, Report, report_id, user.organization_id)
    get_storage().delete(r.storage_key)
    revoke_for(db, "report", r.id)
    db.delete(r)
    db.commit()
