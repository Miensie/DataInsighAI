"""Plans d'expériences factoriels à deux niveaux (2^k) : génération du plan et analyse des effets.

Analyse : chaque facteur est codé -1 (niveau bas) / +1 (niveau haut) ; les effets (principaux et interactions) sont
estimés par moindres carrés, effet = 2 × coefficient codé. Avec des répétitions, la significativité vient du test t
des coefficients ; sans répétition (plan saturé), de la méthode de Lenth (1989) : pseudo-erreur type
PSE = 1,5 × médiane{|c| : |c| < 2,5 s0}, s0 = 1,5 × médiane|c|, marge = t(0,975 ; m/3) × PSE.
"""
from __future__ import annotations

import itertools
import math
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from .hypothesis import AnalysisInputError
from datainsight_engine.i18n import T, TF, decimal_text


# ------------------------------------------------------------------------------------------- génération
def full_factorial(factors: list[dict], replicates: int = 1, center_points: int = 0, seed: int | None = None) -> dict[str, Any]:
    """Plan factoriel complet 2^k. factors : [{"name", "low", "high"}]. Ordre d'essai aléatoire (randomisation)."""
    k = len(factors)
    if not 2 <= k <= 7:
        raise AnalysisInputError(T("Un plan 2^k demande entre 2 et 7 facteurs."))
    names = [str(f["name"]).strip() for f in factors]
    if len(set(names)) != k or any(not n for n in names):
        raise AnalysisInputError(T("Chaque facteur doit avoir un nom unique."))
    if not 1 <= replicates <= 10 or not 0 <= center_points <= 10:
        raise AnalysisInputError(T("Répétitions : 1 à 10 ; points au centre : 0 à 10."))
    rows = []
    for rep in range(replicates):
        for std, combo in enumerate(itertools.product((-1, 1), repeat=k), start=1):
            combo = combo[::-1]  # ordre standard (de Yates) : le premier facteur alterne le plus vite
            rows.append({"standard_order": std, "replicate": rep + 1,
                         **{n: (f["high"] if c > 0 else f["low"]) for n, f, c in zip(names, factors, combo)}})
    numeric = all(isinstance(f["low"], (int, float)) and isinstance(f["high"], (int, float)) for f in factors)
    if center_points and not numeric:
        raise AnalysisInputError(T("Les points au centre demandent des facteurs numériques."))
    for c in range(center_points):
        rows.append({"standard_order": 2 ** k + c + 1, "replicate": 0,
                     **{n: (f["low"] + f["high"]) / 2 for n, f in zip(names, factors)}})
    order = np.random.default_rng(seed).permutation(len(rows))
    for run, i in enumerate(order, start=1):
        rows[i]["run_order"] = run
    rows.sort(key=lambda r: r["run_order"])
    return {"factors": names, "n_runs": len(rows), "rows": rows}


# ------------------------------------------------------------------------------------------- analyse
def _code(s: pd.Series, name: str) -> tuple[np.ndarray, Any, Any]:
    levels = sorted(s.dropna().unique(), key=lambda v: (not isinstance(v, (int, float, np.number)), v))
    if len(levels) != 2:
        raise AnalysisInputError(TF("« {0} » doit avoir exactement 2 niveaux (il en a {1}).", name, len(levels)))
    low, high = levels
    return np.where(s == high, 1.0, -1.0), low, high


def lenth(effects: np.ndarray, alpha: float = 0.05) -> tuple[float, float]:
    """(PSE, marge d'erreur) de Lenth pour des effets sans estimation de l'erreur."""
    a = np.abs(effects)
    s0 = 1.5 * np.median(a)
    trimmed = a[a < 2.5 * s0]
    pse = 1.5 * np.median(trimmed) if len(trimmed) else s0
    d = len(a) / 3
    return float(pse), float(stats.t.ppf(1 - alpha / 2, d) * pse)


def analyze_factorial(df: pd.DataFrame, factors: list[str], response: str, alpha: float = 0.05,
                      max_order: int = 3) -> dict[str, Any]:
    if not 2 <= len(factors) <= 7:
        raise AnalysisInputError(T("Indiquez entre 2 et 7 facteurs."))
    for c in [*factors, response]:
        if c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    if not pd.api.types.is_numeric_dtype(df[response]):
        raise AnalysisInputError(TF("« {0} » doit contenir des nombres.", response))
    d = df[[*factors, response]].dropna()
    # points au centre éventuels (valeur intermédiaire numérique) : écartés de l'estimation des effets, utilisés pour la courbure
    is_corner = pd.Series(True, index=d.index)
    for f in factors:
        if pd.api.types.is_numeric_dtype(d[f]):
            lo, hi = d[f].min(), d[f].max()
            is_corner &= d[f].isin([lo, hi])
    centers = d[~is_corner]
    d = d[is_corner]
    coded, levels = {}, {}
    for f in factors:
        coded[f], lo, hi = _code(d[f], f)
        levels[f] = {"low": lo.item() if hasattr(lo, "item") else lo, "high": hi.item() if hasattr(hi, "item") else hi}
    y = d[response].to_numpy(float)
    n = len(y)
    replicated = bool(d.groupby(factors).size().max() > 1)
    if not replicated:  # plan sans répétition : modèle saturé, significativité par la méthode de Lenth
        max_order = len(factors)

    # termes : effets principaux puis interactions, ajoutés seulement s'ils ne sont pas confondus avec les précédents
    cols, names, dropped = [np.ones(n)], [T("Moyenne")], []
    for order in range(1, min(max_order, len(factors)) + 1):
        for combo in itertools.combinations(factors, order):
            col = np.prod([coded[f] for f in combo], axis=0)
            if np.linalg.matrix_rank(np.column_stack([*cols, col])) > len(cols) and len(cols) < n:
                cols.append(col)
                names.append(" × ".join(combo))
            elif order > 1:
                dropped.append(" × ".join(combo))
            else:
                raise AnalysisInputError(TF("L'effet de « {0} » ne peut pas être estimé : plan incomplet.", combo[0]))
    X = np.column_stack(cols)
    beta, *_ = np.linalg.lstsq(X, y, rcond=None)
    fitted = X @ beta
    dof = n - X.shape[1]
    rss = float(((y - fitted) ** 2).sum())
    tss = float(((y - y.mean()) ** 2).sum())
    effects = 2 * beta[1:]
    rows = []
    if replicated and dof > 0:
        sigma2 = rss / dof
        se = np.sqrt(np.diag(sigma2 * np.linalg.inv(X.T @ X)))[1:]
        tvals = beta[1:] / se
        pvals = 2 * stats.t.sf(np.abs(tvals), dof)
        method = TF("le test t des coefficients ({0} degrés de liberté résiduels)", dof)
        for nm, e, c, t, p in zip(names[1:], effects, beta[1:], tvals, pvals):
            rows.append({"term": nm, "effect": float(e), "coefficient": float(c), "t": float(t), "p_value": float(p),
                         "significant": bool(p < alpha)})
        margin = None
    else:
        pse, margin = lenth(effects, alpha)
        method = T("la méthode de Lenth (plan sans répétition)")
        for nm, e, c in zip(names[1:], effects, beta[1:]):
            rows.append({"term": nm, "effect": float(e), "coefficient": float(c), "t": float(e / pse) if pse else None,
                         "p_value": None, "significant": bool(abs(e) > margin)})
    rows.sort(key=lambda r: -abs(r["effect"]))

    main = []
    for f in factors:
        lo_mean = float(y[coded[f] < 0].mean())
        hi_mean = float(y[coded[f] > 0].mean())
        main.append({"factor": f, "low": levels[f]["low"], "high": levels[f]["high"], "mean_low": lo_mean, "mean_high": hi_mean})
    top_int = next((r for r in rows if " × " in r["term"] and r["term"].count(" × ") == 1), None)
    interaction_plot = None
    if top_int:
        a, b = top_int["term"].split(" × ")
        interaction_plot = {"a": a, "b": b, "cells": [
            {"a": levels[a]["low" if sa < 0 else "high"], "b": levels[b]["low" if sb < 0 else "high"],
             "mean": float(y[(coded[a] == sa) & (coded[b] == sb)].mean())}
            for sa in (-1, 1) for sb in (-1, 1) if ((coded[a] == sa) & (coded[b] == sb)).any()]}

    curvature = None
    if len(centers):
        yc = centers[response].to_numpy(float)
        diff = float(yc.mean() - y.mean())
        curvature = {"n_center": len(yc), "center_mean": float(yc.mean()), "corner_mean": float(y.mean()), "difference": diff}
        if dof > 0 and len(yc) > 1:
            se_c = math.sqrt(rss / dof * (1 / n + 1 / len(yc)))
            curvature["p_value"] = float(2 * stats.t.sf(abs(diff) / se_c, dof)) if se_c > 0 else None

    sig = [r for r in rows if r["significant"]]
    best = {f: (levels[f]["high"] if next(r["effect"] for r in rows if r["term"] == f) > 0 else levels[f]["low"]) for f in factors}
    interp = (TF("{0} effet(s) significatif(s) sur {1}, selon {2}", len(sig), len(rows), method)
              + (T(" : ") + ", ".join(decimal_text(f"{r['term']} ({'+' if r['effect'] > 0 else ''}{r['effect']:.3g})") for r in sig[:6]) if sig else "")
              + T(". Pour augmenter la réponse, d'après les effets principaux : ")
              + ", ".join(TF("{0} au niveau {1}", f, v) for f, v in best.items()) + ".")
    warnings = []
    if dropped:
        warnings.append(T("Effets confondus (plan fractionnaire ou incomplet), non estimés : ") + ", ".join(dropped[:8])
                        + ("…" if len(dropped) > 8 else "") + ".")
    if any(" × " in r["term"] and r["significant"] for r in rows):
        warnings.append(T("Une interaction est significative : le meilleur niveau d'un facteur dépend de l'autre. Lisez le graphique d'interaction avant de conclure."))
    if curvature and curvature.get("p_value") is not None and curvature["p_value"] < alpha:
        warnings.append(T("Courbure significative aux points au centre : le modèle linéaire ne suffit pas, un plan pour surface de réponse serait utile."))
    return {
        "factors": factors, "response": response, "levels": levels, "n_runs": n, "alpha": alpha, "method": method,
        "residual_df": dof, "replicated": replicated, "r2": (1 - rss / tss) if tss > 0 and dof > 0 else None, "mean": float(beta[0]),
        "lenth_margin": margin, "effects": rows, "main_effects": main, "interaction_plot": interaction_plot,
        "curvature": curvature, "suggested_settings": best, "warnings": warnings, "interpretation": interp,
    }
