"""E-mails transactionnels via l'API HTTPS de Resend (POST {RESEND_API_BASE}/emails, documentée sur resend.com/docs).

Render gratuit bloque les ports SMTP (25, 465, 587) : l'envoi passe donc par HTTPS (port 443).
Sans RESEND_API_KEY ni MAIL_FROM, rien n'est envoyé : un message l'indique dans les journaux.
"""
from __future__ import annotations

import logging

import httpx

from .config import get_settings
from datainsight_engine.i18n import T, TF

log = logging.getLogger("datainsight.mail")


class MailError(RuntimeError):
    pass


def configured() -> bool:
    s = get_settings()
    return bool(s.resend_api_key and s.mail_from)


def transport_factory() -> httpx.BaseTransport | None:
    """Remplacé dans les tests par un transport simulé (aucun appel réseau)."""
    return None


def send(to: str, subject: str, text: str, html: str | None = None, idempotency_key: str | None = None) -> bool:
    """Envoie un e-mail. Renvoie False si l'envoi n'est pas configuré ; lève MailError si Resend refuse."""
    s = get_settings()
    if not configured():
        log.warning("E-mail non envoyé (RESEND_API_KEY ou MAIL_FROM non défini) : « %s »", subject)
        return False
    headers = {"Authorization": f"Bearer {s.resend_api_key}"}
    if idempotency_key:  # Resend ignore un second envoi avec la même clé pendant 24 h
        headers["Idempotency-Key"] = idempotency_key[:256]
    body: dict = {"from": s.mail_from, "to": [to], "subject": subject, "text": text}
    if html:
        body["html"] = html
    try:
        with httpx.Client(timeout=20, transport=transport_factory()) as c:
            r = c.post(f"{s.resend_api_base.rstrip('/')}/emails", json=body, headers=headers)
    except httpx.HTTPError as e:
        raise MailError(TF("Resend injoignable : {0}", e)) from e
    if r.status_code >= 400:
        raise MailError(TF("Resend a refusé l'envoi ({0}) : {1}", r.status_code, r.text[:300]))
    return True
