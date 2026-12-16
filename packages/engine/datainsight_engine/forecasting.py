"""Prévisions sur séries temporelles par lissage exponentiel (modèles ETS de statsmodels).

Démarche :
1. lecture des dates (ISO, puis jour/mois/année) et regroupement par période (jour, semaine, mois, trimestre, année),
   en somme (ventes, quantités) ou en moyenne (températures, prix) ;
2. comparaison de plusieurs modèles ETS (sans tendance, tendance, tendance amortie ; avec ou sans saisonnalité quand
   la série couvre au moins deux cycles complets) et choix par le critère AICc ;
3. intervalle de prévision issu du modèle ;
4. contrôle sur le passé (backtest) : le modèle est réajusté sans les dernières périodes, sa prévision est comparée
   aux valeurs réelles et à une prévision naïve (dernière valeur, ou même période du cycle précédent).
"""
from __future__ import annotations

import math
import warnings
from typing import Any

import numpy as np
import pandas as pd

from .hypothesis import AnalysisInputError

FREQS = {"D": ("D", "journalière", 7), "W": ("W-MON", "hebdomadaire", 52), "M": ("MS", "mensuelle", 12),
         "Q": ("QS", "trimestrielle", 4), "Y": ("YS", "annuelle", None)}
MIN_PERIODS = 8


def parse_dates(s: pd.Series) -> pd.Series:
    """Dates ISO (2026-12-15) ou françaises (15/12/2026) ; valeurs illisibles -> NaT."""
    if pd.api.types.is_datetime64_any_dtype(s):
        return s
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        d = pd.to_datetime(s, errors="coerce", format="ISO8601")
        if d.notna().mean() < 0.9:
            d = pd.to_datetime(s, errors="coerce", dayfirst=True)
    return d


def detect_date_columns(df: pd.DataFrame, min_share: float = 0.9) -> list[str]:
    """Colonnes dont au moins 90 % des valeurs non vides sont des dates (les nombres seuls sont exclus)."""
    out = []
    for c in df.columns:
        s = df[c]
        if pd.api.types.is_datetime64_any_dtype(s):
            out.append(str(c))
            continue
        if pd.api.types.is_numeric_dtype(s) or pd.api.types.is_bool_dtype(s):
            continue
        x = s.dropna().astype(str)
        if len(x) < MIN_PERIODS or x.str.fullmatch(r"\s*-?\d+([.,]\d+)?\s*").mean() > 0.5:
            continue
        if parse_dates(x).notna().mean() >= min_share:
            out.append(str(c))
    return out


def _infer_freq(dates: pd.Series) -> str:
    gaps = dates.drop_duplicates().sort_values().diff().dropna().dt.days
    if gaps.empty:
        raise AnalysisInputError("Une seule date distincte : impossible de construire une série.")
    g = float(gaps.median())
    return "D" if g <= 1.5 else "W" if g <= 10 else "M" if g <= 45 else "Q" if g <= 120 else "Y"


def build_series(df: pd.DataFrame, date: str, value: str, freq: str = "auto",
                 aggregation: str = "sum") -> tuple[pd.Series, str, list[str]]:
    """Série régulière (une valeur par période). Les périodes sans donnée sont interpolées et signalées."""
    for c in (date, value):
        if c not in df.columns:
            raise AnalysisInputError(f"Colonne introuvable : {c}")
    if not pd.api.types.is_numeric_dtype(df[value]):
        raise AnalysisInputError(f"« {value} » doit contenir des nombres.")
    d = parse_dates(df[date])
    data = pd.DataFrame({"d": d, "v": df[value]}).dropna()
    notes: list[str] = []
    dropped = len(df) - len(data)
    if dropped:
        notes.append(f"{dropped} ligne(s) ignorée(s) (date illisible ou valeur manquante).")
    if data.empty:
        raise AnalysisInputError("Aucune ligne avec une date et une valeur lisibles.")
    f = _infer_freq(data["d"]) if freq == "auto" else freq
    if f not in FREQS:
        raise AnalysisInputError(f"Fréquence inconnue : {freq}")
    alias = FREQS[f][0]
    grouped = data.set_index("d")["v"].resample(alias)
    y = grouped.sum(min_count=1) if aggregation == "sum" else grouped.mean()
    missing = int(y.isna().sum())
    if missing:
        y = y.interpolate(limit_direction="both")
        notes.append(f"{missing} période(s) sans donnée complétée(s) par interpolation.")
    return y.astype(float), f, notes


def _fit(y: pd.Series, trend: str | None, damped: bool, season: int | None):
    from statsmodels.tsa.exponential_smoothing.ets import ETSModel
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return ETSModel(y, error="add", trend=trend, damped_trend=damped, seasonal="add" if season else None,
                        seasonal_periods=season).fit(disp=False)


def _candidates(n: int, season: int | None) -> list[tuple[str | None, bool, int | None]]:
    seasons = [None] + ([season] if season and n >= 2 * season + 2 else [])
    return [(t, dmp, s) for s in seasons for (t, dmp) in ((None, False), ("add", False), ("add", True))]


def _describe(trend: str | None, damped: bool, season: int | None) -> str:
    t = "sans tendance" if trend is None else "tendance amortie" if damped else "tendance linéaire"
    return t + (f" et saisonnalité de {season} périodes" if season else ", sans saisonnalité")


def _iso(ts: pd.Timestamp) -> str:
    return ts.date().isoformat()


def forecast(df: pd.DataFrame, date: str, value: str, horizon: int = 12, freq: str = "auto",
             aggregation: str = "sum", confidence: float = 0.95) -> dict[str, Any]:
    y, f, notes = build_series(df, date, value, freq, aggregation)
    n = len(y)
    if n < MIN_PERIODS:
        raise AnalysisInputError(f"Série trop courte : {n} période(s), il en faut au moins {MIN_PERIODS}.")
    alias, label, season = FREQS[f]
    if horizon > n:
        notes.append(f"Horizon ramené de {horizon} à {n} périodes : on ne prévoit pas plus loin que la durée observée.")
        horizon = n

    fits = []
    for trend, damped, s in _candidates(n, season):
        try:
            res = _fit(y, trend, damped, s)
            if np.isfinite(res.aicc):
                fits.append((res.aicc, trend, damped, s, res))
        except Exception:  # certaines combinaisons ne convergent pas sur des séries courtes
            continue
    if not fits:
        raise AnalysisInputError("Aucun modèle de prévision n'a pu être ajusté sur cette série.")
    fits.sort(key=lambda t: t[0])
    _, trend, damped, s, best = fits[0]

    frame = best.get_prediction(start=n, end=n + horizon - 1).summary_frame(alpha=1 - confidence)
    nonneg = bool((y >= 0).all())
    if nonneg and (frame["pi_lower"] < 0).any():
        frame["pi_lower"] = frame["pi_lower"].clip(lower=0)
        notes.append("Bornes basses négatives ramenées à 0 (la série ne contient pas de valeurs négatives).")
    if not s and season and n < 2 * season + 2:
        notes.append(f"Saisonnalité non recherchée : il faut au moins deux cycles complets ({2 * season} périodes).")

    # Contrôle sur le passé
    backtest = None
    hb = min(horizon, max(1, n // 5))
    if n - hb >= MIN_PERIODS:
        try:
            train, test = y.iloc[:-hb], y.iloc[-hb:]
            s_bt = s if (s and len(train) >= 2 * s + 2) else None
            pred = _fit(train, trend, damped, s_bt).forecast(hb).to_numpy()
            naive = (train.iloc[-s_bt:].to_numpy()[:hb] if s_bt and hb <= s_bt else np.repeat(train.iloc[-1], hb))
            err, nerr = np.abs(test.to_numpy() - pred), np.abs(test.to_numpy() - naive)
            mae, nmae = float(err.mean()), float(nerr.mean())
            mape = float(100 * np.mean(err / np.abs(test.to_numpy()))) if (test != 0).all() else None
            backtest = {"periods": hb, "mae": mae, "mape_percent": mape, "naive_mae": nmae,
                        "improvement_percent": float(100 * (1 - mae / nmae)) if nmae > 0 else None}
        except Exception:
            backtest = None

    recent = float(y.iloc[-horizon:].mean())
    future = float(frame["mean"].mean())
    change = float(100 * (future / recent - 1)) if recent != 0 else None
    agg_word = "somme" if aggregation == "sum" else "moyenne"
    interp = (f"Prévision {label} de « {value} » ({agg_word} par période) sur {horizon} période(s) : "
              f"moyenne prévue {future:.4g}, contre {recent:.4g} sur les {horizon} dernières périodes"
              + (f" ({change:+.1f} %)." if change is not None else ".")
              + f" Modèle retenu : {_describe(trend, damped, s)} (critère AICc).")
    if backtest and backtest["improvement_percent"] is not None:
        if backtest["improvement_percent"] <= 0:
            notes.append("Sur le passé récent, ce modèle ne fait pas mieux qu'une prévision naïve : prudence.")

    return {
        "method": "Lissage exponentiel (ETS)", "model": _describe(trend, damped, s),
        "date": date, "value": value, "frequency": f, "frequency_label": label, "aggregation": aggregation,
        "n_periods": n, "horizon": horizon, "confidence": confidence, "season_length": s,
        "history": [{"date": _iso(i), "value": float(v)} for i, v in y.items()],
        "forecast": [{"date": _iso(i), "mean": float(r["mean"]), "lower": float(r["pi_lower"]), "upper": float(r["pi_upper"])}
                     for i, r in frame.iterrows()],
        "backtest": backtest,
        "summary": {"recent_mean": recent, "forecast_mean": future, "change_percent": change,
                    "forecast_total": float(frame["mean"].sum())},
        "models_compared": [{"model": _describe(t, dm, ss), "aicc": float(a)} for a, t, dm, ss, _ in fits],
        "warnings": notes,
        "interpretation": interp,
    }
