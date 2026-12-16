"""Tests d'hypothèses. Chaque test renvoie la même structure :
H0/H1, conditions, statistique, ddl, p-value, alpha, décision, taille d'effet,
interprétation. La p-value n'est jamais présentée comme mesure d'importance pratique.
"""
from __future__ import annotations
import re

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats
from datainsight_engine.i18n import T, TF

PRACTICAL_NOTE = (
    "La p-value indique la compatibilité des données avec H0, pas l'importance pratique de l'effet : consulter la taille d'effet."
)


class AnalysisInputError(ValueError):
    """Entrée invalide (colonne absente, trop peu d'observations…)."""


def _clean(x) -> np.ndarray:
    a = pd.Series(x).dropna().astype(float).to_numpy()
    return a


def _decision(p: float, alpha: float) -> str:
    return T("Rejet de H0") if p < alpha else T("Non-rejet de H0")


_DEC = re.compile(r"(?<=\d)\.(?=\d)")


def _fr_text(text: str) -> str:
    """Virgule décimale en français (3.14 devient 3,14) ; point en anglais."""
    from .i18n import decimal_text
    return decimal_text(text)


def _result(*, test, h0, h1, conditions, statistic, df, p, alpha, effect, interpretation, assumptions=None, extra=None):
    out = {
        "test": test,
        "h0": h0,
        "h1": h1,
        "conditions": conditions,
        "statistic": None if statistic is None else float(statistic),
        "df": df,
        "p_value": float(p),
        "alpha": alpha,
        "decision": _decision(p, alpha),
        "effect_size": effect,
        "interpretation": _fr_text(interpretation) + " " + T(PRACTICAL_NOTE),
        "assumptions": assumptions or {},
    }
    if extra:
        out.update(extra)
    return out


def _cohen_label(d: float) -> str:
    a = abs(d)
    return T("négligeable") if a < 0.2 else "faible" if a < 0.5 else "moyen" if a < 0.8 else T("élevé")


def normality_shapiro(x, alpha: float = 0.05) -> dict[str, Any]:
    a = _clean(x)
    if len(a) < 3:
        raise AnalysisInputError(T("Shapiro-Wilk : au moins 3 observations requises."))
    if len(a) > 5000:
        # SciPy avertit que la p-value est approximative au-delà de 5000.
        warn = T("n > 5000 : la p-value de Shapiro-Wilk est approximative.")
    else:
        warn = None
    w, p = stats.shapiro(a)
    return _result(
        test="Shapiro-Wilk",
        h0=T("L'échantillon provient d'une loi normale."),
        h1=T("L'échantillon ne provient pas d'une loi normale."),
        conditions=[T("Observations indépendantes"), T("Au moins 3 observations")],
        statistic=w, df=None, p=p, alpha=alpha, effect=None,
        interpretation=(
            T("Les données sont compatibles avec la normalité au seuil choisi.")
            if p >= alpha else T("Écart significatif à la normalité détecté.")
        ),
        extra={"n": int(len(a)), "warning": warn},
    )


def levene(groups: list, alpha: float = 0.05) -> dict[str, Any]:
    arrs = [_clean(g) for g in groups]
    if len(arrs) < 2 or any(len(a) < 2 for a in arrs):
        raise AnalysisInputError(T("Levene : au moins 2 groupes de 2 observations."))
    w, p = stats.levene(*arrs, center="median")
    return _result(
        test=T("Levene (variante Brown-Forsythe, centrage sur la médiane)"),
        h0=T("Les variances des groupes sont égales."),
        h1=T("Au moins une variance diffère."),
        conditions=[T("Observations indépendantes")],
        statistic=w, df={"between": len(arrs) - 1, "within": int(sum(len(a) for a in arrs) - len(arrs))},
        p=p, alpha=alpha, effect=None,
        interpretation=T("Homogénéité des variances plausible.") if p >= alpha else T("Hétérogénéité des variances détectée."),
    )


def _group_arrays(df: pd.DataFrame, value: str, group: str) -> dict[str, np.ndarray]:
    for c in (value, group):
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    if not pd.api.types.is_numeric_dtype(df[value]):
        raise AnalysisInputError(TF("La variable « {0} » doit être numérique.", value))
    sub = df[[value, group]].dropna()
    return {str(k): g[value].astype(float).to_numpy() for k, g in sub.groupby(group, observed=True)}


def _assumption_block(groups: dict[str, np.ndarray], alpha: float) -> dict[str, Any]:
    block: dict[str, Any] = {"normality": {}, "homogeneity": None}
    for k, a in groups.items():
        if len(a) >= 3:
            r = normality_shapiro(a, alpha)
            block["normality"][k] = {"p_value": r["p_value"], "ok": r["p_value"] >= alpha, "n": len(a)}
        else:
            block["normality"][k] = {"p_value": None, "ok": None, "n": len(a)}
    if len(groups) >= 2 and all(len(a) >= 2 for a in groups.values()):
        lv = levene(list(groups.values()), alpha)
        block["homogeneity"] = {"p_value": lv["p_value"], "ok": lv["p_value"] >= alpha}
    return block


def ttest_independent(df: pd.DataFrame, value: str, group: str, equal_var: bool = False,
                      alpha: float = 0.05, alternative: str = "two-sided", confidence: float = 0.95) -> dict[str, Any]:
    groups = _group_arrays(df, value, group)
    if len(groups) != 2:
        raise AnalysisInputError(TF("Le test t exige exactement 2 groupes ({0} trouvés dans « {1} »).", len(groups), group))
    (n1, a), (n2, b) = [(k, v) for k, v in groups.items()]
    x, y = groups[n1], groups[n2]
    if len(x) < 2 or len(y) < 2:
        raise AnalysisInputError(T("Chaque groupe doit contenir au moins 2 observations."))
    t, p = stats.ttest_ind(x, y, equal_var=equal_var, alternative=alternative)
    v1, v2 = x.var(ddof=1), y.var(ddof=1)
    n1_, n2_ = len(x), len(y)
    diff = x.mean() - y.mean()
    if equal_var:
        sp2 = ((n1_ - 1) * v1 + (n2_ - 1) * v2) / (n1_ + n2_ - 2)
        se = np.sqrt(sp2 * (1 / n1_ + 1 / n2_))
        dof = n1_ + n2_ - 2
    else:
        se = np.sqrt(v1 / n1_ + v2 / n2_)
        dof = (v1 / n1_ + v2 / n2_) ** 2 / ((v1 / n1_) ** 2 / (n1_ - 1) + (v2 / n2_) ** 2 / (n2_ - 1))
    tcrit = stats.t.ppf(0.5 + confidence / 2, dof)
    sp = np.sqrt(((n1_ - 1) * v1 + (n2_ - 1) * v2) / (n1_ + n2_ - 2))
    d = diff / sp if sp > 0 else float("nan")
    sig = T("une différence significative") if p < alpha else T("pas de différence significative")
    return _result(
        test=T("Test t de Student") if equal_var else T("Test t de Welch"),
        h0=TF("Les moyennes de « {0} » sont égales entre {1} et {2}.", value, n1, n2),
        h1=TF("Les moyennes de « {0} » diffèrent entre {1} et {2}.", value, n1, n2) if alternative == "two-sided"
        else TF("Alternative unilatérale ({0}).", alternative),
        conditions=[T("Observations indépendantes"), T("Normalité approximative dans chaque groupe (ou n grand)"),
                    T("Variances égales (Student uniquement ; non requis pour Welch)")],
        statistic=t, df=float(dof), p=p, alpha=alpha,
        effect={"name": T("d de Cohen (écart-type poolé)"), "value": float(d), "magnitude": _cohen_label(d)},
        interpretation=TF("Le test met en évidence {0} entre {1} (moyenne {2:.4g}) et {3} (moyenne {4:.4g}) ; différence = {5:.4g}, IC {6} % [{7:.4g} ; {8:.4g}].", sig, n1, x.mean(), n2, y.mean(), diff, int(confidence*100), diff - tcrit*se, diff + tcrit*se),
        assumptions=_assumption_block(groups, alpha),
        extra={"mean_difference": float(diff),
               "ci_difference": {"level": confidence, "lower": float(diff - tcrit * se), "upper": float(diff + tcrit * se)},
               "groups": {n1: {"n": n1_, "mean": float(x.mean()), "std": float(np.sqrt(v1))},
                          n2: {"n": n2_, "mean": float(y.mean()), "std": float(np.sqrt(v2))}}},
    )


def ttest_paired(df: pd.DataFrame, col_a: str, col_b: str, alpha: float = 0.05, confidence: float = 0.95) -> dict[str, Any]:
    for c in (col_a, col_b):
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    sub = df[[col_a, col_b]].dropna().astype(float)
    if len(sub) < 3:
        raise AnalysisInputError(T("Test t apparié : au moins 3 paires complètes."))
    d = (sub[col_a] - sub[col_b]).to_numpy()
    t, p = stats.ttest_rel(sub[col_a], sub[col_b])
    n = len(d)
    se = d.std(ddof=1) / np.sqrt(n)
    tcrit = stats.t.ppf(0.5 + confidence / 2, n - 1)
    dz = d.mean() / d.std(ddof=1) if d.std(ddof=1) > 0 else float("nan")
    return _result(
        test=T("Test t apparié"),
        h0=TF("La différence moyenne entre « {0} » et « {1} » est nulle.", col_a, col_b),
        h1=T("La différence moyenne n'est pas nulle."),
        conditions=[T("Paires indépendantes entre elles"), T("Différences approximativement normales")],
        statistic=t, df=n - 1, p=p, alpha=alpha,
        effect={"name": T("d de Cohen pour échantillons appariés (dz)"), "value": float(dz), "magnitude": _cohen_label(dz)},
        interpretation=TF("Différence moyenne = {0:.4g}, IC {1} % [{2:.4g} ; {3:.4g}].", d.mean(), int(confidence*100), d.mean()-tcrit*se, d.mean()+tcrit*se),
        assumptions={"normality_of_differences": normality_shapiro(d, alpha)["p_value"] if n >= 3 else None},
        extra={"n_pairs": int(n)},
    )


def anova_oneway(df: pd.DataFrame, value: str, group: str, alpha: float = 0.05) -> dict[str, Any]:
    groups = _group_arrays(df, value, group)
    if len(groups) < 2:
        raise AnalysisInputError(T("ANOVA : au moins 2 groupes requis."))
    if any(len(a) < 2 for a in groups.values()):
        raise AnalysisInputError(T("ANOVA : chaque groupe doit contenir au moins 2 observations."))
    arrs = list(groups.values())
    f, p = stats.f_oneway(*arrs)
    allv = np.concatenate(arrs)
    grand = allv.mean()
    ss_between = sum(len(a) * (a.mean() - grand) ** 2 for a in arrs)
    ss_total = ((allv - grand) ** 2).sum()
    eta2 = ss_between / ss_total if ss_total > 0 else float("nan")
    k, n = len(arrs), len(allv)
    return _result(
        test=T("ANOVA à un facteur"),
        h0=TF("Les moyennes de « {0} » sont égales dans tous les groupes de « {1} ».", value, group),
        h1=T("Au moins une moyenne diffère."),
        conditions=[T("Observations indépendantes"), T("Normalité des résidus"), T("Homogénéité des variances")],
        statistic=f, df={"between": k - 1, "within": n - k}, p=p, alpha=alpha,
        effect={"name": T("êta carré (η²)"), "value": float(eta2),
                "magnitude": "faible" if eta2 < 0.06 else "moyen" if eta2 < 0.14 else T("élevé")},
        interpretation=(TF("Au moins un groupe diffère des autres ; η² = {0:.3f}. Un test post-hoc est nécessaire pour savoir lesquels.", eta2)
                        if p < alpha else TF("Pas de différence significative entre les {0} groupes ; η² = {1:.3f}.", k, eta2)),
        assumptions=_assumption_block(groups, alpha),
        extra={"groups": {k_: {"n": len(a), "mean": float(a.mean()), "std": float(a.std(ddof=1))} for k_, a in groups.items()}},
    )


def mann_whitney(df: pd.DataFrame, value: str, group: str, alpha: float = 0.05) -> dict[str, Any]:
    groups = _group_arrays(df, value, group)
    if len(groups) != 2:
        raise AnalysisInputError(T("Mann-Whitney exige exactement 2 groupes."))
    (n1, x), (n2, y) = list(groups.items())
    u, p = stats.mannwhitneyu(x, y, alternative="two-sided")
    r = 2 * u / (len(x) * len(y)) - 1  # corrélation bisériale par rangs (pour le 1er groupe)
    return _result(
        test=T("Mann-Whitney U"),
        h0=T("Les deux distributions sont identiques (pas de tendance à avoir des valeurs plus grandes dans un groupe)."),
        h1=T("Les distributions diffèrent."),
        conditions=[T("Observations indépendantes"), T("Variable au moins ordinale")],
        statistic=u, df=None, p=p, alpha=alpha,
        effect={"name": T("corrélation bisériale par rangs"), "value": float(r),
                "magnitude": "faible" if abs(r) < 0.3 else "moyen" if abs(r) < 0.5 else T("élevé")},
        interpretation=(T("Différence significative entre les distributions.") if p < alpha else T("Pas de différence significative."))
                       + TF(" (U calculé pour le groupe « {0} »).", n1),
        extra={"groups": {n1: {"n": len(x), "median": float(np.median(x))}, n2: {"n": len(y), "median": float(np.median(y))}}},
    )


def kruskal_wallis(df: pd.DataFrame, value: str, group: str, alpha: float = 0.05) -> dict[str, Any]:
    groups = _group_arrays(df, value, group)
    if len(groups) < 2:
        raise AnalysisInputError(T("Kruskal-Wallis : au moins 2 groupes requis."))
    h, p = stats.kruskal(*groups.values())
    n = sum(len(a) for a in groups.values())
    eps2 = h * (n + 1) / (n**2 - 1)
    return _result(
        test="Kruskal-Wallis",
        h0=T("Les distributions de tous les groupes sont identiques."),
        h1=T("Au moins un groupe diffère."),
        conditions=[T("Observations indépendantes"), T("Variable au moins ordinale")],
        statistic=h, df=len(groups) - 1, p=p, alpha=alpha,
        effect={"name": T("êta carré basé sur H (ε²)"), "value": float(eps2), "magnitude": None},
        interpretation=T("Au moins un groupe diffère.") if p < alpha else T("Pas de différence significative entre les groupes."),
    )


def chi2_independence(df: pd.DataFrame, col_a: str, col_b: str, alpha: float = 0.05) -> dict[str, Any]:
    for c in (col_a, col_b):
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    table = pd.crosstab(df[col_a], df[col_b])
    if table.shape[0] < 2 or table.shape[1] < 2:
        raise AnalysisInputError(T("Le khi-deux exige au moins 2 modalités dans chaque variable."))
    chi2, p, dof, expected = stats.chi2_contingency(table)
    n = table.to_numpy().sum()
    v = np.sqrt(chi2 / (n * (min(table.shape) - 1)))
    low = float((expected < 5).mean())
    return _result(
        test=T("Khi-deux d'indépendance"),
        h0=TF("« {0} » et « {1} » sont indépendantes.", col_a, col_b),
        h1=T("Les deux variables sont associées."),
        conditions=[T("Observations indépendantes"), T("Effectifs théoriques ≥ 5 dans ≥ 80 % des cases")],
        statistic=chi2, df=int(dof), p=p, alpha=alpha,
        effect={"name": T("V de Cramér"), "value": float(v), "magnitude": None},
        interpretation=(T("Association statistiquement détectable ; une association n'implique pas une causalité.")
                        if p < alpha else T("Pas d'association détectable au seuil choisi.")),
        assumptions={"share_expected_below_5": low, "ok": low <= 0.2},
        extra={"contingency_table": table.to_dict()},
    )


def wilcoxon_signed_rank(df: pd.DataFrame, col_a: str, col_b: str, alpha: float = 0.05) -> dict[str, Any]:
    for c in (col_a, col_b):
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    sub = df[[col_a, col_b]].dropna().astype(float)
    d = (sub[col_a] - sub[col_b]).to_numpy()
    nz = d[d != 0]
    if len(nz) < 5:
        raise AnalysisInputError(T("Wilcoxon : au moins 5 paires avec une différence non nulle."))
    res = stats.wilcoxon(sub[col_a], sub[col_b])
    ranks = stats.rankdata(np.abs(nz))
    w_plus, w_minus = ranks[nz > 0].sum(), ranks[nz < 0].sum()
    r = (w_plus - w_minus) / (w_plus + w_minus)  # corrélation bisériale par rangs (paires appariées)
    return _result(
        test=T("Wilcoxon des rangs signés"),
        h0=TF("La distribution des différences « {0} » − « {1} » est symétrique autour de 0.", col_a, col_b),
        h1=T("Les différences ne sont pas centrées sur 0."),
        conditions=[T("Paires indépendantes entre elles"), T("Différences symétriques autour de leur médiane"), T("Variable au moins ordinale")],
        statistic=res.statistic, df=None, p=res.pvalue, alpha=alpha,
        effect={"name": T("corrélation bisériale par rangs (appariée)"), "value": float(r),
                "magnitude": "faible" if abs(r) < 0.3 else "moyen" if abs(r) < 0.5 else T("élevé")},
        interpretation=(T("Différence significative entre les deux mesures.") if res.pvalue < alpha else T("Pas de différence significative."))
                       + TF(" Différence médiane = {0:.4g}.", float(np.median(d))),
        extra={"n_pairs": int(len(d)), "n_zero_differences": int(len(d) - len(nz))},
    )


def bartlett(df: pd.DataFrame, value: str, group: str, alpha: float = 0.05) -> dict[str, Any]:
    groups = _group_arrays(df, value, group)
    if len(groups) < 2 or any(len(a) < 2 for a in groups.values()):
        raise AnalysisInputError(T("Bartlett : au moins 2 groupes de 2 observations."))
    stat, p = stats.bartlett(*groups.values())
    return _result(
        test=T("Bartlett"),
        h0=T("Les variances de tous les groupes sont égales."),
        h1=T("Au moins une variance diffère."),
        conditions=[T("Observations indépendantes"), T("Normalité dans chaque groupe (test sensible aux écarts à la normalité : préférer Levene sinon)")],
        statistic=stat, df=len(groups) - 1, p=p, alpha=alpha, effect=None,
        interpretation=T("Homogénéité des variances plausible.") if p >= alpha else T("Hétérogénéité des variances détectée."),
        assumptions=_assumption_block(groups, alpha),
    )


def levene_groups(df: pd.DataFrame, value: str, group: str, alpha: float = 0.05) -> dict[str, Any]:
    return levene(list(_group_arrays(df, value, group).values()), alpha)


def tukey_hsd(df: pd.DataFrame, value: str, group: str, alpha: float = 0.05) -> dict[str, Any]:
    """Comparaisons multiples par paires (post-hoc d'une ANOVA), avec contrôle de l'erreur de type I."""
    groups = _group_arrays(df, value, group)
    if len(groups) < 3:
        raise AnalysisInputError(T("Tukey HSD : au moins 3 groupes (sinon utiliser un test t)."))
    if any(len(a) < 2 for a in groups.values()):
        raise AnalysisInputError(T("Tukey HSD : chaque groupe doit contenir au moins 2 observations."))
    names = list(groups)
    res = stats.tukey_hsd(*groups.values())
    ci = res.confidence_interval(confidence_level=1 - alpha)
    pairs = []
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            p = float(res.pvalue[i, j])
            pairs.append({"group_a": names[i], "group_b": names[j], "mean_diff": float(res.statistic[i, j]),
                          "ci_lower": float(ci.low[i, j]), "ci_upper": float(ci.high[i, j]), "p_value": p, "significant": p < alpha})
    n_sig = sum(p["significant"] for p in pairs)
    return {
        "test": T("Tukey HSD (post-hoc)"), "alpha": alpha,
        "h0": T("Pour chaque paire, les moyennes des deux groupes sont égales."), "h1": T("Les moyennes de la paire diffèrent."),
        "conditions": [T("Observations indépendantes"), T("Normalité des résidus"), T("Homogénéité des variances")],
        "pairs": pairs,
        "interpretation": _fr_text(TF("{0} paire(s) significativement différente(s) sur {1} au seuil {2}, ", n_sig, len(pairs), alpha))
                          + T("avec contrôle de l'erreur globale. ") + T(PRACTICAL_NOTE),
        "assumptions": _assumption_block(groups, alpha),
    }


def normality_lilliefors(x, alpha: float = 0.05) -> dict[str, Any]:
    """Kolmogorov-Smirnov avec moyenne et écart-type estimés (Lilliefors).
    Le KS classique est invalide quand les paramètres sont estimés sur l'échantillon."""
    from statsmodels.stats.diagnostic import lilliefors
    a = _clean(x)
    if len(a) < 4:
        raise AnalysisInputError(T("Lilliefors : au moins 4 observations requises."))
    if a.std(ddof=1) == 0:
        raise AnalysisInputError(T("Lilliefors : la variable est constante."))
    d, p = lilliefors(a, dist="norm", pvalmethod="table")
    return _result(
        test=T("Kolmogorov-Smirnov (correction de Lilliefors)"),
        h0=T("L'échantillon provient d'une loi normale (moyenne et écart-type estimés)."),
        h1=T("L'échantillon ne provient pas d'une loi normale."),
        conditions=[T("Observations indépendantes"), T("Au moins 4 observations")],
        statistic=d, df=None, p=p, alpha=alpha, effect=None,
        interpretation=(T("Les données sont compatibles avec la normalité au seuil choisi.")
                        if p >= alpha else T("Écart significatif à la normalité détecté.")),
        extra={"n": int(len(a)),
               "warning": T("p-value approchée par table de simulation (Statsmodels) ; plancher observé à 0,001. Pour de petits échantillons, Shapiro-Wilk est généralement plus puissant.")},
    )


def anova_welch(df: pd.DataFrame, value: str, group: str, alpha: float = 0.05) -> dict[str, Any]:
    """ANOVA de Welch (variances inégales). Formules de Welch (1951), implémentées explicitement."""
    groups = _group_arrays(df, value, group)
    k = len(groups)
    if k < 2:
        raise AnalysisInputError(T("ANOVA de Welch : au moins 2 groupes requis."))
    if any(len(a) < 2 for a in groups.values()):
        raise AnalysisInputError(T("ANOVA de Welch : chaque groupe doit contenir au moins 2 observations."))
    arrs = list(groups.values())
    n = np.array([len(a) for a in arrs], dtype=float)
    m = np.array([a.mean() for a in arrs])
    v = np.array([a.var(ddof=1) for a in arrs])
    if (v == 0).any():
        raise AnalysisInputError(T("ANOVA de Welch : un groupe a une variance nulle."))
    w = n / v
    W = w.sum()
    mw = (w * m).sum() / W
    lam = ((1 - w / W) ** 2 / (n - 1)).sum()
    f = ((w * (m - mw) ** 2).sum() / (k - 1)) / (1 + 2 * (k - 2) / (k**2 - 1) * lam)
    df2 = (k**2 - 1) / (3 * lam)
    p = float(stats.f.sf(f, k - 1, df2))
    allv = np.concatenate(arrs)
    ss_b = sum(len(a) * (a.mean() - allv.mean()) ** 2 for a in arrs)
    eta2 = ss_b / ((allv - allv.mean()) ** 2).sum()
    return _result(
        test=T("ANOVA de Welch"),
        h0=TF("Les moyennes de « {0} » sont égales dans tous les groupes de « {1} ».", value, group),
        h1=T("Au moins une moyenne diffère."),
        conditions=[T("Observations indépendantes"), T("Normalité approximative dans chaque groupe (ou effectifs suffisants)"),
                    T("Variances égales NON requises")],
        statistic=f, df={"between": k - 1, "within": float(df2)}, p=p, alpha=alpha,
        effect={"name": T("êta carré (η², descriptif sur l'échantillon)"), "value": float(eta2),
                "magnitude": "faible" if eta2 < 0.06 else "moyen" if eta2 < 0.14 else T("élevé")},
        interpretation=(T("Au moins un groupe diffère des autres (robuste à l'hétérogénéité des variances) ; un post-hoc adapté (ex. Games-Howell, non disponible ici) est nécessaire pour savoir lesquels.")
                        if p < alpha else TF("Pas de différence significative entre les {0} groupes.", k)),
        assumptions=_assumption_block(groups, alpha),
        extra={"groups": {k_: {"n": len(a), "mean": float(a.mean()), "std": float(a.std(ddof=1))} for k_, a in groups.items()}},
    )


def friedman_test(df: pd.DataFrame, columns: list[str], alpha: float = 0.05) -> dict[str, Any]:
    """Friedman : k ≥ 3 mesures répétées (colonnes) sur les mêmes sujets (lignes), cas complets uniquement."""
    if len(columns) != len(set(columns)):
        raise AnalysisInputError(T("Friedman : colonnes en double."))
    if len(columns) < 3:
        raise AnalysisInputError(T("Friedman : au moins 3 mesures (colonnes) sont requises."))
    for c in columns:
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
        if not pd.api.types.is_numeric_dtype(df[c]):
            raise AnalysisInputError(TF("La variable « {0} » doit être numérique.", c))
    sub = df[columns].dropna().astype(float)
    n, k = sub.shape
    if n < 5:
        raise AnalysisInputError(TF("Friedman : au moins 5 sujets complets requis ({0} trouvés).", n))
    stat, p = stats.friedmanchisquare(*[sub[c] for c in columns])
    w = stat / (n * (k - 1))  # W de Kendall
    ranks = sub.rank(axis=1).mean()
    return _result(
        test=T("Friedman"),
        h0=T("Les k mesures ont la même distribution (pas d'effet de la condition)."),
        h1=T("Au moins une mesure diffère."),
        conditions=[T("Sujets indépendants entre eux"), T("Mêmes sujets pour toutes les mesures"), T("Variable au moins ordinale")],
        statistic=stat, df=k - 1, p=p, alpha=alpha,
        effect={"name": T("W de Kendall (concordance, 0 à 1)"), "value": float(w), "magnitude": None},
        interpretation=(T("Au moins une condition diffère des autres ; un post-hoc par paires (ex. Wilcoxon avec correction) est nécessaire pour savoir lesquelles.") if p < alpha else T("Pas de différence significative entre les conditions.")),
        extra={"n_subjects": int(n), "n_dropped_incomplete": int(len(df) - n),
               "measures": {c: {"median": float(sub[c].median()), "mean_rank": float(ranks[c])} for c in columns}},
    )


def anova_twoway(df: pd.DataFrame, value: str, factor_a: str, factor_b: str, alpha: float = 0.05) -> dict[str, Any]:
    """ANOVA à deux facteurs avec interaction, sommes des carrés de type II."""
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm
    if factor_a == factor_b:
        raise AnalysisInputError(T("Les deux facteurs doivent être différents."))
    for c in (value, factor_a, factor_b):
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    if not pd.api.types.is_numeric_dtype(df[value]):
        raise AnalysisInputError(TF("La variable « {0} » doit être numérique.", value))
    sub = pd.DataFrame({"y": df[value].astype(float), "A": df[factor_a].astype(str), "B": df[factor_b].astype(str)}).dropna()
    la, lb = sub["A"].nunique(), sub["B"].nunique()
    if la < 2 or lb < 2:
        raise AnalysisInputError(T("Chaque facteur doit avoir au moins 2 modalités."))
    if la > 20 or lb > 20:
        raise AnalysisInputError(T("Trop de modalités (maximum 20 par facteur)."))
    counts = sub.groupby(["A", "B"]).size()
    if len(counts) < la * lb:
        raise AnalysisInputError(T("Plan incomplet : au moins une combinaison de modalités n'a aucune observation."))
    if (counts == 1).all():
        raise AnalysisInputError(T("Aucune répétition par cellule : l'interaction n'est pas estimable."))
    model = smf.ols("y ~ C(A) * C(B)", data=sub).fit()
    tab = anova_lm(model, typ=2)
    ss_res = float(tab.loc["Residual", "sum_sq"])
    names = {"C(A)": factor_a, "C(B)": factor_b, "C(A):C(B)": f"{factor_a} × {factor_b}"}
    effects = []
    for key, label in names.items():
        ss, dfe, f, p = (float(tab.loc[key, c]) for c in ("sum_sq", "df", "F", "PR(>F)"))
        effects.append({"effect": label, "ss": ss, "df": dfe, "f": f, "p_value": p, "partial_eta2": ss / (ss + ss_res),
                        "significant": p < alpha})
    resid = model.resid.to_numpy()
    cells = sub.groupby(["A", "B"])["y"]
    multi = [g.to_numpy() for _, g in cells if len(g) >= 2]
    assumptions: dict[str, Any] = {"normality": {}, "homogeneity": None}
    if 3 <= len(resid) <= 5000:
        sp = float(stats.shapiro(resid)[1])
        assumptions["normality"]["résidus du modèle"] = {"p_value": sp, "ok": sp >= alpha, "n": int(len(resid))}
    if len(multi) >= 2:
        with np.errstate(divide="ignore", invalid="ignore"):
            lp = float(stats.levene(*multi, center="median")[1])
        if np.isfinite(lp):  # NaN si l'écart est strictement identique partout : on ne conclut pas
            assumptions["homogeneity"] = {"p_value": lp, "ok": lp >= alpha}
    inter = effects[2]
    sig = [e["effect"] for e in effects if e["significant"]]
    text = (TF("Effet(s) significatif(s) : {0}.", ', '.join(sig)) if sig else T("Aucun effet significatif au seuil choisi."))
    if inter["significant"]:
        text += T(" L'interaction est significative : les effets principaux ne s'interprètent pas isolément.")
    return {
        "test": T("ANOVA à deux facteurs (avec interaction, SS de type II)"), "alpha": alpha,
        "h0": T("Pour chaque effet (facteur A, facteur B, interaction), la moyenne ne dépend pas de la modalité."),
        "h1": T("Au moins un effet est présent."),
        "conditions": [T("Observations indépendantes"), T("Normalité des résidus"), T("Homogénéité des variances entre cellules")],
        "effects": effects, "residual": {"ss": ss_res, "df": float(tab.loc["Residual", "df"])},
        "n": int(len(sub)), "n_dropped_missing": int(len(df) - len(sub)), "balanced": bool(counts.nunique() == 1),
        "cells": [{"a": str(a), "b": str(b), "n": int(len(g)), "mean": float(g.mean()),
                   "std": float(g.std(ddof=1)) if len(g) > 1 else None} for (a, b), g in cells],
        "assumptions": assumptions,
        "interpretation": _fr_text(text) + " " + T(PRACTICAL_NOTE),
        "warning": None if counts.nunique() == 1 else T("Plan déséquilibré : sommes des carrés de type II ; interprétation prudente."),
    }
