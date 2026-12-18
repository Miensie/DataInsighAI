"""Suivi des erreurs en production (Sentry) : on est prévenu d'un plantage avant qu'un client le signale.

Désactivé tant que SENTRY_DSN est vide. Seules les informations techniques partent chez Sentry : type d'erreur,
fichier et ligne, chemin de la requête. Jamais le contenu des fichiers, les valeurs des variables, les corps de
requête, les cookies, les en-têtes d'authentification ni l'adresse IP (filtre `scrub` appliqué à chaque envoi).
"""
from __future__ import annotations

import logging
import os
import re

log = logging.getLogger("datainsight")

# Identifiants (UUID) et jetons dans les chemins : remplacés pour regrouper les erreurs et ne rien divulguer
_ID = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
_TOKEN = re.compile(r"/(shares|verify-email|reset-password)/[^/?#]+")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_QUOTED = re.compile(r"(['\"])[^'\"\n]{1,300}\1")  # valeurs citées par pandas/numpy (cellules d'un fichier client)


def _clean_url(url: str) -> str:
    url = url.split("?", 1)[0]
    return _TOKEN.sub(r"/\1/{jeton}", _ID.sub("{id}", url))


def scrub(event: dict, hint: dict | None = None) -> dict | None:
    """Retire tout ce qui pourrait contenir des données de client avant l'envoi."""
    req = event.get("request")
    if isinstance(req, dict):
        event["request"] = {"method": req.get("method"), "url": _clean_url(str(req.get("url") or ""))}
    event.pop("user", None)
    event.pop("extra", None)
    for exc in (event.get("exception") or {}).get("values") or []:
        if isinstance(exc.get("value"), str):
            exc["value"] = _QUOTED.sub(r"\1…\1", _EMAIL.sub("{e-mail}", exc["value"]))
        for frame in (exc.get("stacktrace") or {}).get("frames") or []:
            frame.pop("vars", None)
    for crumb in (event.get("breadcrumbs") or {}).get("values") or []:
        crumb.pop("data", None)
        if isinstance(crumb.get("message"), str):
            crumb["message"] = _EMAIL.sub("{e-mail}", crumb["message"])
    if isinstance((event.get("logentry") or {}).get("message"), str):
        event["logentry"]["message"] = _EMAIL.sub("{e-mail}", event["logentry"]["message"])
        event["logentry"].pop("params", None)
    return event


def init_monitoring(dsn: str, environment: str, **extra) -> bool:
    """Active Sentry si un DSN est fourni. Les erreurs journalisées (log.exception) deviennent aussi des alertes."""
    if not dsn:
        return False
    try:
        import sentry_sdk
        from sentry_sdk.integrations.logging import LoggingIntegration
    except ImportError:  # bibliothèque absente : l'application fonctionne sans suivi
        log.warning("SENTRY_DSN défini mais sentry-sdk n'est pas installé : suivi des erreurs inactif.")
        return False
    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        release=os.environ.get("RENDER_GIT_COMMIT") or None,  # version déployée, si l'hébergeur la fournit
        traces_sample_rate=0.0,  # pas de mesure de performance : le quota gratuit sert aux erreurs
        data_collection={"user_info": False, "http_bodies": [], "stack_frame_variables": False,
                         "database_query_data": False},
        # Erreurs journalisées (log.exception) = alertes ; pas d'envoi des journaux eux-mêmes (ils peuvent contenir
        # des adresses IP ou des e-mails) ; seuls les avertissements servent de contexte.
        integrations=[LoggingIntegration(level=None, event_level=logging.ERROR, breadcrumb_level=logging.WARNING)],
        before_send=scrub,
        **extra,  # tests : transport factice
    )
    return True
