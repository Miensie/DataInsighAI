"use client";
import { useState } from "react";
import { post } from "@/lib/api";
import { tr } from "@/lib/i18n";

/** Réglages partagés entre la création du plan et l'analyse (type de méthode, méthode, matériau, unité). */
export type AccuracySetup = Record<string, string>;

const DEMO: Record<string, AccuracySetup> = { feinberg: { method_type: "indirect", lam: "10", beta: "80", unit: "mg/L" }, nacl: { method_type: "direct", lam: "5", beta: "80", unit: "mg/L" } };
const num = (s: string | undefined, d: number) => { const x = Number(s); return Number.isFinite(x) && s !== "" && s !== undefined ? x : d; };

async function save(body: Record<string, unknown>) {
  const { filename, content } = await post<{ filename: string; content: string }>("/accuracy/plan", body);
  const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Création du plan de validation (profil d'exactitude) : classeur Excel à remplir puis à importer. */
export default function AccuracyDesigner({ locked, v, set }: { locked: boolean; v: AccuracySetup; set: (k: string, x: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const indirect = (v.method_type ?? "indirect") === "indirect";
  const K = num(v.K, 3), I = num(v.I, 3), J = num(v.J, 3), Kc = num(v.K_cal, 2), Jc = num(v.J_cal, 2);
  const runs = K * I * J + (indirect ? Kc * I * Jc : 0);

  async function go(body: Record<string, unknown>) {
    setError(null); setBusy(true);
    try { await save(body); } catch (err) { setError(err instanceof Error ? err.message : tr("Plan impossible")); } finally { setBusy(false); }
  }
  function demo(name: string) {
    Object.entries(DEMO[name]).forEach(([k, x]) => set(k, x));  // l'analyse reprend les réglages du jeu de démonstration
    go({ demo: name });
  }
  function generate(e: React.FormEvent) {
    e.preventDefault();
    go({ method_type: indirect ? "indirect" : "direct", K, I, J, K_cal: Kc, J_cal: Jc, unit: v.unit ?? "", method: v.method_name ?? "", material: v.material ?? "" });
  }

  const text = (k: string, label: string, ph = "") => (
    <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{label}</span>
      <input className="input" value={v[k] ?? ""} placeholder={ph} maxLength={k === "unit" ? 40 : 200} onChange={(e) => set(k, e.target.value)} /></label>
  );
  const count = (k: string, label: string, d: number, min: number, max: number) => (
    <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{label}</span>
      <input className="input" type="number" min={min} max={max} value={v[k] ?? String(d)} onChange={(e) => set(k, e.target.value)} /></label>
  );

  return (
    <div className="space-y-4">
      <form onSubmit={generate} className="card space-y-5">
        <div>
          <h3 className="font-semibold text-night">{tr("Paramètres de validation")}</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {text("method_name", tr("Méthode analytique"), tr("ex. Dosage par FTIR-ATR"))}
            {text("material", tr("Matériau de validation"))}
            {text("unit", tr("Unité de concentration"), "mg/L")}
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Type de méthode")}</span>
              <select className="input" value={indirect ? "indirect" : "direct"} onChange={(e) => set("method_type", e.target.value)}>
                <option value="indirect">{tr("Indirecte (étalonnage requis)")}</option>
                <option value="direct">{tr("Directe (sans étalonnage)")}</option>
              </select></label>
          </div>
        </div>
        <div>
          <h3 className="font-semibold text-night">{tr("Plan expérimental")}</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {count("K", tr("Niveaux de concentration K"), 3, 2, 15)}
            {count("I", tr("Séries I (jours, opérateurs…)"), 3, 2, 20)}
            {count("J", tr("Répétitions J"), 3, 2, 10)}
            {indirect && count("K_cal", tr("Niveaux d'étalonnage K'"), 2, 2, 10)}
            {indirect && count("J_cal", tr("Répétitions d'étalonnage J'"), 2, 1, 10)}
          </div>
          <p className="mt-2 text-xs text-gray-500">{tr("Au moins 3 niveaux, 3 séries et 2 répétitions sont recommandés (ISO 5725-2, Feinberg).")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-primary rounded-full px-5 py-2.5" disabled={locked || busy}>{tr("Générer le plan Excel (")}{runs}{tr(" mesures)")}</button>
          <span className="text-sm text-gray-600">{indirect
            ? tr("Le classeur contient les feuilles Plan_Validation et Plan_Etalonnage, plus une feuille Paramètres.")
            : tr("Le classeur contient la feuille Plan_Validation, plus une feuille Paramètres.")}</span>
        </div>
        {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
      </form>
      <section className="card space-y-3">
        <h3 className="font-semibold text-night">{tr("Données de démonstration")}</h3>
        <p className="text-sm text-gray-600">{tr("Classeurs déjà remplis, à importer pour voir le résultat : méthode indirecte de Feinberg (2010), vitamine B3 par HPLC, λ = 10 %, β = 80 % ; méthode directe, titrimétrie du NaCl, λ = 5 %, β = 80 %.")}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-night rounded-full" disabled={locked || busy} onClick={() => demo("feinberg")}>{tr("Feinberg (indirecte)")}</button>
          <button type="button" className="btn btn-night rounded-full" disabled={locked || busy} onClick={() => demo("nacl")}>{tr("NaCl (directe)")}</button>
        </div>
      </section>
      <p className="text-sm text-gray-600">{tr("Remplissez les cellules jaunes du classeur, importez-le dans un projet, puis analysez-le dans l'onglet « Analyser les résultats ».")}</p>
    </div>
  );
}
