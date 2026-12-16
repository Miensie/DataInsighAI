"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CHART_OPTS } from "@/components/AnalysisPanel";
import DatasetPicker from "@/components/DatasetPicker";
import DOEDesigner from "@/components/DOEDesigner";
import { CapabilityView, ControlChartView, DOEView, GageRRView, ParetoView } from "@/components/QualityViews";
import { api, post, type ColumnProfile, type Dataset } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import PlanNotice from "@/components/PlanNotice";
import Icon from "@/components/Icons";
import ShareButton from "@/components/ShareButton";
import { tr } from "@/lib/i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tool = "control_chart" | "capability" | "gage_rr" | "pareto" | "doe_factorial";
const TOOLS: { id: Tool; title: string; plan: string; help: string }[] = [
  { id: "control_chart", title: tr("Carte de contrôle"), plan: "Business",
    help: tr("Surveillez la stabilité d'un procédé dans le temps : limites à ± 3 σ et 8 règles de Nelson pour repérer les dérives. L'ordre des lignes du fichier est l'ordre chronologique.") },
  { id: "capability", title: tr("Capabilité"), plan: "Business",
    help: tr("Mesurez l'aptitude du procédé à respecter les spécifications : Cp, Cpk, Pp, Ppk, niveau sigma et PPM hors tolérance.") },
  { id: "gage_rr", title: tr("Étude R&R"), plan: "Business",
    help: tr("Vérifiez que votre système de mesure est fiable : répétabilité de l'instrument, reproductibilité entre opérateurs, %R&R et nombre de catégories distinctes. Chaque opérateur mesure chaque pièce le même nombre de fois.") },
  { id: "pareto", title: tr("Pareto"), plan: "Professional",
    help: tr("Classez les défauts, causes ou réclamations pour trouver les quelques catégories qui pèsent le plus (règle des 80/20).") },
  { id: "doe_factorial", title: tr("Plans d'expériences"), plan: "Professional",
    help: tr("Trouvez les réglages qui influencent vraiment un résultat en testant plusieurs facteurs à la fois (plans factoriels 2^k) : créez le plan à réaliser, puis analysez les effets et les interactions.") },
];

export default function QualityPage() {
  const [tool, setTool] = useState<Tool>("control_chart");
  const [ds, setDs] = useState<Dataset | null>(null);
  const [columns, setColumns] = useState<ColumnProfile[]>([]);
  const [v, setV] = useState<Record<string, string>>({});
  const [allowed, setAllowed] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<{ kind: Tool; r: any; id?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doeMode, setDoeMode] = useState<"design" | "analyze">("design");
  const [doeFactors, setDoeFactors] = useState<string[]>([]);

  useEffect(() => {
    api<{ kind: string; available_in_plan: boolean }[]>("/analyses/kinds")
      .then((l) => setAllowed(Object.fromEntries(l.map((k) => [k.kind, k.available_in_plan])))).catch(() => {});
  }, []);
  useEffect(() => {
    setColumns([]); setResult(null); setError(null);
    if (ds) api<{ columns: ColumnProfile[] }>(`/datasets/${ds.id}/profile`).then((p) => setColumns(p.columns)).catch(() => {});
  }, [ds]);

  const spec = TOOLS.find((t) => t.id === tool)!;
  const numeric = columns.filter((c) => c.kind === "numeric" && !c.is_constant).map((c) => c.name);
  const groups = columns.filter((c) => c.kind !== "numeric" || c.n_unique <= 50).map((c) => c.name);
  const all = columns.map((c) => c.name);
  const set = (k: string, x: string) => setV((o) => ({ ...o, [k]: x }));
  const locked = allowed[tool] === false;

  function params(): Record<string, unknown> | string {
    const num = (k: string) => (v[k] ? Number(v[k].replace(",", ".")) : undefined);
    if (tool === "control_chart") {
      if (!v.value) return tr("Choisissez la mesure.");
      return { value: v.value, chart: v.chart || "auto", subgroup: v.subgroup || null, size: v.size || null };
    }
    if (tool === "capability") {
      if (!v.value) return tr("Choisissez la mesure.");
      const p = { value: v.value, lsl: num("lsl"), usl: num("usl"), target: num("target"), subgroup: v.subgroup || null };
      if (p.lsl === undefined && p.usl === undefined) return tr("Indiquez au moins une limite de spécification.");
      if ([p.lsl, p.usl, p.target].some((x) => x !== undefined && !Number.isFinite(x))) return tr("Les limites doivent être des nombres.");
      return p;
    }
    if (tool === "gage_rr") {
      if (!v.part || !v.operator || !v.value) return tr("Choisissez la pièce, l'opérateur et la mesure.");
      const t = num("tolerance");
      if (t !== undefined && !(t > 0)) return tr("La tolérance doit être un nombre positif.");
      return { part: v.part, operator: v.operator, value: v.value, tolerance: t ?? null };
    }
    if (tool === "doe_factorial") {
      if (doeFactors.length < 2 || !v.response) return tr("Choisissez au moins 2 facteurs et la réponse.");
      return { factors: doeFactors, response: v.response };
    }
    if (!v.category) return tr("Choisissez la catégorie.");
    return { category: v.category, weight: v.weight || null };
  }

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!ds) return;
    const p = params();
    if (typeof p === "string") { setError(p); return; }
    setBusy(true); setError(null); setResult(null);
    try {
      const a = await post<{ id: string; result: any }>(`/datasets/${ds.id}/analyses`, { kind: tool, params: p });
      setResult({ kind: tool, r: a.result, id: a.id });
    } catch (err) { setError(err instanceof Error ? err.message : tr("Analyse impossible")); }
    finally { setBusy(false); }
  }

  const sel = (k: string, label: string, opts: string[], optional = false) => (
    <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{label}{optional ? " (facultatif)" : ""}</span>
      <select className="input" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)}>
        <option value="">{optional ? tr("Aucune") : tr("Choisir…")}</option>{opts.map((c) => <option key={c} value={c}>{c}</option>)}
      </select></label>
  );
  const numIn = (k: string, label: string) => (
    <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{label}</span>
      <input className="input" inputMode="decimal" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder={tr("Facultatif")} /></label>
  );

  return (
    <div className="space-y-6">
      <PageHeader icon="gauge" title={tr("Outils qualité")}
        lede={<>{tr("Les outils de l'amélioration continue et du Lean Six Sigma, calculés sur vos mesures et vos relevés de défauts.")}</>} />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={tr("Outil")}>
        {TOOLS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tool === t.id} onClick={() => { setTool(t.id); setV({}); setDoeFactors([]); setResult(null); setError(null); }}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${tool === t.id ? "border-electric bg-electric text-white shadow-[0_10px_24px_-12px_rgba(47,107,255,.9)]" : "border-gray-200 bg-white text-ink hover:border-electric/60 hover:text-electric"}`}>
            {t.title}{allowed[t.id] === false && <span className="ml-1.5 text-xs opacity-70">({t.plan})</span>}
          </button>
        ))}
      </div>
      <p className="max-w-3xl text-sm text-gray-600">{spec.help}</p>
      {locked && (
        <PlanNotice>{tr("Cet outil est inclus dans l'offre")} {spec.plan}.</PlanNotice>
      )}
      {tool === "doe_factorial" && (
        <div className="flex gap-2" role="tablist" aria-label={tr("Étape")}>
          {([["design", tr("Créer un plan")], ["analyze", tr("Analyser les résultats")]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={doeMode === k} onClick={() => { setDoeMode(k); setResult(null); }}
                    className={`border-b-2 px-3 py-1.5 text-sm font-medium ${doeMode === k ? "border-electric text-night" : "border-transparent text-gray-500 hover:text-night"}`}>{l}</button>
          ))}
        </div>
      )}
      {tool === "doe_factorial" && doeMode === "design" ? <DOEDesigner locked={locked} /> : <DatasetPicker onChange={setDs} />}
      {ds && columns.length > 0 && !(tool === "doe_factorial" && doeMode === "design") && (
        <form onSubmit={run} className="card grid gap-4 md:grid-cols-3">
          {tool === "control_chart" && <>
            {sel("value", tr("Mesure, ou nombre de défauts / défectueux"), numeric)}
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Type de carte")}</span>
              <select className="input" value={v.chart ?? "auto"} onChange={(e) => set("chart", e.target.value)}>
                {CHART_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            {["xbar_r", "xbar_s", "auto"].includes(v.chart ?? "auto") && sel("subgroup", tr("Sous-groupe (lot, heure, échantillon)"), groups, true)}
            {["p", "np", "u"].includes(v.chart ?? "") && sel("size", tr("Taille de l'échantillon (nombre contrôlé ou d'unités)"), numeric)}
          </>}
          {tool === "capability" && <>
            {sel("value", tr("Mesure"), numeric)}
            {numIn("lsl", tr("Limite inférieure de spécification (LSL)"))}
            {numIn("usl", tr("Limite supérieure de spécification (USL)"))}
            {numIn("target", tr("Cible (facultatif, pour Cpm)"))}
            {sel("subgroup", "Sous-groupe (lot, heure…), pour σ intra", groups, true)}
          </>}
          {tool === "gage_rr" && <>
            {sel("part", tr("Pièce"), all)}
            {sel("operator", tr("Opérateur"), all)}
            {sel("value", tr("Mesure"), numeric)}
            {numIn("tolerance", tr("Tolérance (USL − LSL), pour le %R&R en tolérance"))}
          </>}
          {tool === "doe_factorial" && <>
            <fieldset className="text-sm md:col-span-2"><legend className="mb-1.5 font-medium text-gray-700">{tr("Facteurs (2 niveaux chacun)")}</legend>
              <div className="flex flex-wrap gap-2">
                {all.filter((c) => c !== v.response).map((c) => {
                  const on = doeFactors.includes(c);
                  return <button key={c} type="button" aria-pressed={on} onClick={() => setDoeFactors((x) => on ? x.filter((y) => y !== c) : [...x, c])}
                                 className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${on ? "border-electric bg-electric text-white" : "border-gray-200 bg-white text-gray-700 hover:border-electric/60"}`}>{on && <Icon name="check" className="h-3.5 w-3.5" />}{c}</button>;
                })}
              </div></fieldset>
            {sel("response", tr("Réponse mesurée"), numeric.filter((c) => !doeFactors.includes(c)))}
          </>}
          {tool === "pareto" && <>
            {sel("category", tr("Catégorie (type de défaut, cause, réclamation…)"), all)}
            {sel("weight", tr("Pondérer par (coût, durée, quantité…)"), numeric, true)}
          </>}
          <div className="flex items-end md:col-start-3">
            <button className="btn btn-primary w-full rounded-full py-2.5" disabled={busy || locked}>{busy ? tr("Calcul en cours…") : tr("Lancer")}</button>
          </div>
          {error && <p role="alert" className="text-sm text-alerte md:col-span-3">{error}</p>}
        </form>
      )}
      {result && (
        <section className="card anim-fade space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold text-night">{TOOLS.find((t) => t.id === result.kind)?.title}</h2>
            <span className="flex flex-wrap gap-2">{result.id && <ShareButton targetType="analysis" targetId={result.id} label={TOOLS.find((t) => t.id === result.kind)?.title ?? ""} />}
            <Link href="/reports" className="btn btn-ghost rounded-full"><Icon name="file" className="h-4 w-4" />{tr("Ajouter à un rapport")}</Link></span>
          </div>
          {result.kind === "control_chart" && <ControlChartView r={result.r} />}
          {result.kind === "capability" && <CapabilityView r={result.r} />}
          {result.kind === "pareto" && <ParetoView r={result.r} />}
          {result.kind === "gage_rr" && <GageRRView r={result.r} />}
          {result.kind === "doe_factorial" && <DOEView r={result.r} />}
        </section>
      )}
    </div>
  );
}
