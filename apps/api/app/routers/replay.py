"""Refaire le travail d'un fichier sur sa nouvelle version (ex. le fichier du mois suivant).

On reprend, sur le nouveau jeu de données du même projet : la préparation (étapes de transformation), les analyses
(mêmes méthodes, mêmes paramètres) et les rapports qui les utilisaient. Le fichier d'origine et ses résultats ne
changent pas. Chaque analyse refaite compte dans le quota mensuel, comme si elle était lancée à la main.
"""
import json

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select

from datainsight_engine.transforms import TransformError

from .. import jobs
from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..models import Analysis, Dataset, Project, Report, User
from .analyses import _run
from .reports import ReportIn, make_report
from datainsight_engine.i18n import T, TF

router = APIRouter(tags=["replay"])


def _key(a: Analysis) -> str:
    return a.kind + "|" + json.dumps(a.params or {}, sort_keys=True, default=str)


def _source_analyses(db, src: Dataset) -> list[Analysis]:
    """Analyses du fichier source, sans doublon (même méthode et mêmes paramètres : la plus récente), par date."""
    rows = db.scalars(select(Analysis).where(Analysis.dataset_id == src.id).order_by(Analysis.created_at)).all()
    latest: dict[str, Analysis] = {}
    for a in rows:
        latest[_key(a)] = a
    return sorted(latest.values(), key=lambda a: a.created_at)


def _pair(db, user, target_id: str, source_id: str) -> tuple[Dataset, Dataset]:
    ds = get_owned(db, Dataset, target_id, user.organization_id)
    src = get_owned(db, Dataset, source_id, user.organization_id)
    if src.id == ds.id or src.project_id != ds.project_id:
        raise HTTPException(422, T("Choisissez un autre fichier du même projet."))
    return ds, src


@router.get("/datasets/{dataset_id}/replay-sources")
def replay_sources(dataset_id: str, user: CurrentUser, db: DB):
    """Fichiers du même projet dont on peut reprendre le travail (ceux qui ont au moins une analyse)."""
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    counts = dict(db.execute(select(Analysis.dataset_id, func.count()).where(Analysis.project_id == ds.project_id)
                             .group_by(Analysis.dataset_id)).all())
    others = db.scalars(select(Dataset).where(Dataset.project_id == ds.project_id, Dataset.id != ds.id)
                        .order_by(Dataset.created_at.desc())).all()
    return [{"id": d.id, "name": d.name, "created_at": d.created_at.isoformat(), "analyses": int(counts.get(d.id, 0)),
             "steps": len(d.transform_steps or [])} for d in others if counts.get(d.id)]


@router.get("/datasets/{dataset_id}/replay-plan")
def replay_plan(dataset_id: str, source: str, user: CurrentUser, db: DB):
    ds, src = _pair(db, user, dataset_id, source)
    analyses = _source_analyses(db, src)
    src_ids = set(db.scalars(select(Analysis.id).where(Analysis.dataset_id == src.id)).all())
    reports = [r for r in db.scalars(select(Report).where(Report.project_id == ds.project_id).order_by(Report.created_at.desc()))
               if src_ids & set(r.analysis_ids or [])]
    return {
        "source": {"id": src.id, "name": src.name},
        "target": {"id": ds.id, "name": ds.name, "steps": len(ds.transform_steps or [])},
        "steps": src.transform_steps or [],
        "analyses": [{"id": a.id, "kind": a.kind, "params": a.params, "created_at": a.created_at.isoformat()} for a in analyses],
        "reports": [{"id": r.id, "title": r.title, "format": r.format, "created_at": r.created_at.isoformat(),
                     "analyses": len(r.analysis_ids or [])} for r in reports[:20]],
    }


class ReplayIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source_id: str = Field(min_length=1, max_length=36)
    copy_steps: bool = True
    analysis_ids: list[str] = Field(default_factory=list, max_length=60)
    report_ids: list[str] = Field(default_factory=list, max_length=20)


def _replay(db, user_id: str, dataset_id: str, body: ReplayIn, progress) -> dict:
    from ..services import load_dataframe
    user = db.get(User, user_id)
    ds, src = _pair(db, user, dataset_id, body.source_id)
    org = get_org(db, user)
    project = db.get(Project, ds.project_id)
    out = {"steps": {"copied": 0, "skipped": None, "error": None}, "analyses": [], "reports": []}

    # 1. Préparation : reprise des étapes seulement si le nouveau fichier n'en a pas encore
    if body.copy_steps and src.transform_steps:
        if ds.transform_steps:
            out["steps"]["skipped"] = T("Le nouveau fichier a déjà sa propre préparation : elle a été conservée.")
        else:
            ds.transform_steps = list(src.transform_steps)
            try:
                load_dataframe(ds)
            except (TransformError, ValueError, KeyError) as e:
                ds.transform_steps = []
                db.commit()
                out["steps"]["error"] = TF("La préparation ne s'applique pas à ce fichier : {0}", e)
                return out
            db.commit()
            out["steps"]["copied"] = len(src.transform_steps)

    # 2. Analyses, dans l'ordre où elles avaient été faites
    by_id = {a.id: a for a in _source_analyses(db, src)}
    chosen = [by_id[i] for i in body.analysis_ids if i in by_id]
    total = len(chosen) + len(body.report_ids)
    mapping: dict[str, str] = {}
    for n, a in enumerate(chosen):
        progress(n, total)
        try:
            new = _run(db, user, ds, a.kind, dict(a.params or {}))
            mapping[_key(a)] = new.id
            out["analyses"].append({"source_id": a.id, "kind": a.kind, "new_id": new.id})
        except HTTPException as e:
            db.rollback()
            out["analyses"].append({"source_id": a.id, "kind": a.kind, "error": jobs._message(e)})

    # 3. Rapports : mêmes réglages, analyses du fichier source remplacées par leurs nouvelles versions
    src_rows = {a.id: a for a in db.scalars(select(Analysis).where(Analysis.dataset_id == src.id)).all()}
    for k, rid in enumerate(body.report_ids):
        progress(len(chosen) + k, total)
        r = db.get(Report, rid)
        if not r or r.organization_id != org.id or r.project_id != ds.project_id:
            continue
        ids, missing = [], []
        for i in r.analysis_ids or []:
            if i in src_rows:
                new_id = mapping.get(_key(src_rows[i]))
                (ids.append(new_id) if new_id else missing.append(src_rows[i].kind))
            else:
                ids.append(i)  # analyse d'un autre fichier : reprise telle quelle
        if missing:
            out["reports"].append({"source_id": r.id, "title": r.title,
                                   "error": TF("{0} analyse(s) du rapport n'ont pas été refaites.", len(missing))})
            continue
        opts = r.options or {}
        title = f"{r.title} | {ds.name}"[:200]
        try:
            rep = make_report(db, user, org, project, ReportIn(title=title, objective=opts.get("objective", ""),
                                                                conclusion=opts.get("conclusion", ""),
                                                                analysis_ids=ids, format=r.format))
            out["reports"].append({"source_id": r.id, "title": rep.title, "new_id": rep.id, "format": rep.format})
        except HTTPException as e:
            db.rollback()
            out["reports"].append({"source_id": r.id, "title": r.title, "error": jobs._message(e)})
    progress(total, total)
    audit(db, "dataset.replayed", user, dataset_id=ds.id, source_id=src.id,
          analyses=sum(1 for x in out["analyses"] if "new_id" in x), reports=sum(1 for x in out["reports"] if "new_id" in x))
    db.commit()
    return out


@router.post("/datasets/{dataset_id}/replay", status_code=202)
def start_replay(dataset_id: str, body: ReplayIn, user: CurrentUser, db: DB):
    _pair(db, user, dataset_id, body.source_id)  # vérifie l'accès tout de suite
    if not body.analysis_ids and not body.report_ids and not body.copy_steps:
        raise HTTPException(422, T("Choisissez au moins une analyse, un rapport ou la préparation à reprendre."))
    uid = user.id
    job_id = jobs.start("replay", user.organization_id, lambda s, progress: _replay(s, uid, dataset_id, body, progress))
    return {"job_id": job_id, "status": "pending"}


@router.get("/jobs/{job_id}")
def job_status(job_id: str, user: CurrentUser):
    return jobs.get(job_id, user.organization_id)
