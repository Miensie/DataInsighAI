"""Rappels de fin de pass, envoyés au propriétaire de l'espace : 7 jours avant, 1 jour avant, puis à l'échéance.

`run()` est appelé périodiquement (toutes les heures, par exemple) par POST /billing/reminders/run. Il est sans
risque de le relancer : chaque rappel n'est envoyé qu'une fois par échéance (colonnes reminder_for / reminder_stage).
"""
from __future__ import annotations

import html as H
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import mailer
from .config import get_settings
from .deps import audit
from .models import Organization, User
from datainsight_engine.i18n import T, TF, lang, using_lang

log = logging.getLogger("datainsight.reminders")

NAMES = {"STARTER": "Starter", "PROFESSIONAL": "Professional", "BUSINESS": "Business"}
_MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre",
           "novembre", "décembre"]


def _aware(d: datetime | None) -> datetime | None:
    return d if d is None or d.tzinfo else d.replace(tzinfo=timezone.utc)


_MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
              "November", "December"]


def _date_fr(d: datetime) -> str:
    """Date en toutes lettres, dans la langue du destinataire."""
    if lang() == "en":
        return f"{_MONTHS_EN[d.month - 1]} {d.day}, {d.year}"
    return f"{d.day} {_MONTHS[d.month - 1]} {d.year}"


def _message(stage: int, plan: str, end: datetime, name: str) -> tuple[str, str, str]:
    """(objet, texte, html) du rappel. stage : 1 = J-7, 2 = J-1, 3 = pass terminé."""
    p = NAMES.get(plan, plan)
    link = f"{get_settings().domain.rstrip('/')}/billing"
    hello = TF("Bonjour {0},", name) if name else T("Bonjour,")
    if stage == 3:
        subject = TF("Votre pass DataEasy {0} est terminé", p)
        lines = [TF("Votre pass {0} s'est terminé le {1} (heure UTC). Votre espace est repassé en offre gratuite.", p, _date_fr(end)),
                 T("Vos données sont conservées. Pour retrouver les fonctions de l'offre ") + p + T(", achetez un nouveau pass.")]
        action = T("Racheter un pass")
    else:
        when = T("dans 7 jours") if stage == 1 else T("dans moins de 24 heures")
        subject = TF("Votre pass DataEasy {0} se termine {1}", p, when)
        lines = [TF("Votre pass {0} se termine le {1} (heure UTC).", p, _date_fr(end)),
                 T("Sans nouveau pass, votre espace repassera alors en offre gratuite. Vos données sont conservées, mais seules les fonctions de l'offre gratuite resteront disponibles."),
                 T("Racheter le même pass ajoute sa durée à la date de fin actuelle : vous ne perdez aucun jour.")]
        action = T("Prolonger mon pass")
    text, html = email_body(hello, lines, link, action)
    return subject, text, html


def email_body(hello: str, lines: list[str], link: str, action: str) -> tuple[str, str]:
    """(texte, html) d'un e-mail DataEasy : salutation, paragraphes, bouton d'action. Tout le texte est échappé."""
    text = "\n\n".join([hello, *lines, TF("{0} : {1}", action, link), T("L'équipe DataEasy")])
    paras = "".join(f'<p style="margin:0 0 14px">{H.escape(t)}</p>' for t in lines)
    html = (TF("<div style=\"font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#18212f;max-width:560px\"><p style=\"margin:0 0 14px\">{0}</p>{1}<p style=\"margin:22px 0\"><a href=\"{2}\" style=\"background:#2f6bff;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:bold;display:inline-block\">{3}</a></p><p style=\"margin:0;color:#6b778d\">L'équipe DataEasy</p></div>", H.escape(hello), paras, H.escape(link), H.escape(action)))
    return text, html


def _owner(db: Session, org_id: str) -> User | None:
    return db.scalar(select(User).where(User.organization_id == org_id, User.role == "owner").order_by(User.created_at))


def run(db: Session, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    sent = failed = expired = 0
    orgs = db.scalars(select(Organization).where(Organization.plan != "FREE", Organization.plan_expires_at.is_not(None))).all()
    for org in orgs:
        end = _aware(org.plan_expires_at)
        if _aware(org.reminder_for) != end:  # nouvelle échéance (nouveau pass) : les rappels repartent de zéro
            org.reminder_for, org.reminder_stage = end, 0
        left = end - now
        stage = 3 if left <= timedelta(0) else 2 if left <= timedelta(days=1) else 1 if left <= timedelta(days=7) else 0
        if stage > (org.reminder_stage or 0):
            owner = _owner(db, org.id)
            if owner is not None:
                with using_lang(owner.locale):
                    subject, text, html = _message(stage, org.plan, end, (owner.full_name or "").strip())
                try:
                    if mailer.send(owner.email, subject, text, html, idempotency_key=f"rappel-{org.id}-{end.isoformat()}-{stage}"):
                        org.reminder_stage = stage
                        sent += 1
                        audit(db, "billing.reminder_sent", org_id=org.id, stage=stage)
                except mailer.MailError as e:
                    failed += 1
                    log.warning("Rappel non envoyé à l'espace %s : %s", org.id, e)
        if stage == 3:  # même règle que get_org() : un pass échu ramène l'espace en FREE
            org.plan, org.plan_expires_at = "FREE", None
            expired += 1
            audit(db, "billing.plan_expired", org_id=org.id)
        db.commit()
    purge_old_logs(db, now)
    return {"checked": len(orgs), "sent": sent, "failed": failed, "expired": expired}


LOG_RETENTION_DAYS = 365


def purge_old_logs(db: Session, now: datetime) -> int:
    """Journaux de sécurité (connexions, actions) effacés après 12 mois, comme l'annonce la politique de confidentialité.
    Exécuté par la tâche quotidienne des rappels. Les liens de confirmation et de réinitialisation expirés sont aussi effacés."""
    from sqlalchemy import delete
    from .models import AuditLog, EmailVerificationToken, PasswordResetToken
    n = db.execute(delete(AuditLog).where(AuditLog.created_at < now - timedelta(days=LOG_RETENTION_DAYS))).rowcount or 0
    db.execute(delete(EmailVerificationToken).where(EmailVerificationToken.expires_at < now - timedelta(days=7)))
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.expires_at < now - timedelta(days=7)))
    db.commit()
    return n
