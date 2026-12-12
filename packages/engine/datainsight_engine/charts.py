"""Données prêtes à tracer. Le moteur calcule (bins, quartiles, effectifs) ; le frontend dessine.
Aucun échantillonnage aléatoire : les réductions de points sont déterministes (reproductibles)."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .hypothesis import AnalysisInputError

MAX_GROUPS = 20


def _col(df: pd.DataFrame, name: str) -> pd.Series:
    if name not in df.columns:
        raise AnalysisInputError(f"Colonne introuvable : {name}")
    return df[name]


def _numeric(df: pd.DataFrame, name: str) -> pd.Series:
    s = _col(df, name)
    if not pd.api.types.is_numeric_dtype(s) or pd.api.types.is_bool_dtype(s):
        raise AnalysisInputError(f"La variable « {name} » doit être numérique.")
    return s.astype(float)


def histogram(df: pd.DataFrame, column: str, bins: int | None = None, max_bins: int = 100) -> dict[str, Any]:
    x = _numeric(df, column).dropna().to_numpy()
    if len(x) == 0:
        raise AnalysisInputError(f"« {column} » ne contient aucune valeur.")
    if bins is not None:
        edges = np.histogram_bin_edges(x, bins=bins)
    else:
        edges = np.histogram_bin_edges(x, bins="auto")
        if len(edges) - 1 > max_bins:
            edges = np.histogram_bin_edges(x, bins=max_bins)
    counts, edges = np.histogram(x, bins=edges)
    return {"column": column, "n": int(len(x)), "mean": float(x.mean()), "median": float(np.median(x)),
            "bins": [{"start": float(edges[i]), "end": float(edges[i + 1]), "count": int(counts[i])} for i in range(len(counts))]}


def bar_counts(df: pd.DataFrame, column: str, top: int = 30) -> dict[str, Any]:
    s = _col(df, column)
    vc = s.value_counts(dropna=True)
    shown = vc.head(top)
    return {"column": column, "n": int(s.notna().sum()), "n_missing": int(s.isna().sum()),
            "n_categories": int(len(vc)),
            "categories": [{"label": str(k), "count": int(v)} for k, v in shown.items()],
            "other_count": int(vc.iloc[top:].sum())}


def _box_stats(x: np.ndarray) -> dict[str, Any]:
    q1, med, q3 = np.percentile(x, [25, 50, 75])
    iqr = q3 - q1
    lo_fence, hi_fence = q1 - 1.5 * iqr, q3 + 1.5 * iqr
    inside = x[(x >= lo_fence) & (x <= hi_fence)]
    out = x[(x < lo_fence) | (x > hi_fence)]
    return {"n": int(len(x)), "q1": float(q1), "median": float(med), "q3": float(q3), "mean": float(x.mean()),
            "whisker_low": float(inside.min()), "whisker_high": float(inside.max()),
            "n_outliers": int(len(out)), "outliers": [float(v) for v in np.sort(out)[:200]]}


def boxplot(df: pd.DataFrame, value: str, group: str | None = None) -> dict[str, Any]:
    v = _numeric(df, value)
    if group is None:
        x = v.dropna().to_numpy()
        if len(x) == 0:
            raise AnalysisInputError(f"« {value} » ne contient aucune valeur.")
        return {"value": value, "group": None, "boxes": [{"label": value, **_box_stats(x)}]}
    g = _col(df, group)
    sub = pd.DataFrame({"v": v, "g": g}).dropna()
    if sub["g"].nunique() > MAX_GROUPS:
        raise AnalysisInputError(f"Trop de groupes dans « {group} » ({sub['g'].nunique()} > {MAX_GROUPS}).")
    boxes = [{"label": str(k), **_box_stats(d["v"].to_numpy())} for k, d in sub.groupby("g", observed=True)]
    if not boxes:
        raise AnalysisInputError("Aucune donnée exploitable.")
    return {"value": value, "group": group, "boxes": boxes}


def scatter(df: pd.DataFrame, x: str, y: str, color: str | None = None, max_points: int = 5000) -> dict[str, Any]:
    cols = {"x": _numeric(df, x), "y": _numeric(df, y)}
    if color:
        cols["c"] = _col(df, color)
    sub = pd.DataFrame(cols).dropna()
    n = len(sub)
    if n == 0:
        raise AnalysisInputError("Aucune paire (x, y) complète.")
    if color and sub["c"].nunique() > MAX_GROUPS:
        raise AnalysisInputError(f"Trop de groupes dans « {color} ».")
    r = None
    if n >= 3 and sub["x"].std() > 0 and sub["y"].std() > 0:
        r = float(sub["x"].corr(sub["y"]))
    shown = sub.iloc[np.linspace(0, n - 1, max_points).astype(int)] if n > max_points else sub
    pts = [{"x": float(a), "y": float(b), **({"group": str(c)} if color else {})}
           for a, b, c in zip(shown["x"], shown["y"], shown["c"] if color else [None] * len(shown))]
    return {"x": x, "y": y, "color": color, "n_total": int(n), "n_shown": int(len(shown)),
            "pearson_r": r, "points": pts}
