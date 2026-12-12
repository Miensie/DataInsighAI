"use client";
import { useState } from "react";
import { api, post, type ColumnProfile, type Step } from "@/lib/api";

type Field =
  | { key: string; label: string; type: "col" | "numcol" | "multi" | "multinum"; optional?: boolean }
  | { key: string; label: string; type: "select"; options: [string, string][] }
  | { key: string; label: string; type: "text" | "number"; optional?: boolean };

const BIN = ["add", "sub", "mul", "div"];
const OPS: Record<string, { label: string; fields: Field[] }> = {
  drop_duplicates: { label: "Supprimer les doublons", fields: [] },
  drop_missing: { label: "Supprimer les lignes avec valeurs manquantes", fields: [{ key: "columns", label: "Variables concernées (vide = toutes)", type: "multi", optional: true }] },
  fill_missing: { label: "Remplacer les valeurs manquantes", fields: [
    { key: "column", label: "Variable", type: "col" },
    { key: "strategy", label: "Méthode", type: "select", options: [["mean", "Moyenne"], ["median", "Médiane"], ["mode", "Mode"], ["constant", "Valeur constante"]] },
    { key: "value", label: "Valeur (si constante)", type: "text", optional: true }] },
  standardize: { label: "Standardiser (centrer-réduire)", fields: [{ key: "columns", label: "Variables numériques", type: "multinum" }] },
  minmax: { label: "Normaliser (min-max, 0 à 1)", fields: [{ key: "columns", label: "Variables numériques", type: "multinum" }] },
  cast: { label: "Convertir le type", fields: [
    { key: "column", label: "Variable", type: "col" },
    { key: "to", label: "Nouveau type", type: "select", options: [["numeric", "Numérique"], ["category", "Catégorie"], ["datetime", "Date"]] }] },
  rename: { label: "Renommer une variable", fields: [{ key: "column", label: "Variable", type: "col" }, { key: "new_name", label: "Nouveau nom", type: "text" }] },
  filter_range: { label: "Filtrer par plage de valeurs", fields: [
    { key: "column", label: "Variable numérique", type: "numcol" },
    { key: "min", label: "Minimum (optionnel)", type: "number", optional: true },
    { key: "max", label: "Maximum (optionnel)", type: "number", optional: true }] },
  derive: { label: "Créer une variable calculée", fields: [
    { key: "name", label: "Nom de la nouvelle variable", type: "text" },
    { key: "func", label: "Opération", type: "select", options: [["add", "a + b"], ["sub", "a − b"], ["mul", "a × b"], ["div", "a ÷ b"], ["log", "ln(a)"], ["log10", "log10(a)"], ["sqrt", "√a"], ["square", "a²"], ["abs", "|a|"]] },
    { key: "a", label: "Variable a", type: "numcol" },
    { key: "b", label: "b : variable ou nombre (pour + − × ÷)", type: "text", optional: true }] },
};

export function describeStep(s: Step): string {
  const p = s.params;
  const lbl = OPS[s.op]?.label ?? s.op;
  const bits = Object.entries(p).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(",") : String(v)}`).join(" · ");
  return bits ? `${lbl} (${bits})` : lbl;
}

export default function TransformPanel({ datasetId, columns, steps, onChange }: {
  datasetId: string; columns: ColumnProfile[]; steps: Step[]; onChange: () => void;
}) {
  const [op, setOp] = useState("drop_duplicates");
  const [vals, setVals] = useState<Record<string, string | string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const spec = OPS[op];
  const all = columns.map((c) => c.name);
  const numeric = columns.filter((c) => c.kind === "numeric").map((c) => c.name);

  const set = (k: string, v: string | string[]) => setVals((x) => ({ ...x, [k]: v }));
  const get = (k: string) => (vals[k] as string | undefined) ?? "";

  function build(): Step | string {
    const p: Record<string, unknown> = {};
    for (const f of spec.fields) {
      const v = vals[f.key] ?? (f.type === "select" ? f.options[0][0] : undefined); // valeur affichée par défaut
      const empty = v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
      if (empty) { if (!("optional" in f && f.optional)) return `Champ requis : ${f.label}`; continue; }
      p[f.key] = f.type === "number" ? Number(v) : v;
    }
    if (op === "fill_missing") {
      if (!p.strategy) p.strategy = "mean";
      if (p.strategy === "constant") { if (p.value === undefined) return "Valeur requise"; p.value = Number.isNaN(Number(p.value)) ? p.value : Number(p.value); } else delete p.value;
    }
    if (op === "rename") return { op, params: { mapping: { [p.column as string]: p.new_name } } };
    if (op === "derive") {
      if (BIN.includes(p.func as string)) {
        if (p.b === undefined) return "b est requis pour cette opération";
        const asNum = Number(p.b);
        p.b = all.includes(p.b as string) ? p.b : Number.isNaN(asNum) ? p.b : asNum;
      } else delete p.b;
    }
    return { op, params: p };
  }

  async function add() {
    const s = build();
    if (typeof s === "string") { setError(s); return; }
    setError(null); setBusy(true);
    try { await post(`/datasets/${datasetId}/transforms`, { steps: [s] }); setVals({}); onChange(); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }
  async function undo() {
    setError(null);
    try { await api(`/datasets/${datasetId}/transforms/last`, { method: "DELETE" }); onChange(); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-medium">Préparation des données</h2>
      <p className="text-xs text-gray-500">Le fichier d&apos;origine n&apos;est jamais modifié : chaque étape est enregistrée et peut être annulée.</p>
      {steps.length > 0 && (
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {steps.map((s, i) => <li key={i}>{describeStep(s)}</li>)}
        </ol>
      )}
      {steps.length > 0 && <button className="btn btn-ghost" onClick={undo}>Annuler la dernière étape</button>}

      <div className="grid gap-3 md:grid-cols-4">
        <label className="text-sm md:col-span-4"><span className="mb-1 block text-gray-600">Ajouter une étape</span>
          <select className="input" value={op} onChange={(e) => { setOp(e.target.value); setVals({}); setError(null); }}>
            {Object.entries(OPS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select></label>
        {spec.fields.map((f) => (
          <label key={f.key} className="text-sm"><span className="mb-1 block text-gray-600">{f.label}</span>
            {(f.type === "col" || f.type === "numcol") && (
              <select className="input" value={get(f.key)} onChange={(e) => set(f.key, e.target.value)}>
                <option value="" disabled>Choisir…</option>
                {(f.type === "col" ? all : numeric).map((c) => <option key={c}>{c}</option>)}
              </select>)}
            {(f.type === "multi" || f.type === "multinum") && (
              <select multiple className="input h-24" value={(vals[f.key] as string[]) ?? []}
                      onChange={(e) => set(f.key, Array.from(e.target.selectedOptions, (o) => o.value))}>
                {(f.type === "multi" ? all : numeric).map((c) => <option key={c}>{c}</option>)}
              </select>)}
            {f.type === "select" && (
              <select className="input" value={get(f.key) || f.options[0][0]} onChange={(e) => set(f.key, e.target.value)}>
                {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>)}
            {(f.type === "text" || f.type === "number") && (
              <input className="input" type={f.type} value={get(f.key)} onChange={(e) => set(f.key, e.target.value)} />)}
          </label>
        ))}
      </div>
      <button className="btn btn-primary" onClick={add} disabled={busy}>{busy ? "…" : "Appliquer"}</button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
