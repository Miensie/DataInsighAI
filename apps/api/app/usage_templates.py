"""Modèles d'analyse par usage (ventes, qualité, enquêtes, finances, RH).

L'utilisateur indique le rôle de ses colonnes (« le montant », « la région »…) ; le modèle enchaîne les analyses
adaptées à ce métier et rédige les conclusions avec son vocabulaire. Mêmes garanties que l'analyse automatique :
règles fixes, aucune IA, analyses enregistrées dans le projet, droits de l'offre et quota appliqués. Les quelques
calculs faits directement avec pandas (parts du total, Pareto, capabilité) sont de l'arithmétique simple sur les données.
"""
from __future__ import annotations

import math
from typing import Any

import pandas as pd
from fastapi import HTTPException

from datainsight_engine.profiling import profile_dataframe

from datainsight_engine.forecasting import parse_dates

from .auto_analysis import (MAX_GROUPS, _finding, _Runner, association, compare, correlations, describe, forecast_finding,
                            num, package, pct, pval, q)
from .models import Dataset, Organization, User

# kind : "numeric" (une colonne de nombres), "category" (une colonne de groupes), "date" (une colonne de dates),
#        "number" (une valeur saisie)
TEMPLATES: dict[str, dict] = {
    "ventes": {
        "title": "Ventes et commerce",
        "description": "Ce qui fait le chiffre : qui contribue le plus, ce qui diffère d'un groupe à l'autre, ce qui influence les ventes.",
        "roles": [
            {"key": "montant", "label": "Montant des ventes ou quantité", "kind": "numeric", "required": True, "multiple": False},
            {"key": "groupes", "label": "Ce qui distingue les ventes (région, produit, canal, vendeur…)", "kind": "category", "required": True, "multiple": True},
            {"key": "facteurs", "label": "Ce qui pourrait les influencer (prix, remise, publicité…)", "kind": "numeric", "required": False, "multiple": True},
            {"key": "date", "label": "Date de la vente, pour prévoir les prochains mois", "kind": "date", "required": False, "multiple": False},
        ],
    },
    "qualite": {
        "title": "Qualité et production",
        "description": "Capabilité par rapport aux spécifications, différences entre lots ou machines, Pareto des défauts.",
        "roles": [
            {"key": "mesure", "label": "Mesure contrôlée (teneur, épaisseur, poids…)", "kind": "numeric", "required": True, "multiple": False},
            {"key": "lot", "label": "Lot, machine, opérateur ou équipe", "kind": "category", "required": False, "multiple": False},
            {"key": "defaut", "label": "Type de défaut ou de non-conformité", "kind": "category", "required": False, "multiple": False},
            {"key": "lsl", "label": "Limite inférieure de spécification", "kind": "number", "required": False, "multiple": False},
            {"key": "usl", "label": "Limite supérieure de spécification", "kind": "number", "required": False, "multiple": False},
        ],
    },
    "enquete": {
        "title": "Enquêtes et satisfaction",
        "description": "Répartition des notes, différences selon le profil des répondants, liens entre les réponses.",
        "roles": [
            {"key": "note", "label": "Note ou score (satisfaction, recommandation…)", "kind": "numeric", "required": True, "multiple": False},
            {"key": "profils", "label": "Profil des répondants (âge, sexe, canal, ville…)", "kind": "category", "required": True, "multiple": True},
            {"key": "question", "label": "Autre question à choix (oui/non, motif…)", "kind": "category", "required": False, "multiple": False},
        ],
    },
    "finances": {
        "title": "Finances et gestion",
        "description": "Ce qui explique un indicateur (coût, marge, chiffre d'affaires) et comment il se répartit.",
        "roles": [
            {"key": "indicateur", "label": "Indicateur à expliquer (coût, marge, chiffre d'affaires…)", "kind": "numeric", "required": True, "multiple": False},
            {"key": "facteurs", "label": "Facteurs possibles (volumes, prix, effectifs…)", "kind": "numeric", "required": True, "multiple": True},
            {"key": "categorie", "label": "Site, service ou période", "kind": "category", "required": False, "multiple": False},
        ],
    },
    "rh": {
        "title": "Ressources humaines",
        "description": "Écarts entre services ou postes, et lien avec l'âge, l'ancienneté ou d'autres variables.",
        "roles": [
            {"key": "indicateur", "label": "Indicateur (absences, heures, salaire, formation…)", "kind": "numeric", "required": True, "multiple": False},
            {"key": "groupes", "label": "Service, site ou catégorie de poste", "kind": "category", "required": True, "multiple": True},
            {"key": "autres", "label": "Autres variables (âge, ancienneté…)", "kind": "numeric", "required": False, "multiple": True},
        ],
    },
}


def public_list() -> list[dict]:
    return [{"id": k, **v} for k, v in TEMPLATES.items()]


# ------------------------------------------------------------------------------------------- validation
def _validate(tpl: dict, roles: dict[str, Any], df: pd.DataFrame, profile: dict) -> dict[str, Any]:
    kinds = {c["name"]: c for c in profile["columns"]}
    allowed = {r["key"] for r in tpl["roles"]}
    unknown = set(roles) - allowed
    if unknown:
        raise HTTPException(422, f"Rôle(s) inconnu(s) : {', '.join(sorted(unknown))}")
    out: dict[str, Any] = {}
    for role in tpl["roles"]:
        key, val = role["key"], roles.get(role["key"])
        empty = val is None or val == "" or val == []
        if empty:
            if role["required"]:
                raise HTTPException(422, f"Indiquez : {role['label']}.")
            out[key] = [] if role["multiple"] else None
            continue
        if role["kind"] == "number":
            try:
                out[key] = float(str(val).replace(",", "."))
            except ValueError:
                raise HTTPException(422, f"{role['label']} : nombre attendu.")
            continue
        cols = val if isinstance(val, list) else [val]
        if not role["multiple"] and len(cols) != 1:
            raise HTTPException(422, f"{role['label']} : une seule colonne.")
        for c in cols:
            if not isinstance(c, str) or c not in kinds:
                raise HTTPException(422, f"Colonne introuvable : {c}")
            info = kinds[c]
            if role["kind"] == "numeric" and info["kind"] != "numeric":
                raise HTTPException(422, f"{q(c)} ne contient pas des nombres ({role['label']}).")
            if role["kind"] == "date" and parse_dates(df[c].dropna()).notna().mean() < 0.9:
                raise HTTPException(422, f"{q(c)} ne contient pas des dates lisibles (ex. 2026-12-15 ou 15/12/2026).")
            if role["kind"] == "category" and not (2 <= info["n_unique"] <= MAX_GROUPS):
                raise HTTPException(422, f"{q(c)} a {info['n_unique']} valeurs différentes : il en faut entre 2 et "
                                         f"{MAX_GROUPS} pour former des groupes ({role['label']}).")
        out[key] = cols[:5] if role["multiple"] else cols[0]
    used = [c for r in tpl["roles"] if r["kind"] != "number" for c in
            (out[r["key"]] if isinstance(out[r["key"]], list) else [out[r["key"]]] if out[r["key"]] else [])]
    dup = {c for c in used if used.count(c) > 1}
    if dup:
        raise HTTPException(422, f"Une colonne ne peut jouer qu'un seul rôle : {', '.join(q(c) for c in sorted(dup))}.")
    return out


# ------------------------------------------------------------------------------------------- calculs métier
def contribution(df: pd.DataFrame, value: str, cat: str, what: str = "du total") -> list[dict]:
    """Part de chaque groupe dans la somme (ventes, coûts) et nombre de groupes qui font 80 % du total."""
    sub = df[[value, cat]].dropna()
    sums = sub.groupby(cat, observed=True)[value].sum().sort_values(ascending=False)
    total = float(sums.sum())
    if total <= 0 or (sums < 0).any() or len(sums) < 2:
        return []
    shares = sums / total
    n80 = int((shares.cumsum() < 0.8).sum()) + 1
    top = " ; ".join(f"{lvl} : {pct(100 * sh)} % ({num(sums[lvl])})" for lvl, sh in list(shares.items())[:4])
    text = (f"Répartition {what} de {q(value)} selon {q(cat)} : {top}. "
            f"{n80} sur {len(sums)} représentent 80 % {what}.")
    return [_finding(f"{value} par {cat}", text, None, "contribution", n80 < len(sums) / 2)]


def pareto(df: pd.DataFrame, cat: str) -> list[dict]:
    counts = df[cat].dropna().value_counts()
    if counts.empty:
        return []
    shares = counts / counts.sum()
    n80 = int((shares.cumsum() < 0.8).sum()) + 1
    top = " ; ".join(f"{lvl} : {pct(100 * sh)} % ({n})" for (lvl, sh), n in zip(list(shares.items())[:5], counts.values[:5]))
    text = (f"Pareto de {q(cat)} ({int(counts.sum())} cas) : {n80} type(s) sur {len(counts)} représentent 80 % des cas. "
            f"Les plus fréquents : {top}. Traiter ces premiers types en priorité réduit le plus les non-conformités.")
    return [_finding(f"Pareto de {cat}", text, None, "pareto", True)]


def capability(df: pd.DataFrame, value: str, lsl: float | None, usl: float | None) -> list[dict]:
    x = df[value].dropna().astype(float)
    if len(x) < 2 or (lsl is None and usl is None):
        return []
    mu, sd = float(x.mean()), float(x.std(ddof=1))
    out_n = int(((x < lsl).sum() if lsl is not None else 0) + ((x > usl).sum() if usl is not None else 0))
    parts = [f"{out_n} mesure(s) sur {len(x)} hors spécification ({pct(100 * out_n / len(x))} %)"]
    if sd == 0 or math.isnan(sd):
        return [_finding("Capabilité", parts[0] + ". Dispersion nulle : capabilité non calculable.", None, "capability", out_n > 0)]
    cpk_terms = []
    if lsl is not None:
        cpk_terms.append((mu - lsl) / (3 * sd))
    if usl is not None:
        cpk_terms.append((usl - mu) / (3 * sd))
    cpk = min(cpk_terms)
    if lsl is not None and usl is not None:
        parts.append(f"Cp = {num((usl - lsl) / (6 * sd))}")
    parts.append(f"Cpk = {num(cpk)}")
    verdict = ("procédé capable (Cpk ≥ 1,33, seuil usuel)" if cpk >= 1.33 else
               "procédé tout juste capable (Cpk entre 1 et 1,33)" if cpk >= 1 else
               "procédé non capable (Cpk < 1) : une part notable de la production risque de sortir des limites")
    text = (f"Capabilité de {q(value)} (moyenne {num(mu)}, écart-type {num(sd)}) : " + " ; ".join(parts) + f". {verdict}. "
            "Ces indices supposent une distribution à peu près normale et un procédé stable.")
    return [_finding("Capabilité", text, None, "capability", cpk < 1.33 or out_n > 0)]


def explain(r: _Runner, target: str, factors: list[str]) -> list[dict]:
    if not factors:
        return []
    got = r.run("linear_regression", {"target": target, "features": factors}, f"Expliquer {target} par {', '.join(factors)}")
    if not got:
        return []
    aid, res = got
    coefs = [c for c in res["coefficients"] if c["term"] != "const"]
    sig = [c for c in coefs if c["p_value"] < 0.05]
    effects = " ; ".join(f"{q(c['term'])} : {'+' if c['estimate'] > 0 else ''}{num(c['estimate'])} par unité ({pval(c['p_value'])})"
                         for c in sig) or "aucun facteur n'a d'effet net significatif"
    who = f"Ensemble, {', '.join(q(f) for f in factors)} expliquent" if len(factors) > 1 else f"{q(factors[0])} explique"
    text = (f"{who} {pct(100 * res['r2'])} % des variations de {q(target)} "
            f"(R², régression linéaire, {pval(res['f_p_value'])}). Effets nets, à autres facteurs constants : {effects}.")
    return [_finding(f"Ce qui explique {target}", text, aid, "linear_regression", res["f_p_value"] < 0.05)]


def _levene(r: _Runner, value: str, group: str) -> list[dict]:
    got = r.run("levene", {"value": value, "group": group}, f"Comparer la dispersion de {value} selon {group}")
    if not got:
        return []
    aid, res = got
    p = res["p_value"]
    if p < 0.05:
        return [_finding(f"Dispersion de {value}", f"La régularité de {q(value)} n'est pas la même selon {q(group)} : certains "
                         f"groupes sont plus dispersés que d'autres (test de Levene, {pval(p)}).", aid, "levene", True)]
    return [_finding(f"Dispersion de {value}", f"La dispersion de {q(value)} est comparable selon {q(group)} "
                     f"(test de Levene, {pval(p)}).", aid, "levene", False)]


def _distribution(df: pd.DataFrame, col: str) -> list[dict]:
    x = df[col].dropna()
    if x.nunique() > 11:
        return []
    shares = x.value_counts(normalize=True).sort_index()
    text = f"Répartition de {q(col)} : " + " ; ".join(f"{num(v)} : {pct(100 * s)} %" for v, s in shares.items()) + "."
    return [_finding(f"Répartition de {col}", text, None, "distribution", False)]


# ------------------------------------------------------------------------------------------- exécution
def run(db, user: User, org: Organization, ds: Dataset, df: pd.DataFrame, template_id: str, roles: dict) -> dict:
    tpl = TEMPLATES.get(template_id)
    if tpl is None:
        raise HTTPException(404, "Modèle inconnu.")
    profile = profile_dataframe(df)
    R = _validate(tpl, roles or {}, df, profile)
    r = _Runner(db, user, org, ds, df)
    f: list[dict] = []
    values: list[str] = []
    groups: list[str] = []

    if template_id == "ventes":
        values, groups = [R["montant"], *R["facteurs"]], R["groupes"]
        f += describe(r, [R["montant"]])
        for g in groups:
            f += contribution(df, R["montant"], g)
            f += compare(r, df, R["montant"], g)
        if R["facteurs"]:
            f += correlations(r, values, focus=R["montant"])
            f += explain(r, R["montant"], R["facteurs"])
        if R["date"]:
            f += forecast_finding(r, R["date"], R["montant"])

    elif template_id == "qualite":
        values, groups = [R["mesure"]], [g for g in (R["lot"], R["defaut"]) if g]
        f += describe(r, values)
        got = r.run("normality", {"column": R["mesure"]}, f"Normalité de {R['mesure']}")
        if got:
            aid, res = got
            ok = res["p_value"] >= 0.05
            f.append(_finding("Forme de la distribution", f"La distribution de {q(R['mesure'])} est "
                              f"{'compatible avec une loi normale' if ok else 'éloignée d’une loi normale'} "
                              f"(Shapiro-Wilk, {pval(res['p_value'])})." + ("" if ok else " Interprétez la capabilité avec prudence."),
                              aid, "normality", not ok))
        f += capability(df, R["mesure"], R["lsl"], R["usl"])
        if R["lot"]:
            f += compare(r, df, R["mesure"], R["lot"])
            f += _levene(r, R["mesure"], R["lot"])
        if R["defaut"]:
            f += pareto(df, R["defaut"])
            if R["lot"]:
                f += association(r, R["defaut"], R["lot"])

    elif template_id == "enquete":
        values, groups = [R["note"]], [*R["profils"], *([R["question"]] if R["question"] else [])]
        f += describe(r, values)
        f += _distribution(df, R["note"])
        for g in R["profils"]:
            f += compare(r, df, R["note"], g, force_nonparametric=True)  # notes : échelle ordinale
        if R["question"]:
            f += _distribution(df, R["question"]) if df[R["question"]].nunique() <= 11 else []
            for g in R["profils"]:
                f += association(r, R["question"], g)

    elif template_id == "finances":
        values, groups = [R["indicateur"], *R["facteurs"]], [R["categorie"]] if R["categorie"] else []
        f += describe(r, values)
        f += correlations(r, values, focus=R["indicateur"])
        f += explain(r, R["indicateur"], R["facteurs"])
        if R["categorie"]:
            f += contribution(df, R["indicateur"], R["categorie"])
            f += compare(r, df, R["indicateur"], R["categorie"])

    elif template_id == "rh":
        values, groups = [R["indicateur"], *R["autres"]], R["groupes"]
        f += describe(r, values)
        for g in groups:
            f += compare(r, df, R["indicateur"], g)
        if R["autres"]:
            f += correlations(r, values, focus=R["indicateur"])
        if len(groups) >= 2:
            f += association(r, groups[0], groups[1])

    return package(r, profile, values, groups, [], f, title=tpl["title"])
