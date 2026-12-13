"""Offres et limites. Toutes les limites sont appliquées CÔTÉ SERVEUR (voir quotas.py)."""
from dataclasses import dataclass
from datetime import datetime, timezone

_FREE = frozenset({"descriptive", "correlation", "normality"})
_STARTER = _FREE | {"ttest_independent", "ttest_paired", "anova_oneway", "mann_whitney",
                    "kruskal_wallis", "chi2", "wilcoxon", "bartlett", "levene", "tukey_hsd",
                    "welch_anova", "anova_twoway", "friedman", "lilliefors", "polynomial_regression", "regularized_regression",
                    "linear_regression", "logistic_regression"}
_PRO = _STARTER | {"ml_regression", "ml_classification"}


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
    "BUSINESS": PlanLimits(1000, 10000, 250, 50_000, 5_000_000, _PRO, True, 50),
}


PAID_PLAN_PRICES_XOF = {
    "STARTER": 5_000,
    "PROFESSIONAL": 15_000,
    "BUSINESS": 30_000,
}


def effective_plan(plan: str, expires_at: datetime | None = None, now: datetime | None = None) -> str:
    if plan == "FREE" or expires_at is None:
        return plan
    expiry = expires_at if expires_at.tzinfo else expires_at.replace(tzinfo=timezone.utc)
    current = now or datetime.now(timezone.utc)
    return "FREE" if expiry <= current else plan


def limits_for(plan: str) -> PlanLimits:
    return PLANS.get(plan, PLANS["FREE"])
