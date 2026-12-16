"""Libellés français des clés produites par le moteur (affichage uniquement)."""
from datainsight_engine.i18n import T, TF
KIND_LABELS = {
    "descriptive": "Statistiques descriptives", "correlation": "Corrélations", "normality": "Test de normalité (Shapiro-Wilk)",
    "lilliefors": "Test de normalité (Lilliefors)", "ttest_independent": "Test t pour échantillons indépendants",
    "ttest_paired": "Test t apparié", "anova_oneway": "ANOVA à un facteur", "welch_anova": "ANOVA de Welch",
    "anova_twoway": "ANOVA à deux facteurs", "tukey_hsd": "Comparaisons multiples de Tukey",
    "mann_whitney": "Test de Mann-Whitney", "wilcoxon": "Test de Wilcoxon", "kruskal_wallis": "Test de Kruskal-Wallis",
    "friedman": "Test de Friedman", "chi2": "Test du khi-deux d'indépendance", "levene": "Test de Levene",
    "bartlett": "Test de Bartlett", "linear_regression": "Régression linéaire", "logistic_regression": "Régression logistique",
    "polynomial_regression": "Régression polynomiale", "regularized_regression": "Régression régularisée",
    "ml_regression": "Machine Learning - régression", "ml_classification": "Machine Learning - classification",
    "pca_analysis": "Analyse en composantes principales (ACP)", "kmeans": "Classification k-means",
    "hierarchical_clustering": "Classification ascendante hiérarchique (CAH)",
    "forecast": "Prévision (lissage exponentiel ETS)",
    "control_chart": "Carte de contrôle (SPC)", "capability": "Étude de capabilité", "pareto": "Diagramme de Pareto",
    "gage_rr": "Étude R&R du système de mesure (ANOVA)",
    "doe_factorial": "Plan d'expériences factoriel 2^k",
}
METHOD_NOTES = {
    "ttest_independent": "Calcul : scipy.stats.ttest_ind.", "anova_oneway": "Calcul : scipy.stats.f_oneway.",
    "anova_twoway": "Calcul : statsmodels (sommes des carrés de type II).",
    "linear_regression": "Calcul : statsmodels OLS.", "logistic_regression": "Calcul : statsmodels Logit.",
    "ml_regression": "Calcul : scikit-learn, échantillon de test tenu à l'écart et validation croisée.",
    "ml_classification": "Calcul : scikit-learn, échantillon de test tenu à l'écart et validation croisée.",
    "pca_analysis": "Calcul : décomposition en valeurs singulières (numpy) des variables centrées-réduites.",
    "kmeans": "Calcul : scikit-learn KMeans (10 initialisations), silhouette moyenne.",
    "hierarchical_clustering": "Calcul : scipy.cluster.hierarchy (linkage), corrélation cophénétique.",
    "control_chart": "Calcul : limites de Shewhart à ± 3 σ (constantes d2, d3, c4), règles de Nelson.",
    "capability": "Calcul : σ intra (étendue mobile ou écart-type regroupé) pour Cp/Cpk, σ global pour Pp/Ppk.",
    "doe_factorial": "Calcul : moindres carrés sur facteurs codés (-1/+1), effet = 2 × coefficient ; test t ou méthode de Lenth.",
    "gage_rr": "Calcul : ANOVA croisée pièces × opérateurs (AIAG MSA), interaction regroupée si p > 0,25.",
    "forecast": "Calcul : statsmodels ETSModel (erreur additive), modèle choisi par AICc, contrôle sur les dernières périodes.",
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
    "components": "Valeurs propres", "component": "Composante", "eigenvalue": "Valeur propre",
    "variance_pct": "Variance (%)", "cumulative_pct": "Variance cumulée (%)", "loadings": "Corrélations variables–composantes",
    "contributions": "Contributions (%)", "variable": "Variable", "kaiser_components": "Composantes retenues (Kaiser)",
    "clusters": "Groupes", "cluster": "Groupe", "size": "Effectif", "silhouette": "Silhouette moyenne",
    "inertia": "Inertie intra-groupes", "elbow": "Choix du nombre de groupes", "k": "Nombre de groupes",
    "cophenetic_correlation": "Corrélation cophénétique", "n_dropped": "Exclus (manquants)",
}


def label(key: str) -> str:
    return T(_LABELS[key]) if key in _LABELS else key.replace("_", " ").replace(".", " · ")
