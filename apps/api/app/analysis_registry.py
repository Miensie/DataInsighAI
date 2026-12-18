"""Registre des analyses autorisées. Seules ces méthodes whitelistées sont exécutables
(aucun code fourni par l'utilisateur). Les calculs sont faits par datainsight_engine."""
from __future__ import annotations

from typing import Any, Callable

import pandas as pd
from pydantic import BaseModel, ConfigDict, Field

from datainsight_engine import chemometrics, descriptive, doe, forecasting, hypothesis as H, machine_learning, multivariate, quality, regression
from datainsight_engine.i18n import T, TF


class _P(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DescriptiveParams(_P):
    columns: list[str] | None = None
    confidence: float = Field(0.95, gt=0.5, lt=1)


class CorrelationParams(_P):
    columns: list[str] | None = None
    method: str = "pearson"


class NormalityParams(_P):
    column: str
    alpha: float = Field(0.05, gt=0, lt=1)


class GroupTestParams(_P):
    value: str
    group: str
    alpha: float = Field(0.05, gt=0, lt=1)


class TTestParams(GroupTestParams):
    equal_var: bool = False
    confidence: float = Field(0.95, gt=0.5, lt=1)


class PairedParams(_P):
    col_a: str
    col_b: str
    alpha: float = Field(0.05, gt=0, lt=1)


class Chi2Params(_P):
    col_a: str
    col_b: str
    alpha: float = Field(0.05, gt=0, lt=1)


class RegressionParams(_P):
    target: str
    features: list[str] = Field(min_length=1, max_length=50)
    confidence: float = Field(0.95, gt=0.5, lt=1)


class MLParams(_P):
    target: str
    features: list[str] = Field(min_length=1, max_length=50)
    algorithm: str
    test_size: float = Field(0.2, gt=0.05, lt=0.5)
    random_state: int = Field(42, ge=0, le=2147483647)
    cv_folds: int = Field(3, ge=2, le=10)


class TwoWayParams(_P):
    value: str
    factor_a: str
    factor_b: str
    alpha: float = Field(0.05, gt=0, lt=1)


class FriedmanParams(_P):
    columns: list[str] = Field(min_length=3, max_length=30)
    alpha: float = Field(0.05, gt=0, lt=1)


class PolynomialParams(_P):
    target: str
    feature: str
    degree: int = Field(2, ge=2, le=5)
    confidence: float = Field(0.95, gt=0.5, lt=1)


class RegularizedParams(_P):
    target: str
    features: list[str] = Field(min_length=1, max_length=100)
    method: str = "ridge"
    cv_folds: int = Field(5, ge=3, le=10)
    random_state: int = Field(42, ge=0, le=2147483647)


def _lilliefors(df, p: NormalityParams):
    if p.column not in df.columns:
        raise H.AnalysisInputError(TF("Colonne introuvable : {0}", p.column))
    return H.normality_lilliefors(df[p.column], p.alpha)


def _normality(df, p: NormalityParams):
    if p.column not in df.columns:
        raise H.AnalysisInputError(TF("Colonne introuvable : {0}", p.column))
    return H.normality_shapiro(df[p.column], p.alpha)


def _downsample_residuals(res: dict[str, Any], max_points: int = 5000) -> dict[str, Any]:
    r = res.get("residuals")
    if r and len(r["fitted"]) > max_points:
        step = len(r["fitted"]) / max_points
        idx = [int(i * step) for i in range(max_points)]
        res["residuals"] = {"fitted": [r["fitted"][i] for i in idx], "residuals": [r["residuals"][i] for i in idx],
                            "downsampled_from": len(r["fitted"])}
    return res


class PCAAnalysisParams(_P):
    columns: list[str] | None = Field(None, min_length=2, max_length=50)
    n_components: int | None = Field(None, ge=1, le=20)


class PLSParams(_P):
    target: str
    features: list[str] = Field(min_length=2, max_length=200)
    n_components: int | None = Field(None, ge=1, le=10)
    cv_folds: int = Field(5, ge=3, le=10)


class AccuracyParams(_P):
    level: str
    series: str
    reference: str
    response: str
    plan: str | None = None
    calibration_value: str | None = Field(None, max_length=100)
    model: str = "linear_simple"
    beta: float = Field(0.80, ge=0.5, le=0.99)
    lam: float = Field(0.10, gt=0, lt=1)
    method_name: str | None = Field(None, max_length=200)
    material: str | None = Field(None, max_length=200)
    unit: str | None = Field(None, max_length=40)


class KMeansParams(_P):
    columns: list[str] | None = Field(None, min_length=1, max_length=50)
    k: int = Field(3, ge=2, le=15)
    standardize: bool = True
    random_state: int = Field(42, ge=0, le=2147483647)


class HierarchicalParams(_P):
    columns: list[str] | None = Field(None, min_length=1, max_length=50)
    k: int = Field(3, ge=2, le=15)
    method: str = Field("ward", pattern="^(ward|average|complete|single)$")
    standardize: bool = True


class ForecastParams(_P):
    date: str
    value: str
    horizon: int = Field(12, ge=1, le=60)
    freq: str = Field("auto", pattern="^(auto|D|W|M|Q|Y)$")
    aggregation: str = Field("sum", pattern="^(sum|mean)$")
    confidence: float = Field(0.95, ge=0.8, le=0.99)


class ControlChartParams(_P):
    value: str
    chart: str = Field("auto", pattern="^(auto|imr|xbar_r|xbar_s|p|np|c|u)$")
    subgroup: str | None = None
    size: str | None = None


class CapabilityParams(_P):
    value: str
    lsl: float | None = None
    usl: float | None = None
    target: float | None = None
    subgroup: str | None = None


class GageRRParams(_P):
    part: str
    operator: str
    value: str
    tolerance: float | None = Field(None, gt=0)


class DOEParams(_P):
    factors: list[str] = Field(min_length=2, max_length=7)
    response: str
    alpha: float = Field(0.05, gt=0, lt=0.5)


class ParetoParams(_P):
    category: str
    weight: str | None = None
    threshold: float = Field(0.8, ge=0.5, le=0.95)


REGISTRY: dict[str, tuple[type[_P], Callable[[pd.DataFrame, Any], dict]]] = {
    "descriptive": (DescriptiveParams, lambda df, p: descriptive.describe_dataframe(df, p.columns, p.confidence)),
    "correlation": (CorrelationParams, lambda df, p: descriptive.correlation_matrix(df, p.columns, p.method)),
    "normality": (NormalityParams, _normality),
    "ttest_independent": (TTestParams, lambda df, p: H.ttest_independent(df, p.value, p.group, p.equal_var, p.alpha, confidence=p.confidence)),
    "ttest_paired": (PairedParams, lambda df, p: H.ttest_paired(df, p.col_a, p.col_b, p.alpha)),
    "anova_oneway": (GroupTestParams, lambda df, p: H.anova_oneway(df, p.value, p.group, p.alpha)),
    "mann_whitney": (GroupTestParams, lambda df, p: H.mann_whitney(df, p.value, p.group, p.alpha)),
    "kruskal_wallis": (GroupTestParams, lambda df, p: H.kruskal_wallis(df, p.value, p.group, p.alpha)),
    "wilcoxon": (PairedParams, lambda df, p: H.wilcoxon_signed_rank(df, p.col_a, p.col_b, p.alpha)),
    "bartlett": (GroupTestParams, lambda df, p: H.bartlett(df, p.value, p.group, p.alpha)),
    "levene": (GroupTestParams, lambda df, p: H.levene_groups(df, p.value, p.group, p.alpha)),
    "tukey_hsd": (GroupTestParams, lambda df, p: H.tukey_hsd(df, p.value, p.group, p.alpha)),
    "welch_anova": (GroupTestParams, lambda df, p: H.anova_welch(df, p.value, p.group, p.alpha)),
    "anova_twoway": (TwoWayParams, lambda df, p: H.anova_twoway(df, p.value, p.factor_a, p.factor_b, p.alpha)),
    "friedman": (FriedmanParams, lambda df, p: H.friedman_test(df, p.columns, p.alpha)),
    "lilliefors": (NormalityParams, _lilliefors),
    "polynomial_regression": (PolynomialParams, lambda df, p: _downsample_residuals(regression.polynomial_regression(df, p.target, p.feature, p.degree, p.confidence))),
    "regularized_regression": (RegularizedParams, lambda df, p: regression.regularized_regression(df, p.target, p.features, p.method, p.cv_folds, p.random_state)),
    "chi2": (Chi2Params, lambda df, p: H.chi2_independence(df, p.col_a, p.col_b, p.alpha)),
    "linear_regression": (RegressionParams, lambda df, p: _downsample_residuals(regression.linear_regression(df, p.target, p.features, p.confidence))),
    "logistic_regression": (RegressionParams, lambda df, p: regression.logistic_regression(df, p.target, p.features, p.confidence)),
    "pca_analysis": (PCAAnalysisParams, lambda df, p: multivariate.pca_analysis(df, p.columns, p.n_components)),
    "kmeans": (KMeansParams, lambda df, p: multivariate.kmeans_analysis(df, p.columns, p.k, p.standardize, p.random_state)),
    "hierarchical_clustering": (HierarchicalParams, lambda df, p: multivariate.hierarchical_analysis(df, p.columns, p.k, p.method, p.standardize)),
    "control_chart": (ControlChartParams, lambda df, p: quality.control_chart(df, p.value, p.chart, p.subgroup, p.size)),
    "capability": (CapabilityParams, lambda df, p: quality.capability(df, p.value, p.lsl, p.usl, p.target, p.subgroup)),
    "pls_regression": (PLSParams, lambda df, p: chemometrics.pls_regression(df, p.target, p.features, p.n_components, p.cv_folds)),
    "accuracy_profile": (AccuracyParams, lambda df, p: chemometrics.accuracy_profile(
        df, p.level, p.series, p.reference, p.response, p.plan, p.calibration_value, p.model, p.beta, p.lam,
        p.method_name, p.material, p.unit)),
    "gage_rr": (GageRRParams, lambda df, p: quality.gage_rr(df, p.part, p.operator, p.value, p.tolerance)),
    "doe_factorial": (DOEParams, lambda df, p: doe.analyze_factorial(df, p.factors, p.response, p.alpha)),
    "pareto": (ParetoParams, lambda df, p: quality.pareto(df, p.category, p.weight, p.threshold)),
    "forecast": (ForecastParams, lambda df, p: forecasting.forecast(df, p.date, p.value, p.horizon, p.freq, p.aggregation, p.confidence)),
    "ml_regression": (MLParams, lambda df, p: machine_learning.compare_regression(
        df, p.target, p.features, p.test_size, p.random_state, p.cv_folds)
        if p.algorithm == "compare" else machine_learning.train_regression(
            df, p.target, p.features, p.algorithm, p.test_size, p.random_state, p.cv_folds)),
    "ml_classification": (MLParams, lambda df, p: machine_learning.compare_classification(
        df, p.target, p.features, p.test_size, p.random_state, p.cv_folds)
        if p.algorithm == "compare" else machine_learning.train_classification(
            df, p.target, p.features, p.algorithm, p.test_size, p.random_state, p.cv_folds)),
}
