from typing import Annotated, TypeVar

from fastapi import Cookie, Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import AuditLog, Organization, User
from .security import decode_access_token
from datainsight_engine.i18n import T, TF

M = TypeVar("M")
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "DataInsight"
UNVERIFIED_ALLOWED = ("/auth/",)


def current_user(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    access_token: Annotated[str | None, Cookie()] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    token, via_cookie = None, False
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:]
    elif access_token:
        token, via_cookie = access_token, True
    if not token:
        raise HTTPException(401, T("Non authentifié"))
    claims = decode_access_token(token)
    user = db.get(User, claims[0]) if claims else None
    if user and user.sessions_valid_after and claims[1] < _ts(user.sessions_valid_after):
        user = None  # session ouverte avant un changement de mot de passe ou de double authentification
    if not user:
        raise HTTPException(401, T("Session invalide ou expirée"))
    # Défense CSRF : une authentification par cookie exige un en-tête personnalisé sur les méthodes
    # modifiantes (un formulaire inter-sites ne peut pas l'envoyer).
    if via_cookie and request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != CSRF_VALUE:
        raise HTTPException(403, T("En-tête anti-CSRF manquant"))
    # Adresse non confirmée : consultation possible, mais aucune création ni modification (sauf le compte lui-même).
    if (user.email_verified_at is None and request.method not in SAFE_METHODS
            and not request.url.path.startswith(UNVERIFIED_ALLOWED)):
        raise HTTPException(403, {"code": "email_not_verified",
                                  "message": T("Confirmez d'abord votre adresse e-mail : ouvrez le lien que nous vous avons envoyé.")})
    return user


def _ts(d) -> int:
    from datetime import timezone
    return int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp())


CurrentUser = Annotated[User, Depends(current_user)]
DB = Annotated[Session, Depends(get_db)]


def get_org(db: Session, user: User) -> Organization:
    """Organisation de l'utilisateur. Un pass expiré ramène l'espace en FREE dès la première requête qui suit."""
    from datetime import datetime, timezone
    org = db.get(Organization, user.organization_id)
    end = org.plan_expires_at
    if org.plan != "FREE" and end is not None:
        end = end if end.tzinfo else end.replace(tzinfo=timezone.utc)
        if end <= datetime.now(timezone.utc):
            org.plan, org.plan_expires_at = "FREE", None
            audit(db, "billing.plan_expired", user)
            db.commit()
    return org


def get_owned(db: Session, model: type[M], obj_id: str, org_id: str) -> M:
    """Charge un objet uniquement s'il appartient à l'organisation. 404 (et non 403) pour ne pas révéler l'existence."""
    obj = db.scalar(select(model).where(model.id == obj_id, model.organization_id == org_id))  # type: ignore[attr-defined]
    if obj is None:
        raise HTTPException(404, T("Ressource introuvable"))
    return obj


def audit(db: Session, event: str, user: User | None = None, org_id: str | None = None, **detail) -> None:
    db.add(AuditLog(event=event, user_id=user.id if user else None,
                    organization_id=org_id or (user.organization_id if user else None), detail=detail))
