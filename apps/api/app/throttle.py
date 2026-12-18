"""Limitation des essais répétés (connexion, demandes d'e-mails), stockée en base pour survivre aux redémarrages.

La clé est l'empreinte SHA-256 de « type:valeur » (ex. « login:client@exemple.com ») : aucune adresse en clair.
"""
from __future__ import annotations

import hashlib
import math
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .models import AuthThrottle


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(d: datetime | None) -> datetime | None:
    return d if d is None or d.tzinfo else d.replace(tzinfo=timezone.utc)


def key(kind: str, value: str) -> str:
    return hashlib.sha256(f"{kind}:{value.strip().lower()}".encode()).hexdigest()


def locked_for(db, k: str) -> int:
    """Secondes de blocage restantes (0 = pas bloqué)."""
    t = db.get(AuthThrottle, k)
    if not t or not t.locked_until:
        return 0
    left = (_aware(t.locked_until) - _now()).total_seconds()
    return max(0, math.ceil(left))


def ensure_not_locked(db, k: str, message: str) -> None:
    left = locked_for(db, k)
    if left:
        minutes = max(1, math.ceil(left / 60))
        raise HTTPException(429, {"code": "too_many_attempts", "message": message.format(minutes=minutes)},
                            headers={"Retry-After": str(left)})


def hit(db, k: str, limit: int, window: timedelta, lock: timedelta) -> bool:
    """Compte un événement ; au-delà de `limit` dans la fenêtre, bloque pendant `lock`. Renvoie True si bloqué."""
    now = _now()
    # Ligne verrouillée jusqu'au commit (PostgreSQL) : des requêtes simultanées comptent chacune leur échec
    q = select(AuthThrottle).where(AuthThrottle.key == k).with_for_update().execution_options(populate_existing=True)
    t = db.scalar(q)
    if t is None:
        try:
            with db.begin_nested():  # deux premières tentatives simultanées : une seule ligne créée
                db.add(AuthThrottle(key=k, failures=0, window_start=now))
        except IntegrityError:
            pass
        t = db.scalar(q)
    if _aware(t.window_start) + window < now:
        t.failures, t.window_start = 0, now
    t.failures += 1
    if t.failures >= limit:
        t.locked_until, t.failures, t.window_start = now + lock, 0, now
        return True
    return False


def clear(db, k: str) -> None:
    t = db.get(AuthThrottle, k)
    if t:
        db.delete(t)
