"""Chimiométrie : régression PLS et validation de méthode analytique par le profil d'exactitude.

Le profil d'exactitude reprend les calculs de l'outil « accuracy » de l'auteur (ISO 5725-2, intervalles
β-expectation de Mee 1984 tels que formalisés par Feinberg 2010) :
- étalonnage par série (une droite ou une courbe par jour), puis concentrations retrouvées par la fonction inverse ;
- par niveau : biais, répétabilité, variance inter-séries, fidélité intermédiaire ;
- intervalle de tolérance β-expectation comparé aux limites d'acceptation ±λ.
"""
from __future__ import annotations

from collections import defaultdict
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from .hypothesis import AnalysisInputError
from .i18n import T, TF
from .quality import _fr, _num


# ============================================================================================ Régression PLS
def pls_regression(df: pd.DataFrame, target: str, features: list[str], n_components: int | None = None,
                   cv_folds: int = 5, random_state: int = 42) -> dict[str, Any]:
    """Régression PLS (moindres carrés partiels) sur variables centrées-réduites. Nombre de composantes choisi par
    validation croisée (RMSECV minimal) sauf s'il est imposé. Adaptée aux variables nombreuses et corrélées."""
    from sklearn.cross_decomposition import PLSRegression
    from sklearn.model_selection import KFold, cross_val_predict

    if len(set(features)) != len(features) or target in features:
        raise AnalysisInputError(T("La variable cible ne peut pas aussi être une variable explicative."))
    if len(features) < 2:
        raise AnalysisInputError(TF("Au moins {0} variables numériques sont nécessaires.", 2))
    for c in [target, *features]:
        _num(df, c)
    data = df[[target, *features]].dropna()
    n, p = len(data), len(features)
    if n < 10:
        raise AnalysisInputError(TF("Observations insuffisantes ({0}) pour {1} plis.", n, cv_folds))
    X, y = data[features].to_numpy(float), data[target].to_numpy(float)
    if (X.std(axis=0) == 0).any():
        raise AnalysisInputError(T("Une variable explicative est constante."))
    if y.std() == 0:
        raise AnalysisInputError(T("La variable cible est constante."))

    folds = min(cv_folds, n)
    cv = KFold(n_splits=folds, shuffle=True, random_state=random_state)
    a_max = max(1, min(10, p, n - n // folds - 1))
    ss = float(np.sum((y - y.mean()) ** 2))
    path = []
    for a in range(1, a_max + 1):
        pred = cross_val_predict(PLSRegression(n_components=a, scale=True), X, y, cv=cv).ravel()
        press = float(np.sum((y - pred) ** 2))
        path.append({"n_components": a, "rmsecv": float(np.sqrt(press / n)), "q2": 1 - press / ss})
    chosen = int(n_components) if n_components else min(path, key=lambda r: r["rmsecv"])["n_components"]
    if not 1 <= chosen <= a_max:
        raise AnalysisInputError(TF("Nombre de composantes invalide (entre 1 et {0}).", a_max))

    model = PLSRegression(n_components=chosen, scale=True).fit(X, y)
    fitted = model.predict(X).ravel()
    cv_pred = cross_val_predict(PLSRegression(n_components=chosen, scale=True), X, y, cv=cv).ravel()
    # VIP : importance de chaque variable dans la projection (> 1 = influente)
    w, t, q = model.x_weights_, model.x_scores_, model.y_loadings_.ravel()
    ssa = (t ** 2).sum(axis=0) * q ** 2
    vip = np.sqrt(p * ((w / np.linalg.norm(w, axis=0)) ** 2 @ ssa) / ssa.sum())
    coef = np.asarray(model.coef_, float).reshape(-1)  # échelle d'origine (sklearn récent : forme (1, p))
    best = next(r for r in path if r["n_components"] == chosen)
    r2 = 1 - float(np.sum((y - fitted) ** 2)) / ss
    top = sorted(zip(features, vip), key=lambda z: -z[1])[:3]
    step = max(1, n // 1000)
    return {
        "model": T("Régression PLS"), "n": int(n), "n_dropped_missing": int(len(df) - n), "n_features": p,
        "n_components": chosen, "chosen_by_cv": not n_components, "cv_folds": folds,
        "r2_calibration": r2, "rmsec": float(np.sqrt(np.mean((y - fitted) ** 2))),
        "q2": best["q2"], "rmsecv": best["rmsecv"], "cv_path": path,
        "intercept": float(np.ravel(model.intercept_)[0]) if hasattr(model, "intercept_") else float(y.mean() - X.mean(0) @ coef),
        "coefficients": [{"term": f, "coef": float(c), "vip": float(v)} for f, c, v in zip(features, coef, vip)],
        "points": [{"observed": float(o), "predicted_cv": float(pv)} for o, pv in zip(y[::step], cv_pred[::step])],
        "interpretation": TF("Modèle PLS à {0} composante(s) : R² = {1}, Q² (validation croisée) = {2}, RMSECV = {3}. "
                             "Variables les plus influentes (VIP) : {4}.", chosen, _fr(r2, ".3f"), _fr(best["q2"], ".3f"),
                             _fr(best["rmsecv"], ".4g"), ", ".join(f"{f} ({_fr(v, '.2f')})" for f, v in top)),
        "warnings": ([T("Q² faible (< 0,5) : le modèle prédit mal de nouvelles observations.")] if best["q2"] < 0.5 else []),
        "notes": [T("Variables centrées-réduites ; les coefficients sont donnés sur l'échelle d'origine."),
                  T("VIP > 1 : variable importante pour la prédiction ; VIP < 0,8 : peu utile.")],
    }


# ==================================================================== Étalonnage (outil « accuracy » de l'auteur)
FORMS = ("linear", "log", "exp", "power")
FORM_LABELS = {"linear": "Linéaire", "log": "Logarithmique", "exp": "Exponentielle", "power": "Puissance",
               "origin": "Linéaire passant par l'origine"}
MODELS = {f"{f}_{w}" for f in FORMS for w in ("simple", "weighted")} | {"origin_simple", "best", "best_simple", "best_weighted"}


def _transform(form, x, y):
    X = np.log(x) if form in ("log", "power") else x
    Y = np.log(y) if form in ("exp", "power") else y
    return X, Y


def _level_weights(x, Y):
    """wk = 1/σk², σk : écart-type des répétitions du niveau k (échelle de régression). None si impossible."""
    w = np.ones_like(Y)
    for xv in np.unique(x):
        idx = x == xv
        if idx.sum() < 2:
            return None
        s = float(np.std(Y[idx], ddof=1))
        if s <= 1e-12:
            return None
        w[idx] = 1.0 / s ** 2
    return w


def _wls(X, Y, w):
    sw, swx, swy, swxy, swxx = w.sum(), (w * X).sum(), (w * Y).sum(), (w * X * Y).sum(), (w * X * X).sum()
    a = (sw * swxy - swx * swy) / (sw * swxx - swx ** 2)
    return float(a), float((swy - a * swx) / sw)


def _lack_of_fit(x, y, yhat, w, p=2, alpha=0.05):
    """SCE = SCE_EP + SCE_MA ; F = (SCE_MA/dlMA)/(SCE_EP/dlEP) comparé à F(1-α ; dlMA, dlEP)."""
    sce = float((w * (y - yhat) ** 2).sum())
    sce_ep = sum(float((w[x == v] * (y[x == v] - y[x == v].mean()) ** 2).sum()) for v in np.unique(x))
    dl_ep, dl_ma = len(x) - len(np.unique(x)), len(np.unique(x)) - p
    if dl_ep <= 0 or dl_ma <= 0 or sce_ep <= 1e-18:
        return {"f": None, "f_crit": None, "significant": None}
    f = (max(sce - sce_ep, 0.0) / dl_ma) / (sce_ep / dl_ep)
    fcrit = float(stats.f.ppf(1 - alpha, dl_ma, dl_ep))
    return {"f": float(f), "f_crit": fcrit, "significant": bool(f > fcrit)}


def _fit(x, y, form, weighted):
    if len(x) < 3 or (form in ("log", "power") and np.any(x <= 0)) or (form in ("exp", "power") and np.any(y <= 0)):
        return None
    if form == "origin":  # y = a·x, sans ordonnée à l'origine
        a = float((x * y).sum() / (x * x).sum())
        yhat, b, w = a * x, 0.0, np.ones_like(y)
        p_lof = 1
    else:
        X, Y = _transform(form, x, y)
        w = _level_weights(x, Y) if weighted else np.ones_like(Y)
        if w is None:
            return None
        a, b = _wls(X, Y, w)
        yhat = np.exp(a * X + b) if form in ("exp", "power") else a * X + b
        p_lof = 2
    m = float((w * y).sum() / w.sum())
    sct = float((w * (y - m) ** 2).sum())
    sce = float((w * (y - yhat) ** 2).sum())
    return {"form": form, "form_label": FORM_LABELS[form], "weighted": weighted, "slope": a, "intercept": b,
            "r2": 1 - sce / sct if sct > 0 else 1.0, "rmse": float(np.sqrt(sce / w.sum())), "n": int(len(x)),
            "lack_of_fit": _lack_of_fit(x, y, yhat, w, p_lof)}


def _calibrate(x, y, model: str):
    cands = [c for c in (*(_fit(x, y, f, wt) for wt in (False, True) for f in FORMS), _fit(x, y, "origin", False)) if c]
    if not cands:
        return None
    if model.startswith("best"):
        pool = [c for c in cands if c["form"] != "origin" and
                (model == "best" or c["weighted"] == (model == "best_weighted"))] or cands
        chosen = sorted(pool, key=lambda c: (round(c["rmse"], 9), -c["r2"]))[0]
    else:
        form, _, kind = model.rpartition("_")
        chosen = next((c for c in cands if c["form"] == form and c["weighted"] == (kind == "weighted")), None)
    if chosen is None:
        return None
    # Les 8 candidats (4 formes x simple/pondéré) restent visibles pour comparer les RMSE, comme dans l'outil d'origine
    return {**chosen, "candidates": [{k: c[k] for k in ("form", "form_label", "weighted", "r2", "rmse")}
                                     for c in cands if c["form"] != "origin"]}


def _inverse(m, y: float) -> float | None:
    a, b, form = m["slope"], m["intercept"], m["form"]
    if abs(a) < 1e-14:
        return None
    if form in ("linear", "origin"):
        return (y - b) / a
    if form == "log":
        return float(np.exp((y - b) / a))
    if y <= 0:
        return None
    t = (np.log(y) - b) / a
    return float(t) if form == "exp" else float(np.exp(t))


# =================================================================================== Profil d'exactitude
def accuracy_profile(df: pd.DataFrame, level: str, series: str, reference: str, response: str,
                     plan: str | None = None, calibration_value: str | None = None, model: str = "linear_simple",
                     beta: float = 0.80, lam: float = 0.10, method_name: str | None = None,
                     material: str | None = None, unit: str | None = None) -> dict[str, Any]:
    """Validation d'une méthode quantitative. Une ligne par mesure : niveau, série (jour, opérateur…), valeur de
    référence et réponse. Sans colonne « plan », la réponse est déjà une concentration (méthode directe) ; avec,
    les lignes du plan d'étalonnage servent à construire un modèle par série (méthode indirecte)."""
    if model not in MODELS:
        raise AnalysisInputError(TF("Modèle d'étalonnage inconnu : {0}", model))
    if not (0.5 <= beta < 1 and 0 < lam < 1):
        raise AnalysisInputError(T("β doit être entre 0,5 et 0,99 et λ entre 0,01 et 0,99."))
    for c in (level, series, plan):
        if c and c not in df.columns:
            raise AnalysisInputError(TF("Colonne introuvable : {0}", c))
    _num(df, reference), _num(df, response)
    cols = [c for c in (level, series, reference, response, plan) if c]
    data = df[cols].dropna(subset=[level, series, reference, response])

    models: dict[str, dict] = {}
    if plan:
        if calibration_value is None or not str(calibration_value).strip():
            raise AnalysisInputError(T("Indiquez la valeur de la colonne « plan » qui désigne l'étalonnage."))
        is_cal = data[plan].astype(str).str.strip().str.lower() == str(calibration_value).strip().lower()
        cal, val = data[is_cal], data[~is_cal]
        if cal.empty:
            raise AnalysisInputError(TF("Aucune ligne d'étalonnage : la valeur « {0} » est absente de « {1} ».", calibration_value, plan))
        for s, g in cal.groupby(series):
            m = _calibrate(g[reference].to_numpy(float), g[response].to_numpy(float), model)
            if m is None:
                raise AnalysisInputError(TF("Série « {0} » : étalonnage impossible avec ce modèle (au moins 3 points ; "
                                            "valeurs positives pour les modèles log, exponentiel et puissance ; "
                                            "répétitions par niveau pour le modèle pondéré).", s))
            models[str(s)] = m
    else:
        val = data
    if val.empty:
        raise AnalysisInputError(T("Aucune mesure de validation."))

    found = []
    for _, r in val.iterrows():
        s, x, y = str(r[series]), float(r[reference]), float(r[response])
        if plan:
            if s not in models:
                raise AnalysisInputError(TF("Série « {0} » : aucune ligne d'étalonnage pour cette série.", s))
            z = _inverse(models[s], y)
            if z is None or not np.isfinite(z):
                continue
        else:
            z = y
        found.append({"level": str(r[level]), "series": s, "x": x, "z": z})

    levels = []
    by_level: dict[str, list] = defaultdict(list)
    for f in found:
        by_level[f["level"]].append(f)
    for lv, rows in by_level.items():
        by_s: dict[str, list] = defaultdict(list)
        for r in rows:
            by_s[r["series"]].append(r["z"])
        groups = list(by_s.values())
        I, J, N = len(groups), min(len(g) for g in groups), len(rows)
        if I < 2 or J < 2:
            raise AnalysisInputError(TF("Niveau « {0} » : il faut au moins 2 séries et 2 répétitions par série.", lv))
        x_mean = float(np.mean([r["x"] for r in rows]))
        z = np.array([r["z"] for r in rows])
        z_mean = float(z.mean())
        means = np.array([np.mean(g) for g in groups])
        # Composantes de variance (ISO 5725-2)
        sr2 = sum(((np.array(g) - m) ** 2).sum() for g, m in zip(groups, means)) / sum(len(g) - 1 for g in groups)
        sce_b = sum(len(g) * (m - z_mean) ** 2 for g, m in zip(groups, means))
        sb2 = max(0.0, (sce_b / (I - 1) - sr2) / J)
        sfi2 = sr2 + sb2
        # Intervalle β-expectation (Mee 1984, Feinberg 2010)
        R = sb2 / sr2 if sr2 > 1e-20 else 0.0
        B = float(np.sqrt((R + 1) / (J * R + 1)))
        s_it = float(np.sqrt(sfi2) * np.sqrt(1 + 1 / (I * J * B ** 2)))
        nu = max(1.0, (R + 1) ** 2 / (((R + 1 / J) ** 2) / (I - 1) + (1 - 1 / J) / (I * J)))
        k = abs(float(stats.t.ppf((1 + beta) / 2, df=max(1, int(np.floor(nu))))))  # ν arrondi à l'entier inférieur
        low, high = z_mean - k * s_it, z_mean + k * s_it
        rel = (lambda v: 100 * v / x_mean) if x_mean else (lambda v: None)
        levels.append({
            "level": lv, "x_mean": x_mean, "z_mean": z_mean, "I": I, "J": J, "N": N,
            "bias_abs": z_mean - x_mean, "bias_rel": rel(z_mean - x_mean), "recovery": rel(z_mean),
            "s_r": float(np.sqrt(sr2)), "s_b": float(np.sqrt(sb2)), "s_fi": float(np.sqrt(sfi2)),
            "cv_r": 100 * float(np.sqrt(sr2)) / abs(z_mean) if z_mean else None,
            "cv_fi": 100 * float(np.sqrt(sfi2)) / abs(z_mean) if z_mean else None,
            "s_it": s_it, "k": k, "nu": float(nu), "low_abs": low, "high_abs": high,
            "low_rel": rel(low), "high_rel": rel(high),
            "accepted": bool(x_mean and 100 * (1 - lam) <= rel(low) and rel(high) <= 100 * (1 + lam)),
        })
    levels.sort(key=lambda r: r["x_mean"])

    ok = [lv for lv in levels if lv["accepted"]]
    if len(ok) == len(levels):
        verdict = TF("Méthode valide sur tout le domaine étudié ({0} à {1}) : à chaque niveau, l'intervalle de tolérance "
                     "à {2} % reste dans les limites d'acceptation de ±{3} %.", _fr(levels[0]["x_mean"], ".4g"),
                     _fr(levels[-1]["x_mean"], ".4g"), _fr(100 * beta, ".0f"), _fr(100 * lam, ".0f"))
    elif not ok:
        verdict = TF("Méthode non valide : à aucun niveau l'intervalle de tolérance à {0} % ne reste dans les limites "
                     "de ±{1} %.", _fr(100 * beta, ".0f"), _fr(100 * lam, ".0f"))
    else:
        verdict = TF("Méthode valide pour {0} niveau(x) sur {1} : {2}. Hors de ces niveaux, l'intervalle de tolérance "
                     "dépasse les limites de ±{3} %.", len(ok), len(levels), ", ".join(str(lv["level"]) for lv in ok),
                     _fr(100 * lam, ".0f"))
    warnings = [TF("Série « {0} » : défaut d'ajustement significatif (test LOF) ; un autre modèle d'étalonnage "
                   "conviendrait mieux.", s) for s, m in models.items() if m["lack_of_fit"]["significant"]]
    if len(found) < len(val):
        warnings.append(TF("{0} mesure(s) sans concentration calculable (hors du domaine du modèle).", len(val) - len(found)))
    return {
        "method": T("direct") if not plan else T("indirect (étalonnage par série)"),
        "beta": beta, "lambda": lam, "model": model,
        "method_name": method_name or None, "material": material or None, "unit": unit or None,
        "calibration": [{"series": s, **m} for s, m in models.items()],
        "levels": levels, "valid": len(ok) == len(levels),
        "interpretation": verdict, "warnings": warnings,
        "notes": [T("Calculs : ISO 5725-2 pour la répétabilité et la fidélité intermédiaire ; intervalle β-expectation "
                    "de Mee (1984) selon Feinberg (2010) ; quantile de Student lu avec la partie entière de ν.")],
    }
