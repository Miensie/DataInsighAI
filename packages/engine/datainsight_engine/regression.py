"""Régression linéaire (OLS) et logistique, avec diagnostics."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
import statsmodels.api as sm
from scipy import stats
from statsmodels.stats.diagnostic import het_breuschpagan
from statsmodels.stats.outliers_influence import variance_inflation_factor
from statsmodels.stats.stattools import durbin_watson

from .hypothesis import AnalysisInputError


def _design(df: pd.DataFrame, target: str, features: list[str]):
    missing = [c for c in [target, *features] if c not in df.columns]
    if missing:
        raise AnalysisInputError(f"Colonnes introuvables : {missing}")
    if not features:
        raise AnalysisInputError("Au moins une variable explicative est requise.")
    sub = df[[target, *features]].dropna()
    n_dropped = len(df) - len(sub)
    X = pd.get_dummies(sub[features], drop_first=True, dtype=float)
    X = X.astype(float)
    return sub[target], X, n_dropped


def linear_regression(df: pd.DataFrame, target: str, features: list[str], confidence: float = 0.95,
                      alpha: float = 0.05) -> dict[str, Any]:
    y, X, n_dropped = _design(df, target, features)
    if not pd.api.types.is_numeric_dtype(y):
        raise AnalysisInputError("La variable cible doit être numérique.")
    y = y.astype(float)
    n, p = X.shape
    if n <= p + 1:
        raise AnalysisInputError(f"Observations insuffisantes ({n}) pour {p} prédicteurs.")
    Xc = sm.add_constant(X, has_constant="add")
    res = sm.OLS(y, Xc).fit()
    ci = res.conf_int(alpha=1 - confidence)
    coefs = [{
        "term": str(t), "estimate": float(res.params[t]), "std_error": float(res.bse[t]),
        "t": float(res.tvalues[t]), "p_value": float(res.pvalues[t]),
        "ci_lower": float(ci.loc[t, 0]), "ci_upper": float(ci.loc[t, 1]),
    } for t in res.params.index]

    resid = res.resid.to_numpy()
    fitted = res.fittedvalues.to_numpy()
    mse = float(np.mean(resid**2))
    nonzero = y.to_numpy() != 0
    mape = float(np.mean(np.abs(resid[nonzero] / y.to_numpy()[nonzero])) * 100) if nonzero.all() else None

    vif = None
    warnings: list[str] = []
    if p >= 2:
        vif = {str(c): float(variance_inflation_factor(Xc.values, i)) for i, c in enumerate(Xc.columns) if c != "const"}
        high = [c for c, v in vif.items() if v > 10]
        if high:
            warnings.append(f"Multicolinéarité forte (VIF > 10) : {high}")

    bp = het_breuschpagan(resid, Xc.values)
    shapiro_p = float(stats.shapiro(resid)[1]) if 3 <= n <= 5000 else None
    infl = res.get_influence()
    cooks = infl.cooks_distance[0]
    thr = 4 / n
    influential = [int(i) for i in np.where(cooks > thr)[0]]
    if shapiro_p is not None and shapiro_p < alpha:
        warnings.append("Résidus non normaux (Shapiro-Wilk) : prudence sur les IC et p-values.")
    if bp[1] < alpha:
        warnings.append("Hétéroscédasticité détectée (Breusch-Pagan).")
    if n < 10 * p:
        warnings.append("Moins de 10 observations par prédicteur : modèle potentiellement instable.")

    return {
        "model": "Régression linéaire (MCO)",
        "n": int(n), "n_dropped_missing": int(n_dropped), "n_predictors": int(p),
        "r2": float(res.rsquared), "r2_adj": float(res.rsquared_adj),
        "rmse": float(np.sqrt(mse)), "mae": float(np.mean(np.abs(resid))), "mse": mse, "mape_percent": mape,
        "residual_std_error": float(np.sqrt(res.scale)), "df_resid": int(res.df_resid),
        "f_statistic": float(res.fvalue), "f_p_value": float(res.f_pvalue),
        "coefficients": coefs, "vif": vif,
        "diagnostics": {
            "durbin_watson": float(durbin_watson(resid)),
            "breusch_pagan": {"lm_stat": float(bp[0]), "p_value": float(bp[1])},
            "shapiro_residuals_p": shapiro_p,
            "cooks_threshold": thr, "influential_observations": influential[:50],
        },
        "residuals": {"fitted": fitted.tolist(), "residuals": resid.tolist()},
        "warnings": warnings,
        "notes": ["R² mesuré sur les données d'ajustement (pas une performance prédictive) ; "
                  "corrélation n'implique pas causalité."],
    }


def logistic_regression(df: pd.DataFrame, target: str, features: list[str], confidence: float = 0.95) -> dict[str, Any]:
    y, X, n_dropped = _design(df, target, features)
    classes = sorted(pd.unique(y))
    if len(classes) != 2:
        raise AnalysisInputError(f"La cible doit avoir exactement 2 classes ({len(classes)} trouvées).")
    y01 = (y == classes[1]).astype(float)
    n, p = X.shape
    if n <= p + 1:
        raise AnalysisInputError("Observations insuffisantes.")
    Xc = sm.add_constant(X, has_constant="add")
    try:
        res = sm.Logit(y01, Xc).fit(disp=0)
    except Exception as e:  # séparation parfaite, matrice singulière…
        raise AnalysisInputError(f"Ajustement impossible (séparation parfaite ou colinéarité ?) : {e}") from e
    ci = res.conf_int(alpha=1 - confidence)
    coefs = [{
        "term": str(t), "estimate": float(res.params[t]), "odds_ratio": float(np.exp(res.params[t])),
        "std_error": float(res.bse[t]), "z": float(res.tvalues[t]), "p_value": float(res.pvalues[t]),
        "or_ci_lower": float(np.exp(ci.loc[t, 0])), "or_ci_upper": float(np.exp(ci.loc[t, 1])),
    } for t in res.params.index]
    return {
        "model": "Régression logistique", "positive_class": str(classes[1]), "negative_class": str(classes[0]),
        "n": int(n), "n_dropped_missing": int(n_dropped),
        "pseudo_r2_mcfadden": float(res.prsquared), "llf": float(res.llf), "aic": float(res.aic),
        "converged": bool(res.mle_retvals.get("converged", True)),
        "coefficients": coefs,
        "notes": ["La classe positive est la seconde par ordre trié ; performances de classification "
                  "à évaluer sur un jeu de test séparé (module ML)."],
    }


def predict_linear(df_train: pd.DataFrame, target: str, features: list[str], new_data: pd.DataFrame,
                   alpha: float = 0.05) -> list[dict[str, float]]:
    """Prédictions avec intervalle de confiance de la moyenne et intervalle de prédiction."""
    y, X, _ = _design(df_train, target, features)
    res = sm.OLS(y.astype(float), sm.add_constant(X, has_constant="add")).fit()
    Xn = pd.get_dummies(new_data[features], drop_first=True, dtype=float).reindex(columns=X.columns, fill_value=0.0)
    frame = res.get_prediction(sm.add_constant(Xn, has_constant="add")).summary_frame(alpha=alpha)
    return [{"prediction": float(r["mean"]), "ci_lower": float(r["mean_ci_lower"]), "ci_upper": float(r["mean_ci_upper"]),
             "pi_lower": float(r["obs_ci_lower"]), "pi_upper": float(r["obs_ci_upper"])} for _, r in frame.iterrows()]
