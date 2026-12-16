"""Partage en lecture seule : un lien public vers une analyse ou un rapport, révocable, avec échéance facultative.

Le lien ne donne accès qu'à l'objet partagé : ni au jeu de données, ni au reste du projet. Le jeton est aléatoire
(256 bits) ; il sert d'adresse et peut être révoqué à tout moment.
"""
import secrets
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_owned
from ..models import Analysis, Dataset, Organization, Project, Report, ShareLink
from ..reports.render import RENDERERS
from ..storage import get_storage
from datainsight_engine.i18n import T, TF

router = APIRouter(tags=["shares"])

TARGETS = {"analysis": Analysis, "report": Report}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(d: datetime | None) -> datetime | None:
    return d if d is None or d.tzinfo else d.replace(tzinfo=timezone.utc)


def _url(token: str) -> str:
    return f"{get_settings().domain.rstrip('/')}/s/{token}"


def _out(s: ShareLink) -> dict:
    exp = _aware(s.expires_at)
    return {"id": s.id, "target_type": s.target_type, "target_id": s.target_id, "url": _url(s.token),
            "expires_at": exp.isoformat() if exp else None, "active": not s.revoked and (exp is None or exp > _now()),
            "revoked": s.revoked, "views": s.views,
            "last_viewed_at": _aware(s.last_viewed_at).isoformat() if s.last_viewed_at else None,
            "created_at": _aware(s.created_at).isoformat()}


class ShareIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target_type: Literal["analysis", "report"]
    target_id: str = Field(min_length=1, max_length=36)
    expires_in_days: int | None = Field(30, ge=1, le=365)  # None = sans échéance


@router.post("/shares", status_code=201)
def create_share(body: ShareIn, user: CurrentUser, db: DB):
    get_owned(db, TARGETS[body.target_type], body.target_id, user.organization_id)
    s = ShareLink(organization_id=user.organization_id, target_type=body.target_type, target_id=body.target_id,
                  token=secrets.token_urlsafe(32), created_by=user.id,
                  expires_at=_now() + timedelta(days=body.expires_in_days) if body.expires_in_days else None)
    db.add(s)
    db.flush()
    audit(db, "share.created", user, share_id=s.id, target_type=body.target_type, target_id=body.target_id)
    db.commit()
    return _out(s)


@router.get("/shares")
def list_shares(user: CurrentUser, db: DB, target_type: str, target_id: str):
    q = select(ShareLink).where(ShareLink.organization_id == user.organization_id, ShareLink.target_type == target_type,
                                ShareLink.target_id == target_id).order_by(ShareLink.created_at.desc())
    return [_out(s) for s in db.scalars(q)]


@router.delete("/shares/{share_id}", status_code=204)
def revoke_share(share_id: str, user: CurrentUser, db: DB):
    s = get_owned(db, ShareLink, share_id, user.organization_id)
    s.revoked = True
    audit(db, "share.revoked", user, share_id=s.id)
    db.commit()


def revoke_for(db, target_type: str, target_id: str) -> None:
    """Appelé à la suppression d'une analyse ou d'un rapport : ses liens ne mènent plus à rien."""
    for s in db.scalars(select(ShareLink).where(ShareLink.target_type == target_type, ShareLink.target_id == target_id)):
        s.revoked = True


# --- Accès public (sans compte) ---------------------------------------------------------------------------------------

GONE = "Ce lien de partage n'existe pas, a expiré ou a été désactivé par son auteur."


def _resolve(db, token: str):
    s = db.scalar(select(ShareLink).where(ShareLink.token == token)) if 20 <= len(token) <= 64 else None
    if not s or s.revoked or (s.expires_at and _aware(s.expires_at) <= _now()):
        raise HTTPException(404, T(GONE))
    target = db.get(TARGETS[s.target_type], s.target_id)
    if not target or target.organization_id != s.organization_id:
        raise HTTPException(404, T(GONE))
    return s, target


@router.get("/public/shares/{token}")
def public_share(token: str, db: DB):
    s, t = _resolve(db, token)
    org = db.get(Organization, s.organization_id)
    project = db.get(Project, t.project_id)
    s.views += 1
    s.last_viewed_at = _now()
    db.commit()
    base = {"target_type": s.target_type, "organization": org.name if org else "", "project": project.name if project else "",
            "expires_at": _aware(s.expires_at).isoformat() if s.expires_at else None}
    if s.target_type == "analysis":
        ds = db.get(Dataset, t.dataset_id)
        return {**base, "analysis": {"kind": t.kind, "params": t.params, "result": t.result,
                                     "created_at": _aware(t.created_at).isoformat(), "dataset": ds.name if ds else "",
                                     "engine_version": t.engine_version}}
    return {**base, "report": {"title": t.title, "format": t.format, "size_bytes": t.size_bytes,
                               "created_at": _aware(t.created_at).isoformat()}}


@router.get("/public/shares/{token}/file")
def public_share_file(token: str, db: DB, download: bool = False):
    s, r = _resolve(db, token)
    if s.target_type != "report":
        raise HTTPException(404, T(GONE))
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "r"
        try:
            get_storage().fetch(r.storage_key, p)
        except FileNotFoundError:
            raise HTTPException(404, T(GONE))
        data = p.read_bytes()
    safe = "".join(ch if ch.isalnum() or ch in " -_" else "_" for ch in r.title).strip() or "rapport"
    inline = r.format == "pdf" and not download
    headers = {"Content-Disposition": f"{'inline' if inline else 'attachment'}; filename=\"rapport.{r.format}\"; "
                                      f"filename*=UTF-8''{quote(safe)}.{r.format}",
               "X-Robots-Tag": "noindex"}
    if inline:
        headers["X-Frame-Options"] = "SAMEORIGIN"  # aperçu du PDF dans la page de partage
    return Response(data, media_type=RENDERERS[r.format][1], headers=headers)
