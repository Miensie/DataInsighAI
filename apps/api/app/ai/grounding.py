"""Vérification (heuristique) que les chiffres cités par l'assistant proviennent bien des résultats calculés.

Principe : chaque nombre « significatif » de la réponse doit correspondre, à la précision affichée, à un nombre
présent dans les données transmises au modèle (profil, résultats d'analyses, paramètres, question de l'utilisateur).
Les nombres non retrouvés sont signalés à l'utilisateur. C'est un garde-fou, pas une preuve : un nombre peut
correspondre par coïncidence, et une valeur correctement dérivée (ex. une différence de moyennes) sera signalée.
"""
from __future__ import annotations

import math
import re

_NUM = re.compile(r"(?<![\w.,])[-−]?\d+(?:[.,]\d+)?(?:[eE][-+−]?\d+)?(?![\w])")
# Seuils et niveaux conventionnels, cités sans provenir d'un calcul
CONVENTIONAL = {0.05, 0.01, 0.001, 0.0001, 0.1, 0.5, 0.8, 0.9, 0.95, 0.99, 1.0, 90.0, 95.0, 99.0, 5.0, 100.0}


def _parse(tok: str) -> tuple[float, float] | None:
    """Renvoie (valeur, tolérance absolue) déduite de la précision écrite."""
    t = tok.replace("−", "-").replace(",", ".")
    try:
        v = float(t)
    except ValueError:
        return None
    m = re.match(r"-?\d+(?:\.(\d+))?(?:[eE]([-+]?\d+))?$", t)
    if not m:
        return None
    dec = len(m.group(1) or "")
    exp = int(m.group(2) or 0)
    if not math.isfinite(v) or abs(exp - dec) > 300:  # ex. fragment d'UUID « 123e45678 » : pas un nombre cité
        return None
    return v, 0.5 * 10 ** (exp - dec) * 1.000001


def numbers_in(text: str) -> list[float]:
    out = []
    for tok in _NUM.findall(text):
        p = _parse(tok)
        if p and math.isfinite(p[0]):
            out.append(p[0])
    return out


def is_significant(tok: str) -> bool:
    p = _parse(tok)
    if not p:
        return False
    v = p[0]
    has_decimals = bool(re.search(r"[.,]\d", tok)) or "e" in tok.lower()
    if not has_decimals and abs(v) < 100:  # petits entiers : numéros d'étape, nombre de groupes…
        return False
    return abs(v) not in CONVENTIONAL


def unverified_numbers(answer: str, sources: list[float]) -> list[str]:
    srcs = [s for s in sources if math.isfinite(s)]
    flagged: list[str] = []
    for tok in _NUM.findall(answer):
        if not is_significant(tok):
            continue
        v, tol = _parse(tok)  # type: ignore[misc]
        ok = any(abs(s - v) <= tol or abs(abs(s) - abs(v)) <= tol or abs(s * 100 - v) <= tol for s in srcs)
        if not ok and tok not in flagged:
            flagged.append(tok)
    return flagged
