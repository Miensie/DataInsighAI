"""Outils qualité : cartes de contrôle (SPC) avec règles de Nelson, capabilité, Pareto.

Références des formules : constantes des cartes de Shewhart (d2, d3, c4) et règles de Nelson (1984).
- d2 et d3 sont les espérance et écart-type de l'étendue relative de n valeurs normales (table usuelle, n = 2 à 10) ;
- c4(n) = sqrt(2 / (n - 1)) · Γ(n / 2) / Γ((n - 1) / 2) (formule exacte).
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats
from scipy.special import gammaln

from .hypothesis import AnalysisInputError
from datainsight_engine.i18n import T, TF

D2 = {2: 1.128, 3: 1.693, 4: 2.059, 5: 2.326, 6: 2.534, 7: 2.704, 8: 2.847, 9: 2.970, 10: 3.078}
D3 = {2: 0.853, 3: 0.888, 4: 0.880, 5: 0.864, 6: 0.848, 7: 0.833, 8: 0.820, 9: 0.808, 10: 0.797}

NELSON = {
    1: "Un point au-delà des limites de contrôle (± 3 σ)",
    2: "9 points consécutifs du même côté de la ligne centrale",
    3: "6 points consécutifs en hausse ou en baisse continue",
    4: "14 points consécutifs alternant hausse et baisse",
    5: "2 points sur 3 au-delà de 2 σ, du même côté",
    6: "4 points sur 5 au-delà de 1 σ, du même côté",
    7: "15 points consécutifs à moins de 1 σ de la ligne centrale (variation anormalement faible)",
    8: "8 points consécutifs à plus de 1 σ, des deux côtés (mélange de populations)",
}


def _fr(x: float, spec: str = ".2f") -> str:
    """Nombre au format français (virgule décimale) pour les phrases d'interprétation."""
    from .i18n import lang
    out = format(x, spec)
    return out if lang() == "en" else out.replace(".", ",")


def c4(n: int) -> float:
    return math.sqrt(2.0 / (n - 1)) * math.exp(gammaln(n / 2) - gammaln((n - 1) / 2))


def _f(x) -> float | None:
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else float(x)


def _num(df: pd.DataFrame, col: str) -> pd.Series:
    if col not in df.columns:
        raise AnalysisInputError(TF("Colonne introuvable : {0}", col))
    if not pd.api.types.is_numeric_dtype(df[col]):
        raise AnalysisInputError(TF("« {0} » doit contenir des nombres.", col))
    return df[col]


# ------------------------------------------------------------------------------------------- règles de Nelson
def nelson_rules(x: np.ndarray, cl: np.ndarray, sigma: np.ndarray) -> dict[int, list[int]]:
    """Indices des points qui déclenchent chaque règle (le point qui complète la séquence est signalé, ainsi que
    les points de la séquence). sigma peut varier d'un point à l'autre (sous-groupes de tailles différentes)."""
    n = len(x)
    z = np.where(sigma > 0, (x - cl) / np.where(sigma > 0, sigma, 1), 0.0)
    out: dict[int, set[int]] = {k: set() for k in NELSON}
    out[1] = set(np.flatnonzero(np.abs(z) > 3).tolist())

    def run(k: int, length: int, cond) -> None:
        for end in range(length - 1, n):
            idx = range(end - length + 1, end + 1)
            if cond(list(idx)):
                out[k].update(idx)

    side = np.sign(z)
    run(2, 9, lambda i: abs(side[i].sum()) == 9 and 0 not in side[i])
    d = np.sign(np.diff(x))  # d[k] : sens du passage du point k au point k + 1
    run(3, 6, lambda i: bool(np.all(d[i[0]:i[-1]] > 0) or np.all(d[i[0]:i[-1]] < 0)))
    run(4, 14, lambda i: bool(np.all(d[i[0]:i[-1]] != 0) and np.all(d[i[0]:i[-1] - 1] * d[i[0] + 1:i[-1]] < 0)))
    for s in (1, -1):
        run(5, 3, lambda i, s=s: (s * z[i] > 2).sum() >= 2)
        run(6, 5, lambda i, s=s: (s * z[i] > 1).sum() >= 4)
    run(7, 15, lambda i: np.all(np.abs(z[i]) < 1))
    run(8, 8, lambda i: np.all(np.abs(z[i]) > 1) and (z[i] > 0).any() and (z[i] < 0).any())
    return {k: sorted(v) for k, v in out.items() if v}


def _points(labels, x, cl, ucl, lcl, sizes=None) -> list[dict]:
    return [{"label": str(labels[i]), "value": _f(x[i]), "cl": _f(cl[i]), "ucl": _f(ucl[i]), "lcl": _f(lcl[i]),
             **({"n": int(sizes[i])} if sizes is not None else {})} for i in range(len(x))]


# ------------------------------------------------------------------------------------------- cartes de contrôle
def control_chart(df: pd.DataFrame, value: str, chart: str = "auto", subgroup: str | None = None,
                  size: str | None = None) -> dict[str, Any]:
    """Carte de contrôle de Shewhart.

    chart : imr (valeurs individuelles), xbar_r, xbar_s (sous-groupes définis par la colonne `subgroup`),
            p (proportion de défectueux : value = nombre de défectueux, size = taille de l'échantillon), np,
            c (nombre de défauts par unité), u (défauts par unité, size = nombre d'unités), auto.
    L'ordre des lignes du fichier est l'ordre chronologique."""
    if chart == "auto":
        if subgroup:
            sizes = df.groupby(subgroup, sort=False)[value].count()
            chart = "xbar_r" if sizes.max() <= 10 else "xbar_s"
        else:
            chart = "imr"
    warnings: list[str] = []
    secondary = None

    if chart == "imr":
        x = _num(df, value).dropna().to_numpy(dtype=float)
        if len(x) < 8:
            raise AnalysisInputError(T("Il faut au moins 8 valeurs pour une carte de contrôle."))
        mr = np.abs(np.diff(x))
        mrbar, center = float(mr.mean()), float(x.mean())
        sigma = mrbar / D2[2]
        labels = list(range(1, len(x) + 1))
        cl, sg = np.full(len(x), center), np.full(len(x), sigma)
        main = _points(labels, x, cl, cl + 3 * sigma, cl - 3 * sigma)
        secondary = {"name": T("Étendue mobile (MR)"), "points": _points(
            labels[1:], mr, np.full(len(mr), mrbar), np.full(len(mr), 3.267 * mrbar), np.zeros(len(mr)))}
        name = T("Carte des valeurs individuelles et étendues mobiles (I-MR)")

    elif chart in ("xbar_r", "xbar_s"):
        if not subgroup or subgroup not in df.columns:
            raise AnalysisInputError(T("Indiquez la colonne qui définit les sous-groupes (lot, heure, échantillon…)."))
        v = _num(df, value)
        g = df[[subgroup]].assign(_v=v).dropna()
        groups = list(g.groupby(subgroup, sort=False)["_v"])
        groups = [(k, s.to_numpy(dtype=float)) for k, s in groups if len(s) >= 2]
        if len(groups) < 5:
            raise AnalysisInputError(T("Il faut au moins 5 sous-groupes d'au moins 2 valeurs."))
        labels = [k for k, _ in groups]
        n_i = np.array([len(s) for _, s in groups])
        means = np.array([s.mean() for _, s in groups])
        center = float(np.sum(means * n_i) / n_i.sum())
        if chart == "xbar_r":
            if n_i.min() != n_i.max() or n_i.max() > 10:
                raise AnalysisInputError(T("La carte X-barre / R demande des sous-groupes de même taille (2 à 10) : utilisez la carte X-barre / S."))
            n = int(n_i[0])
            r = np.array([s.max() - s.min() for _, s in groups])
            rbar = float(r.mean())
            sigma = rbar / D2[n]
            d3, d4 = max(0.0, 1 - 3 * D3[n] / D2[n]), 1 + 3 * D3[n] / D2[n]
            secondary = {"name": T("Étendue (R)"), "points": _points(labels, r, np.full(len(r), rbar), np.full(len(r), d4 * rbar),
                                                                   np.full(len(r), d3 * rbar), n_i)}
            name = T("Carte des moyennes et des étendues (X-barre / R)")
        else:
            s = np.array([sv.std(ddof=1) for _, sv in groups])
            c4s = np.array([c4(int(k)) for k in n_i])
            sigma = float(np.mean(s / c4s))
            k = np.sqrt(1 - c4s ** 2)
            secondary = {"name": T("Écart-type (S)"), "points": _points(labels, s, c4s * sigma, (c4s + 3 * k) * sigma,
                                                                      np.maximum(0, c4s - 3 * k) * sigma, n_i)}
            name = T("Carte des moyennes et des écarts-types (X-barre / S)")
        x = means
        sg = sigma / np.sqrt(n_i)
        cl = np.full(len(x), center)
        main = _points(labels, x, cl, cl + 3 * sg, cl - 3 * sg, n_i)

    elif chart in ("p", "np", "u", "c"):
        cnt = _num(df, value)
        if chart in ("p", "np", "u"):
            if not size or size not in df.columns:
                raise AnalysisInputError(T("Indiquez la colonne de taille d'échantillon (nombre contrôlé ou nombre d'unités)."))
            d = pd.DataFrame({"c": cnt, "n": _num(df, size)}).dropna()
            d = d[d["n"] > 0]
        else:
            d = pd.DataFrame({"c": cnt}).dropna()
            d["n"] = 1.0
        if len(d) < 8:
            raise AnalysisInputError(T("Il faut au moins 8 échantillons pour une carte de contrôle."))
        if (d["c"] < 0).any() or (chart in ("p", "np") and (d["c"] > d["n"]).any()):
            raise AnalysisInputError(T("Comptes négatifs ou supérieurs à la taille de l'échantillon."))
        c, n = d["c"].to_numpy(float), d["n"].to_numpy(float)
        labels = list(range(1, len(c) + 1))
        if chart in ("p", "np"):
            pbar = float(c.sum() / n.sum())
            if chart == "p":
                x, cl, sg = c / n, np.full(len(c), pbar), np.sqrt(pbar * (1 - pbar) / n)
                name = T("Carte de la proportion de défectueux (p)")
            else:
                if n.min() != n.max():
                    raise AnalysisInputError(T("La carte np demande des échantillons de même taille : utilisez la carte p."))
                x, cl, sg = c, np.full(len(c), n[0] * pbar), np.full(len(c), math.sqrt(n[0] * pbar * (1 - pbar)))
                name = T("Carte du nombre de défectueux (np)")
            sigma = math.sqrt(pbar * (1 - pbar))
        else:
            ubar = float(c.sum() / n.sum())
            if chart == "u":
                x, cl, sg = c / n, np.full(len(c), ubar), np.sqrt(ubar / n)
                name = T("Carte du nombre de défauts par unité (u)")
            else:
                x, cl, sg = c, np.full(len(c), ubar), np.full(len(c), math.sqrt(ubar))
                name = T("Carte du nombre de défauts (c)")
            sigma = math.sqrt(ubar)
        center = float(cl[0])
        main = _points(labels, x, cl, cl + 3 * sg, np.maximum(0, cl - 3 * sg), n if chart in ("p", "u") else None)
        warnings.append(T("Pour les cartes aux attributs, les règles 2 à 8 sont indicatives (distribution non normale)."))
    else:
        raise AnalysisInputError(TF("Carte inconnue : {0}", chart))

    signals = nelson_rules(np.asarray(x, float), np.asarray(cl, float), np.asarray(sg, float))
    for i, p in enumerate(main):
        p["rules"] = [k for k, idx in signals.items() if i in idx]
    out_of_limits = len(signals.get(1, []))
    in_control = not signals
    interp = (T("Procédé sous contrôle statistique : aucune des 8 règles de Nelson n'est déclenchée. La variation observée s'explique par des causes communes.") if in_control else
              TF("Procédé hors contrôle statistique : {0} règle(s) de Nelson déclenchée(s), dont {1} point(s) hors limites. Recherchez des causes spéciales aux points signalés.", len(signals), out_of_limits))
    return {
        "chart": chart, "chart_name": name, "value": value, "subgroup": subgroup, "size": size,
        "n_points": len(main), "center": _f(center), "sigma": _f(sigma),
        "points": main, "secondary": secondary,
        "signals": [{"rule": k, "description": T(NELSON[k]), "points": [main[i]["label"] for i in idx]} for k, idx in signals.items()],
        "in_control": in_control, "out_of_limits": out_of_limits,
        "warnings": warnings, "interpretation": interp,
    }


# ------------------------------------------------------------------------------------------- capabilité
def capability(df: pd.DataFrame, value: str, lsl: float | None = None, usl: float | None = None,
               target: float | None = None, subgroup: str | None = None) -> dict[str, Any]:
    """Capabilité court terme (Cp, Cpk : σ intra) et long terme (Pp, Ppk : σ global), PPM observés et attendus."""
    if lsl is None and usl is None:
        raise AnalysisInputError(T("Indiquez au moins une limite de spécification (inférieure ou supérieure)."))
    if lsl is not None and usl is not None and lsl >= usl:
        raise AnalysisInputError(T("La limite inférieure doit être plus petite que la limite supérieure."))
    x = _num(df, value).dropna().to_numpy(float)
    if len(x) < 10:
        raise AnalysisInputError(T("Il faut au moins 10 mesures pour une étude de capabilité."))
    mu, s_overall = float(x.mean()), float(x.std(ddof=1))
    if subgroup:
        if subgroup not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", subgroup))
        g = df[[subgroup]].assign(_v=df[value]).dropna()
        sd = [(len(s), s.std(ddof=1)) for _, s in g.groupby(subgroup)["_v"] if len(s) >= 2]
        if not sd:
            raise AnalysisInputError(T("Les sous-groupes doivent contenir au moins 2 mesures."))
        dof = sum(n - 1 for n, _ in sd)
        s_within = math.sqrt(sum((n - 1) * s ** 2 for n, s in sd) / dof)  # écart-type intra regroupé
        within_method = T("écart-type regroupé des sous-groupes")
    else:
        s_within = float(np.mean(np.abs(np.diff(x)))) / D2[2]
        within_method = T("étendue mobile moyenne / 1,128")
    if s_overall == 0 or s_within == 0:
        raise AnalysisInputError(T("Dispersion nulle : capabilité non calculable."))

    def idx(sigma: float) -> tuple[float | None, float]:
        both = (usl - lsl) / (6 * sigma) if lsl is not None and usl is not None else None
        sides = [v for v in ((mu - lsl) / (3 * sigma) if lsl is not None else None,
                             (usl - mu) / (3 * sigma) if usl is not None else None) if v is not None]
        return both, min(sides)

    cp, cpk = idx(s_within)
    pp, ppk = idx(s_overall)
    cpm = None
    if target is not None and lsl is not None and usl is not None:
        cpm = (usl - lsl) / (6 * math.sqrt(s_overall ** 2 + (mu - target) ** 2))
    below = int((x < lsl).sum()) if lsl is not None else 0
    above = int((x > usl).sum()) if usl is not None else 0
    exp_below = stats.norm.cdf((lsl - mu) / s_overall) if lsl is not None else 0.0
    exp_above = stats.norm.sf((usl - mu) / s_overall) if usl is not None else 0.0
    sh = stats.shapiro(x[:5000])
    counts, edges = np.histogram(x, bins=min(30, max(8, int(math.sqrt(len(x))))))
    verdict = ("capable (Cpk ≥ 1,33)" if cpk >= 1.33 else T("tout juste capable (1 ≤ Cpk < 1,33)") if cpk >= 1
               else T("non capable (Cpk < 1)"))
    warnings = []
    if sh.pvalue < 0.05:
        warnings.append(TF("Les mesures ne suivent pas une loi normale (Shapiro-Wilk, p = {0}) : les indices et les PPM attendus sont approximatifs.", _fr(sh.pvalue, '.2g')))
    if ppk < cpk * 0.8:
        warnings.append(T("Ppk nettement plus faible que Cpk : le procédé dérive dans le temps (instabilité entre sous-groupes)."))
    return {
        "value": value, "n": len(x), "lsl": lsl, "usl": usl, "target": target, "mean": mu,
        "sigma_within": s_within, "sigma_overall": s_overall, "within_method": within_method,
        "cp": _f(cp), "cpk": _f(cpk), "pp": _f(pp), "ppk": _f(ppk), "cpm": _f(cpm),
        "sigma_level": _f(3 * cpk),
        "observed": {"below": below, "above": above, "ppm": 1e6 * (below + above) / len(x)},
        "expected_ppm": {"below": 1e6 * float(exp_below), "above": 1e6 * float(exp_above),
                         "total": 1e6 * float(exp_below + exp_above)},
        "normality": {"test": "Shapiro-Wilk", "p_value": float(sh.pvalue), "ok": bool(sh.pvalue >= 0.05)},
        "histogram": {"edges": edges.tolist(), "counts": counts.tolist()},
        "warnings": warnings,
        "interpretation": TF("Procédé {0} : Cpk = {1}, Ppk = {2}. Niveau sigma court terme ≈ {3} (3 × Cpk). {4} mesure(s) hors spécification sur {5}.", verdict, _fr(cpk), _fr(ppk), _fr(3 * cpk), below + above, len(x)),
    }


# ------------------------------------------------------------------------------------------- Pareto
def pareto(df: pd.DataFrame, category: str, weight: str | None = None, threshold: float = 0.8) -> dict[str, Any]:
    """Classement décroissant des catégories (en nombre de lignes, ou en somme d'une colonne : coût, durée…)."""
    if category not in df.columns:
        raise AnalysisInputError(TF("Colonne introuvable : {0}", category))
    if weight:
        w = _num(df, weight)
        d = pd.DataFrame({"c": df[category], "w": w}).dropna()
        if (d["w"] < 0).any():
            raise AnalysisInputError(TF("« {0} » contient des valeurs négatives.", weight))
        totals = d.groupby("c")["w"].sum().sort_values(ascending=False)
    else:
        totals = df[category].dropna().value_counts()
    totals = totals[totals > 0]
    if len(totals) < 2:
        raise AnalysisInputError(T("Il faut au moins deux catégories pour un Pareto."))
    total = float(totals.sum())
    share = totals / total
    cum = share.cumsum()
    n_vital = int((cum < threshold).sum()) + 1
    items = [{"category": str(k), "value": float(v), "percent": float(100 * share[k]), "cumulative_percent": float(100 * cum[k]),
              "vital": i < n_vital} for i, (k, v) in enumerate(totals.items())]
    return {
        "category": category, "weight": weight, "total": total, "n_categories": len(items), "threshold": threshold,
        "items": items, "n_vital": n_vital,
        "interpretation": TF("{0} catégorie(s) sur {1} représentent {2} % du total : ce sont les priorités d'action.", n_vital, len(items), _fr(100 * float(cum.iloc[n_vital - 1]), '.1f')),
    }


# ------------------------------------------------------------------------------------------- étude R&R
def gage_rr(df: pd.DataFrame, part: str, operator: str, value: str, tolerance: float | None = None) -> dict[str, Any]:
    """Étude R&R croisée par la méthode ANOVA (AIAG MSA) : chaque opérateur mesure chaque pièce le même nombre de fois.

    L'interaction pièce × opérateur est conservée si son p-value est ≤ 0,25, sinon elle est regroupée avec la
    répétabilité (convention AIAG). Critères usuels : %R&R < 10 % acceptable, 10 à 30 % à discuter, > 30 % inacceptable ;
    nombre de catégories distinctes (ndc) ≥ 5."""
    for c in (part, operator):
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    y = _num(df, value)
    d = pd.DataFrame({"P": df[part].astype(str), "O": df[operator].astype(str), "y": y}).dropna()
    counts = d.groupby(["P", "O"]).size()
    p, o = d["P"].nunique(), d["O"].nunique()
    if p < 2 or o < 2:
        raise AnalysisInputError(T("Il faut au moins 2 pièces et 2 opérateurs."))
    if len(counts) != p * o or counts.nunique() != 1 or counts.iloc[0] < 2:
        raise AnalysisInputError(T("Plan non équilibré : chaque opérateur doit mesurer chaque pièce le même nombre de fois (au moins 2 répétitions)."))
    r = int(counts.iloc[0])
    gm = d["y"].mean()
    mp, mo, mpo = d.groupby("P")["y"].mean(), d.groupby("O")["y"].mean(), d.groupby(["P", "O"])["y"].mean()
    ss_p = o * r * float(((mp - gm) ** 2).sum())
    ss_o = p * r * float(((mo - gm) ** 2).sum())
    ss_cells = r * float(((mpo - gm) ** 2).sum())
    ss_po = ss_cells - ss_p - ss_o
    ss_e = float(((d["y"] - d.set_index(["P", "O"]).index.map(mpo)) ** 2).sum())
    df_p, df_o, df_po, df_e = p - 1, o - 1, (p - 1) * (o - 1), p * o * (r - 1)
    ms_p, ms_o, ms_po, ms_e = ss_p / df_p, ss_o / df_o, ss_po / df_po, ss_e / df_e
    f_po = ms_po / ms_e if ms_e > 0 else math.inf
    p_po = float(stats.f.sf(f_po, df_po, df_e))
    with_interaction = p_po <= 0.25
    if with_interaction:
        err, df_err = ms_po, df_po            # pièces et opérateurs testés contre l'interaction
        v_rep = ms_e
        v_po = max(0.0, (ms_po - ms_e) / r)
        v_o = max(0.0, (ms_o - ms_po) / (p * r))
        v_p = max(0.0, (ms_p - ms_po) / (o * r))
        anova_rows = [(T("Pièces"), df_p, ss_p, ms_p, ms_p / err, stats.f.sf(ms_p / err, df_p, df_err)),
                      (T("Opérateurs"), df_o, ss_o, ms_o, ms_o / err, stats.f.sf(ms_o / err, df_o, df_err)),
                      (T("Pièces × opérateurs"), df_po, ss_po, ms_po, f_po, p_po),
                      (T("Répétabilité"), df_e, ss_e, ms_e, None, None)]
    else:
        df_err = df_po + df_e
        ms_pool = (ss_po + ss_e) / df_err
        v_rep, v_po = ms_pool, 0.0
        v_o = max(0.0, (ms_o - ms_pool) / (p * r))
        v_p = max(0.0, (ms_p - ms_pool) / (o * r))
        anova_rows = [(T("Pièces"), df_p, ss_p, ms_p, ms_p / ms_pool, stats.f.sf(ms_p / ms_pool, df_p, df_err)),
                      (T("Opérateurs"), df_o, ss_o, ms_o, ms_o / ms_pool, stats.f.sf(ms_o / ms_pool, df_o, df_err)),
                      (T("Répétabilité (interaction regroupée)"), df_err, ss_po + ss_e, ms_pool, None, None)]
    v_repro = v_o + v_po
    v_grr = v_rep + v_repro
    v_tot = v_grr + v_p
    if v_tot <= 0:
        raise AnalysisInputError(T("Variation totale nulle : étude impossible."))
    comps = [(T("Répétabilité (équipement)"), v_rep), (T("Reproductibilité (opérateurs)"), v_repro), (T("  dont opérateurs"), v_o),
             (T("  dont interaction pièces × opérateurs"), v_po), (T("R&R total du système de mesure"), v_grr),
             (T("Variation entre pièces"), v_p), (T("Variation totale"), v_tot)]
    table = []
    for name, v in comps:
        sd = math.sqrt(v)
        table.append({"source": name, "variance": v, "contribution_percent": 100 * v / v_tot, "std_dev": sd,
                      "study_var": 6 * sd, "study_var_percent": 100 * sd / math.sqrt(v_tot),
                      "tolerance_percent": (100 * 6 * sd / tolerance) if tolerance else None})
    grr_pct = 100 * math.sqrt(v_grr / v_tot)
    ndc = int(math.floor(1.41 * math.sqrt(v_p / v_grr))) if v_grr > 0 else None
    tol_pct = 100 * 6 * math.sqrt(v_grr) / tolerance if tolerance else None
    ref = tol_pct if tol_pct is not None else grr_pct
    verdict = ("acceptable" if ref < 10 else T("acceptable sous conditions (coût, importance de la mesure)") if ref <= 30
               else T("inacceptable : le système de mesure doit être amélioré"))
    interp = (TF("%R&R = {0} % de la variation totale", _fr(grr_pct, '.1f')) +
              (TF(" et {0} % de la tolérance", _fr(tol_pct, '.1f')) if tol_pct is not None else "") +
              TF(" : système de mesure {0}. Nombre de catégories distinctes = {1}", verdict, ndc)
              + (T(" (≥ 5 : le système distingue bien les pièces).") if ndc is not None and ndc >= 5 else T(" (< 5 : le système distingue mal les pièces).")))
    if v_rep >= v_repro:
        interp += T(" La répétabilité domine : agir d'abord sur l'instrument (entretien, résolution, fixation de la pièce).")
    else:
        interp += T(" La reproductibilité domine : agir d'abord sur la méthode et la formation des opérateurs.")
    return {
        "part": part, "operator": operator, "value": value, "tolerance": tolerance,
        "n_parts": p, "n_operators": o, "n_replicates": r, "interaction_kept": with_interaction, "interaction_p_value": p_po,
        "anova": [{"source": s, "df": int(a), "ss": float(b), "ms": float(c), "f": _f(f), "p_value": _f(pv)}
                  for s, a, b, c, f, pv in anova_rows],
        "components": table, "grr_percent": grr_pct, "grr_tolerance_percent": tol_pct, "ndc": ndc,
        "operator_means": {k: float(v) for k, v in mo.items()},
        "part_operator_means": [{"part": str(pp), "operator": str(oo), "mean": float(v)} for (pp, oo), v in mpo.items()],
        "interpretation": interp,
    }
