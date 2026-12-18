"""Lecture sécurisée de fichiers tabulaires."""
from __future__ import annotations

from pathlib import Path

import pandas as pd
from datainsight_engine.i18n import T, TF

ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".json", ".parquet"}
# .xls (ancien format) nécessite xlrd : non activé dans cette version.


class UnsupportedFormat(ValueError):
    pass


# Formats compressés : quelques Ko peuvent contenir des millions de cellules et saturer la mémoire du serveur.
# On mesure ce que contient le fichier AVANT de le décompresser.
MAX_CELLS = 5_000_000          # Parquet : lignes x colonnes lues au plus
MAX_XLSX_XML_MB = 100          # Excel : taille décompressée des feuilles (environ 3 millions de cellules)


def _read_parquet(p: Path, max_rows: int) -> pd.DataFrame:
    import pyarrow as pa
    import pyarrow.parquet as pq
    f = pq.ParquetFile(p)
    rows = min(max_rows, MAX_CELLS // max(1, f.metadata.num_columns))
    if f.metadata.num_rows <= rows:
        return f.read().to_pandas()
    batches, n = [], 0
    for b in f.iter_batches(batch_size=min(rows, 65_536)):
        batches.append(b)
        n += b.num_rows
        if n >= rows:
            break
    return pa.Table.from_batches(batches, schema=f.schema_arrow).to_pandas().head(rows)


def _check_xlsx_size(p: Path) -> None:
    import zipfile
    with zipfile.ZipFile(p) as z:
        size = sum(i.file_size for i in z.infolist() if i.filename.startswith(("xl/worksheets/", "xl/sharedStrings")))
    if size > MAX_XLSX_XML_MB * 1024 * 1024:
        raise UnsupportedFormat(TF("Classeur trop volumineux une fois décompressé (plus de {0} Mo de données). "
                                   "Enregistrez-le en CSV ou réduisez-le.", MAX_XLSX_XML_MB))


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
        _check_xlsx_size(p)
        from datainsight_engine.hypothesis import AnalysisInputError
        from datainsight_engine.validation_plan import read_plan_workbook
        try:  # classeur généré par l'outil « Validation de méthode » : ses deux feuilles forment un seul tableau
            df = read_plan_workbook(p)
        except AnalysisInputError as e:
            raise UnsupportedFormat(str(e)) from e
        if df is None:
            df = pd.read_excel(p, engine="openpyxl", nrows=max_rows)
    elif ext == ".json":
        df = pd.read_json(p)
    else:
        df = _read_parquet(p, max_rows)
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
