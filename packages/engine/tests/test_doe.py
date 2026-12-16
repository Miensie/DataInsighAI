"""Plans d'expériences 2^k : génération, effets (vérifiés contre statsmodels), méthode de Lenth, courbure."""
import itertools

import numpy as np
import pandas as pd
import pytest

from datainsight_engine.doe import analyze_factorial, full_factorial, lenth
from datainsight_engine.hypothesis import AnalysisInputError


def test_full_factorial_design():
    d = full_factorial([{"name": "T", "low": 150, "high": 180}, {"name": "P", "low": 2, "high": 4},
                        {"name": "Cat", "low": "A", "high": "B"}], replicates=2, seed=1)
    assert d["n_runs"] == 16 and [r["run_order"] for r in d["rows"]] == list(range(1, 17))
    combos = {(r["T"], r["P"], r["Cat"]) for r in d["rows"]}
    assert len(combos) == 8
    std1 = [r for r in d["rows"] if r["standard_order"] == 2][0]
    assert (std1["T"], std1["P"], std1["Cat"]) == (180, 2, "A")          # ordre de Yates : T alterne en premier
    with pytest.raises(AnalysisInputError):
        full_factorial([{"name": "T", "low": 1, "high": 2}, {"name": "C", "low": "a", "high": "b"}], center_points=2)


def _replicated(seed=0):
    rng = np.random.default_rng(seed)
    rows = []
    for a, b, c in itertools.product((-1, 1), repeat=3):
        for _ in range(2):
            rows.append({"temp": 150 if a < 0 else 180, "pression": "basse" if b < 0 else "haute", "cat": c,
                         "rendement": 50 + 5 * a + 3 * b + 2 * a * b + rng.normal(0, 0.5)})
    df = pd.DataFrame(rows)
    df["cat"] = df["cat"].map({-1: "X", 1: "Y"})
    return df


def test_effects_match_ols_on_coded_factors():
    import statsmodels.formula.api as smf
    df = _replicated()
    r = analyze_factorial(df, ["temp", "pression", "cat"], "rendement")
    e = {x["term"]: x for x in r["effects"]}
    assert e["temp"]["effect"] == pytest.approx(10, abs=1) and e["temp"]["significant"]
    assert e["temp × pression"]["effect"] == pytest.approx(4, abs=1) and e["temp × pression"]["significant"]
    assert not e["cat"]["significant"]
    coded = df.assign(A=np.where(df.temp == 180, 1, -1), B=np.where(df.pression == "haute", 1, -1), C=np.where(df.cat == "Y", 1, -1))
    ols = smf.ols("rendement ~ A * B * C", data=coded).fit()
    assert e["temp"]["coefficient"] == pytest.approx(ols.params["A"])
    assert e["temp × pression"]["p_value"] == pytest.approx(ols.pvalues["A:B"])
    assert r["residual_df"] == 8 and r["suggested_settings"] == {"temp": 180, "pression": "haute", "cat": r["suggested_settings"]["cat"]}
    assert r["interaction_plot"]["a"] == "temp" and len(r["interaction_plot"]["cells"]) == 4


def test_unreplicated_uses_lenth():
    rng = np.random.default_rng(1)
    rows = [{"A": a, "B": b, "C": c, "D": d, "y": 20 + 4 * a + 3 * c + rng.normal(0, 0.3)}
            for a, b, c, d in itertools.product((-1, 1), repeat=4)]
    r = analyze_factorial(pd.DataFrame(rows), ["A", "B", "C", "D"], "y")
    assert r["residual_df"] == 0 and r["lenth_margin"] > 0 and "Lenth" in r["method"]
    sig = {x["term"] for x in r["effects"] if x["significant"]}
    assert sig == {"A", "C"}
    pse, me = lenth(np.array([10.0, 6.0, 0.2, -0.3, 0.1, 0.25, -0.15]))
    assert pse == pytest.approx(1.5 * np.median([0.2, 0.3, 0.1, 0.25, 0.15]))


def test_center_points_and_level_check():
    df = _replicated().drop(columns="pression").drop_duplicates(subset=["temp", "cat"]).copy()
    df["temp"] = df["temp"].astype(float)
    with pytest.raises(AnalysisInputError):
        analyze_factorial(df.assign(cat="X"), ["temp", "cat"], "rendement")      # un seul niveau
    center = pd.DataFrame({"temp": [165.0] * 3, "cat": ["X"] * 3, "rendement": [58, 58.5, 57.8]})
    r = analyze_factorial(pd.concat([_replicated().drop(columns="pression"), center]), ["temp", "cat"], "rendement")
    assert r["curvature"]["n_center"] == 3
