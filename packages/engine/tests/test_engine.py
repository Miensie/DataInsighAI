"""Tests contre des valeurs de référence calculables à la main ou connues."""
import numpy as np
import pandas as pd
import pytest
from scipy import stats

from datainsight_engine import descriptive, hypothesis as H, machine_learning, profiling, regression, transforms


# ---------- descriptive : valeurs calculées à la main ----------
def test_descriptive_known_values():
    s = pd.Series([2, 4, 4, 4, 5, 5, 7, 9], dtype=float)
    d = descriptive.describe_numeric(s)
    assert d["mean"] == pytest.approx(5.0)
    assert d["median"] == pytest.approx(4.5)
    assert d["mode"] == [4.0]
    assert d["range"] == pytest.approx(7.0)
    assert d["variance"] == pytest.approx(32 / 7)  # somme des carrés = 32, ddof=1
    assert d["std"] == pytest.approx(np.sqrt(32 / 7))
    sem = d["std"] / np.sqrt(8)
    t = stats.t.ppf(0.975, 7)
    assert d["ci_mean"]["lower"] == pytest.approx(5 - t * sem)


def test_missing_ignored_and_counted():
    d = descriptive.describe_numeric(pd.Series([1.0, np.nan, 3.0]))
    assert d["n"] == 2 and d["n_missing"] == 1 and d["mean"] == 2.0


# ---------- tests d'hypothèses : cohérence avec SciPy et exemples connus ----------
@pytest.fixture
def two_groups():
    rng = np.random.default_rng(42)
    a = rng.normal(10, 2, 30)
    b = rng.normal(12, 2, 35)
    return pd.DataFrame({"y": np.r_[a, b], "g": ["A"] * 30 + ["B"] * 35}), a, b


def test_welch_matches_scipy(two_groups):
    df, a, b = two_groups
    r = H.ttest_independent(df, "y", "g", equal_var=False)
    ref = stats.ttest_ind(a, b, equal_var=False)
    assert r["statistic"] == pytest.approx(ref.statistic)
    assert r["p_value"] == pytest.approx(ref.pvalue)
    assert r["df"] == pytest.approx(ref.df)  # ddl de Welch-Satterthwaite
    assert r["decision"] == "Rejet de H0"
    assert "importance" in r["interpretation"]  # rappel p-value != importance pratique


def test_cohen_d_known():
    df = pd.DataFrame({"y": [1, 2, 3, 4, 5, 3, 4, 5, 6, 7], "g": ["A"] * 5 + ["B"] * 5})
    r = H.ttest_independent(df, "y", "g", equal_var=True)
    # moyennes 3 et 5, écart-type poolé = sqrt(2.5) -> d = -2/1.5811 = -1.2649
    assert r["effect_size"]["value"] == pytest.approx(-2 / np.sqrt(2.5))
    assert r["mean_difference"] == pytest.approx(-2.0)


def test_t_ci_contains_true_diff_formula(two_groups):
    df, a, b = two_groups
    r = H.ttest_independent(df, "y", "g", equal_var=False)
    ref = stats.ttest_ind(a, b, equal_var=False).confidence_interval(0.95)
    assert r["ci_difference"]["lower"] == pytest.approx(ref.low)
    assert r["ci_difference"]["upper"] == pytest.approx(ref.high)


def test_paired_matches_scipy():
    df = pd.DataFrame({"a": [5, 6, 7, 8, 9, 6.5], "b": [4, 6, 6, 7, 7, 6]})
    r = H.ttest_paired(df, "a", "b")
    ref = stats.ttest_rel(df["a"], df["b"])
    assert r["statistic"] == pytest.approx(ref.statistic) and r["p_value"] == pytest.approx(ref.pvalue)


def test_anova_known_example():
    # Exemple classique : 3 groupes, F = 9.0 calculé à la main
    df = pd.DataFrame({"y": [1, 2, 3, 4, 5, 6, 7, 8, 9], "g": list("AAABBBCCC")})
    r = H.anova_oneway(df, "y", "g")
    # SSB = 3*(2-5)^2*... : moyennes 2,5,8 ; SSB = 3*(9+0+9)=54 ; SSW = 3*2 = 6 -> F=(54/2)/(6/6)=27
    assert r["statistic"] == pytest.approx(27.0)
    assert r["df"] == {"between": 2, "within": 6}
    assert r["effect_size"]["value"] == pytest.approx(54 / 60)  # η² = SSB/SST


def test_mann_whitney_and_kruskal_run(two_groups):
    df, a, b = two_groups
    mw = H.mann_whitney(df, "y", "g")
    assert mw["p_value"] == pytest.approx(stats.mannwhitneyu(a, b, alternative="two-sided").pvalue)
    kw = H.kruskal_wallis(df, "y", "g")
    assert kw["p_value"] == pytest.approx(stats.kruskal(a, b).pvalue)


def test_chi2_known():
    df = pd.DataFrame({"a": ["x"] * 30 + ["y"] * 20 + ["x"] * 10 + ["y"] * 40,
                       "b": ["u"] * 50 + ["v"] * 50})
    r = H.chi2_independence(df, "a", "b")
    tab = pd.crosstab(df["a"], df["b"])
    ref = stats.chi2_contingency(tab)
    assert r["statistic"] == pytest.approx(ref[0]) and r["df"] == ref[2]
    assert 0 <= r["effect_size"]["value"] <= 1


def test_input_validation():
    df = pd.DataFrame({"y": [1, 2, 3, 4], "g": list("AABC")})
    with pytest.raises(H.AnalysisInputError):
        H.ttest_independent(df, "y", "g")  # 3 groupes
    with pytest.raises(H.AnalysisInputError):
        H.ttest_independent(df, "y", "nope")


def test_shapiro_levene():
    rng = np.random.default_rng(0)
    x = rng.normal(size=200)
    assert H.normality_shapiro(x)["p_value"] > 0.01
    assert H.levene([x, rng.normal(size=200)])["p_value"] > 0.001
    with pytest.raises(H.AnalysisInputError):
        H.normality_shapiro([1, 2])


# ---------- régression : vérité terrain connue ----------
def test_linear_regression_exact_line():
    x = np.arange(1, 21, dtype=float)
    rng = np.random.default_rng(1)
    df = pd.DataFrame({"x": x, "y": 3 + 2 * x + rng.normal(0, 0.5, 20)})
    r = regression.linear_regression(df, "y", ["x"])
    b = {c["term"]: c for c in r["coefficients"]}
    assert b["x"]["estimate"] == pytest.approx(2, abs=0.1)
    assert b["const"]["estimate"] == pytest.approx(3, abs=0.6)
    assert r["r2"] > 0.99 and r["r2_adj"] <= r["r2"]
    # cohérence interne : RMSE² = MSE, résidus de somme nulle avec constante
    assert r["rmse"] ** 2 == pytest.approx(r["mse"])
    assert sum(r["residuals"]["residuals"]) == pytest.approx(0, abs=1e-8)


def test_linear_matches_numpy_lstsq():
    rng = np.random.default_rng(5)
    X = rng.normal(size=(50, 2))
    y = 1 + X @ [1.5, -2.0] + rng.normal(0, 1, 50)
    df = pd.DataFrame({"y": y, "a": X[:, 0], "b": X[:, 1]})
    r = regression.linear_regression(df, "y", ["a", "b"])
    beta = np.linalg.lstsq(np.c_[np.ones(50), X], y, rcond=None)[0]
    est = [c["estimate"] for c in r["coefficients"]]
    assert est == pytest.approx(beta)
    assert set(r["vif"]) == {"a", "b"}


def test_vif_flags_collinearity():
    rng = np.random.default_rng(2)
    a = rng.normal(size=60)
    df = pd.DataFrame({"a": a, "b": a + rng.normal(0, 0.01, 60), "y": a + rng.normal(size=60)})
    r = regression.linear_regression(df, "y", ["a", "b"])
    assert any("Multicolinéarité" in w for w in r["warnings"])


def test_logistic_and_errors():
    rng = np.random.default_rng(3)
    x = rng.normal(size=300)
    y = (rng.random(300) < 1 / (1 + np.exp(-(0.5 + 2 * x)))).astype(int)
    r = regression.logistic_regression(pd.DataFrame({"x": x, "y": y}), "y", ["x"])
    bx = [c for c in r["coefficients"] if c["term"] == "x"][0]
    assert bx["estimate"] == pytest.approx(2, abs=0.6) and bx["odds_ratio"] > 1
    with pytest.raises(H.AnalysisInputError):
        regression.logistic_regression(pd.DataFrame({"x": x, "y": rng.integers(0, 3, 300)}), "y", ["x"])


def test_prediction_intervals_wider_than_ci():
    x = np.arange(30, dtype=float)
    df = pd.DataFrame({"x": x, "y": 1 + 0.5 * x + np.random.default_rng(9).normal(0, 1, 30)})
    p = regression.predict_linear(df, "y", ["x"], pd.DataFrame({"x": [10.0]}))[0]
    assert p["pi_upper"] - p["pi_lower"] > p["ci_upper"] - p["ci_lower"]


def test_ml_regression_and_classification_run():
    rng = np.random.default_rng(12)
    x = rng.normal(size=200)
    df = pd.DataFrame({
        "x": x,
        "category": np.where(x > 0, "haut", "bas"),
        "y": 2 + 3 * x + rng.normal(0, 0.2, 200),
        "label": (x > 0).astype(int),
    })
    regression_result = machine_learning.train_regression(
        df, "y", ["x", "category"], algorithm="random_forest", random_state=42)
    assert regression_result["n_train"] + regression_result["n_test"] == 200
    assert regression_result["metrics"]["r2"] > 0.9
    assert regression_result["cross_validation"]["folds"] == 3
    assert regression_result["cross_validation"]["metrics"]["rmse"]["mean"] > 0

    compared = machine_learning.compare_regression(df, "y", ["x", "category"], cv_folds=3)
    assert [model["algorithm"] for model in compared["models"]] == [
        "linear", "random_forest", "decision_tree",
    ]

    classification_result = machine_learning.train_classification(
        df, "label", ["x", "category"], algorithm="random_forest", random_state=42)
    assert classification_result["metrics"]["accuracy"] > 0.8
    assert len(classification_result["classes"]) == 2
    assert len(classification_result["confusion_matrix"]) == 2
    assert classification_result["cross_validation"]["metrics"]["f1"]["mean"] > 0.8


def test_ml_imputes_missing_features_and_rejects_empty_feature():
    x = np.arange(30, dtype=float)
    df = pd.DataFrame({"x": x, "y": 2 * x})
    df.loc[0, "x"] = np.nan
    result = machine_learning.train_regression(df, "y", ["x"], algorithm="linear")
    assert result["n_train"] + result["n_test"] == 30

    df["empty"] = np.nan
    with pytest.raises(H.AnalysisInputError, match="entièrement manquantes"):
        machine_learning.train_regression(df, "y", ["empty"], algorithm="linear")


# ---------- profilage & transformations ----------
def test_profile_detects_issues():
    df = pd.DataFrame({"a": [1, 2, 3, 100, 2, 3, 2, 1, 2, 3], "const": 1,
                       "txt": ["1", "2", "3", "4", "5", "6", "7", "8", "9", "x"]})
    df = pd.concat([df, df.iloc[[0]]])
    p = profiling.profile_dataframe(df)
    assert p["n_duplicate_rows"] == 1
    assert "const" in p["constant_columns"]
    col = {c["name"]: c for c in p["columns"]}
    assert col["a"]["outliers"]["count"] >= 1
    assert "format_warning" in col["txt"]


def test_transforms_do_not_mutate_original_and_replay():
    df = pd.DataFrame({"a": [1.0, None, 3.0, 3.0], "b": [1, 2, 3, 3]})
    original = df.copy()
    steps = [{"op": "drop_duplicates"}, {"op": "fill_missing", "params": {"column": "a", "strategy": "mean"}},
             {"op": "standardize", "params": {"columns": ["b"]}}]
    out = transforms.apply_steps(df, steps)
    pd.testing.assert_frame_equal(df, original)
    assert out["a"].isna().sum() == 0 and out["b"].mean() == pytest.approx(0, abs=1e-12)
    pd.testing.assert_frame_equal(out, transforms.apply_steps(df, steps))  # reproductible
    with pytest.raises(transforms.TransformError):
        transforms.apply_steps(df, [{"op": "rm -rf"}])


def test_normalize_column_names():
    from datainsight_engine.io import normalize_column_names
    df = pd.DataFrame([[1, 2, 3, 4]], columns=[" a ", "a", "", "a"])
    assert list(normalize_column_names(df).columns) == ["a", "a_2", "col_3", "a_3"]


# ---------- graphiques : données vérifiables ----------
from datainsight_engine import charts


def test_histogram_counts_sum_to_n_and_known_bins():
    df = pd.DataFrame({"x": [1, 2, 2, 3, 3, 3, 4, 4, 5, 10.0]})
    h = charts.histogram(df, "x", bins=3)
    assert sum(b["count"] for b in h["bins"]) == 10 == h["n"]
    assert h["bins"][0]["start"] == 1 and h["bins"][-1]["end"] == 10
    assert [b["count"] for b in h["bins"]] == [np.histogram(df["x"], bins=3)[0][i] for i in range(3)]
    with pytest.raises(H.AnalysisInputError):
        charts.histogram(pd.DataFrame({"t": ["a", "b"]}), "t")


def test_boxplot_known_quartiles_and_outlier():
    x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 100.0]
    b = charts.boxplot(pd.DataFrame({"v": x}), "v")["boxes"][0]
    assert b["q1"] == pytest.approx(3.25) and b["median"] == pytest.approx(5.5) and b["q3"] == pytest.approx(7.75)
    assert b["outliers"] == [100.0] and b["whisker_high"] == 9
    g = charts.boxplot(pd.DataFrame({"v": x, "g": list("AAAAABBBBB")}), "v", "g")
    assert [bx["label"] for bx in g["boxes"]] == ["A", "B"]


def test_bar_counts_and_scatter():
    df = pd.DataFrame({"c": list("aaabbc") + [None], "x": [1, 2, 3, 4, 5, 6, 7], "y": [2, 4, 6, 8, 10, 12, 14.0]})
    bc = charts.bar_counts(df, "c", top=2)
    assert bc["categories"][0] == {"label": "a", "count": 3} and bc["other_count"] == 1 and bc["n_missing"] == 1
    sc = charts.scatter(df, "x", "y")
    assert sc["pearson_r"] == pytest.approx(1.0) and sc["n_total"] == 7
    big = pd.DataFrame({"x": np.arange(10000.0), "y": np.arange(10000.0)})
    s2 = charts.scatter(big, "x", "y", max_points=100)
    assert s2["n_shown"] == 100 and s2["n_total"] == 10000
    assert s2 == charts.scatter(big, "x", "y", max_points=100)  # déterministe


# ---------- variable calculée ----------
def test_derive_whitelist_and_safety():
    df = pd.DataFrame({"a": [1.0, 4.0, 0.0, -1.0], "b": [2.0, 0.0, 5.0, 1.0]})
    out = transforms.apply_steps(df, [
        {"op": "derive", "params": {"name": "r", "func": "div", "a": "a", "b": "b"}},
        {"op": "derive", "params": {"name": "s", "func": "sqrt", "a": "a"}},
        {"op": "derive", "params": {"name": "t", "func": "mul", "a": "a", "b": 10}}])
    assert out["r"].iloc[0] == 0.5 and pd.isna(out["r"].iloc[1])  # /0 -> manquant, pas inf
    assert out["s"].iloc[1] == 2.0 and pd.isna(out["s"].iloc[3])  # sqrt(-1) -> manquant
    assert out["t"].tolist() == [10.0, 40.0, 0.0, -10.0]
    for bad in ({"name": "z", "func": "__import__('os')", "a": "a"}, {"name": "z", "func": "add", "a": "a", "b": "1+1"},
                {"name": "z", "func": "add", "a": "a", "b": [1]}, {"name": " ", "func": "abs", "a": "a"}):
        with pytest.raises((transforms.TransformError, KeyError)):
            transforms.apply_steps(df, [{"op": "derive", "params": bad}])
    assert list(df.columns) == ["a", "b"]  # original intact


# ---------- tests supplémentaires : recoupés avec SciPy / Statsmodels ----------
def test_tukey_matches_statsmodels():
    from statsmodels.stats.multicomp import pairwise_tukeyhsd
    rng = np.random.default_rng(7)
    df = pd.DataFrame({"y": np.r_[rng.normal(10, 2, 20), rng.normal(12, 2, 22), rng.normal(10.5, 2, 18)],
                       "g": ["A"] * 20 + ["B"] * 22 + ["C"] * 18})
    r = H.tukey_hsd(df, "y", "g")
    ref = pairwise_tukeyhsd(df["y"], df["g"], alpha=0.05)
    assert [p["p_value"] for p in r["pairs"]] == pytest.approx(list(ref.pvalues), abs=1e-3)  # même ordre (A-B, A-C, B-C)
    assert [p["mean_diff"] for p in r["pairs"]] == pytest.approx([-d for d in ref.meandiffs], abs=1e-9)  # statsmodels = b - a
    with pytest.raises(H.AnalysisInputError):
        H.tukey_hsd(df[df.g != "C"], "y", "g")


def test_wilcoxon_bartlett_levene_groups():
    df = pd.DataFrame({"a": [5.1, 6.2, 7.3, 8.1, 9.4, 6.6, 7.9, 8.8], "b": [4.0, 6.0, 6.5, 7.0, 7.7, 6.0, 7.0, 8.0]})
    w = H.wilcoxon_signed_rank(df, "a", "b")
    ref = stats.wilcoxon(df["a"], df["b"])
    assert w["p_value"] == pytest.approx(ref.pvalue) and w["effect_size"]["value"] == pytest.approx(1.0)  # tous positifs
    with pytest.raises(H.AnalysisInputError):
        H.wilcoxon_signed_rank(df.head(3), "a", "b")
    rng = np.random.default_rng(3)
    g = pd.DataFrame({"y": np.r_[rng.normal(0, 1, 40), rng.normal(0, 3, 40)], "g": ["A"] * 40 + ["B"] * 40})
    b = H.bartlett(g, "y", "g")
    assert b["p_value"] == pytest.approx(stats.bartlett(g.y[:40], g.y[40:]).pvalue) and b["decision"] == "Rejet de H0"
    assert H.levene_groups(g, "y", "g")["p_value"] == pytest.approx(stats.levene(g.y[:40], g.y[40:], center="median").pvalue)
