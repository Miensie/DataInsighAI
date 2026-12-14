"""Libellés français des clés produites par le moteur (affichage uniquement)."""
KIND_LABELS = {
    "descriptive": "Statistiques descriptives", "correlation": "Corrélations", "normality": "Test de normalité (Shapiro-Wilk)",
    "lilliefors": "Test de normalité (Lilliefors)", "ttest_independent": "Test t pour échantillons indépendants",
    "ttest_paired": "Test t apparié", "anova_oneway": "ANOVA à un facteur", "welch_anova": "ANOVA de Welch",
    "anova_twoway": "ANOVA à deux facteurs", "tukey_hsd": "Comparaisons multiples de Tukey",
    "mann_whitney": "Test de Mann-Whitney", "wilcoxon": "Test de Wilcoxon", "kruskal_wallis": "Test de Kruskal-Wallis",
    "friedman": "Test de Friedman", "chi2": "Test du khi-deux d'indépendance", "levene": "Test de Levene",
    "bartlett": "Test de Bartlett", "linear_regression": "Régression linéaire", "logistic_regression": "Régression logistique",
    "polynomial_regression": "Régression polynomiale", "regularized_regression": "Régression régularisée",
    "ml_regression": "Machine Learning — régression", "ml_classification": "Machine Learning — classification",
}
METHOD_NOTES = {
    "ttest_independent": "Calcul : scipy.stats.ttest_ind.", "anova_oneway": "Calcul : scipy.stats.f_oneway.",
    "anova_twoway": "Calcul : statsmodels (sommes des carrés de type II).",
    "linear_regression": "Calcul : statsmodels OLS.", "logistic_regression": "Calcul : statsmodels Logit.",
    "ml_regression": "Calcul : scikit-learn, échantillon de test tenu à l'écart et validation croisée.",
    "ml_classification": "Calcul : scikit-learn, échantillon de test tenu à l'écart et validation croisée.",
}
_LABELS = {
    "n": "n", "n_missing": "Manquants", "mean": "Moyenne", "median": "Médiane", "std": "Écart-type", "min": "Min",
    "max": "Max", "q1": "Q1", "q3": "Q3", "cv": "CV", "skewness": "Asymétrie", "kurtosis_excess": "Aplatissement",
    "statistic": "Statistique", "p_value": "p-value", "alpha": "Seuil α", "df": "ddl", "df.between": "ddl inter",
    "df.within": "ddl intra", "effect_size.name": "Taille d'effet", "effect_size.value": "Valeur de l'effet",
    "effect_size.magnitude": "Ampleur", "r2": "R²", "r2_adj": "R² ajusté", "rmse": "RMSE", "mae": "MAE", "mse": "MSE",
    "mape_percent": "MAPE (%)", "f_statistic": "F", "f_p_value": "p-value (F)", "n_predictors": "Prédicteurs",
    "n_dropped_missing": "Exclus (manquants)", "residual_std_error": "Erreur-type résiduelle", "df_resid": "ddl résiduels",
    "coefficients": "Coefficients", "term": "Terme", "estimate": "Estimation", "std_error": "Erreur-type", "t": "t",
    "ci_lower": "IC bas", "ci_upper": "IC haut", "vif": "VIF", "normality": "normalité", "homogeneity": "homogénéité des variances",
    "comparisons": "Comparaisons", "models": "Modèles", "feature_importance": "Importance des variables",
    "importance": "Importance", "name": "Nom", "algorithm": "Algorithme", "n_train": "n apprentissage", "n_test": "n test",
    "diagnostics.durbin_watson": "Durbin-Watson", "diagnostics.breusch_pagan.lm_stat": "Breusch-Pagan (statistique)",
    "diagnostics.breusch_pagan.p_value": "Breusch-Pagan (p-value)", "diagnostics.shapiro_residuals_p": "Shapiro (résidus, p-value)",
    "diagnostics.cooks_threshold": "Seuil de Cook", "effect_size": "Taille d'effet", "odds_ratios": "Odds ratios", "pseudo_r2": "Pseudo-R²",
}


def label(key: str) -> str:
    return _LABELS.get(key, key.replace("_", " ").replace(".", " · "))
