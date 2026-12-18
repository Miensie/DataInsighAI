"""Offres et limites. Toutes les limites sont appliquées CÔTÉ SERVEUR (voir quotas.py)."""
from dataclasses import dataclass

_FREE = frozenset({"descriptive", "correlation", "normality"})
_STARTER = _FREE | {"ttest_independent", "ttest_paired", "anova_oneway", "mann_whitney",
                    "kruskal_wallis", "chi2", "wilcoxon", "bartlett", "levene", "tukey_hsd",
                    "welch_anova", "anova_twoway", "friedman", "lilliefors", "polynomial_regression", "regularized_regression",
                    "linear_regression", "logistic_regression", "pca_analysis", "kmeans", "hierarchical_clustering"}
_PRO = _STARTER | {"ml_regression", "ml_classification", "forecast", "pareto", "doe_factorial", "pls_regression"}
# Outils qualité avancés (amélioration continue) : réservés à l'offre Business
_BUSINESS = _PRO | {"control_chart", "capability", "gage_rr", "accuracy_profile"}


@dataclass(frozen=True)
class PlanLimits:
    max_projects: int
    max_datasets: int
    max_file_mb: int
    max_analyses_per_month: int
    ai_tokens_per_month: int
    kinds: frozenset
    can_export_reports: bool
    max_members: int


# Valeurs initiales à ajuster commercialement.
PLANS: dict[str, PlanLimits] = {
    "FREE": PlanLimits(3, 5, 5, 50, 20_000, _FREE, False, 1),
    "STARTER": PlanLimits(20, 100, 25, 500, 200_000, _STARTER, True, 1),
    # PROFESSIONAL/BUSINESS : les analyses ML supervisées sont activées pour ces offres.
    "PROFESSIONAL": PlanLimits(100, 1000, 100, 5000, 1_000_000, _PRO, True, 1),
    "BUSINESS": PlanLimits(1000, 10000, 250, 50_000, 5_000_000, _BUSINESS, True, 5),
}


def limits_for(plan: str) -> PlanLimits:
    return PLANS.get(plan, PLANS["FREE"])


PLAN_NAMES = {"FREE": "Free", "STARTER": "Starter", "PROFESSIONAL": "Professional", "BUSINESS": "Business"}


def lowest_plan_for(kind: str) -> str:
    """Nom de la première offre qui inclut cette analyse (affiché quand l'offre actuelle ne la permet pas)."""
    return next((PLAN_NAMES[p] for p in PLANS if kind in PLANS[p].kinds), "Business")
