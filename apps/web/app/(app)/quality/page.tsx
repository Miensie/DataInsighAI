"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CHART_OPTS } from "@/components/AnalysisPanel";
import DatasetPicker from "@/components/DatasetPicker";
import { CapabilityView, ControlChartView, ParetoView } from "@/components/QualityViews";
import { api, post, type ColumnProfile, type Dataset } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tool = "control_chart" | "capability" | "pareto";
const TOOLS: { id: Tool; title: string; plan: string; help: string }[] = [
  { id: "control_chart", title: "Carte de contrôle", plan: "Business",
    help: "Surveillez la stabilité d'un procédé dans le temps : limites à ± 3 σ et 8 règles de Nelson pour repérer les dérives. L'ordre des lignes du fichier est l'ordre chronologique." },
  { id: "capability", title: "Capabilité", plan: "Business",
    help: "Mesurez l'aptitude du procédé à respecter les spécifications : Cp, Cpk, Pp, Ppk, niveau sigma et PPM hors tolérance." },
  { id: "pareto", title: "Pareto", plan: "Professional",
    help: "Classez les défauts, causes ou réclamations pour trouver les quelques catégories qui pèsent le plus (règle des 80/20)." },
];

export default function QualityPage() {
  const [tool, setTool] = useState<Tool>("control_chart");
  const [ds, setDs] = useState<Dataset | null>(null);
  const [columns, setColumns] = useState<ColumnProfile[]>([]);
  const [v, setV] = useState<Record<string, string>>({});
  const [allowed, setAllowed] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<{ kind: Tool; r: any } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      if (!v.value) return "Choisissez la mesure.";
      return { value: v.value, chart: v.chart || "auto", subgroup: v.subgroup || null, size: v.size || null };
    }
    if (tool === "capability") {
      if (!v.value) return "Choisissez la mesure.";
      const p = { value: v.value, lsl: num("lsl"), usl: num("usl"), target: num("target"), subgroup: v.subgroup || null };
      if (p.lsl === undefined && p.usl === undefined) return "Indiquez au moins une limite de spécification.";
      if ([p.lsl, p.usl, p.target].some((x) => x !== undefined && !Number.isFinite(x))) return "Les limites doivent être des nombres.";
      return p;
    }
    if (!v.category) return "Choisissez la catégorie.";
    return { category: v.category, weight: v.weight || null };
  }

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!ds) return;
    const p = params();
    if (typeof p === "string") { setError(p); return; }
    setBusy(true); setError(null); setResult(null);
    try {
      const a = await post<{ result: any }>(`/datasets/${ds.id}/analyses`, { kind: tool, params: p });
      setResult({ kind: tool, r: a.result });
    } catch (err) { setError(err instanceof Error ? err.message : "Analyse impossible"); }
    finally { setBusy(false); }
  }

  const sel = (k: string, label: string, opts: string[], optional = false) => (
    <label className="text-sm"><span className="mb-1 block text-gray-600">{label}{optional ? " (facultatif)" : ""}</span>
      <select className="input" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)}>
        <option value="">{optional ? "Aucune" : "Choisir…"}</option>{opts.map((c) => <option key={c} value={c}>{c}</option>)}
      </select></label>
  );
  const numIn = (k: string, label: string) => (
    <label className="text-sm"><span className="mb-1 block text-gray-600">{label}</span>
      <input className="input" inputMode="decimal" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder="Facultatif" /></label>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Outils qualité</h1>
        <p className="page-lede">Les outils de l&apos;amélioration continue et du Lean Six Sigma, calculés sur vos mesures et vos relevés de défauts.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Outil">
        {TOOLS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tool === t.id} onClick={() => { setTool(t.id); setV({}); setResult(null); setError(null); }}
                  className={`rounded-full border px-4 py-1.5 text-sm font-medium ${tool === t.id ? "border-night bg-night text-white" : "border-gray-300 bg-white text-ink hover:border-gray-400"}`}>
            {t.title}{allowed[t.id] === false && <span className="ml-1.5 text-xs opacity-70">({t.plan})</span>}
          </button>
        ))}
      </div>
      <p className="max-w-3xl text-sm text-gray-600">{spec.help}</p>
      {locked && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Cet outil est inclus dans l&apos;offre {spec.plan}.{" "}
          <Link href="/billing" className="font-medium text-electric hover:underline">Voir les offres</Link></p>
      )}
      <DatasetPicker onChange={setDs} />
      {ds && columns.length > 0 && (
        <form onSubmit={run} className="card grid gap-4 md:grid-cols-3">
          {tool === "control_chart" && <>
            {sel("value", "Mesure, ou nombre de défauts / défectueux", numeric)}
            <label className="text-sm"><span className="mb-1 block text-gray-600">Type de carte</span>
              <select className="input" value={v.chart ?? "auto"} onChange={(e) => set("chart", e.target.value)}>
                {CHART_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            {["xbar_r", "xbar_s", "auto"].includes(v.chart ?? "auto") && sel("subgroup", "Sous-groupe (lot, heure, échantillon)", groups, true)}
            {["p", "np", "u"].includes(v.chart ?? "") && sel("size", "Taille de l'échantillon (nombre contrôlé ou d'unités)", numeric)}
          </>}
          {tool === "capability" && <>
            {sel("value", "Mesure", numeric)}
            {numIn("lsl", "Limite inférieure de spécification (LSL)")}
            {numIn("usl", "Limite supérieure de spécification (USL)")}
            {numIn("target", "Cible (facultatif, pour Cpm)")}
            {sel("subgroup", "Sous-groupe (lot, heure…), pour σ intra", groups, true)}
          </>}
          {tool === "pareto" && <>
            {sel("category", "Catégorie (type de défaut, cause, réclamation…)", all)}
            {sel("weight", "Pondérer par (coût, durée, quantité…)", numeric, true)}
          </>}
          <div className="flex items-end md:col-start-3">
            <button className="btn btn-primary w-full py-2.5" disabled={busy || locked}>{busy ? "Calcul en cours…" : "Lancer"}</button>
          </div>
          {error && <p role="alert" className="text-sm text-alerte md:col-span-3">{error}</p>}
        </form>
      )}
      {result && (
        <section className="card anim-fade space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-night">{TOOLS.find((t) => t.id === result.kind)?.title}</h2>
            <Link href="/reports" className="btn btn-ghost">Ajouter à un rapport</Link>
          </div>
          {result.kind === "control_chart" && <ControlChartView r={result.r} />}
          {result.kind === "capability" && <CapabilityView r={result.r} />}
          {result.kind === "pareto" && <ParetoView r={result.r} />}
        </section>
      )}
    </div>
  );
}
