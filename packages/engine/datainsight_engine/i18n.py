"""Langue des textes produits (interprétations, avertissements, messages) : français par défaut, anglais sur demande.

La langue est portée par une variable de contexte, fixée par l'API pour chaque requête (en-tête X-Lang) ou pour
chaque tâche (rappels, traitements en arrière-plan). Les phrases sont écrites en français dans le code ; T() renvoie
leur traduction anglaise quand elle existe (dictionnaire EN, fichier en.py), sinon le français.
"""
from __future__ import annotations

import re
from contextlib import contextmanager
from contextvars import ContextVar

LANG: ContextVar[str] = ContextVar("datainsight_lang", default="fr")
_DEC = re.compile(r"(?<=\d)\.(?=\d)")


def lang() -> str:
    return LANG.get()


def set_lang(value: str | None) -> None:
    LANG.set("en" if (value or "").lower().startswith("en") else "fr")


@contextmanager
def using_lang(value: str | None):
    token = LANG.set("en" if (value or "").lower().startswith("en") else "fr")
    try:
        yield
    finally:
        LANG.reset(token)


def T(fr: str) -> str:
    """Phrase traduite (la phrase française sert de clé)."""
    if LANG.get() != "en":
        return fr
    from .en import EN
    return EN.get(fr, fr)


def TF(fr: str, *args) -> str:
    """Phrase avec des valeurs : TF("Moyenne {0:.2f}", m). Le format est appliqué après traduction."""
    return T(fr).format(*args)


def decimal_text(text: str) -> str:
    """Virgule décimale en français (3.14 devient 3,14), point en anglais."""
    return _DEC.sub(",", text) if LANG.get() != "en" else text


def kv(label, value) -> str:
    """« libellé : valeur » en français, « label: value » en anglais."""
    return f"{label} : {value}" if LANG.get() != "en" else f"{label}: {value}"


def sep() -> str:
    """Séparateur d'une énumération : point-virgule espacé en français."""
    return " ; " if LANG.get() != "en" else "; "


def pc(value) -> str:
    """Pourcentage : espace avant % en français, collé en anglais."""
    return f"{value} %" if LANG.get() != "en" else f"{value}%"
