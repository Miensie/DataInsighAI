"use client";
import { useState } from "react";
import Icon, { type IconName } from "@/components/Icons";
import { api, post, type ColumnProfile, type Step } from "@/lib/api";

type Field =
  | { key: string; label: string; type: "col" | "numcol" | "multi" | "multinum"; optional?: boolean }
  | { key: string; label: string; type: "select"; options: [string, string][] }
  | { key: string; label: string; type: "text" | "number"; optional?: boolean };

const BIN = ["add", "sub", "mul", "div"];
const OPS: Record<string, { label: string; icon: IconName; d: string; fields: Field[] }> = {
  drop_duplicates: { label: "Supprimer les doublons", icon: "copy", d: "Retire les lignes identiques en gardant la première.", fields: [] },
  drop_missing: { label: "Supprimer les lignes avec valeurs manquantes", icon: "eraser", d: "Retire les lignes où une valeur manque dans les variables choisies.", fields: [{ key: "columns", label: "Variables concernées (vide = toutes)", type: "multi", optional: true }] },
  fill_missing: { label: "Remplacer les valeurs manquantes", icon: "fill", d: "Complète les cases vides par la moyenne, la médiane, la valeur la plus fréquente ou une valeur fixe.", fields: [
    { key: "column", label: "Variable", type: "col" },
    { key: "strategy", label: "Méthode", type: "select", options: [["mean", "Moyenne"], ["median", "Médiane"], ["mode", "Mode"], ["constant", "Valeur constante"]] },
    { key: "value", label: "Valeur (si constante)", type: "text", optional: true }] },
  standardize: { label: "Standardiser (centrer-réduire)", icon: "scale", d: "Met les variables sur une même échelle : moyenne 0 et écart-type 1.", fields: [{ key: "columns", label: "Variables numériques", type: "multinum" }] },
  minmax: { label: "Normaliser (min-max, 0 à 1)", icon: "scale", d: "Ramène chaque variable entre 0 et 1.", fields: [{ key: "columns", label: "Variables numériques", type: "multinum" }] },
  cast: { label: "Convertir le type", icon: "type", d: "Change le type d'une variable, par exemple du texte vers un nombre ou une date.", fields: [
    { key: "column", label: "Variable", type: "col" },
    { key: "to", label: "Nouveau type", type: "select", options: [["numeric", "Numérique"], ["category", "Catégorie"], ["datetime", "Date"]] }] },
  rename: { label: "Renommer une variable", icon: "pen", d: "Donne un nom plus clair à une variable.", fields: [{ key: "column", label: "Variable", type: "col" }, { key: "new_name", label: "Nouveau nom", type: "text" }] },
  filter_range: { label: "Filtrer par plage de valeurs", icon: "filter", d: "Garde seulement les lignes dont la valeur est dans la plage indiquée.", fields: [
    { key: "column", label: "Variable numérique", type: "numcol" },
    { key: "min", label: "Minimum (optionnel)", type: "number", optional: true },
    { key: "max", label: "Maximum (optionnel)", type: "number", optional: true }] },
  derive: { label: "Créer une variable calculée", icon: "calc", d: "Crée une nouvelle variable à partir d'un calcul sur les autres.", fields: [
    { key: "name", label: "Nom de la nouvelle variable", type: "text" },
    { key: "func", label: "Opération", type: "select", options: [["add", "a + b"], ["sub", "a − b"], ["mul", "a × b"], ["div", "a ÷ b"], ["log", "ln(a)"], ["log10", "log10(a)"], ["sqrt", "√a"], ["square", "a²"], ["abs", "|a|"]] },
    { key: "a", label: "Variable a", type: "numcol" },
    { key: "b", label: "b : variable ou nombre (pour + − × ÷)", type: "text", optional: true }] },
};

/** Description lisible d'une étape, avec les libellés des champs (ex. « Remplacer les valeurs manquantes : Variable remise ; Méthode Médiane »). */
export function describeStep(s: Step): string {
  const spec = OPS[s.op];
  const p = s.params as Record<string, unknown>;
  if (!spec) return s.op;
  if (s.op === "rename") {
    const m = (p.mapping ?? {}) as Record<string, string>;
    return `${spec.label} : ${Object.entries(m).map(([a, b]) => `${a} devient ${b}`).join(", ")}`;
  }
  const bits = spec.fields.flatMap((f) => {
    const v = p[f.key];
    if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) return [];
    const shown = f.type === "select" ? (f.options.find(([o]) => o === String(v))?.[1] ?? String(v)) : Array.isArray(v) ? v.join(", ") : String(v);
    return [`${f.label.replace(/ \(.*\)$/, "")} ${shown}`];
  });
  return bits.length ? `${spec.label} : ${bits.join(" ; ")}` : spec.label;
}

/** Choix de variables par pastilles (plus simple qu'une liste à sélection multiple). */
function Chips({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((c) => {
        const on = value.includes(c);
        return (
          <button key={c} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== c) : [...value, c])}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? "border-electric bg-electric text-white" : "border-gray-200 bg-white text-gray-700 hover:border-electric/60"}`}>
            {on && <Icon name="check" className="h-3.5 w-3.5" />}{c}
          </button>
        );
      })}
      {options.length === 0 && <span className="text-sm text-gray-500">Aucune variable de ce type.</span>}
    </div>
  );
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
    <section className="card space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-signal/10 text-signal"><Icon name="wand" className="h-5 w-5" /></span>
          <div>
            <h2 className="font-bold text-night">Préparation des données</h2>
            <p className="text-sm text-gray-500">Le fichier d&apos;origine n&apos;est jamais modifié : chaque étape est enregistrée et peut être annulée.</p>
          </div>
        </div>
        {steps.length > 0 && (
          <button type="button" className="btn btn-ghost rounded-full" onClick={undo}><Icon name="undo" className="h-4 w-4" />Annuler la dernière étape</button>
        )}
      </div>

      {steps.length > 0 && (
        <ol className="space-y-2 rounded-2xl bg-surface p-4">
          {steps.map((st, i) => (
            <li key={i} className="flex items-start gap-3 text-sm">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-night text-xs font-bold text-white">{i + 1}</span>
              <span className="pt-0.5 text-ink">{describeStep(st)}</span>
            </li>
          ))}
        </ol>
      )}

      <div>
        <p className="mb-2 text-sm font-semibold text-gray-700">Ajouter une étape</p>
        <div role="radiogroup" aria-label="Type d'étape" className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
          {Object.entries(OPS).map(([k, v]) => {
            const on = k === op;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => { setOp(k); setVals({}); setError(null); }}
                      className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-sm transition-colors ${on ? "border-electric bg-electric/5 font-semibold text-night ring-2 ring-electric/15" : "border-gray-200 text-gray-700 hover:border-electric/50"}`}>
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${on ? "bg-electric text-white" : "bg-gray-100 text-gray-500"}`}><Icon name={v.icon} className="h-4 w-4" /></span>
                <span className="leading-snug">{v.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div key={op} className="panel-in rounded-2xl border border-gray-100 bg-white p-5">
        <p className="text-sm text-gray-600"><span className="font-semibold text-night">{spec.label}.</span> {spec.d}</p>
        {spec.fields.length > 0 && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {spec.fields.map((f) => (
              <div key={f.key} className={`text-sm ${f.type === "multi" || f.type === "multinum" ? "md:col-span-2" : ""}`}>
                <span className="mb-1.5 block font-medium text-gray-700" id={`f-${f.key}`}>{f.label}</span>
                {(f.type === "col" || f.type === "numcol") && (
                  <select aria-labelledby={`f-${f.key}`} className="input rounded-xl" value={get(f.key)} onChange={(e) => set(f.key, e.target.value)}>
                    <option value="" disabled>Choisir…</option>
                    {(f.type === "col" ? all : numeric).map((c) => <option key={c}>{c}</option>)}
                  </select>)}
                {(f.type === "multi" || f.type === "multinum") && (
                  <Chips options={f.type === "multi" ? all : numeric} value={(vals[f.key] as string[]) ?? []} onChange={(v) => set(f.key, v)} />)}
                {f.type === "select" && (
                  <select aria-labelledby={`f-${f.key}`} className="input rounded-xl" value={get(f.key) || f.options[0][0]} onChange={(e) => set(f.key, e.target.value)}>
                    {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>)}
                {(f.type === "text" || f.type === "number") && (
                  <input aria-labelledby={`f-${f.key}`} className="input rounded-xl" type={f.type} value={get(f.key)} onChange={(e) => set(f.key, e.target.value)} />)}
              </div>
            ))}
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary rounded-full px-5" onClick={add} disabled={busy}>
            <Icon name="check" className="h-4 w-4" />{busy ? "Application…" : "Appliquer l'étape"}
          </button>
          {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
        </div>
      </div>
    </section>
  );
}
