"""Tâches en arrière-plan, en mémoire (une seule instance du serveur) : le navigateur interroge leur avancement.

Sert aux traitements trop longs pour une requête HTTP sur une petite machine (délai du proxy dépassé = 504).
Une tâche est liée à un espace ; elle est oubliée une heure après sa création. Un redémarrage du serveur les efface.
"""
from __future__ import annotations

import logging
import threading
import time
import uuid
from typing import Callable

from fastapi import HTTPException

from .db import SessionLocal
from datainsight_engine.i18n import T, TF

log = logging.getLogger("datainsight.jobs")
_JOBS: dict[str, dict] = {}
_LOCK = threading.Lock()
TTL = 3600


def _message(e: HTTPException) -> str:
    d = e.detail
    if isinstance(d, dict):
        return str(d.get("message") or d)
    if isinstance(d, list):
        return T("Paramètres invalides")
    return str(d)


def start(kind: str, org_id: str, fn: Callable[[object, Callable[[int, int], None]], dict]) -> str:
    """Lance fn(db, progress) dans un fil séparé. Refuse une 2e tâche du même type en cours dans l'espace (409)."""
    now = time.time()
    with _LOCK:
        for k in [k for k, j in _JOBS.items() if now - j["created"] > TTL]:
            del _JOBS[k]
        if any(j["org"] == org_id and j["kind"] == kind and j["status"] == "pending" for j in _JOBS.values()):
            raise HTTPException(409, T("Un traitement du même type est déjà en cours dans cet espace. Patientez quelques instants."))
        job_id = str(uuid.uuid4())
        _JOBS[job_id] = {"org": org_id, "kind": kind, "status": "pending", "created": now, "done": 0, "total": 0}

    def progress(done: int, total: int) -> None:
        with _LOCK:
            _JOBS[job_id].update(done=done, total=total)

    from datainsight_engine.i18n import lang, using_lang
    job_lang = lang()

    def run() -> None:
        with using_lang(job_lang):
            _run()

    def _run() -> None:
        db = SessionLocal()
        try:
            update = {"status": "done", "result": fn(db, progress)}
        except HTTPException as e:
            db.rollback()
            update = {"status": "error", "error": _message(e), "code": e.status_code}
        except Exception:
            db.rollback()
            log.exception("Erreur inattendue dans la tâche %s", kind)
            update = {"status": "error", "error": T("Erreur interne pendant le traitement"), "code": 500}
        finally:
            db.close()
        with _LOCK:
            _JOBS[job_id].update(update, finished=time.time())

    threading.Thread(target=run, daemon=True).start()
    return job_id


def get(job_id: str, org_id: str) -> dict:
    with _LOCK:
        j = _JOBS.get(job_id)
        if not j or j["org"] != org_id:
            raise HTTPException(404, T("Tâche introuvable (elle a peut-être expiré, ou le serveur a redémarré)."))
        out = {k: v for k, v in j.items() if k in ("status", "result", "error", "code", "done", "total")}
        out["elapsed_seconds"] = round((j.get("finished") or time.time()) - j["created"])
    return out
