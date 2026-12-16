"""Lecture sécurisée de fichiers tabulaires."""
from __future__ import annotations

from pathlib import Path

import pandas as pd
from datainsight_engine.i18n import T, TF

ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".json", ".parquet"}
# .xls (ancien format) nécessite xlrd : non activé dans cette version.


class UnsupportedFormat(ValueError):
    pass


def read_table(path: str | Path, max_rows: int = 1_000_000) -> pd.DataFrame:
    p = Path(path)
    ext = p.suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise UnsupportedFormat(TF("Format non pris en charge : {0}", ext))
    if ext == ".csv":
        df = None
        for enc in ("utf-8-sig", "cp1252"):  # Excel FR exporte souvent en Windows-1252
            try:
                df = pd.read_csv(p, sep=None, engine="python", nrows=max_rows, encoding=enc)
                break
            except UnicodeDecodeError:
                continue
        if df is None:
            raise UnsupportedFormat(T("Encodage du fichier CSV non reconnu (utilisez UTF-8)."))
    elif ext == ".xlsx":
        df = pd.read_excel(p, engine="openpyxl", nrows=max_rows)
    elif ext == ".json":
        df = pd.read_json(p)
    else:
        df = pd.read_parquet(p)
    return df.head(max_rows)


def normalize_column_names(df: pd.DataFrame) -> pd.DataFrame:
    """Noms de variables propres et uniques : espaces retirés, vides remplacés, doublons suffixés.
    Opération déterministe appliquée à la lecture ; le fichier d'origine n'est pas modifié."""
    seen: dict[str, int] = {}
    names: list[str] = []
    for i, c in enumerate(df.columns):
        base = str(c).strip() or f"col_{i + 1}"
        k = seen.get(base, 0)
        seen[base] = k + 1
        names.append(base if k == 0 else f"{base}_{k + 1}")
    out = df.copy()
    out.columns = names
    return out
