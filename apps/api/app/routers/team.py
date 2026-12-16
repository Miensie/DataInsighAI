"""Équipe : membres de l'organisation et invitations par lien.

Fonctionnement : le propriétaire crée une invitation pour une adresse e-mail ; l'API renvoie un lien à usage unique
(valable 7 jours) que le propriétaire transmet lui-même (aucun e-mail n'est envoyé par le serveur). La personne
invitée ouvre le lien, choisit son mot de passe et rejoint l'espace avec le rôle « member ».
Limite : utilisateurs + invitations en attente ≤ max_members de l'offre (Business : 5).
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import delete, func, select

from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_org
from ..models import Invitation, Organization, PasswordResetToken, RefreshToken, User
from ..plans import limits_for
from ..schemas import UserOut
from ..security import hash_password, hash_token, new_opaque_token
from datainsight_engine.i18n import T, TF, lang

router = APIRouter(prefix="/team", tags=["team"])
INVITE_DAYS = 7


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _owner(user: User) -> None:
    if user.role != "owner":
        raise HTTPException(403, T("Seul le propriétaire de l'espace peut gérer l'équipe."))


def _pending(db, org_id: str) -> list[Invitation]:
    rows = db.scalars(select(Invitation).where(Invitation.organization_id == org_id, Invitation.accepted_at.is_(None))
                      .order_by(Invitation.created_at.desc())).all()
    return [i for i in rows if _aware(i.expires_at) > _now()]


def _seats_used(db, org_id: str) -> int:
    n_users = db.scalar(select(func.count()).select_from(User).where(User.organization_id == org_id)) or 0
    return n_users + len(_pending(db, org_id))


def _invite_link(raw: str) -> str:
    base = get_settings().domain.rstrip("/")
    return f"{base}/invitation?token={raw}"


@router.get("")
def get_team(user: CurrentUser, db: DB):
    org = get_org(db, user)
    users = db.scalars(select(User).where(User.organization_id == org.id).order_by(User.created_at)).all()
    lim = limits_for(org.plan)
    pending = _pending(db, org.id) if user.role == "owner" else []
    return {
        "plan": org.plan, "max_members": lim.max_members, "seats_used": len(users) + len(pending),
        "can_invite": user.role == "owner" and lim.max_members > 1,
        "members": [{"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role,
                     "is_you": u.id == user.id, "joined_at": u.created_at.isoformat() if u.created_at else None}
                    for u in users],
        "invitations": [{"id": i.id, "email": i.email, "expires_at": _aware(i.expires_at).isoformat()} for i in pending],
    }


class InviteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr


@router.post("/invitations", status_code=201)
def invite(body: InviteIn, user: CurrentUser, db: DB):
    _owner(user)
    org = get_org(db, user)
    lim = limits_for(org.plan)
    if lim.max_members <= 1:
        raise HTTPException(403, {"code": "feature_not_in_plan",
                                  "message": TF("L'invitation de collaborateurs n'est pas incluse dans l'offre {0}.", org.plan)})
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, T("Un compte existe déjà avec cet e-mail : il ne peut pas rejoindre un second espace."))
    # Une seule invitation active par adresse : on remplace l'ancienne
    db.execute(delete(Invitation).where(Invitation.organization_id == org.id, Invitation.email == email,
                                        Invitation.accepted_at.is_(None)))
    db.flush()
    if _seats_used(db, org.id) >= lim.max_members:
        raise HTTPException(403, {"code": "quota_exceeded",
                                  "message": TF("Limite de {0} membres atteinte (invitations en attente comprises).", lim.max_members)})
    raw, hashed = new_opaque_token()
    inv = Invitation(organization_id=org.id, email=email, role="member", token_hash=hashed, created_by=user.id,
                     expires_at=_now() + timedelta(days=INVITE_DAYS))
    db.add(inv)
    db.flush()
    audit(db, "team.invited", user, invitation_id=inv.id)
    db.commit()
    return {"id": inv.id, "email": email, "expires_at": inv.expires_at.isoformat(), "link": _invite_link(raw)}


@router.delete("/invitations/{invitation_id}", status_code=204)
def revoke_invitation(invitation_id: str, user: CurrentUser, db: DB):
    _owner(user)
    inv = db.get(Invitation, invitation_id)
    if not inv or inv.organization_id != user.organization_id:
        raise HTTPException(404, T("Invitation introuvable"))
    db.delete(inv)
    audit(db, "team.invitation_revoked", user, invitation_id=invitation_id)
    db.commit()


@router.delete("/members/{member_id}", status_code=204)
def remove_member(member_id: str, user: CurrentUser, db: DB):
    _owner(user)
    m = db.get(User, member_id)
    if not m or m.organization_id != user.organization_id:
        raise HTTPException(404, T("Membre introuvable"))
    if m.id == user.id or m.role == "owner":
        raise HTTPException(422, T("Le propriétaire ne peut pas être retiré de l'espace."))
    remove_user(db, m)
    audit(db, "team.member_removed", user, member_id=member_id)
    db.commit()


def remove_user(db, m: User) -> None:
    """Supprime un compte membre (pas l'organisation ni ses données, qui appartiennent à l'espace)."""
    db.execute(delete(RefreshToken).where(RefreshToken.user_id == m.id))
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id == m.id))
    db.delete(m)


# ---------- côté personne invitée (sans session) ----------

def _find_invitation(db, token: str) -> Invitation:
    inv = db.scalar(select(Invitation).where(Invitation.token_hash == hash_token(token)))
    if not inv or inv.accepted_at is not None or _aware(inv.expires_at) <= _now():
        raise HTTPException(404, T("Invitation invalide, déjà utilisée ou expirée. Demandez un nouveau lien."))
    return inv


@router.get("/invitations/lookup")
def lookup_invitation(token: str, db: DB):
    inv = _find_invitation(db, token)
    org = db.get(Organization, inv.organization_id)
    return {"email": inv.email, "organization_name": org.name if org else ""}


class AcceptIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=10, max_length=200)
    password: str = Field(min_length=10, max_length=128)
    full_name: str = Field("", max_length=200)


@router.post("/invitations/accept", response_model=UserOut, status_code=201)
def accept_invitation(body: AcceptIn, resp: Response, db: DB):
    from .auth import _set_cookies
    inv = _find_invitation(db, body.token)
    if db.scalar(select(User).where(User.email == inv.email)):
        raise HTTPException(409, T("Un compte existe déjà avec cet e-mail."))
    org = db.get(Organization, inv.organization_id)
    # La limite est revérifiée : l'offre a pu changer depuis l'envoi de l'invitation
    n_users = db.scalar(select(func.count()).select_from(User).where(User.organization_id == org.id)) or 0
    if n_users >= limits_for(org.plan).max_members:
        raise HTTPException(403, T("Cet espace a atteint sa limite de membres. Contactez la personne qui vous a invité."))
    u = User(email=inv.email, password_hash=hash_password(body.password), full_name=body.full_name.strip(),
             role="member", organization_id=org.id, email_verified_at=_now(), locale=lang())
    db.add(u)
    inv.accepted_at = _now()
    db.flush()
    audit(db, "team.joined", u)
    _set_cookies(resp, db, u)
    db.commit()
    return u
