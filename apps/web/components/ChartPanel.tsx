"use client";
import { useState } from "react";
import ChartView, { type ChartOptions } from "@/components/Charts";
import { post, type ChartKind, type ColumnProfile } from "@/lib/api";
import { tr, trf } from "@/lib/i18n";

const KINDS: { id: ChartKind; label: string }[] = [
  { id: "histogram", label: tr("Histogramme") }, { id: "bar", label: tr("Barres") }, { id: "pie", label: tr("Secteurs") },
  { id: "line", label: tr("Courbe") }, { id: "scatter", label: tr("Nuage de points") }, { id: "boxplot", label: tr("Boîtes à moustaches") },
  { id: "violin", label: tr("Violons") }, { id: "heatmap", label: tr("Corrélations") }, { id: "pca", label: "ACP" },
];

function Select({ label, value, onChange, options, optional }: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; optional?: boolean;
}) {
  return (
    <label className="text-sm">
      <span className="mb-1.5 block font-medium text-gray-700">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {optional && <option value="">{tr("Aucune")}</option>}
        {!optional && value === "" && <option value="" disabled>{tr("Choisir…")}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

export default function ChartPanel({ datasetId, columns, bare = false }: { datasetId: string; columns: ColumnProfile[]; bare?: boolean }) {
  const [kind, setKind] = useState<ChartKind>("histogram");
  const [a, setA] = useState(""); const [b, setB] = useState(""); const [g, setG] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [opts, setOpts] = useState<ChartOptions>({ legend: true, xLabel: "", yLabel: "" });
  const [out, setOut] = useState<{ kind: ChartKind; data: unknown; title: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const numeric = columns.filter((c) => c.kind === "numeric").map((c) => c.name);
  const groups = columns.filter((c) => c.kind !== "numeric" || c.n_unique <= 20).map((c) => c.name);
  const all = columns.map((c) => c.name);

  function reset(k: ChartKind) { setKind(k); setA(""); setB(""); setG(""); setPicked([]); setTitle(""); setOut(null); setError(null); setOpts({ legend: true, xLabel: "", yLabel: "" }); }

  const ready = kind === "heatmap" || (kind === "pca" ? picked.length === 0 || picked.length >= 2 : ["scatter", "line"].includes(kind) ? a && b : a);
  const axes = ["scatter", "line", "pca"].includes(kind);

  async function draw() {
    setError(null); setBusy(true);
    const params: Record<string, unknown> =
      kind === "histogram" || kind === "bar" || kind === "pie" ? { column: a }
      : kind === "boxplot" || kind === "violin" ? { value: a, ...(g ? { group: g } : {}) }
      : kind === "scatter" ? { x: a, y: b, ...(g ? { color: g } : {}) }
      : kind === "line" ? { x: a, y: b }
      : kind === "pca" ? { ...(picked.length ? { columns: picked } : {}), ...(g ? { color: g } : {}) } : {};
    try {
      const r = await post<{ data: unknown }>(`/datasets/${datasetId}/charts`, { kind, params });
      const auto: Record<ChartKind, string> = {
        histogram: trf("Distribution de {0}", a), bar: trf("Effectifs de {0}", a), pie: trf("Répartition de {0}", a), line: trf("{0} en fonction de {1}", b, a),
        scatter: trf("{0} en fonction de {1}", b, a), boxplot: `${a}${g ? ` selon ${g}` : ""}`, violin: `${a}${g ? ` selon ${g}` : ""}`,
        heatmap: tr("Corrélations"), pca: tr("Analyse en composantes principales"),
      };
      setOut({ kind, data: r.data, title: title || auto[kind] });
    } catch (e) { setOut(null); setError(e instanceof Error ? e.message : tr("Erreur")); }
    finally { setBusy(false); }
  }

  return (
    <section className={bare ? "space-y-5" : "card space-y-5"}>
      {!bare && <h2 className="font-semibold text-night">{tr("Visualisations")}</h2>}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={tr("Type de graphique")}>
        {KINDS.map((k) => (
          <button key={k.id} role="tab" aria-selected={kind === k.id} onClick={() => reset(k.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${kind === k.id ? "border-night bg-night text-white" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"}`}>{k.label}</button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        {kind === "histogram" && <Select label={tr("Variable numérique")} value={a} onChange={setA} options={numeric} />}
        {(kind === "bar" || kind === "pie") && <Select label={tr("Variable")} value={a} onChange={setA} options={all} />}
        {(kind === "boxplot" || kind === "violin") && <>
          <Select label={tr("Variable numérique")} value={a} onChange={setA} options={numeric} />
          <Select label={tr("Grouper par")} value={g} onChange={setG} options={groups} optional />
        </>}
        {(kind === "scatter" || kind === "line") && <>
          <Select label={tr("Axe X")} value={a} onChange={setA} options={kind === "line" ? all : numeric} />
          <Select label={tr("Axe Y")} value={b} onChange={setB} options={numeric} />
          {kind === "scatter" && <Select label={tr("Couleur par")} value={g} onChange={setG} options={groups} optional />}
        </>}
        {kind === "pca" && <Select label={tr("Couleur par")} value={g} onChange={setG} options={groups} optional />}
        {kind !== "heatmap" && (
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Titre")}</span>
            <input className="input" value={title} placeholder={tr("Automatique")} onChange={(e) => setTitle(e.target.value)} /></label>
        )}
      </div>
      {kind === "pca" && (
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-medium text-gray-700">{tr("Variables (toutes les numériques si aucune n'est cochée ; au moins 2 sinon)")}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {numeric.map((c) => (
              <label key={c} className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={picked.includes(c)} className="accent-electric"
                       onChange={(e) => setPicked((p) => e.target.checked ? [...p, c] : p.filter((x) => x !== c))} />{c}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {(axes || kind === "pie" || kind === "scatter") && (
        <details className="text-sm">
          <summary className="cursor-pointer text-gray-600">{tr("Personnaliser l'affichage")}</summary>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <label className="inline-flex items-center gap-2"><input type="checkbox" className="accent-electric" checked={opts.legend}
                   onChange={(e) => setOpts({ ...opts, legend: e.target.checked })} />{tr("Afficher la légende")}</label>
            {axes && <>
              <input className="input" placeholder={tr("Titre de l'axe X")} value={opts.xLabel} onChange={(e) => setOpts({ ...opts, xLabel: e.target.value })} />
              <input className="input" placeholder={tr("Titre de l'axe Y")} value={opts.yLabel} onChange={(e) => setOpts({ ...opts, yLabel: e.target.value })} />
            </>}
          </div>
        </details>
      )}
      <button className="btn btn-primary" disabled={!ready || busy} onClick={draw}>{busy ? tr("Calcul…") : tr("Tracer le graphique")}</button>
      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
      {out && <div className="anim-fade"><ChartView kind={out.kind} data={out.data} title={out.title} options={opts} /></div>}
    </section>
  );
}
