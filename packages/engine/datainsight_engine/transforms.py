"""Transformations traçables. Chaque étape est un dict JSON rejouable ;
les données originales ne sont jamais modifiées (on rejoue le journal sur une copie)."""
from __future__ import annotations

from typing import Any, Callable

import numpy as np
import pandas as pd


class TransformError(ValueError):
    pass


def _drop_duplicates(df, p):
    return df.drop_duplicates(subset=p.get("columns") or None)


def _drop_missing(df, p):
    return df.dropna(subset=p.get("columns") or None)


def _fill_missing(df, p):
    col, strategy = p["column"], p.get("strategy", "mean")
    out = df.copy()
    if strategy == "mean":
        out[col] = out[col].fillna(out[col].mean())
    elif strategy == "median":
        out[col] = out[col].fillna(out[col].median())
    elif strategy == "mode":
        out[col] = out[col].fillna(out[col].mode().iloc[0])
    elif strategy == "constant":
        out[col] = out[col].fillna(p["value"])
    else:
        raise TransformError(f"Stratégie inconnue : {strategy}")
    return out


def _standardize(df, p):
    out = df.copy()
    for c in p["columns"]:
        sd = out[c].std(ddof=1)
        if sd == 0 or pd.isna(sd):
            raise TransformError(f"Écart-type nul pour {c}")
        out[c] = (out[c] - out[c].mean()) / sd
    return out


def _minmax(df, p):
    out = df.copy()
    for c in p["columns"]:
        rng = out[c].max() - out[c].min()
        if rng == 0:
            raise TransformError(f"Étendue nulle pour {c}")
        out[c] = (out[c] - out[c].min()) / rng
    return out


def _cast(df, p):
    out = df.copy()
    t = p["to"]
    if t == "numeric":
        out[p["column"]] = pd.to_numeric(out[p["column"]].astype(str).str.replace(",", ".", regex=False), errors="coerce")
    elif t == "category":
        out[p["column"]] = out[p["column"]].astype("category")
    elif t == "datetime":
        out[p["column"]] = pd.to_datetime(out[p["column"]], errors="coerce")
    else:
        raise TransformError(f"Type cible inconnu : {t}")
    return out


def _rename(df, p):
    return df.rename(columns=p["mapping"])


def _filter_range(df, p):
    c = p["column"]
    mask = pd.Series(True, index=df.index)
    if p.get("min") is not None:
        mask &= df[c] >= p["min"]
    if p.get("max") is not None:
        mask &= df[c] <= p["max"]
    return df[mask]


_FUNCS_1 = {"log": lambda a: np.log(a.where(a > 0)), "log10": lambda a: np.log10(a.where(a > 0)),
            "sqrt": lambda a: np.sqrt(a.where(a >= 0)), "square": lambda a: a**2, "abs": lambda a: a.abs()}
_FUNCS_2 = {"add": lambda a, b: a + b, "sub": lambda a, b: a - b, "mul": lambda a, b: a * b,
            "div": lambda a, b: a / b.where(b != 0)}  # division par 0 -> valeur manquante, jamais d'infini


def _derive(df, p):
    """Variable calculée via une liste blanche de fonctions (aucune évaluation de texte libre).
    params : name, func, a (colonne), b (colonne ou nombre, pour add/sub/mul/div)."""
    name, func = p["name"], p["func"]
    if not str(name).strip():
        raise TransformError("Nom de variable vide")
    out = df.copy()
    a = pd.to_numeric(out[p["a"]], errors="coerce")
    if func in _FUNCS_1:
        out[name] = _FUNCS_1[func](a)
    elif func in _FUNCS_2:
        b = p["b"]
        bv = pd.to_numeric(out[b], errors="coerce") if isinstance(b, str) else b
        if isinstance(bv, pd.Series):
            pass
        elif isinstance(bv, bool) or not isinstance(bv, (int, float)):
            raise TransformError("b doit être un nom de colonne ou un nombre")
        else:
            bv = pd.Series(float(bv), index=out.index)
        out[name] = _FUNCS_2[func](a, bv)
    else:
        raise TransformError(f"Fonction inconnue : {func}")
    return out


OPERATIONS: dict[str, Callable[[pd.DataFrame, dict[str, Any]], pd.DataFrame]] = {
    "drop_duplicates": _drop_duplicates,
    "drop_missing": _drop_missing,
    "fill_missing": _fill_missing,
    "standardize": _standardize,
    "minmax": _minmax,
    "cast": _cast,
    "rename": _rename,
    "filter_range": _filter_range,
    "derive": _derive,
}


def apply_steps(df: pd.DataFrame, steps: list[dict[str, Any]]) -> pd.DataFrame:
    """Rejoue le journal sur une copie. Lève TransformError si une étape est invalide."""
    out = df.copy()
    for i, step in enumerate(steps):
        op = step.get("op")
        if op not in OPERATIONS:
            raise TransformError(f"Étape {i} : opération inconnue « {op} »")
        try:
            out = OPERATIONS[op](out, step.get("params", {}))
        except KeyError as e:
            raise TransformError(f"Étape {i} ({op}) : paramètre ou colonne manquant {e}") from e
    return out
