"""Prévisions : lecture des dates, regroupement par période, choix du modèle, intervalles et contrôle sur le passé."""
import numpy as np
import pandas as pd
import pytest

from datainsight_engine.forecasting import build_series, detect_date_columns, forecast, parse_dates
from datainsight_engine.hypothesis import AnalysisInputError


def _monthly(n=48, seed=0):
    rng = np.random.default_rng(seed)
    idx = pd.date_range("2022-01-01", periods=n, freq="MS")
    y = 1000 + np.arange(n) * 15 + 200 * np.sin(2 * np.pi * np.arange(n) / 12) + rng.normal(0, 40, n)
    return pd.DataFrame({"mois": idx.strftime("%Y-%m-%d"), "ventes": y})


def test_dates_iso_and_french():
    assert parse_dates(pd.Series(["2026-12-15", "2026-01-02"])).dt.month.tolist() == [12, 1]
    assert parse_dates(pd.Series(["15/12/2026", "02/01/2026"])).dt.month.tolist() == [12, 1]  # jour/mois
    df = pd.DataFrame({"d": ["01/0%d/2026" % (i % 9 + 1) for i in range(20)], "n": range(20), "code": ["12"] * 20})
    assert detect_date_columns(df) == ["d"]


def test_daily_rows_are_summed_by_month():
    df = pd.DataFrame({"date": ["2026-01-05", "2026-01-20", "2026-02-03", "2026-04-10"], "v": [1.0, 2.0, 5.0, 7.0]})
    y, f, notes = build_series(df, "date", "v", "M", "sum")
    assert f == "M" and y.tolist() == [3.0, 5.0, 6.0, 7.0]       # mars absent : interpolé entre 5 et 7
    assert any("interpolation" in n for n in notes)


def test_seasonal_trend_series_is_recognised_and_beats_naive():
    r = forecast(_monthly(), "mois", "ventes", horizon=12)
    assert r["frequency"] == "M" and r["season_length"] == 12 and "tendance" in r["model"]
    assert len(r["forecast"]) == 12 and r["forecast"][0]["date"] == "2026-01-01"
    assert all(p["lower"] <= p["mean"] <= p["upper"] for p in r["forecast"])
    assert r["backtest"]["improvement_percent"] > 50
    assert r["summary"]["change_percent"] > 0                    # tendance croissante construite dans les données


def test_short_series_and_horizon_cap():
    with pytest.raises(AnalysisInputError):
        forecast(_monthly(6), "mois", "ventes", horizon=3)
    r = forecast(_monthly(10), "mois", "ventes", horizon=40)
    assert r["horizon"] == 10 and r["season_length"] is None
    assert any("Horizon ramené" in w for w in r["warnings"]) and any("Saisonnalité non recherchée" in w for w in r["warnings"])


def test_non_negative_series_keeps_non_negative_bounds():
    rng = np.random.default_rng(2)
    df = pd.DataFrame({"j": pd.date_range("2026-01-01", periods=30, freq="D").strftime("%Y-%m-%d"),
                       "n": rng.poisson(1.0, 30).astype(float)})
    r = forecast(df, "j", "n", horizon=7)
    assert all(p["lower"] >= 0 for p in r["forecast"])
