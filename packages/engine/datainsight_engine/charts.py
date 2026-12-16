"""Données prêtes à tracer. Le moteur calcule (bins, quartiles, effectifs) ; le frontend dessine.
Aucun échantillonnage aléatoire : les réductions de points sont déterministes (reproductibles)."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .hypothesis import AnalysisInputError
from datainsight_engine.i18n import T, TF

MAX_GROUPS = 20


def _col(df: pd.DataFrame, name: str) -> pd.Series:
    if name not in df.columns:
        raise AnalysisInputError(TF("Colonne introuvable : {0}", name))
    return df[name]


def _numeric(df: pd.DataFrame, name: str) -> pd.Series:
    s = _col(df, name)
    if not pd.api.types.is_numeric_dtype(s) or pd.api.types.is_bool_dtype(s):
        raise AnalysisInputError(TF("La variable « {0} » doit être numérique.", name))
    return s.astype(float)


def histogram(df: pd.DataFrame, column: str, bins: int | None = None, max_bins: int = 100) -> dict[str, Any]:
    x = _numeric(df, column).dropna().to_numpy()
    if len(x) == 0:
        raise AnalysisInputError(TF("« {0} » ne contient aucune valeur.", column))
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
            raise AnalysisInputError(TF("« {0} » ne contient aucune valeur.", value))
        return {"value": value, "group": None, "boxes": [{"label": value, **_box_stats(x)}]}
    g = _col(df, group)
    sub = pd.DataFrame({"v": v, "g": g}).dropna()
    if sub["g"].nunique() > MAX_GROUPS:
        raise AnalysisInputError(TF("Trop de groupes dans « {0} » ({1} > {2}).", group, sub['g'].nunique(), MAX_GROUPS))
    boxes = [{"label": str(k), **_box_stats(d["v"].to_numpy())} for k, d in sub.groupby("g", observed=True)]
    if not boxes:
        raise AnalysisInputError(T("Aucune donnée exploitable."))
    return {"value": value, "group": group, "boxes": boxes}


def scatter(df: pd.DataFrame, x: str, y: str, color: str | None = None, max_points: int = 5000) -> dict[str, Any]:
    cols = {"x": _numeric(df, x), "y": _numeric(df, y)}
    if color:
        cols["c"] = _col(df, color)
    sub = pd.DataFrame(cols).dropna()
    n = len(sub)
    if n == 0:
        raise AnalysisInputError(T("Aucune paire (x, y) complète."))
    if color and sub["c"].nunique() > MAX_GROUPS:
        raise AnalysisInputError(TF("Trop de groupes dans « {0} ».", color))
    r = None
    if n >= 3 and sub["x"].std() > 0 and sub["y"].std() > 0:
        r = float(sub["x"].corr(sub["y"]))
    shown = sub.iloc[np.linspace(0, n - 1, max_points).astype(int)] if n > max_points else sub
    pts = [{"x": float(a), "y": float(b), **({"group": str(c)} if color else {})}
           for a, b, c in zip(shown["x"], shown["y"], shown["c"] if color else [None] * len(shown))]
    return {"x": x, "y": y, "color": color, "n_total": int(n), "n_shown": int(len(shown)),
            "pearson_r": r, "points": pts}


def line(df: pd.DataFrame, x: str, y: str, max_points: int = 2000) -> dict[str, Any]:
    """Courbe y = f(x). Si plusieurs observations partagent le même x, on trace la moyenne (signalé)."""
    xs = _col(df, x)
    sub = pd.DataFrame({"x": xs if pd.api.types.is_numeric_dtype(xs) else xs.astype(str), "y": _numeric(df, y)}).dropna()
    if sub.empty:
        raise AnalysisInputError(T("Aucune paire (x, y) complète."))
    agg = sub.groupby("x", sort=True)["y"].mean()
    aggregated = bool(len(agg) < len(sub))
    if len(agg) > max_points:
        agg = agg.iloc[np.linspace(0, len(agg) - 1, max_points).astype(int)]
    return {"x": x, "y": y, "n_total": int(len(sub)), "aggregated_mean": aggregated, "x_numeric": bool(pd.api.types.is_numeric_dtype(sub["x"])),
            "points": [{"x": (float(k) if pd.api.types.is_number(k) else str(k)), "y": float(v)} for k, v in agg.items()]}


def violin(df: pd.DataFrame, value: str, group: str | None = None, grid_size: int = 64) -> dict[str, Any]:
    """Densité par noyau gaussien (règle de Scott, scipy.stats.gaussian_kde) + quartiles, par groupe."""
    from scipy.stats import gaussian_kde
    v = _numeric(df, value)
    if group is None:
        parts = [(value, v.dropna().to_numpy())]
    else:
        sub = pd.DataFrame({"v": v, "g": _col(df, group)}).dropna()
        if sub["g"].nunique() > MAX_GROUPS:
            raise AnalysisInputError(TF("Trop de groupes dans « {0} » ({1} > {2}).", group, sub['g'].nunique(), MAX_GROUPS))
        parts = [(str(k), d["v"].to_numpy()) for k, d in sub.groupby("g", observed=True)]
    out = []
    for label, x in parts:
        if len(x) < 3 or np.ptp(x) == 0:
            out.append({"label": label, "n": int(len(x)), "density": [], "note": T("Densité non estimable (n < 3 ou valeurs constantes).")})
            continue
        kde = gaussian_kde(x)
        pad = 3 * float(np.sqrt(kde.covariance[0, 0]))  # 3 largeurs de bande : la densité retombe vers 0 aux extrémités
        grid = np.linspace(x.min() - pad, x.max() + pad, grid_size)
        dens = kde(grid)
        q1, med, q3 = np.percentile(x, [25, 50, 75])
        out.append({"label": label, "n": int(len(x)), "q1": float(q1), "median": float(med), "q3": float(q3),
                    "density": [{"y": float(a), "d": float(b)} for a, b in zip(grid, dens)]})
    return {"value": value, "group": group, "violins": out}


def pca(df: pd.DataFrame, columns: list[str] | None = None, max_points: int = 3000, color: str | None = None) -> dict[str, Any]:
    """ACP sur variables centrées-réduites (décomposition en valeurs singulières). Lignes incomplètes exclues."""
    cols = columns or [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c]) and not pd.api.types.is_bool_dtype(df[c])]
    if len(cols) < 2:
        raise AnalysisInputError(T("L'ACP nécessite au moins 2 variables numériques."))
    data = pd.DataFrame({c: _numeric(df, c) for c in cols})
    if color:
        data["__c"] = _col(df, color)
    data = data.dropna()
    X = data[cols].to_numpy(dtype=float)
    n = len(X)
    if n < 3:
        raise AnalysisInputError(T("Trop peu d'observations complètes pour une ACP (n < 3)."))
    sd = X.std(axis=0, ddof=1)
    if np.any(sd == 0):
        raise AnalysisInputError(T("Variable constante : retirez-la de l'ACP."))
    Z = (X - X.mean(axis=0)) / sd
    U, S, Vt = np.linalg.svd(Z, full_matrices=False)
    eig = S ** 2 / (n - 1)
    ratio = eig / eig.sum()
    scores = U[:, :2] * S[:2]
    loadings = Vt[:2].T * np.sqrt(eig[:2])  # corrélations variable-composante
    idx = np.linspace(0, n - 1, max_points).astype(int) if n > max_points else np.arange(n)
    groups = data["__c"].astype(str).to_numpy() if color else None
    return {"columns": cols, "n": int(n), "n_dropped": int(len(df) - n),
            "explained_variance_ratio": [float(r) for r in ratio], "eigenvalues": [float(e) for e in eig],
            "scores": [{"pc1": float(scores[i, 0]), "pc2": float(scores[i, 1]), **({"group": groups[i]} if color else {})} for i in idx],
            "loadings": [{"variable": c, "pc1": float(loadings[j, 0]), "pc2": float(loadings[j, 1])} for j, c in enumerate(cols)]}
