"use client";
import { useCallback, useEffect, useState } from "react";
import ResultView from "@/components/ResultView";
import { api, post, type AnalysisRecord, type ColumnProfile } from "@/lib/api";
import Chips from "@/components/Chips";
import Icon from "@/components/Icons";
import ShareButton from "@/components/ShareButton";
import { tr, trf, nf } from "@/lib/i18n";

type F = { key: string; label: string; t: "num" | "any" | "grp" | "multinum" | "multi" | "alpha" | "select" | "float" | "text"; optional?: boolean; options?: [string, string][] };
const G = (extra: F[] = []): F[] => [{ key: "value", label: tr("Variable numérique"), t: "num" }, { key: "group", label: tr("Variable de groupe"), t: "grp" }, ...extra, { key: "alpha", label: "Seuil α", t: "alpha", optional: true }];
const PAIR: F[] = [{ key: "col_a", label: tr("Mesure A"), t: "num" }, { key: "col_b", label: tr("Mesure B"), t: "num" }, { key: "alpha", label: "Seuil α", t: "alpha", optional: true }];

const K_OPTS: [string, string][] = ["3", "2", "4", "5", "6", "7", "8"].map((k) => [k, `${k} groupes`]);
const STD_OPTS: [string, string][] = [["true", tr("Variables centrées-réduites - recommandé")], ["false", tr("Unités d'origine")]];

export const CHART_OPTS: [string, string][] = [["auto", tr("Automatique (I-MR ou X-barre selon les sous-groupes)")], ["imr", tr("Valeurs individuelles (I-MR)")], ["xbar_r", tr("Moyennes et étendues (X-barre / R)")], ["xbar_s", tr("Moyennes et écarts-types (X-barre / S)")], ["p", tr("Proportion de défectueux (p)")], ["np", tr("Nombre de défectueux (np)")], ["c", tr("Nombre de défauts (c)")], ["u", tr("Défauts par unité (u)")]];
const FREQ_OPTS: [string, string][] = [["auto", tr("Automatique")], ["D", tr("Jour")], ["W", tr("Semaine")], ["M", tr("Mois")], ["Q", tr("Trimestre")], ["Y", tr("Année")]];
const NCOMP_OPTS: [string, string][] = [["", tr("Automatique (validation croisée)")], ...["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((k): [string, string] => [k, k])];
export const CALIB_OPTS: [string, string][] = [["best_weighted", tr("Meilleur modèle pondéré (RMSE pondéré minimal)")], ["best_simple", tr("Meilleur modèle simple (RMSE minimal)")],
  ["best", tr("Meilleur parmi les 8 candidats")], ["linear_weighted", tr("Linéaire pondéré (y = ax + b)")], ["linear_simple", tr("Linéaire simple (y = ax + b)")],
  ["log_weighted", tr("Logarithmique pondéré (y = a·ln x + b)")], ["log_simple", tr("Logarithmique simple (y = a·ln x + b)")],
  ["exp_weighted", tr("Exponentiel pondéré (y = e^(ax+b))")], ["exp_simple", tr("Exponentiel simple (y = e^(ax+b))")],
  ["power_weighted", tr("Puissance pondéré (y = e^b·x^a)")], ["power_simple", tr("Puissance simple (y = e^b·x^a)")],
  ["origin_simple", tr("Linéaire par l'origine (y = ax)")]];
const AGG_OPTS: [string, string][] = [["sum", tr("Somme (ventes, quantités)")], ["mean", tr("Moyenne (prix, températures)")]];
export const KINDS: { id: string; group: string; label: string; fields: F[] }[] = [
  { id: "descriptive", group: tr("Descriptif"), label: tr("Statistiques descriptives"), fields: [{ key: "columns", label: tr("Variables (vide = toutes les numériques)"), t: "multinum", optional: true }] },
  { id: "correlation", group: tr("Descriptif"), label: tr("Matrice de corrélation"), fields: [{ key: "columns", label: "Variables (vide = toutes)", t: "multinum", optional: true }, { key: "method", label: tr("Méthode"), t: "select", options: [["pearson", tr("Pearson")], ["spearman", tr("Spearman")], ["kendall", tr("Kendall")]] }] },
  { id: "normality", group: tr("Conditions"), label: tr("Normalité (Shapiro-Wilk)"), fields: [{ key: "column", label: tr("Variable numérique"), t: "num" }, { key: "alpha", label: "Seuil α", t: "alpha", optional: true }] },
  { id: "lilliefors", group: tr("Conditions"), label: tr("Normalité (Kolmogorov-Smirnov / Lilliefors)"), fields: [{ key: "column", label: tr("Variable numérique"), t: "num" }, { key: "alpha", label: "Seuil α", t: "alpha", optional: true }] },
  { id: "levene", group: tr("Conditions"), label: tr("Homogénéité des variances (Levene)"), fields: G() },
  { id: "bartlett", group: tr("Conditions"), label: tr("Homogénéité des variances (Bartlett)"), fields: G() },
  { id: "ttest_independent", group: tr("Comparaison de moyennes"), label: tr("Test t (2 groupes indépendants)"), fields: G([{ key: "equal_var", label: tr("Variantes"), t: "select", options: [["false", tr("Welch (variances inégales) - recommandé")], ["true", tr("Student (variances égales)")]] }]) },
  { id: "ttest_paired", group: tr("Comparaison de moyennes"), label: tr("Test t apparié"), fields: PAIR },
  { id: "anova_oneway", group: tr("Comparaison de moyennes"), label: tr("ANOVA à un facteur"), fields: G() },
  { id: "welch_anova", group: tr("Comparaison de moyennes"), label: tr("ANOVA de Welch (variances inégales)"), fields: G() },
  { id: "anova_twoway", group: tr("Comparaison de moyennes"), label: tr("ANOVA à deux facteurs (avec interaction)"), fields: [{ key: "value", label: tr("Variable numérique"), t: "num" }, { key: "factor_a", label: tr("Facteur A"), t: "grp" }, { key: "factor_b", label: tr("Facteur B"), t: "grp" }, { key: "alpha", label: "Seuil α", t: "alpha", optional: true }] },
  { id: "tukey_hsd", group: tr("Comparaison de moyennes"), label: tr("Post-hoc de Tukey (après ANOVA)"), fields: G() },
  { id: "mann_whitney", group: tr("Non paramétriques"), label: "Mann-Whitney (2 groupes)", fields: G() },
  { id: "wilcoxon", group: tr("Non paramétriques"), label: tr("Wilcoxon (appariés)"), fields: PAIR },
  { id: "friedman", group: tr("Non paramétriques"), label: tr("Friedman (mesures répétées, ≥ 3 conditions)"), fields: [{ key: "columns", label: tr("Mesures : une colonne par condition (≥ 3), une ligne par sujet"), t: "multinum" }, { key: "alpha", label: "Seuil α", t: "alpha", optional: true }] },
  { id: "kruskal_wallis", group: tr("Non paramétriques"), label: "Kruskal-Wallis", fields: G() },
  { id: "chi2", group: tr("Association"), label: tr("Khi-deux d'indépendance"), fields: [{ key: "col_a", label: tr("Variable A"), t: "any" }, { key: "col_b", label: tr("Variable B"), t: "any" }, { key: "alpha", label: "Seuil α", t: "alpha", optional: true }] },
  { id: "linear_regression", group: tr("Régression"), label: tr("Régression linéaire multiple"), fields: [{ key: "target", label: tr("Variable cible (numérique)"), t: "num" }, { key: "features", label: tr("Variables explicatives"), t: "multi" }] },
  { id: "polynomial_regression", group: tr("Régression"), label: tr("Régression polynomiale (1 variable)"), fields: [{ key: "target", label: tr("Variable cible (numérique)"), t: "num" }, { key: "feature", label: tr("Variable explicative (numérique)"), t: "num" }, { key: "degree", label: tr("Degré"), t: "select", options: [["2", "2 (parabole)"], ["3", "3"], ["4", "4"], ["5", "5"]] }] },
  { id: "regularized_regression", group: tr("Régression"), label: tr("Régression pénalisée (Ridge, Lasso, Elastic Net)"), fields: [{ key: "target", label: tr("Variable cible (numérique)"), t: "num" }, { key: "features", label: tr("Variables explicatives"), t: "multi" }, { key: "method", label: tr("Méthode"), t: "select", options: [["ridge", tr("Ridge (réduit les coefficients)")], ["lasso", tr("Lasso (élimine des variables)")], ["elastic_net", tr("Elastic Net (mélange des deux)")]] }, { key: "cv_folds", label: tr("Plis de validation croisée"), t: "select", options: [["5", "5 plis"], ["3", "3 plis"], ["10", "10 plis"]] }] },
  { id: "logistic_regression", group: tr("Régression"), label: tr("Régression logistique"), fields: [{ key: "target", label: tr("Variable cible (2 classes)"), t: "any" }, { key: "features", label: tr("Variables explicatives"), t: "multi" }] },
  { id: "pca_analysis", group: tr("Multivarié"), label: tr("Analyse en composantes principales (ACP)"), fields: [{ key: "columns", label: tr("Variables (vide = toutes les numériques, au moins 2)"), t: "multinum", optional: true }] },
  { id: "pls_regression", group: tr("Multivarié"), label: tr("Régression PLS (variables nombreuses ou corrélées)"), fields: [{ key: "target", label: tr("Variable à prédire (numérique)"), t: "num" }, { key: "features", label: tr("Variables explicatives (au moins 2)"), t: "multinum" }, { key: "n_components", label: tr("Nombre de composantes"), t: "select", options: NCOMP_OPTS, optional: true }] },
  { id: "kmeans", group: tr("Multivarié"), label: tr("Classification k-means (groupes d'observations)"), fields: [{ key: "columns", label: tr("Variables (vide = toutes les numériques)"), t: "multinum", optional: true }, { key: "k", label: tr("Nombre de groupes"), t: "select", options: K_OPTS }, { key: "standardize", label: tr("Échelle"), t: "select", options: STD_OPTS }] },
  { id: "hierarchical_clustering", group: tr("Multivarié"), label: tr("Classification ascendante hiérarchique (CAH)"), fields: [{ key: "columns", label: tr("Variables (vide = toutes les numériques)"), t: "multinum", optional: true }, { key: "k", label: tr("Nombre de groupes"), t: "select", options: K_OPTS }, { key: "method", label: tr("Critère d'agrégation"), t: "select", options: [["ward", tr("Ward (groupes compacts) - recommandé")], ["average", tr("Lien moyen")], ["complete", tr("Lien complet")], ["single", tr("Lien simple")]] }, { key: "standardize", label: tr("Échelle"), t: "select", options: STD_OPTS }] },
  { id: "forecast", group: tr("Prévision"), label: tr("Prévision d'une série dans le temps"), fields: [{ key: "date", label: tr("Colonne de dates"), t: "any" }, { key: "value", label: tr("Valeur à prévoir"), t: "num" }, { key: "horizon", label: tr("Horizon"), t: "select", options: [["12", tr("12 périodes")], ["6", tr("6 périodes")], ["3", tr("3 périodes")], ["24", tr("24 périodes")]] }, { key: "freq", label: tr("Regrouper par"), t: "select", options: FREQ_OPTS }, { key: "aggregation", label: tr("Valeur par période"), t: "select", options: AGG_OPTS }] },
  { id: "pareto", group: tr("Qualité"), label: tr("Diagramme de Pareto"), fields: [{ key: "category", label: tr("Catégorie (type de défaut, cause…)"), t: "any" }, { key: "weight", label: tr("Pondérer par (coût, durée…)"), t: "num", optional: true }] },
  { id: "control_chart", group: tr("Qualité"), label: tr("Carte de contrôle (SPC)"), fields: [{ key: "value", label: tr("Mesure ou nombre de défauts"), t: "num" }, { key: "chart", label: tr("Type de carte"), t: "select", options: CHART_OPTS }, { key: "subgroup", label: tr("Sous-groupe (pour X-barre)"), t: "grp", optional: true }, { key: "size", label: tr("Taille d'échantillon (pour p, np, u)"), t: "num", optional: true }] },
  { id: "doe_factorial", group: tr("Qualité"), label: tr("Plan d'expériences 2^k (analyse des effets)"), fields: [{ key: "factors", label: tr("Facteurs (2 niveaux chacun, 2 à 7)"), t: "multi" }, { key: "response", label: tr("Réponse mesurée"), t: "num" }] },
  { id: "gage_rr", group: tr("Qualité"), label: tr("Étude R&R du système de mesure"), fields: [{ key: "part", label: tr("Pièce"), t: "any" }, { key: "operator", label: tr("Opérateur"), t: "any" }, { key: "value", label: tr("Mesure"), t: "num" }, { key: "tolerance", label: tr("Tolérance (USL − LSL)"), t: "float", optional: true }] },
  { id: "accuracy_profile", group: tr("Validation de méthode"), label: tr("Profil d'exactitude (validation d'une méthode d'analyse)"), fields: [
    { key: "level", label: tr("Niveau de concentration"), t: "any" }, { key: "series", label: tr("Série (jour, opérateur…)"), t: "any" },
    { key: "reference", label: tr("Valeur de référence"), t: "num" }, { key: "response", label: tr("Réponse mesurée (ou concentration retrouvée)"), t: "num" },
    { key: "plan", label: tr("Colonne étalonnage / validation (méthode indirecte)"), t: "any", optional: true },
    { key: "calibration_value", label: tr("Valeur qui désigne l'étalonnage (ex. etalonnage)"), t: "text", optional: true },
    { key: "model", label: tr("Modèle d'étalonnage"), t: "select", options: CALIB_OPTS },
    { key: "beta", label: tr("Proportion β"), t: "select", options: [["0.8", "80 %"], ["0.9", "90 %"], ["0.95", "95 %"]] },
    { key: "lam", label: tr("Limites d'acceptation ±λ"), t: "select", options: [["0.1", "± 10 %"], ["0.05", "± 5 %"], ["0.15", "± 15 %"], ["0.2", "± 20 %"]] }] },
  { id: "capability", group: tr("Qualité"), label: tr("Étude de capabilité (Cp, Cpk, Pp, Ppk)"), fields: [{ key: "value", label: tr("Mesure"), t: "num" }, { key: "lsl", label: tr("Limite inférieure (LSL)"), t: "float", optional: true }, { key: "usl", label: tr("Limite supérieure (USL)"), t: "float", optional: true }, { key: "target", label: tr("Cible"), t: "float", optional: true }, { key: "subgroup", label: "Sous-groupe (lot, heure…)", t: "grp", optional: true }] },
];
const LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
/** Nom lisible d'une méthode (aussi utilisé par la page de partage et la reprise mensuelle). */
export const kindLabel = (k: string): string =>
  LABEL[k] ?? ({ ml_regression: tr("Machine Learning (régression)"), ml_classification: tr("Machine Learning (classification)") } as Record<string, string>)[k] ?? k;
const GROUPS = [...new Set(KINDS.map((k) => k.group))];

export default function AnalysisPanel({ projectId, datasetId, columns }: { projectId: string; datasetId: string; columns: ColumnProfile[] }) {
  const [kind, setKind] = useState("descriptive");
  const [vals, setVals] = useState<Record<string, string | string[]>>({});
  const [allowed, setAllowed] = useState<Record<string, boolean>>({});
  const [current, setCurrent] = useState<AnalysisRecord | null>(null);
  const [history, setHistory] = useState<AnalysisRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const spec = KINDS.find((k) => k.id === kind)!;
  const all = columns.map((c) => c.name);
  const numeric = columns.filter((c) => c.kind === "numeric").map((c) => c.name);
  const groups = columns.filter((c) => c.kind !== "numeric" || c.n_unique <= 20).map((c) => c.name);
  const opts = (t: F["t"]) => (t === "num" || t === "multinum" ? numeric : t === "grp" ? groups : all);
  const set = (k: string, v: string | string[]) => setVals((x) => ({ ...x, [k]: v }));

  const loadHistory = useCallback(() => {
    // Les entraînements ML ont leur propre espace (/machine-learning) : on ne les liste pas ici.
    api<AnalysisRecord[]>(`/projects/${projectId}/analyses`).then((l) => setHistory(l.filter((h) => !h.kind.startsWith("ml_")))).catch(() => {});
  }, [projectId]);
  useEffect(() => {
    loadHistory();
    api<{ kind: string; available_in_plan: boolean }[]>("/analyses/kinds").then((l) => setAllowed(Object.fromEntries(l.map((k) => [k.kind, k.available_in_plan])))).catch(() => {});
  }, [loadHistory]);

  async function run() {
    const params: Record<string, unknown> = {};
    for (const f of spec.fields) {
      const v = vals[f.key] ?? (f.t === "select" ? f.options![0][0] : undefined);
      const empty = v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
      if (empty) { if (!f.optional) { setError(trf("Champ requis : {0}", f.label)); return; } continue; }
      if (f.t === "float") {
        const x = Number(String(v).replace(",", "."));
        if (!Number.isFinite(x)) { setError(trf("Nombre attendu : {0}", f.label)); return; }
        params[f.key] = x; continue;
      }
      params[f.key] = f.t === "alpha" ? Number(v) : f.key === "equal_var" || f.key === "standardize" ? v === "true" : ["degree", "cv_folds", "k", "n_components", "beta", "lam"].includes(f.key) ? Number(v) : v;
    }
    if (params.target && Array.isArray(params.features) && params.features.includes(params.target)) { setError(tr("La cible ne peut pas être aussi explicative.")); return; }
    setError(null); setBusy(true);
    try {
      const r = await post<AnalysisRecord>(`/datasets/${datasetId}/analyses`, { kind, params });
      setCurrent(r); loadHistory();
    } catch (e) { setError(e instanceof Error ? e.message : tr("Erreur")); }
    finally { setBusy(false); }
  }

  async function rerun(id: string) {
    setError(null);
    try { setCurrent(await post<AnalysisRecord>(`/analyses/${id}/duplicate`)); loadHistory(); }
    catch (e) { setError(e instanceof Error ? e.message : tr("Erreur")); }
  }
  async function remove(id: string) {
    await api(`/analyses/${id}`, { method: "DELETE" });
    if (current?.id === id) setCurrent(null);
    loadHistory();
  }

  return (
    <section className="card space-y-5 p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#7c5cff]/10 text-[#7c5cff]"><Icon name="sigma" className="h-5 w-5" /></span>
        <div><h2 className="font-bold text-night">{tr("Analyses statistiques")}</h2><p className="text-sm text-gray-500">{tr("Choisissez la méthode et les variables, le moteur vérifie les conditions d'application.")}</p></div>
      </div>
      <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Analyse")}</span>
        <select className="input" value={kind} onChange={(e) => { setKind(e.target.value); setVals({}); setError(null); }}>
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {KINDS.filter((k) => k.group === g).map((k) => (
                <option key={k.id} value={k.id} disabled={allowed[k.id] === false}>{k.label}{allowed[k.id] === false ? tr(" - offre supérieure") : ""}</option>
              ))}
            </optgroup>
          ))}
        </select></label>
      <div className="grid gap-3 md:grid-cols-3">
        {spec.fields.map((f) => (
          <label key={f.key} className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{f.label}</span>
            {f.t === "select" && (
              <select className="input" value={(vals[f.key] as string) ?? f.options![0][0]} onChange={(e) => set(f.key, e.target.value)}>
                {f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
            {f.t === "alpha" && <input className="input" type="number" step="0.01" min="0.001" max="0.5" placeholder="0,05" value={(vals[f.key] as string) ?? ""} onChange={(e) => set(f.key, e.target.value)} />}
            {f.t === "text" && <input className="input" maxLength={100} placeholder={f.optional ? tr("Facultatif") : ""} value={(vals[f.key] as string) ?? ""} onChange={(e) => set(f.key, e.target.value)} />}
            {f.t === "float" && <input className="input" inputMode="decimal" placeholder={f.optional ? tr("Facultatif") : ""} value={(vals[f.key] as string) ?? ""} onChange={(e) => set(f.key, e.target.value)} />}
            {(f.t === "num" || f.t === "any" || f.t === "grp") && (
              <select className="input" value={(vals[f.key] as string) ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                <option value="" disabled={!f.optional}>{f.optional ? tr("Aucune") : tr("Choisir…")}</option>{opts(f.t).map((c) => <option key={c}>{c}</option>)}</select>)}
            {(f.t === "multi" || f.t === "multinum") && (
              <Chips label={f.label} options={opts(f.t).filter((c) => c !== vals.target)} value={(vals[f.key] as string[]) ?? []} onChange={(v) => set(f.key, v)} />)}
          </label>
        ))}
      </div>
      <button className="btn btn-primary rounded-full px-5" onClick={run} disabled={busy || allowed[kind] === false}><Icon name="check" className="h-4 w-4" />{busy ? tr("Calcul…") : tr("Lancer l'analyse")}</button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {current && (
        <div className="panel-in space-y-3 border-t border-gray-100 pt-5">
          <p className="inline-flex items-center gap-2 rounded-full bg-signal/10 px-3 py-1 text-xs font-semibold text-signal"><Icon name="check" className="h-3.5 w-3.5" />{trf("Résultat de « {0} » - calculé par le moteur scientifique.", LABEL[current.kind] ?? current.kind)}</p>
          <ResultView kind={current.kind} result={current.result} />
          <div className="flex justify-end"><ShareButton targetType="analysis" targetId={current.id} label={kindLabel(current.kind)} /></div>
        </div>
      )}

      {history.length > 0 && (
        <div className="border-t border-gray-100 pt-5">
          <h3 className="mb-3 font-bold text-night">{tr("Historique du projet")}</h3>
          <ul className="space-y-1 text-sm">
            {history.slice(0, 15).map((h) => (
              <li key={h.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 ${current?.id === h.id ? "bg-electric/[.06]" : "hover:bg-surface"}`}>
                <span className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-electric/10 text-electric"><Icon name="chart" className="h-4 w-4" /></span>
                  <span><span className="block font-semibold text-ink">{LABEL[h.kind] ?? h.kind}</span><span className="text-xs text-gray-500">{new Date(h.created_at).toLocaleString(nf())}</span></span></span>
                <span className="flex gap-2">
                  <button className="btn btn-ghost rounded-full px-3 py-1 text-xs" onClick={() => setCurrent(h)}>{tr("Afficher")}</button>
                  <button className="btn btn-ghost rounded-full px-3 py-1 text-xs" onClick={() => rerun(h.id)}>{tr("Relancer")}</button>
                  <ShareButton small targetType="analysis" targetId={h.id} label={kindLabel(h.kind)} />
                  <button className="btn btn-ghost rounded-full px-3 py-1 text-xs" onClick={() => remove(h.id)}>{tr("Supprimer")}</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
