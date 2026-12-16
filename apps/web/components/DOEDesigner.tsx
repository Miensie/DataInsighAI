"use client";
import { useState } from "react";
import { post } from "@/lib/api";
import { tr } from "@/lib/i18n";

type Row = { name: string; low: string; high: string };
type Design = { factors: string[]; n_runs: number; rows: Record<string, string | number>[] };

const asValue = (s: string): string | number => { const x = Number(s.replace(",", ".")); return s.trim() !== "" && Number.isFinite(x) ? x : s.trim(); };

/** Création d'un plan factoriel 2^k à réaliser, téléchargeable en CSV (à compléter avec la colonne de réponse). */
export default function DOEDesigner({ locked }: { locked: boolean }) {
  const [rows, setRows] = useState<Row[]>([{ name: tr("Température"), low: "150", high: "180" }, { name: tr("Pression"), low: "2", high: "4" }]);
  const [replicates, setReplicates] = useState(1);
  const [centers, setCenters] = useState(0);
  const [design, setDesign] = useState<Design | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upd = (i: number, k: keyof Row, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function generate(e: React.FormEvent) {
    e.preventDefault(); setError(null); setDesign(null);
    try {
      setDesign(await post<Design>("/doe/design", {
        factors: rows.map((r) => ({ name: r.name.trim(), low: asValue(r.low), high: asValue(r.high) })), replicates, center_points: centers }));
    } catch (err) { setError(err instanceof Error ? err.message : tr("Plan impossible")); }
  }

  function download() {
    if (!design) return;
    const head = [tr("Ordre d'essai"), tr("Ordre standard"), ...design.factors, tr("Réponse")];
    const esc = (v: unknown) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [head, ...design.rows.map((r) => [r.run_order, r.standard_order, ...design.factors.map((f) => r[f]), ""])]
      .map((l) => l.map(esc).join(";"));
    const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "plan-experiences.csv" });
    a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={generate} className="card space-y-4">
        <h3 className="font-semibold text-night">{tr("Créer un plan factoriel complet 2^k")}</h3>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <input className="input" aria-label={tr("Nom du facteur")} placeholder={tr("Facteur")} value={r.name} onChange={(e) => upd(i, "name", e.target.value)} />
              <input className="input" aria-label={tr("Niveau bas")} placeholder={tr("Niveau bas")} value={r.low} onChange={(e) => upd(i, "low", e.target.value)} />
              <input className="input" aria-label={tr("Niveau haut")} placeholder={tr("Niveau haut")} value={r.high} onChange={(e) => upd(i, "high", e.target.value)} />
              <button type="button" className="btn btn-ghost" disabled={rows.length <= 2} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>{tr("Retirer")}</button>
            </div>
          ))}
          <button type="button" className="text-sm font-medium text-electric hover:underline disabled:opacity-50" disabled={rows.length >= 7}
                  onClick={() => setRows((x) => [...x, { name: "", low: "", high: "" }])}>{tr("Ajouter un facteur")}</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Répétitions")}</span>
            <input className="input" type="number" min={1} max={10} value={replicates} onChange={(e) => setReplicates(Number(e.target.value) || 1)} /></label>
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Points au centre (facteurs numériques)")}</span>
            <input className="input" type="number" min={0} max={10} value={centers} onChange={(e) => setCenters(Number(e.target.value) || 0)} /></label>
          <div className="flex items-end"><button className="btn btn-primary w-full rounded-full py-2.5" disabled={locked}>{tr("Générer le plan (")}{2 ** rows.length * replicates + centers}{tr(" essais)")}</button></div>
        </div>
        {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
      </form>
      {design && (
        <section className="card anim-fade space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink">{design.n_runs} {tr("essais, dans un ordre aléatoire pour éviter les biais (dérive de l'appareil, fatigue…). Réalisez-les dans l'ordre, notez la réponse, puis importez le fichier et analysez-le dans l'onglet « Analyser les résultats ».")}</p>
            <button className="btn btn-night" onClick={download}>{tr("Télécharger le plan (CSV)")}</button>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">{tr("Essai")}</th>{design.factors.map((f) => <th key={f} className="py-1 pr-4">{f}</th>)}<th className="py-1 pr-4">{tr("Réponse")}</th></tr></thead>
              <tbody>{design.rows.map((r) => (
                <tr key={String(r.run_order)} className="border-b last:border-0"><td className="tabular py-1 pr-4">{r.run_order}</td>
                  {design.factors.map((f) => <td key={f} className="py-1 pr-4">{String(r[f])}</td>)}<td className="py-1 pr-4 text-gray-400">{tr("à mesurer")}</td></tr>))}</tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
