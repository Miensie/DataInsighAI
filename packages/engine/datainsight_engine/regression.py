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
from datainsight_engine.i18n import T, TF


def _design(df: pd.DataFrame, target: str, features: list[str]):
    missing = [c for c in [target, *features] if c not in df.columns]
    if missing:
        raise AnalysisInputError(TF("Colonnes introuvables : {0}", missing))
    if not features:
        raise AnalysisInputError(T("Au moins une variable explicative est requise."))
    sub = df[[target, *features]].dropna()
    n_dropped = len(df) - len(sub)
    X = pd.get_dummies(sub[features], drop_first=True, dtype=float)
    X = X.astype(float)
    return sub[target], X, n_dropped


def linear_regression(df: pd.DataFrame, target: str, features: list[str], confidence: float = 0.95,
                      alpha: float = 0.05) -> dict[str, Any]:
    y, X, n_dropped = _design(df, target, features)
    if not pd.api.types.is_numeric_dtype(y):
        raise AnalysisInputError(T("La variable cible doit être numérique."))
    y = y.astype(float)
    n, p = X.shape
    if n <= p + 1:
        raise AnalysisInputError(TF("Observations insuffisantes ({0}) pour {1} prédicteurs.", n, p))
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
            warnings.append(TF("Multicolinéarité forte (VIF > 10) : {0}", high))

    bp = het_breuschpagan(resid, Xc.values)
    shapiro_p = float(stats.shapiro(resid)[1]) if 3 <= n <= 5000 else None
    infl = res.get_influence()
    cooks = infl.cooks_distance[0]
    thr = 4 / n
    influential = [int(i) for i in np.where(cooks > thr)[0]]
    if shapiro_p is not None and shapiro_p < alpha:
        warnings.append(T("Résidus non normaux (Shapiro-Wilk) : prudence sur les IC et p-values."))
    if bp[1] < alpha:
        warnings.append(T("Hétéroscédasticité détectée (Breusch-Pagan)."))
    if n < 10 * p:
        warnings.append(T("Moins de 10 observations par prédicteur : modèle potentiellement instable."))

    return {
        "model": T("Régression linéaire (MCO)"),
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
        "notes": [T("R² mesuré sur les données d'ajustement (pas une performance prédictive) ; corrélation n'implique pas causalité.")],
    }


def logistic_regression(df: pd.DataFrame, target: str, features: list[str], confidence: float = 0.95) -> dict[str, Any]:
    y, X, n_dropped = _design(df, target, features)
    classes = sorted(pd.unique(y))
    if len(classes) != 2:
        raise AnalysisInputError(TF("La cible doit avoir exactement 2 classes ({0} trouvées).", len(classes)))
    y01 = (y == classes[1]).astype(float)
    n, p = X.shape
    if n <= p + 1:
        raise AnalysisInputError(T("Observations insuffisantes."))
    Xc = sm.add_constant(X, has_constant="add")
    try:
        res = sm.Logit(y01, Xc).fit(disp=0)
    except Exception as e:  # séparation parfaite, matrice singulière…
        raise AnalysisInputError(TF("Ajustement impossible (séparation parfaite ou colinéarité ?) : {0}", e)) from e
    ci = res.conf_int(alpha=1 - confidence)
    coefs = [{
        "term": str(t), "estimate": float(res.params[t]), "odds_ratio": float(np.exp(res.params[t])),
        "std_error": float(res.bse[t]), "z": float(res.tvalues[t]), "p_value": float(res.pvalues[t]),
        "or_ci_lower": float(np.exp(ci.loc[t, 0])), "or_ci_upper": float(np.exp(ci.loc[t, 1])),
    } for t in res.params.index]
    return {
        "model": T("Régression logistique"), "positive_class": str(classes[1]), "negative_class": str(classes[0]),
        "n": int(n), "n_dropped_missing": int(n_dropped),
        "pseudo_r2_mcfadden": float(res.prsquared), "llf": float(res.llf), "aic": float(res.aic),
        "converged": bool(res.mle_retvals.get("converged", True)),
        "coefficients": coefs,
        "notes": [T("La classe positive est la seconde par ordre trié ; performances de classification à évaluer sur un jeu de test séparé (module ML).")],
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


def polynomial_regression(df: pd.DataFrame, target: str, feature: str, degree: int = 2, confidence: float = 0.95) -> dict[str, Any]:
    """Régression polynomiale à une variable. x est centré sur sa moyenne avant d'élever aux puissances
    (réduit la colinéarité artificielle entre x, x², x³ ; le coefficient du terme de plus haut degré est inchangé)."""
    if not 2 <= degree <= 5:
        raise AnalysisInputError(T("Le degré doit être compris entre 2 et 5."))
    if feature == target:
        raise AnalysisInputError(T("La variable explicative et la cible doivent être différentes."))
    for c in (feature, target):
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
        if not pd.api.types.is_numeric_dtype(df[c]):
            raise AnalysisInputError(TF("La variable « {0} » doit être numérique.", c))
    sub = df[[feature, target]].dropna().astype(float)
    if sub[feature].nunique() <= degree:
        raise AnalysisInputError(TF("Il faut plus de {0} valeurs distinctes de « {1} » pour un polynôme de degré {2}.", degree, feature, degree))
    mean_x = float(sub[feature].mean())
    xc = sub[feature] - mean_x
    names = [TF("{0} (centré)", feature)] + [TF("{0} (centré)^{1}", feature, k) for k in range(2, degree + 1)]
    design = pd.DataFrame({names[k - 1]: xc**k for k in range(1, degree + 1)})
    work = design.assign(__y__=sub[target].to_numpy())
    res = linear_regression(work, "__y__", names, confidence)
    res["model"] = TF("Régression polynomiale (degré {0})", degree)
    res["n_dropped_missing"] = int(len(df) - len(sub))
    res["polynomial"] = {"feature": feature, "target": target, "degree": degree, "centered_on": mean_x}

    ols = sm.OLS(sub[target].to_numpy(), sm.add_constant(design, has_constant="add")).fit()
    grid = np.linspace(float(sub[feature].min()), float(sub[feature].max()), 100)
    gx = grid - mean_x
    gdesign = pd.DataFrame({names[k - 1]: gx**k for k in range(1, degree + 1)})
    fr = ols.get_prediction(sm.add_constant(gdesign, has_constant="add")).summary_frame(alpha=1 - confidence)
    idx = np.linspace(0, len(sub) - 1, min(len(sub), 2000)).astype(int)
    res["curve"] = {"x": grid.tolist(), "fit": fr["mean"].tolist(), "ci_lower": fr["mean_ci_lower"].tolist(),
                    "ci_upper": fr["mean_ci_upper"].tolist(), "confidence": confidence,
                    "points": {"x": sub[feature].to_numpy()[idx].tolist(), "y": sub[target].to_numpy()[idx].tolist()}}
    res["warnings"] = list(res["warnings"]) + [
        T("Ne pas extrapoler hors de l'intervalle observé : un polynôme diverge rapidement."),
        *([T("Degré ≥ 4 : risque élevé de surajustement ; comparer avec un degré plus faible.")] if degree >= 4 else []),
    ]
    return res


def regularized_regression(df: pd.DataFrame, target: str, features: list[str], method: str = "ridge",
                           cv_folds: int = 5, random_state: int = 42) -> dict[str, Any]:
    """Ridge, Lasso ou Elastic Net. Variables standardisées ; hyperparamètres choisis par validation croisée."""
    from sklearn.linear_model import ElasticNetCV, LassoCV, Ridge
    from sklearn.model_selection import GridSearchCV, KFold
    from sklearn.preprocessing import StandardScaler

    if method not in {"ridge", "lasso", "elastic_net"}:
        raise AnalysisInputError(T("Méthode inconnue (ridge, lasso ou elastic_net)."))
    if not 3 <= cv_folds <= 10:
        raise AnalysisInputError(T("Le nombre de plis doit être compris entre 3 et 10."))
    y, X, n_dropped = _design(df, target, features)
    if not pd.api.types.is_numeric_dtype(y):
        raise AnalysisInputError(T("La variable cible doit être numérique."))
    y = y.astype(float)
    n, p = X.shape
    if n < max(10, 2 * cv_folds):
        raise AnalysisInputError(TF("Observations insuffisantes ({0}) pour {1} plis.", n, cv_folds))
    if (X.std(ddof=0) == 0).any():
        raise AnalysisInputError(T("Une variable explicative est constante."))
    if y.std(ddof=0) == 0:
        raise AnalysisInputError(T("La variable cible est constante."))

    scaler = StandardScaler().fit(X)
    Xs = scaler.transform(X)
    cv = KFold(n_splits=cv_folds, shuffle=True, random_state=random_state)
    l1_ratio = None
    if method == "ridge":
        gs = GridSearchCV(Ridge(), {"alpha": np.logspace(-3, 3, 50)}, cv=cv, scoring="neg_mean_squared_error").fit(Xs, y)
        model, alpha, cv_mse = gs.best_estimator_, float(gs.best_params_["alpha"]), float(-gs.best_score_)
    elif method == "lasso":
        model = LassoCV(cv=cv, random_state=random_state, max_iter=20000).fit(Xs, y)
        alpha, cv_mse = float(model.alpha_), float(model.mse_path_.mean(axis=-1).min())
    else:
        model = ElasticNetCV(l1_ratio=[0.1, 0.5, 0.7, 0.9, 0.95, 0.99, 1.0], cv=cv, random_state=random_state,
                             max_iter=20000).fit(Xs, y)
        alpha, l1_ratio, cv_mse = float(model.alpha_), float(model.l1_ratio_), float(model.mse_path_.mean(axis=-1).min())

    coef_std = np.asarray(model.coef_, dtype=float)
    coef_orig = coef_std / scaler.scale_
    intercept = float(model.intercept_ - np.sum(coef_std * scaler.mean_ / scaler.scale_))
    pred = Xs @ coef_std + model.intercept_
    resid = y.to_numpy() - pred
    var_y = float(np.var(y.to_numpy()))
    nonzero = int(np.sum(np.abs(coef_std) > 1e-12))
    warnings = []
    if method != "ridge" and nonzero == 0:
        warnings.append(T("Tous les coefficients sont nuls : aucune variable ne prédit mieux que la moyenne."))
    if p > n:
        warnings.append(T("Plus de variables que d'observations : résultats à interpréter avec prudence."))
    return {
        "model": {"ridge": T("Régression Ridge"), "lasso": T("Régression Lasso"), "elastic_net": T("Régression Elastic Net")}[method],
        "method": method, "n": int(n), "n_dropped_missing": int(n_dropped), "n_features": int(p), "n_nonzero": nonzero,
        "alpha": alpha, "l1_ratio": l1_ratio, "cv_folds": cv_folds, "intercept": intercept,
        "r2_train": float(1 - np.sum(resid**2) / np.sum((y.to_numpy() - y.mean()) ** 2)),
        "rmse_train": float(np.sqrt(np.mean(resid**2))),
        "cv_rmse": float(np.sqrt(cv_mse)), "cv_r2_approx": float(1 - cv_mse / var_y),
        "coefficients": [{"term": str(t), "coef_standardized": float(cs), "coef_original": float(co), "selected": bool(abs(cs) > 1e-12)}
                         for t, cs, co in zip(X.columns, coef_std, coef_orig)],
        "warnings": warnings,
        "notes": [T("Variables standardisées avant ajustement : les coefficients standardisés sont comparables entre eux."),
                  T("Pas de p-values ni d'intervalles de confiance : l'inférence classique n'est pas valide après pénalisation."),
                  T("Le R² de validation croisée est approximatif et légèrement optimiste (le paramètre est choisi sur les mêmes plis).")],
    }
