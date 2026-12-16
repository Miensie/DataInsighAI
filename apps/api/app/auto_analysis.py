"""« Analyser mon fichier » : un premier diagnostic automatique, sans connaissance statistique.

Le choix des analyses suit des règles fixes et vérifiables (aucune IA) :
- qualité des données (profil) : manquants, doublons, valeurs inhabituelles, formats ;
- statistiques descriptives des colonnes numériques ;
- corrélations entre colonnes numériques ;
- comparaisons d'une valeur numérique selon une colonne de groupes (2 à 12 groupes d'au moins 3 lignes) :
  test t de Welch ou ANOVA si chaque groupe compte au moins 30 lignes ou passe le test de Shapiro-Wilk,
  sinon Mann-Whitney ou Kruskal-Wallis ;
- lien entre deux colonnes de groupes (khi-deux).
Chaque analyse exécutée est enregistrée dans le projet comme une analyse ordinaire (droits de l'offre et quota
mensuel appliqués). Les phrases de synthèse ne reprennent que des valeurs calculées par le moteur ou par pandas.
"""
from __future__ import annotations

import logging
import math
from typing import Any

import numpy as np
import pandas as pd
from fastapi import HTTPException

from datainsight_engine import __version__ as ENGINE_VERSION
from datainsight_engine import hypothesis as H
from datainsight_engine.forecasting import detect_date_columns
from datainsight_engine.profiling import profile_dataframe

from .analysis_registry import REGISTRY
from .deps import audit
from .jsonutil import to_jsonable
from .models import Analysis, Dataset, Organization, User
from .plans import limits_for
from .quotas import check_analysis_allowed

log = logging.getLogger("datainsight.auto")

MAX_COMPARISONS = 4
MAX_COLUMNS = 15
MIN_GROUP = 3
MAX_GROUPS = 12

# Offre minimale qui inclut chaque analyse (affichée quand l'offre actuelle ne la permet pas)
_NEEDS = {"forecast": "Starter", "ttest_independent": "Starter", "anova_oneway": "Starter", "mann_whitney": "Starter",
          "kruskal_wallis": "Starter", "chi2": "Starter"}
_TEST_NAMES = {"ttest_independent": "test t de Welch", "anova_oneway": "ANOVA à un facteur",
               "mann_whitney": "test de Mann-Whitney", "kruskal_wallis": "test de Kruskal-Wallis", "chi2": "test du khi-deux"}


# ------------------------------------------------------------------------------------------- formatage
def num(x: Any) -> str:
    """Nombre lisible en français : virgule décimale, espace fine pour les milliers."""
    if x is None:
        return "—"
    x = float(x)
    if math.isnan(x) or math.isinf(x):
        return "—"
    a = abs(x)
    if a >= 1000:
        return f"{x:,.0f}".replace(",", " ")
    s = f"{x:.1f}" if a >= 100 else f"{x:.2f}" if a >= 1 else "0" if a == 0 else f"{x:.3g}"
    if "." in s and "e" not in s:
        s = s.rstrip("0").rstrip(".")
    return s.replace(".", ",")


def pct(x: float) -> str:
    """Pourcentage à une décimale, virgule française (12,7 ; 70)."""
    s = f"{x:.1f}"
    return (s[:-2] if s.endswith(".0") else s).replace(".", ",")


def pval(p: float) -> str:
    return "p < 0,001" if p < 0.001 else f"p = {f'{p:.3f}'.replace('.', ',')}"


def q(name: str) -> str:
    return f"« {name} »"


# ------------------------------------------------------------------------------------------- colonnes
def _is_identifier(name: str, s: pd.Series) -> bool:
    low = name.lower()
    if low in {"id", "code", "numero", "numéro", "n°", "index"} or low.startswith("id_") or low.endswith("_id"):
        return True
    x = s.dropna()
    return (pd.api.types.is_integer_dtype(x) or (len(x) and np.all(np.mod(x.astype(float), 1) == 0))) \
        and x.nunique() == len(x) and len(x) > 20


def _columns(df: pd.DataFrame, profile: dict) -> tuple[list[str], list[str], list[str]]:
    """(colonnes numériques à analyser, colonnes de groupes, identifiants ignorés)."""
    values, groups, ids = [], [], []
    for c in profile["columns"]:
        name, s = c["name"], df[c["name"]]
        if c["is_constant"]:
            continue
        if c["kind"] == "numeric":
            (ids if _is_identifier(name, s) else values).append(name)
        elif c["kind"] in ("categorical", "boolean") and 2 <= c["n_unique"] <= MAX_GROUPS:
            if s.value_counts(dropna=True).min() >= MIN_GROUP:
                groups.append(name)
    return values[:MAX_COLUMNS], groups, ids


def _normal_enough(sub: pd.DataFrame, value: str, group: str) -> bool:
    for _, part in sub.groupby(group, observed=True):
        x = part[value]
        if len(x) >= 30:
            continue
        try:
            if H.normality_shapiro(x, 0.05)["p_value"] < 0.05:
                return False
        except Exception:  # trop peu de valeurs distinctes, etc. : on reste prudent
            return False
    return True


# ------------------------------------------------------------------------------------------- qualité
def _quality(profile: dict, ids: list[str]) -> list[str]:
    out = []
    n = profile["n_rows"]
    missing = [c for c in profile["columns"] if c["n_missing"] > 0]
    if missing:
        worst = max(missing, key=lambda c: c["pct_missing"])
        out.append(f"{len(missing)} colonne(s) ont des valeurs manquantes (jusqu'à {num(worst['pct_missing'])} % "
                   f"pour {q(worst['name'])}). Les analyses ignorent ces cases vides.")
    if profile["n_duplicate_rows"]:
        out.append(f"{profile['n_duplicate_rows']} ligne(s) en double sur {n}. Vérifiez s'il s'agit d'erreurs de saisie.")
    outl = sorted([c for c in profile["columns"] if (c.get("outliers") or {}).get("count")],
                  key=lambda c: -c["outliers"]["count"])[:3]
    for c in outl:
        out.append(f"{c['outliers']['count']} valeur(s) inhabituelle(s) dans {q(c['name'])} "
                   f"(hors de {num(c['outliers']['lower'])} à {num(c['outliers']['upper'])}).")
    for c in profile["columns"]:
        if c.get("format_warning"):
            out.append(f"{q(c['name'])} : {c['format_warning']} Corrigez-la dans le Data Explorer pour l'analyser.")
    for name in ids:
        out.append(f"{q(name)} ressemble à un identifiant : elle n'est pas analysée.")
    if profile["constant_columns"]:
        out.append("Colonne(s) constante(s), sans information : " + ", ".join(q(c) for c in profile["constant_columns"]) + ".")
    return out or ["Aucun problème de qualité repéré : pas de case vide, de doublon ni de valeur inhabituelle."]


# ------------------------------------------------------------------------------------------- exécution
class _Runner:
    def __init__(self, db, user: User, org: Organization, ds: Dataset, df: pd.DataFrame):
        self.db, self.user, self.org, self.ds, self.df = db, user, org, ds, df
        self.allowed = limits_for(org.plan).kinds
        self.created: list[str] = []
        self.locked: list[dict] = []
        self.quota_reached = False

    def run(self, kind: str, params: dict, title: str) -> tuple[str, dict] | None:
        """Exécute et enregistre une analyse. None si l'offre ne la permet pas, si le quota est atteint ou si le
        calcul est impossible sur ces données."""
        if kind not in self.allowed:
            self.locked.append({"title": title, "needs": _NEEDS.get(kind, "Starter")})
            return None
        if self.quota_reached:
            return None
        try:
            check_analysis_allowed(self.db, self.org, kind)
        except HTTPException as e:
            if isinstance(e.detail, dict) and e.detail.get("code") == "quota_exceeded":
                self.quota_reached = True
                return None
            raise
        model, fn = REGISTRY[kind]
        p = model.model_validate(params)
        try:
            result = fn(self.df, p)
        except Exception as e:  # données inadaptées à ce test : on passe au suivant
            log.info("Analyse automatique %s ignorée : %s", kind, e)
            return None
        a = Analysis(organization_id=self.org.id, project_id=self.ds.project_id, dataset_id=self.ds.id, kind=kind,
                     params=p.model_dump(), result=to_jsonable(result), transform_steps_snapshot=self.ds.transform_steps,
                     engine_version=ENGINE_VERSION, created_by=self.user.id)
        self.db.add(a)
        self.db.flush()
        audit(self.db, "analysis.run", self.user, analysis_id=a.id, kind=kind, auto=True)
        self.db.commit()
        self.created.append(a.id)
        return a.id, result


def _finding(title: str, text: str, analysis_id: str | None, kind: str, key: bool) -> dict:
    return {"title": title, "text": text, "analysis_id": analysis_id, "kind": kind, "key": key}


def describe(r: _Runner, values: list[str], title: str = "Vue d'ensemble des valeurs") -> list[dict]:
    got = r.run("descriptive", {"columns": values}, "Statistiques descriptives") if values else None
    if not got:
        return []
    aid, res = got
    parts = []
    for col in values[:6]:
        d = res.get(col) or {}
        parts.append(f"{q(col)} : moyenne {num(d.get('mean'))}, médiane {num(d.get('median'))}, "
                     f"de {num(d.get('min'))} à {num(d.get('max'))}")
    more = f" (et {len(values) - 6} autre(s) colonne(s) dans le détail)" if len(values) > 6 else ""
    return [_finding(title, " ; ".join(parts) + more + ".", aid, "descriptive", False)]


def correlations(r: _Runner, values: list[str], focus: str | None = None) -> list[dict]:
    """Corrélations de Pearson. Avec `focus`, seules les paires qui contiennent cette colonne sont commentées."""
    if len(values) < 2:
        return []
    got = r.run("correlation", {"columns": values, "method": "pearson"}, "Corrélations")
    if not got:
        return []
    aid, res = got
    cols, m = res["columns"], res["matrix"]
    pairs = sorted(((abs(m[i][j]), cols[i], cols[j], m[i][j]) for i in range(len(cols)) for j in range(i + 1, len(cols))
                    if m[i][j] is not None and not math.isnan(m[i][j]) and abs(m[i][j]) >= 0.5
                    and (focus is None or focus in (cols[i], cols[j]))), reverse=True)[:5]
    if not pairs:
        scope = f"avec {q(focus)}" if focus else "entre les colonnes numériques"
        return [_finding("Relations entre les colonnes", f"Aucune relation linéaire marquée {scope} (toutes les "
                         "corrélations sont inférieures à 0,5 en valeur absolue).", aid, "correlation", False)]
    out = []
    for _, a, b, rv in pairs:
        strength = "forte" if abs(rv) >= 0.7 else "modérée"
        sens = "augmentent ensemble" if rv > 0 else "évoluent en sens inverse"
        out.append(_finding(f"{a} et {b}", f"{q(a)} et {q(b)} {sens} (corrélation {strength}, r = {num(rv)}). "
                            "Une corrélation ne prouve pas une relation de cause à effet.", aid, "correlation", True))
    return out


def compare(r: _Runner, df: pd.DataFrame, v: str, g: str, force_nonparametric: bool = False) -> list[dict]:
    """Compare la colonne numérique v entre les groupes de g, avec le test adapté aux données."""
    sub = df[[v, g]].dropna()
    counts = sub[g].value_counts()
    if len(counts) < 2 or len(counts) > MAX_GROUPS or counts.min() < MIN_GROUP:
        return []
    k = len(counts)
    normal = not force_nonparametric and _normal_enough(sub, v, g)
    kind = ("ttest_independent" if normal else "mann_whitney") if k == 2 else ("anova_oneway" if normal else "kruskal_wallis")
    params = {"value": v, "group": g, **({"equal_var": False} if kind == "ttest_independent" else {})}
    got = r.run(kind, params, f"Comparer {v} selon {g}")
    if not got:
        return []
    aid, res = got
    stat = "Moyennes" if normal else "Médianes"
    grouped = sub.groupby(g, observed=True)[v]
    centers = (grouped.mean() if normal else grouped.median()).sort_values(ascending=False)
    shown = " ; ".join(f"{lvl} : {num(val)}" for lvl, val in list(centers.items())[:6])
    p = res["p_value"]
    if p < res.get("alpha", 0.05):
        return [_finding(f"{v} selon {g}", f"{q(v)} diffère selon {q(g)} ({_TEST_NAMES[kind]}, {pval(p)}). {stat} : {shown}. "
                         f"La valeur la plus élevée est pour {centers.index[0]}.", aid, kind, True)]
    return [_finding(f"{v} selon {g}", f"Pas de différence nette de {q(v)} selon {q(g)} ({_TEST_NAMES[kind]}, {pval(p)}). "
                     f"{stat} : {shown}.", aid, kind, False)]


def association(r: _Runner, a: str, b: str) -> list[dict]:
    got = r.run("chi2", {"col_a": a, "col_b": b}, f"Lien entre {a} et {b}")
    if not got:
        return []
    aid, res = got
    p = res["p_value"]
    if p < res.get("alpha", 0.05):
        return [_finding(f"{a} et {b}", f"{q(a)} et {q(b)} sont liés : la répartition de l'un dépend de l'autre "
                         f"(test du khi-deux, {pval(p)}).", aid, "chi2", True)]
    return [_finding(f"{a} et {b}", f"Pas de lien détecté entre {q(a)} et {q(b)} (test du khi-deux, {pval(p)}).",
                     aid, "chi2", False)]


def forecast_finding(r: _Runner, date: str, value: str, horizon: int = 6, aggregation: str = "sum") -> list[dict]:
    """Prévision ETS de value selon date, résumée en une phrase (tendance attendue et fiabilité sur le passé)."""
    got = r.run("forecast", {"date": date, "value": value, "horizon": horizon, "aggregation": aggregation},
                f"Prévoir {value} sur les prochaines périodes")
    if not got:
        return []
    aid, res = got
    sm, bt = res["summary"], res.get("backtest") or {}
    h, unit = res["horizon"], {"D": "jour(s)", "W": "semaine(s)", "M": "mois", "Q": "trimestre(s)", "Y": "année(s)"}[res["frequency"]]
    text = (f"Prévision de {q(value)} pour les {h} prochains {unit} : {num(sm['forecast_mean'])} en moyenne par période "
            f"({'somme' if res['aggregation'] == 'sum' else 'moyenne'} {res['frequency_label']}), contre {num(sm['recent_mean'])} "
            f"sur les {h} derniers")
    if sm.get("change_percent") is not None:
        text += f", soit {'+' if sm['change_percent'] >= 0 else ''}{pct(sm['change_percent'])} %"
    text += f". Modèle : {res['model']}."
    if bt.get("mape_percent") is not None:
        text += f" Sur les {bt['periods']} dernières périodes connues, l'erreur moyenne aurait été de {pct(bt['mape_percent'])} %."
    if bt.get("improvement_percent") is not None and bt["improvement_percent"] <= 0:
        text += " Ce modèle ne fait pas mieux qu'une prévision naïve : à prendre avec prudence."
    key = sm.get("change_percent") is not None and abs(sm["change_percent"]) >= 5
    return [_finding(f"Prévision de {value}", text, aid, "forecast", key)]


def package(r: _Runner, profile: dict, values: list[str], groups: list[str], ids: list[str], findings: list[dict],
            title: str | None = None, quality: list[str] | None = None) -> dict[str, Any]:
    return {
        "title": title, "dataset": r.ds.name, "n_rows": profile["n_rows"], "n_cols": profile["n_cols"],
        "numeric_columns": values, "group_columns": groups,
        "quality": quality if quality is not None else _quality(profile, ids),
        "key_findings": [f for f in findings if f["key"]],
        "other_findings": [f for f in findings if not f["key"]],
        "locked": r.locked, "quota_reached": r.quota_reached, "analyses_created": len(r.created),
    }


def run(db, user: User, org: Organization, ds: Dataset, df: pd.DataFrame) -> dict[str, Any]:
    profile = profile_dataframe(df)
    values, groups, ids = _columns(df, profile)
    r = _Runner(db, user, org, ds, df)
    findings: list[dict] = []
    findings += describe(r, values)
    findings += correlations(r, values)
    n_cmp = 0
    for g in groups:
        for v in values:
            if n_cmp >= MAX_COMPARISONS:
                break
            sub = df[[v, g]].dropna()
            counts = sub[g].value_counts()
            if len(counts) < 2 or counts.min() < MIN_GROUP:
                continue
            n_cmp += 1
            findings += compare(r, df, v, g)
    if len(groups) >= 2:
        findings += association(r, groups[0], groups[1])
    dates = detect_date_columns(df)
    if dates and values:
        findings += forecast_finding(r, dates[0], values[0])
    if not values and not groups:
        findings.append(_finding("Colonnes à préparer", "Aucune colonne n'est directement exploitable : vérifiez les formats "
                                 "(nombres stockés comme texte, dates) dans le Data Explorer.", None, "", False))
    return package(r, profile, values, groups, ids, findings)
