import tempfile
from pathlib import Path

import pandas as pd

from datainsight_engine.io import normalize_column_names, read_table
from datainsight_engine.transforms import apply_steps

from .config import get_settings
from .models import Dataset
from .storage import get_storage


def load_dataframe(ds: Dataset, steps: list | None = None, apply: bool = True) -> pd.DataFrame:
    """Charge le fichier ORIGINAL (jamais modifié) puis rejoue le journal de transformations."""
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / f"data{ds.extension}"
        get_storage().fetch(ds.storage_key, path)
        df = normalize_column_names(read_table(path, get_settings().max_rows))
    if not apply:
        return df
    return apply_steps(df, ds.transform_steps if steps is None else steps)
