import logging
from html import escape as html_escape
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Cookie, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select

from ..config import get_settings
from ..deps import DB, CurrentUser, audit
from ..models import Dataset, EmailVerificationToken, Organization, PasswordResetToken, RefreshToken, User
from .. import throttle
from ..schemas import ForgotIn, LoginIn, RegisterIn, ResetIn, UserOut
from ..security import (create_access_token, hash_password, hash_token, new_opaque_token, totp_match, totp_new_secret,
                        verify_password)
from ..storage import get_storage
from datainsight_engine.i18n import T, TF, lang, using_lang

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("datainsight.auth")
_DUMMY_HASH = hash_password("dummy-password-for-timing")


def send_reset_email(email: str, token: str) -> None:
    """Envoie le lien de réinitialisation (Resend). Sans envoi configuré : le lien va dans les journaux, hors production."""
    from .. import mailer
    link = f"{get_settings().domain.rstrip('/')}/reset-password?token={token}"
    if not mailer.configured():
        if get_settings().env != "production":
            log.warning("[DEV] Lien de réinitialisation pour %s : %s", email, link)
        else:
            log.error("Réinitialisation demandée mais aucun envoi d'e-mail n'est configuré (RESEND_API_KEY, MAIL_FROM).")
        return
    text = (TF("Bonjour,\n\nVous avez demandé à réinitialiser votre mot de passe DataEasy. Ce lien est valable une heure :\n\n{0}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.\n\nL'équipe DataEasy", link))
    try:
        mailer.send(email, T("Réinitialisation de votre mot de passe DataEasy"), text)
    except mailer.MailError as e:  # la réponse à l'utilisateur reste identique (pas d'indice sur l'existence du compte)
        log.warning("E-mail de réinitialisation non envoyé : %s", e)


def verification_required() -> bool:
    """La confirmation de l'adresse n'est exigée que si les e-mails partent réellement (sinon personne ne pourrait la faire)."""
    from .. import mailer
    return get_settings().require_email_verification and mailer.configured()


def send_verification_email(db, user: User) -> bool:
    with using_lang(user.locale or lang()):
        return _send_verification_email(db, user)


def _send_verification_email(db, user: User) -> bool:
    """Crée un lien de confirmation (48 h) et l'envoie. Les anciens liens non utilisés restent valables jusqu'à expiration."""
    from .. import mailer
    raw, hashed = new_opaque_token()
    db.add(EmailVerificationToken(user_id=user.id, token_hash=hashed,
                                  expires_at=datetime.now(timezone.utc) + timedelta(hours=48)))
    db.flush()
    link = f"{get_settings().domain.rstrip('/')}/verify-email?token={raw}"
    name = (user.full_name or "").strip()
    text = (TF("Bonjour{0},\n\nBienvenue sur DataEasy. Pour activer votre espace, confirmez votre adresse e-mail en ouvrant ce lien (valable 48 heures) :\n\n{1}\n\nSi vous n'avez pas créé de compte DataEasy, ignorez cet e-mail.\n\nL'équipe DataEasy", ' ' + name if name else '', link))
    html = (TF("<p>Bonjour{0},</p><p>Bienvenue sur DataEasy. Pour activer votre espace, confirmez votre adresse e-mail (lien valable 48 heures) :</p><p><a href=\"{1}\" style=\"display:inline-block;background:#2f6bff;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600\">Confirmer mon adresse</a></p><p style=\"color:#6b778d;font-size:13px\">Ou copiez ce lien : {2}</p><p style=\"color:#6b778d;font-size:13px\">Si vous n'avez pas créé de compte DataEasy, ignorez cet e-mail.</p>", ' ' + html_escape(name) if name else '', link, link))
    if not mailer.configured():
        if get_settings().env != "production":
            log.warning("[DEV] Lien de confirmation pour %s : %s", user.email, link)
        return False
    try:
        return mailer.send(user.email, T("Confirmez votre adresse e-mail DataEasy"), text, html)
    except mailer.MailError as e:
        log.warning("E-mail de confirmation non envoyé : %s", e)
        return False


REFRESH_GRACE = timedelta(seconds=30)


def _aware(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _revoke_sessions(db, user: User) -> None:
    """Toutes les sessions ouvertes s'arrêtent, y compris les jetons d'accès encore valables (15 min)."""
    user.sessions_valid_after = datetime.now(timezone.utc).replace(microsecond=0)
    for t in db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id)):
        t.revoked = True


RECOVERY_CODES = 8


def _recovery_codes(user: User) -> list[str]:
    """Nouveaux codes de secours (affichés une seule fois) ; seules leurs empreintes sont gardées."""
    import secrets
    codes = [f"{secrets.token_hex(2)}-{secrets.token_hex(2)}-{secrets.token_hex(2)}" for _ in range(RECOVERY_CODES)]
    user.totp_recovery = [hash_token(c) for c in codes]
    return codes


def _use_totp(user: User, code: str | None) -> bool:
    """Code valide et pas déjà utilisé (un code intercepté ne sert qu'une fois), ou code de secours encore inutilisé."""
    raw = (code or "").strip().lower()
    if "-" in raw:  # code de secours : consommé
        h = hash_token(raw)
        if h in (user.totp_recovery or []):
            user.totp_recovery = [x for x in user.totp_recovery if x != h]
            return True
        return False
    step = totp_match(user.totp_secret, code or "") if user.totp_secret else None
    if step is None or (user.totp_last_step is not None and step <= user.totp_last_step):
        return False
    user.totp_last_step = step
    return True


def _set_cookies(resp: Response, db, user: User) -> None:
    s = get_settings()
    resp.set_cookie("access_token", create_access_token(user.id), httponly=True, secure=s.cookie_secure,
                    samesite="lax", max_age=s.access_token_minutes * 60, path="/")
    raw, hashed = new_opaque_token()
    db.add(RefreshToken(user_id=user.id, token_hash=hashed,
                        expires_at=datetime.now(timezone.utc) + timedelta(days=s.refresh_token_days)))
    resp.set_cookie("refresh_token", raw, httponly=True, secure=s.cookie_secure, samesite="strict",
                    max_age=s.refresh_token_days * 86400, path=s.refresh_cookie_path)


@router.post("/register", response_model=UserOut, status_code=201)
def register(body: RegisterIn, resp: Response, db: DB):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, T("Un compte existe déjà avec cet e-mail"))
    org = Organization(name=body.organization_name or TF("Espace de {0}", body.full_name or email), plan="FREE")
    user = User(email=email, password_hash=hash_password(body.password), full_name=body.full_name,
                role="owner", organization=org, locale=lang())
    if not verification_required():
        user.email_verified_at = datetime.now(timezone.utc)
    db.add_all([org, user])
    db.flush()
    audit(db, "user.registered", user)
    if not user.email_verified_at:
        send_verification_email(db, user)
    _set_cookies(resp, db, user)
    db.commit()
    return user


@router.post("/login", response_model=UserOut)
def login(body: LoginIn, resp: Response, db: DB):
    s = get_settings()
    k = throttle.key("login", body.email)
    # Après trop d'échecs sur une adresse, elle est bloquée quelques minutes, même avec le bon mot de passe.
    throttle.ensure_not_locked(db, k, T("Trop de tentatives de connexion. Réessayez dans {minutes} min, ou réinitialisez votre mot de passe."))
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    ok = verify_password(user.password_hash if user else _DUMMY_HASH, body.password)  # temps constant
    if user and ok and user.totp_enabled and not body.code:
        # mot de passe correct : on demande le code, sans compter d'échec
        raise HTTPException(401, {"code": "totp_required", "message": T("Saisissez le code de votre application d'authentification.")})
    if user and ok and user.totp_enabled and not _use_totp(user, body.code):
        ok = False
    elif user and ok and body.code and "-" in body.code:
        audit(db, "auth.2fa_recovery_used", user, left=len(user.totp_recovery or []))
    if not user or not ok:
        audit(db, "auth.login_failed", None, email=body.email.lower())
        locked = throttle.hit(db, k, s.login_max_failures, timedelta(minutes=s.login_lock_minutes),
                              timedelta(minutes=s.login_lock_minutes))
        if locked:
            audit(db, "auth.login_locked", None, email=body.email.lower())
        db.commit()
        raise HTTPException(401, T("Identifiants invalides"))
    throttle.clear(db, k)
    audit(db, "auth.login", user)
    _set_cookies(resp, db, user)
    db.commit()
    return user


@router.post("/refresh", response_model=UserOut)
def refresh(resp: Response, db: DB, refresh_token: str | None = Cookie(default=None)):
    if not refresh_token:
        raise HTTPException(401, T("Session expirée"))
    rt = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(refresh_token)))
    if not rt:
        raise HTTPException(401, T("Session expirée"))
    if rt.revoked and rt.revoked_at and _aware(rt.revoked_at) > datetime.now(timezone.utc) - REFRESH_GRACE:
        pass  # tourné il y a quelques secondes par un autre onglet du même navigateur : pas un vol
    elif rt.revoked:
        if rt.revoked_at:  # jeton déjà tourné, réutilisé plus tard : on suspecte un vol -> tout révoquer
            for t in db.scalars(select(RefreshToken).where(RefreshToken.user_id == rt.user_id)):
                t.revoked = True
            db.commit()
        raise HTTPException(401, T("Session expirée"))  # sinon : session fermée (déconnexion, mot de passe changé)
    exp = rt.expires_at if rt.expires_at.tzinfo else rt.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(401, T("Session expirée"))
    if not rt.revoked:
        rt.revoked, rt.revoked_at = True, datetime.now(timezone.utc)
    user = db.get(User, rt.user_id)
    _set_cookies(resp, db, user)
    db.commit()
    return user


@router.post("/logout", status_code=204)
def logout(resp: Response, db: DB, refresh_token: str | None = Cookie(default=None)):
    if refresh_token:
        rt = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(refresh_token)))
        if rt:
            rt.revoked = True
            db.commit()
    resp.delete_cookie("access_token", path="/")
    resp.delete_cookie("refresh_token", path=get_settings().refresh_cookie_path)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    from .admin import is_admin
    out = UserOut.model_validate(user)
    out.is_admin = is_admin(user)
    out.recovery_codes_left = len(user.totp_recovery or []) if user.totp_enabled else None
    return out


class ProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str | None = Field(None, max_length=200)
    locale: Literal["fr", "en"] | None = None


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileIn, user: CurrentUser, db: DB):
    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    if body.locale is not None:
        user.locale = body.locale
    db.commit()
    return me(user)


class PasswordChangeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


@router.post("/change-password", status_code=204)
def change_password(body: PasswordChangeIn, user: CurrentUser, db: DB, resp: Response):
    if not verify_password(user.password_hash, body.current_password):
        raise HTTPException(403, T("Mot de passe actuel incorrect"))
    user.password_hash = hash_password(body.new_password)
    _revoke_sessions(db, user)  # déconnecte les autres appareils
    audit(db, "auth.password_changed", user)
    _set_cookies(resp, db, user)  # la session courante reste ouverte
    db.commit()


@router.post("/forgot-password")
def forgot_password(body: ForgotIn, db: DB):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    # Au plus 3 e-mails par heure pour une même adresse (la réponse reste identique : aucun indice donné)
    k = throttle.key("forgot", body.email)
    if user and throttle.locked_for(db, k):
        user = None
    elif user and throttle.hit(db, k, 4, timedelta(hours=1), timedelta(hours=1)):
        db.commit()
        user = None
    if user:
        raw, hashed = new_opaque_token()
        db.add(PasswordResetToken(user_id=user.id, token_hash=hashed,
                                  expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        audit(db, "auth.reset_requested", user)
        db.commit()
        with using_lang(user.locale):
            send_reset_email(user.email, raw)
    return {"message": T("Si un compte existe, un e-mail de réinitialisation a été envoyé.")}  # réponse identique


@router.post("/reset-password")
def reset_password(body: ResetIn, db: DB):
    t = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token(body.token)))
    if t:
        exp = t.expires_at if t.expires_at.tzinfo else t.expires_at.replace(tzinfo=timezone.utc)
    if not t or t.used or exp < datetime.now(timezone.utc):
        raise HTTPException(400, T("Lien invalide ou expiré"))
    user = db.get(User, t.user_id)
    user.password_hash = hash_password(body.new_password)
    t.used = True
    user.email_verified_at = user.email_verified_at or datetime.now(timezone.utc)  # le lien prouve l'accès à la boîte
    throttle.clear(db, throttle.key("login", user.email))
    _revoke_sessions(db, user)
    audit(db, "auth.password_reset", user)
    db.commit()
    return {"message": T("Mot de passe mis à jour")}


class VerifyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=10, max_length=200)


@router.post("/verify-email", response_model=UserOut)
def verify_email(body: VerifyIn, db: DB):
    """Confirme l'adresse. Sans session : le lien peut être ouvert sur un autre appareil."""
    t = db.scalar(select(EmailVerificationToken).where(EmailVerificationToken.token_hash == hash_token(body.token)))
    exp = None if not t else (t.expires_at if t.expires_at.tzinfo else t.expires_at.replace(tzinfo=timezone.utc))
    if not t or exp < datetime.now(timezone.utc):
        raise HTTPException(400, T("Lien invalide ou expiré. Connectez-vous pour recevoir un nouveau lien."))
    user = db.get(User, t.user_id)
    first = not user.email_verified_at
    if first:
        user.email_verified_at = datetime.now(timezone.utc)
        audit(db, "auth.email_verified", user)
    t.used = True
    db.commit()
    if first:
        send_welcome_email(user)
    return user


def send_welcome_email(user: User) -> None:
    """E-mail d'accueil, envoyé une fois l'adresse confirmée (jamais à une adresse non vérifiée)."""
    from email.utils import parseaddr
    from .. import mailer
    from ..reminders import email_body
    s = get_settings()
    contact = parseaddr(s.mail_from)[1] or "contact@inovgen.app"
    with using_lang(user.locale):
        name = (user.full_name or "").strip()
        lines = [T("Votre adresse est confirmée : votre espace DataEasy est prêt. Pour bien démarrer :"),
                 T("1. Créez un projet et importez un fichier (CSV, Excel, JSON ou Parquet)."),
                 T("2. Cliquez sur « Analyser mon fichier » : DataEasy repère les points importants et vous les explique en clair."),
                 T("3. Lancez les analyses dont vous avez besoin, puis générez un rapport à partager."),
                 TF("L'offre gratuite permet de tout essayer sans carte bancaire. Une question ? Écrivez-nous à {0}.", contact)]
        text, html = email_body(TF("Bonjour {0},", name) if name else T("Bonjour,"), lines,
                                f"{s.domain.rstrip('/')}/dashboard", T("Ouvrir DataEasy"))
        try:
            mailer.send(user.email, T("Bienvenue sur DataEasy"), text, html, idempotency_key=f"accueil-{user.id}")
        except mailer.MailError as e:  # l'accueil n'est pas indispensable : la confirmation reste valide
            log.warning("E-mail d'accueil non envoyé : %s", e)


@router.post("/resend-verification")
def resend_verification(user: CurrentUser, db: DB):
    if user.email_verified_at:
        return {"message": T("Votre adresse est déjà confirmée.")}
    k = throttle.key("verify", user.email)
    throttle.ensure_not_locked(db, k, T("Plusieurs e-mails ont déjà été envoyés. Réessayez dans {minutes} min et pensez à regarder dans les courriers indésirables."))
    throttle.hit(db, k, 3, timedelta(hours=1), timedelta(hours=1))
    sent = send_verification_email(db, user)
    db.commit()
    if not sent:
        raise HTTPException(503, T("L'e-mail n'a pas pu être envoyé pour le moment. Réessayez dans quelques minutes."))
    return {"message": TF("Un nouveau lien a été envoyé à {0}.", user.email)}


class TotpCodeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str = Field(min_length=6, max_length=20)


class TotpOffIn(TotpCodeIn):
    password: str = Field(max_length=128)


@router.post("/2fa/setup")
def totp_setup(user: CurrentUser, db: DB):
    """Nouveau secret, actif seulement après saisie d'un premier code valide (POST /auth/2fa/enable)."""
    import segno
    from urllib.parse import quote
    if user.totp_enabled:
        raise HTTPException(409, T("La double authentification est déjà activée."))
    user.totp_secret, user.totp_last_step = totp_new_secret(), None
    db.commit()
    uri = f"otpauth://totp/DataEasy:{quote(user.email)}?secret={user.totp_secret}&issuer=DataEasy"
    return {"secret": user.totp_secret, "uri": uri, "qr": segno.make(uri, error="m").svg_data_uri(scale=4, border=2)}


@router.post("/2fa/enable")
def totp_enable(body: TotpCodeIn, user: CurrentUser, db: DB, resp: Response):
    if user.totp_enabled or not user.totp_secret:
        raise HTTPException(409, T("Commencez par afficher le code QR."))
    if "-" in body.code or not _use_totp(user, body.code):
        raise HTTPException(422, T("Code incorrect. Vérifiez l'heure de votre téléphone et réessayez."))
    user.totp_enabled_at = datetime.now(timezone.utc)
    _revoke_sessions(db, user)  # les autres appareils devront se reconnecter avec le code
    audit(db, "auth.2fa_enabled", user)
    codes = _recovery_codes(user)
    _set_cookies(resp, db, user)
    db.commit()
    return {**me(user).model_dump(), "recovery_codes": codes}


@router.post("/2fa/recovery-codes")
def totp_new_recovery_codes(body: TotpCodeIn, user: CurrentUser, db: DB):
    """Remplace les codes de secours (les anciens ne marchent plus). Exige un code de l'application."""
    if not user.totp_enabled or "-" in body.code or not _use_totp(user, body.code):
        raise HTTPException(403, T("Code incorrect. Vérifiez l'heure de votre téléphone et réessayez."))
    codes = _recovery_codes(user)
    audit(db, "auth.2fa_recovery_renewed", user)
    db.commit()
    return {"recovery_codes": codes}


@router.post("/2fa/disable", response_model=UserOut)
def totp_disable(body: TotpOffIn, user: CurrentUser, db: DB, resp: Response):
    if not user.totp_enabled:
        return me(user)
    if not verify_password(user.password_hash, body.password) or not _use_totp(user, body.code):
        raise HTTPException(403, T("Mot de passe ou code incorrect."))
    user.totp_secret = user.totp_enabled_at = user.totp_last_step = user.totp_recovery = None
    _revoke_sessions(db, user)
    audit(db, "auth.2fa_disabled", user)
    _set_cookies(resp, db, user)
    db.commit()
    return me(user)


@router.post("/delete-account", status_code=204)
def delete_account(body: LoginIn, user: CurrentUser, db: DB, resp: Response):
    """Suppression effective de l'organisation : fichiers, jeux de données, analyses, utilisateurs."""
    if body.email.lower() != user.email or not verify_password(user.password_hash, body.password):
        raise HTTPException(403, T("Confirmation invalide"))
    if user.role != "owner":
        # Un membre invité supprime uniquement son compte : les données appartiennent à l'espace
        from .team import remove_user
        audit(db, "team.member_left", user)
        remove_user(db, user)
        db.commit()
        resp.delete_cookie("access_token", path="/")
        resp.delete_cookie("refresh_token", path=get_settings().refresh_cookie_path)
        return
    org = db.get(Organization, user.organization_id)
    storage = get_storage()
    from ..models import Invitation, TrainedModel
    from .ml_models import delete_model_file
    for m in db.scalars(select(TrainedModel).where(TrainedModel.organization_id == org.id)):
        delete_model_file(m)
    db.execute(delete(TrainedModel).where(TrainedModel.organization_id == org.id))
    db.execute(delete(Invitation).where(Invitation.organization_id == org.id))
    for ds in db.scalars(select(Dataset).where(Dataset.organization_id == org.id)):
        storage.delete(ds.storage_key)
    from ..models import AIConversation, AIMessage, Report
    for rep in db.scalars(select(Report).where(Report.organization_id == org.id)):
        storage.delete(rep.storage_key)
    if org.logo_key:
        storage.delete(org.logo_key)
    db.execute(delete(Report).where(Report.organization_id == org.id))
    db.execute(delete(AIMessage).where(AIMessage.organization_id == org.id))
    db.execute(delete(AIConversation).where(AIConversation.organization_id == org.id))
    uids = [u.id for u in org.users]
    db.execute(delete(RefreshToken).where(RefreshToken.user_id.in_(uids)))
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id.in_(uids)))
    from ..models import AuditLog, ShareLink
    db.execute(delete(AuditLog).where(AuditLog.organization_id == org.id))
    db.execute(delete(ShareLink).where(ShareLink.organization_id == org.id))
    db.delete(org)
    audit(db, "account.deleted", None)  # trace anonyme, sans identifiant
    db.commit()
    resp.delete_cookie("access_token", path="/")
    resp.delete_cookie("refresh_token", path=get_settings().refresh_cookie_path)
