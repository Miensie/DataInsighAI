"""Profilage d'un jeu de données : types, manquants, doublons, aberrants, constantes."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from datainsight_engine.i18n import T, TF


def _kind(s: pd.Series) -> str:
    if pd.api.types.is_bool_dtype(s):
        return "boolean"
    if pd.api.types.is_numeric_dtype(s):
        return "numeric"
    if pd.api.types.is_datetime64_any_dtype(s):
        return "datetime"
    return "categorical"


def iqr_outliers(s: pd.Series, k: float = 1.5) -> dict[str, Any]:
    """Valeurs hors de [Q1 - k*IQR, Q3 + k*IQR] (règle de Tukey)."""
    x = s.dropna().astype(float)
    if x.empty:
        return {"count": 0, "lower": None, "upper": None}
    q1, q3 = x.quantile(0.25), x.quantile(0.75)
    iqr = q3 - q1
    lo, hi = q1 - k * iqr, q3 + k * iqr
    return {"count": int(((x < lo) | (x > hi)).sum()), "lower": float(lo), "upper": float(hi)}


def profile_dataframe(df: pd.DataFrame) -> dict[str, Any]:
    n_rows, n_cols = df.shape
    columns = []
    for name in df.columns:
        s = df[name]
        kind = _kind(s)
        n_missing = int(s.isna().sum())
        n_unique = int(s.nunique(dropna=True))
        info: dict[str, Any] = {
            "name": str(name),
            "dtype": str(s.dtype),
            "kind": kind,
            "n_missing": n_missing,
            "pct_missing": round(100 * n_missing / n_rows, 2) if n_rows else 0.0,
            "n_unique": n_unique,
            "is_constant": n_unique <= 1,
        }
        if kind == "numeric":
            info["outliers"] = iqr_outliers(s)
        else:
            # colonnes texte qui ressemblent à des nombres -> incohérence de format
            non_null = s.dropna().astype(str)
            if len(non_null):
                as_num = pd.to_numeric(non_null.str.replace(",", ".", regex=False), errors="coerce")
                share = float(as_num.notna().mean())
                if 0.9 <= share < 1.0:
                    info["format_warning"] = (
                        TF("{0} % des valeurs sont numériques : colonne probablement numérique avec quelques valeurs invalides.", round(100 * share, 1))
                    )
                elif share == 1.0:
                    info["format_warning"] = T("Colonne numérique stockée comme texte.")
        columns.append(info)

    return {
        "n_rows": int(n_rows),
        "n_cols": int(n_cols),
        "n_duplicate_rows": int(df.duplicated().sum()),
        "constant_columns": [c["name"] for c in columns if c["is_constant"]],
        "columns": columns,
    }


def preview(df: pd.DataFrame, n: int = 50) -> list[dict[str, Any]]:
    head = df.head(n).replace({np.nan: None})
    return head.to_dict(orient="records")
