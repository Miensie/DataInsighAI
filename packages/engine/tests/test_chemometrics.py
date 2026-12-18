import numpy as np
import pandas as pd
import pytest

from datainsight_engine.chemometrics import accuracy_profile, pls_regression
from datainsight_engine.hypothesis import AnalysisInputError


def _pls_data(n=60, seed=0):
    rng = np.random.default_rng(seed)
    lat = rng.normal(size=(n, 2))
    X = lat @ rng.normal(size=(2, 8)) + rng.normal(scale=0.1, size=(n, 8))  # 8 variables très corrélées
    y = 3 * lat[:, 0] - lat[:, 1] + rng.normal(scale=0.2, size=n)
    return pd.DataFrame(X, columns=[f"v{i}" for i in range(8)]).assign(y=y)


def test_pls_finds_two_latent_components_and_vip_average_is_one():
    r = pls_regression(_pls_data(), "y", [f"v{i}" for i in range(8)])
    assert r["n_components"] in (2, 3) and r["q2"] > 0.9 and r["r2_calibration"] >= r["q2"]
    vip = np.array([c["vip"] for c in r["coefficients"]])
    assert abs(np.mean(vip ** 2) - 1) < 1e-6  # propriété des VIP : moyenne des carrés = 1
    assert len(r["cv_path"]) >= 2 and r["interpretation"]


def test_pls_input_errors():
    df = _pls_data()
    with pytest.raises(AnalysisInputError):
        pls_regression(df, "y", ["v0"])
    with pytest.raises(AnalysisInputError):
        pls_regression(df, "y", ["v0", "y"])


def _plan(spread=0.02, seed=3):
    rng = np.random.default_rng(seed)
    rows = []
    for d in range(1, 4):
        a, b = 68 + rng.normal(0, 1), 0.5
        for x in (0.4, 2.0, 4.0):
            for _ in range(2):
                rows.append({"niv": f"N{x}", "jour": f"J{d}", "ref": x, "rep": a * x + b + rng.normal(0, 0.5), "plan": "Etalonnage"})
            for _ in range(3):
                rows.append({"niv": f"N{x}", "jour": f"J{d}", "ref": x, "rep": a * x * (1 + rng.normal(0, spread)) + b, "plan": "validation"})
    return pd.DataFrame(rows)


def test_accuracy_profile_indirect_valid_then_invalid():
    ok = accuracy_profile(_plan(), "niv", "jour", "ref", "rep", "plan", "etalonnage")
    assert ok["valid"] and len(ok["levels"]) == 3 and len(ok["calibration"]) == 3
    lv = ok["levels"][0]
    assert lv["I"] == 3 and lv["J"] == 3 and lv["low_rel"] < lv["recovery"] < lv["high_rel"]
    bad = accuracy_profile(_plan(spread=0.15), "niv", "jour", "ref", "rep", "plan", "etalonnage")
    assert not bad["valid"]


def test_accuracy_profile_direct_and_errors():
    df = _plan()
    val = df[df.plan == "validation"].assign(found=lambda d: d.ref * (1 + 0.01 * np.sin(np.arange(len(d)))))
    r = accuracy_profile(val, "niv", "jour", "ref", "found", lam=0.05)
    assert r["valid"] and r["calibration"] == []
    with pytest.raises(AnalysisInputError):
        accuracy_profile(val[val.jour == "J1"], "niv", "jour", "ref", "found")  # une seule série
    with pytest.raises(AnalysisInputError):
        accuracy_profile(df, "niv", "jour", "ref", "rep", "plan", "absent")


def test_validation_plan_workbook_round_trip(tmp_path):
    from openpyxl import load_workbook
    from datainsight_engine.io import read_table
    from datainsight_engine.validation_plan import plan_workbook
    p = tmp_path / "plan.xlsx"
    p.write_bytes(plan_workbook("indirect", K=4, I=3, J=2, K_cal=3, J_cal=2, unit="mg/L"))
    wb = load_workbook(p)
    assert wb.sheetnames == ["Plan_Validation", "Plan_Etalonnage", "Paramètres"]
    assert wb["Plan_Validation"].max_row == 1 + 4 * 3 * 2 and wb["Plan_Etalonnage"].max_row == 1 + 3 * 3 * 2
    assert read_table(p).empty  # plan vierge : aucune mesure encore

    p.write_bytes(plan_workbook(demo="feinberg"))
    df = read_table(p)
    assert df.shape == (39, 6) and set(df["Plan"]) == {"Validation", "Étalonnage"}
    r = accuracy_profile(df, "Niveau", "Série", "X", "Y", "Plan", "Étalonnage", "best_weighted", 0.8, 0.1, unit="mg/L")
    assert len(r["calibration"]) == 3 and len(r["calibration"][0]["candidates"]) == 8 and r["unit"] == "mg/L"

    p.write_bytes(plan_workbook(demo="nacl"))
    d = read_table(p)
    assert "Plan" not in d.columns and accuracy_profile(d, "Niveau", "Série", "X", "Y", lam=0.05)["valid"]
    with pytest.raises(AnalysisInputError):
        plan_workbook(K=1)
