"use client";
import { useState } from "react";
import ChartView from "@/components/Charts";
import { post, type ChartKind, type ColumnProfile } from "@/lib/api";

const KINDS: { id: ChartKind; label: string }[] = [
  { id: "histogram", label: "Histogramme" }, { id: "bar", label: "Diagramme en barres" },
  { id: "boxplot", label: "Boîte à moustaches" }, { id: "scatter", label: "Nuage de points" },
  { id: "heatmap", label: "Matrice de corrélation" },
];

function Select({ label, value, onChange, options, optional }: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; optional?: boolean;
}) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-gray-600">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {optional && <option value="">— aucune —</option>}
        {!optional && value === "" && <option value="" disabled>Choisir…</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

export default function ChartPanel({ datasetId, columns }: { datasetId: string; columns: ColumnProfile[] }) {
  const [kind, setKind] = useState<ChartKind>("histogram");
  const [a, setA] = useState(""); const [b, setB] = useState(""); const [g, setG] = useState("");
  const [title, setTitle] = useState("");
  const [out, setOut] = useState<{ kind: ChartKind; data: unknown; title: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const numeric = columns.filter((c) => c.kind === "numeric").map((c) => c.name);
  const groups = columns.filter((c) => c.kind !== "numeric" || c.n_unique <= 20).map((c) => c.name);
  const all = columns.map((c) => c.name);

  function reset(k: ChartKind) { setKind(k); setA(""); setB(""); setG(""); setTitle(""); setOut(null); setError(null); }

  const ready = kind === "heatmap" || (kind === "scatter" ? a && b : a);

  async function draw() {
    setError(null); setBusy(true);
    const params: Record<string, unknown> =
      kind === "histogram" ? { column: a } : kind === "bar" ? { column: a }
      : kind === "boxplot" ? { value: a, ...(g ? { group: g } : {}) }
      : kind === "scatter" ? { x: a, y: b, ...(g ? { color: g } : {}) } : {};
    try {
      const r = await post<{ data: unknown }>(`/datasets/${datasetId}/charts`, { kind, params });
      const auto = kind === "histogram" ? `Distribution de ${a}` : kind === "bar" ? `Effectifs de ${a}`
        : kind === "boxplot" ? `${a}${g ? ` selon ${g}` : ""}` : kind === "scatter" ? `${b} en fonction de ${a}` : "Corrélations";
      setOut({ kind, data: r.data, title: title || auto });
    } catch (e) { setOut(null); setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-medium">Visualisations</h2>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Type de graphique">
        {KINDS.map((k) => (
          <button key={k.id} role="tab" aria-selected={kind === k.id} onClick={() => reset(k.id)}
                  className={`btn ${kind === k.id ? "btn-primary" : "btn-ghost"}`}>{k.label}</button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        {kind === "histogram" && <Select label="Variable numérique" value={a} onChange={setA} options={numeric} />}
        {kind === "bar" && <Select label="Variable" value={a} onChange={setA} options={all} />}
        {kind === "boxplot" && <>
          <Select label="Variable numérique" value={a} onChange={setA} options={numeric} />
          <Select label="Grouper par" value={g} onChange={setG} options={groups} optional />
        </>}
        {kind === "scatter" && <>
          <Select label="Axe X" value={a} onChange={setA} options={numeric} />
          <Select label="Axe Y" value={b} onChange={setB} options={numeric} />
          <Select label="Couleur par" value={g} onChange={setG} options={groups} optional />
        </>}
        {kind !== "heatmap" && (
          <label className="text-sm"><span className="mb-1 block text-gray-600">Titre (optionnel)</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        )}
      </div>
      <button className="btn btn-primary" disabled={!ready || busy} onClick={draw}>{busy ? "…" : "Tracer"}</button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {out && <ChartView kind={out.kind} data={out.data} title={out.title} />}
    </section>
  );
}
