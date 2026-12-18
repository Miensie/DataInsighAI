"""Document neutre (indépendant du format) et construction à partir des analyses enregistrées."""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from .labels import KIND_LABELS, METHOD_NOTES, label
from datainsight_engine.i18n import T, TF, kv, lang

SKIP_KEYS = {"history", "part_operator_means", "histogram", "points", "secondary", "residuals", "interpretation", "h0", "h1", "conditions", "decision", "test", "model", "warnings",
             "assumptions", "matrix", "columns", "notes", "scores", "projection", "dendrogram", "predictions"}


@dataclass
class Table:
    columns: list[str]
    rows: list[list[Any]]
    title: str = ""


@dataclass
class Figure:
    png: bytes
    caption: str


@dataclass
class AnalysisSection:
    id: str
    kind: str
    title: str
    params: dict
    hypotheses: list[str] = field(default_factory=list)
    conditions: list[str] = field(default_factory=list)
    tables: list[Table] = field(default_factory=list)
    figures: list[Figure] = field(default_factory=list)
    decision: str = ""
    interpretation: str = ""
    limits: list[str] = field(default_factory=list)
    created_at: str = ""
    engine_version: str = ""
    raw: dict = field(default_factory=dict)


@dataclass
class DatasetSection:
    name: str
    filename: str
    n_rows: int
    n_cols: int
    transformations: list[str]
    columns: Table


@dataclass
class ReportDoc:
    title: str
    organization: str
    project: str
    author: str
    date: datetime
    objective: str
    conclusion: str
    datasets: list[DatasetSection]
    analyses: list[AnalysisSection]
    logo_png: bytes | None = None
    general_limits: list[str] = field(default_factory=list)


# ----------------------------------------------------------------------------- mise en forme des nombres
def fmt(v: Any, decimal_comma: bool = True) -> str:
    if v is None:
        return "-"
    if isinstance(v, bool):
        return T("oui") if v else T("non")
    if isinstance(v, int):
        return f"{v:,}".replace(",", " ")
    if isinstance(v, float):
        if not math.isfinite(v):
            return "-"
        if v != 0 and abs(v) < 1e-4:
            s = f"{v:.3e}"
        elif abs(v) >= 1e6:
            s = f"{v:.4g}"
        else:
            s = f"{v:.4f}".rstrip("0").rstrip(".") if abs(v) < 1000 else f"{v:.2f}"
        return s.replace(".", ",") if decimal_comma and lang() != "en" else s
    if isinstance(v, list):
        return ", ".join(fmt(x, decimal_comma) for x in v[:6]) + ("…" if len(v) > 6 else "")
    return str(v)


def _flat(d: dict, prefix: str = "") -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in d.items():
        key = f"{prefix}{k}"
        if isinstance(v, dict):
            out.update(_flat(v, key + "."))
        elif isinstance(v, list) and v and isinstance(v[0], (dict, list)):
            continue
        else:
            out[key] = v
    return out


def result_tables(kind: str, r: dict) -> list[Table]:
    """Transforme un résultat du moteur en tableaux lisibles, sans perdre de valeur numérique scalaire."""
    tables: list[Table] = []
    if kind == "correlation" and "matrix" in r:
        cols = r.get("columns", [])
        tables.append(Table([""] + cols, [[c] + row for c, row in zip(cols, r["matrix"])],
                            TF("Matrice de corrélation ({0})", r.get('method', ''))))
        return tables
    if kind == "descriptive":
        stats = ["n", "n_missing", "mean", "median", "std", "min", "q1", "q3", "max", "cv", "skewness", "kurtosis_excess"]
        cols = [c for c, st in r.items() if isinstance(st, dict)]
        rows = [[label(k)] + [r[c].get(k) for c in cols] for k in stats]
        rows += [[TF("IC {0} de la moyenne", b)] + [(r[c].get("ci_mean") or {}).get(key) for c in cols]
                 for b, key in (("bas", "lower"), ("haut", "upper"))]
        tables.append(Table([T("Statistique")] + cols, rows, T("Statistiques descriptives")))
        return tables
    def _is_table(v):
        return isinstance(v, dict) and bool(v) and all(isinstance(x, dict) for x in v.values())
    scalars = [(label(k), v) for k, v in _flat({k: v for k, v in r.items()
                                                if k not in SKIP_KEYS and not _is_table(v)}).items()
               if not isinstance(v, (list, dict)) and not (isinstance(v, str) and len(v) > 200)]
    if scalars:
        tables.append(Table([T("Indicateur"), T("Valeur")], [[k, v] for k, v in scalars], T("Indicateurs")))
    for k, v in r.items():
        if k in SKIP_KEYS:
            continue
        if isinstance(v, list) and v and isinstance(v[0], dict):
            flat = [_flat(x) for x in v]
            cols = list(dict.fromkeys(c for row in flat for c in row))
            tables.append(Table([label(c) for c in cols], [[row.get(c) for c in cols] for row in flat], label(k)))
        elif _is_table(v):
            flat = {kk: _flat(x) for kk, x in v.items()}
            cols = list(dict.fromkeys(c for row in flat.values() for c in row))
            if all(not isinstance(row.get(c), (list, dict)) for row in flat.values() for c in cols):
                tables.append(Table([""] + [label(c) for c in cols], [[kk] + [row.get(c) for c in cols]
                                                                      for kk, row in flat.items()], label(k)))
    return tables


def _assumption_limits(r: dict) -> list[str]:
    out = []
    a = r.get("assumptions")
    if isinstance(a, dict):
        for name, v in a.items():
            if isinstance(v, dict) and v.get("ok") is False:
                out.append(TF("Condition non vérifiée : {0}.", label(name)))
            elif isinstance(v, dict):
                bad = [g for g, x in v.items() if isinstance(x, dict) and x.get("ok") is False]
                if bad:
                    out.append(TF("Condition non vérifiée ({0}) pour : {1}.", label(name), ', '.join(map(str, bad))))
    for w in r.get("warnings", []) or []:
        if isinstance(w, str):
            out.append(w)
    if r.get("n_dropped_missing"):
        out.append(TF("{0} observation(s) exclue(s) pour valeurs manquantes.", r['n_dropped_missing']))
    return out


def analysis_section(a, figures: list[Figure]) -> AnalysisSection:
    r = a.result or {}
    hyp = [kv(h.upper(), r[h]) for h in ("h0", "h1") if r.get(h)]
    limits = _assumption_limits(r)
    if a.kind in ("correlation", "linear_regression", "polynomial_regression", "regularized_regression",
                  "logistic_regression"):
        limits.append(T("Une association statistique ne démontre pas une relation de cause à effet."))
    if a.kind.startswith("ml_"):
        limits.append(T("Performances mesurées sur un échantillon de test : à confirmer sur de nouvelles données."))
    note = T(METHOD_NOTES[a.kind]) if a.kind in METHOD_NOTES else None
    return AnalysisSection(
        id=a.id, kind=a.kind, title=r.get("test") or (a.kind != "accuracy_profile" and r.get("model")) or T(KIND_LABELS.get(a.kind, a.kind)),
        params=a.params or {}, hypotheses=hyp,
        conditions=[c for c in (r.get("conditions") or []) if isinstance(c, str)] + ([note] if note else []),
        tables=result_tables(a.kind, r), figures=figures, decision=r.get("decision") or "",
        interpretation=r.get("interpretation") or "", limits=limits,
        created_at=a.created_at.strftime("%d/%m/%Y %H:%M"), engine_version=a.engine_version or "", raw=r)
