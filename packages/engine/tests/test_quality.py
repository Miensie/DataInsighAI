"""Outils qualité : constantes, règles de Nelson, cartes, capabilité, Pareto (valeurs vérifiées à la main)."""
import math

import numpy as np
import pandas as pd
import pytest
from scipy import integrate, stats

from datainsight_engine.hypothesis import AnalysisInputError
from datainsight_engine.quality import D2, D3, c4, capability, control_chart, nelson_rules, pareto


def test_shewhart_constants():
    for n, d2 in D2.items():  # d2(n) = ∫ [1 - (1 - Φ)^n - Φ^n] dx
        f = lambda t: 1 - (1 - stats.norm.cdf(t)) ** n - stats.norm.cdf(t) ** n
        assert abs(integrate.quad(f, -10, 10)[0] - d2) < 2e-3
    rng = np.random.default_rng(0)
    for n, d3 in D3.items():  # écart-type de l'étendue : simulation
        r = np.ptp(rng.normal(size=(200_000, n)), axis=1)
        assert abs(r.std() - d3) < 0.01
    assert abs(c4(5) - 0.9400) < 1e-4 and abs(c4(2) - 0.7979) < 1e-4
    a2 = 3 / (D2[5] * math.sqrt(5))
    assert abs(a2 - 0.577) < 1e-3 and abs(1 + 3 * D3[5] / D2[5] - 2.114) < 1e-3   # A2 et D4 de la table pour n = 5


def test_nelson_rules_each_pattern():
    cl, sg = np.zeros(20), np.ones(20)
    x = np.zeros(20); x[5] = 3.5
    assert nelson_rules(x, cl, sg)[1] == [5]
    x = np.array([0.5] * 9 + [-0.2] * 11)
    assert 2 in nelson_rules(x, cl, sg)
    x = np.array([0, .1, .2, .3, .4, .5] + [0.3, -0.3] * 7)
    assert set(range(6)) <= set(nelson_rules(x, cl, sg)[3])
    x = np.array([0.4, -0.4] * 10)
    r = nelson_rules(x, cl, sg)
    assert 4 in r and 7 in r                                   # alternance, et 15 points à moins de 1 σ
    x = np.zeros(20); x[[3, 5]] = 2.5
    assert 5 in nelson_rules(x, cl, sg)
    x = np.zeros(20); x[[3, 4, 5, 7]] = 1.5
    assert 6 in nelson_rules(x, cl, sg)
    x = np.array([1.5, -1.5] * 10)
    assert 8 in nelson_rules(x, cl, sg)


def test_imr_limits_by_hand():
    x = [10, 12, 11, 13, 12, 11, 10, 12, 13, 11]
    r = control_chart(pd.DataFrame({"v": x}), "v")
    mrbar = np.mean(np.abs(np.diff(x)))
    assert r["chart"] == "imr" and abs(r["points"][0]["ucl"] - (np.mean(x) + 3 * mrbar / 1.128)) < 1e-9
    assert abs(r["secondary"]["points"][0]["ucl"] - 3.267 * mrbar) < 1e-9 and r["in_control"]


def test_xbar_r_detects_a_shifted_subgroup():
    rng = np.random.default_rng(1)
    rows = [{"lot": f"L{k:02d}", "v": rng.normal(10 + (3 if k == 12 else 0), 1)} for k in range(20) for _ in range(5)]
    r = control_chart(pd.DataFrame(rows), "v", subgroup="lot")
    assert r["chart"] == "xbar_r" and not r["in_control"]
    assert "L12" in next(s["points"] for s in r["signals"] if s["rule"] == 1)
    rbar = np.mean([p["value"] for p in r["secondary"]["points"]])
    assert abs(r["secondary"]["points"][0]["ucl"] - (1 + 3 * D3[5] / D2[5]) * rbar) < 1e-9


def test_attribute_charts():
    d = pd.DataFrame({"def": [3, 5, 4, 2, 6, 3, 4, 5, 3, 4], "n": [100] * 10})
    p = control_chart(d, "def", "p", size="n")
    pbar = 39 / 1000
    assert abs(p["points"][0]["ucl"] - (pbar + 3 * math.sqrt(pbar * (1 - pbar) / 100))) < 1e-12
    c = control_chart(d, "def", "c")
    assert abs(c["center"] - 3.9) < 1e-12 and c["points"][0]["lcl"] == 0
    with pytest.raises(AnalysisInputError):
        control_chart(d, "def", "p")                             # taille d'échantillon manquante


def test_capability_by_hand():
    rng = np.random.default_rng(2)
    x = rng.normal(10, 0.1, 200)
    r = capability(pd.DataFrame({"v": x}), "v", 9.7, 10.3)
    so = x.std(ddof=1)
    assert abs(r["pp"] - 0.6 / (6 * so)) < 1e-12 and abs(r["ppk"] - min(x.mean() - 9.7, 10.3 - x.mean()) / (3 * so)) < 1e-12
    assert abs(r["sigma_level"] - 3 * r["cpk"]) < 1e-12 and r["normality"]["ok"]
    assert r["expected_ppm"]["total"] < 10_000
    with pytest.raises(AnalysisInputError):
        capability(pd.DataFrame({"v": x}), "v")


def test_pareto_by_count_and_by_cost():
    d = pd.DataFrame({"defaut": ["A"] * 6 + ["B"] * 3 + ["C"], "cout": [1] * 6 + [10] * 3 + [5]})
    r = pareto(d, "defaut")
    assert [i["category"] for i in r["items"]] == ["A", "B", "C"] and r["n_vital"] == 2
    assert r["items"][1]["cumulative_percent"] == pytest.approx(90.0)
    r = pareto(d, "defaut", weight="cout")
    assert r["items"][0]["category"] == "B" and r["items"][0]["percent"] == pytest.approx(30 / 41 * 100)


def _grr_data(interaction=False, seed=3):
    rng = np.random.default_rng(seed)
    parts = rng.normal(0, 1.0, 10)
    ops = {"A": 0.0, "B": 0.15, "C": -0.1}
    rows = []
    for i, pv in enumerate(parts):
        for o, ov in ops.items():
            extra = (0.3 if (interaction and o == "B" and i % 2) else 0.0)
            for _ in range(3):
                rows.append({"piece": f"P{i + 1}", "op": o, "mesure": 10 + pv + ov + extra + rng.normal(0, 0.1)})
    return pd.DataFrame(rows)


def test_gage_rr_matches_statsmodels_anova():
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm
    from datainsight_engine.quality import gage_rr
    d = _grr_data(interaction=True)
    r = gage_rr(d, "piece", "op", "mesure")
    ref = anova_lm(smf.ols("mesure ~ C(piece) * C(op)", data=d).fit(), typ=2)
    assert r["interaction_kept"]
    ss = {row["source"]: row["ss"] for row in r["anova"]}
    assert ss["Pièces"] == pytest.approx(ref.loc["C(piece)", "sum_sq"])
    assert ss["Opérateurs"] == pytest.approx(ref.loc["C(op)", "sum_sq"])
    assert ss["Pièces × opérateurs"] == pytest.approx(ref.loc["C(piece):C(op)", "sum_sq"])
    assert ss["Répétabilité"] == pytest.approx(ref.loc["Residual", "sum_sq"])
    comp = {c["source"]: c for c in r["components"]}
    assert comp["Variation totale"]["contribution_percent"] == pytest.approx(100)
    assert comp["R&R total du système de mesure"]["variance"] == pytest.approx(
        comp["Répétabilité (équipement)"]["variance"] + comp["Reproductibilité (opérateurs)"]["variance"])


def test_gage_rr_good_system_and_pooling():
    from datainsight_engine.quality import gage_rr
    r = gage_rr(_grr_data(), "piece", "op", "mesure", tolerance=8.0)
    assert not r["interaction_kept"] and len(r["anova"]) == 3          # interaction regroupée (p > 0,25)
    assert r["grr_percent"] < 30 and r["ndc"] >= 5 and r["grr_tolerance_percent"] is not None
    with pytest.raises(AnalysisInputError):
        gage_rr(_grr_data().iloc[:-1], "piece", "op", "mesure")          # plan déséquilibré
