"""Graphiques disponibles. Non persistés et non comptés dans le quota d'analyses (visualisation de base, toutes offres)."""
from __future__ import annotations

from typing import Any, Callable

import pandas as pd
from pydantic import Field

from datainsight_engine import charts, descriptive

from .analysis_registry import CorrelationParams, _P


class HistogramParams(_P):
    column: str
    bins: int | None = Field(None, ge=2, le=200)


class BarParams(_P):
    column: str
    top: int = Field(30, ge=1, le=100)


class BoxParams(_P):
    value: str
    group: str | None = None


class ScatterParams(_P):
    x: str
    y: str
    color: str | None = None


class LineParams(_P):
    x: str
    y: str


class ViolinParams(_P):
    value: str
    group: str | None = None


class PCAParams(_P):
    columns: list[str] | None = Field(None, min_length=2, max_length=50)
    color: str | None = None


CHARTS: dict[str, tuple[type[_P], Callable[[pd.DataFrame, Any], dict]]] = {
    "histogram": (HistogramParams, lambda df, p: charts.histogram(df, p.column, p.bins)),
    "bar": (BarParams, lambda df, p: charts.bar_counts(df, p.column, p.top)),
    "boxplot": (BoxParams, lambda df, p: charts.boxplot(df, p.value, p.group)),
    "scatter": (ScatterParams, lambda df, p: charts.scatter(df, p.x, p.y, p.color)),
    "pie": (BarParams, lambda df, p: charts.bar_counts(df, p.column, min(p.top, 12))),
    "line": (LineParams, lambda df, p: charts.line(df, p.x, p.y)),
    "violin": (ViolinParams, lambda df, p: charts.violin(df, p.value, p.group)),
    "pca": (PCAParams, lambda df, p: charts.pca(df, p.columns, color=p.color)),
    "heatmap": (CorrelationParams, lambda df, p: descriptive.correlation_matrix(df, p.columns, p.method)),
}
