"""Statistiques descriptives.

Conventions : variance et écart-type d'échantillon (ddof=1) ; asymétrie et
kurtosis non biaisés (estimateurs de pandas), kurtosis EXCESSIF (normale = 0).
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats
from datainsight_engine.i18n import T, TF


def describe_numeric(s: pd.Series, confidence: float = 0.95) -> dict[str, Any]:
    x = s.dropna().astype(float)
    n = int(len(x))
    if n == 0:
        return {"n": 0}
    mean = float(x.mean())
    out: dict[str, Any] = {
        "n": n,
        "n_missing": int(s.isna().sum()),
        "mean": mean,
        "median": float(x.median()),
        "mode": [float(v) for v in x.mode().tolist()[:5]],
        "min": float(x.min()),
        "max": float(x.max()),
        "range": float(x.max() - x.min()),
        "q1": float(x.quantile(0.25)),
        "q3": float(x.quantile(0.75)),
    }
    out["iqr"] = out["q3"] - out["q1"]
    if n > 1:
        sd = float(x.std(ddof=1))
        out.update(variance=float(x.var(ddof=1)), std=sd)
        out["cv"] = (sd / mean) if mean != 0 else None
        sem = sd / np.sqrt(n)
        tcrit = stats.t.ppf(0.5 + confidence / 2, df=n - 1)
        out["ci_mean"] = {"level": confidence, "lower": mean - tcrit * sem, "upper": mean + tcrit * sem}
    if n > 2:
        out["skewness"] = float(x.skew())
    if n > 3:
        out["kurtosis_excess"] = float(x.kurt())
    return out


def describe_dataframe(df: pd.DataFrame, columns: list[str] | None = None, confidence: float = 0.95) -> dict[str, Any]:
    cols = columns or [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
    return {c: describe_numeric(df[c], confidence) for c in cols}


def correlation_matrix(df: pd.DataFrame, columns: list[str] | None = None, method: str = "pearson") -> dict[str, Any]:
    if method not in {"pearson", "spearman", "kendall"}:
        raise ValueError(T("Méthode de corrélation inconnue"))
    cols = columns or [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
    corr = df[cols].corr(method=method)  # exclusion par paires des manquants
    return {"method": method, "columns": cols, "matrix": corr.replace({np.nan: None}).values.tolist()}
