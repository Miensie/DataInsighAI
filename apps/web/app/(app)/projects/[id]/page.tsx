"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import ChartPanel from "@/components/ChartPanel";
import TransformPanel from "@/components/TransformPanel";
import { api, post, type ColumnProfile, type Dataset, type Step } from "@/lib/api";

type Preview = { columns: string[]; rows: Record<string, unknown>[]; n_rows: number };
type Profile = { columns: ColumnProfile[]; n_duplicate_rows: number };
type Desc = Record<string, { n: number; mean?: number; median?: number; std?: number; min?: number; max?: number }>;

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [desc, setDesc] = useState<Desc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  const load = useCallback(() => { api<Dataset[]>(`/projects/${id}/datasets`).then(setDatasets).catch(() => {}); }, [id]);
  useEffect(load, [load]);

  async function upload(file: File) {
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    try { await api(`/projects/${id}/datasets`, { method: "POST", body: fd }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur d'import"); }
  }

  const refresh = useCallback(async (dsId: string) => {
    const [meta, prof, prev] = await Promise.all([
      api<{ transform_steps: Step[] }>(`/datasets/${dsId}`),
      api<Profile>(`/datasets/${dsId}/profile`),
      api<Preview>(`/datasets/${dsId}/preview?rows=20`),
    ]);
    setSteps(meta.transform_steps); setProfile(prof); setPreview(prev); setDesc(null);
  }, []);

  async function open(dsId: string) {
    setSelected(dsId); setError(null);
    try { await refresh(dsId); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
  }

  async function runDescriptive() {
    if (!selected) return;
    setError(null);
    try { setDesc((await post<{ result: Desc }>(`/datasets/${selected}/analyses`, { kind: "descriptive", params: {} })).result); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
  }

  const fmt = (v: unknown) => (typeof v === "number" ? Number(v.toPrecision(5)).toString() : "—");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-night">Data Explorer</h1>
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
        className={`card flex cursor-pointer flex-col items-center gap-1 border-dashed py-10 text-sm ${drag ? "border-electric bg-blue-50" : ""}`}>
        <span className="font-medium">Glissez un fichier ici ou cliquez pour choisir</span>
        <span className="text-gray-500">CSV, XLSX, JSON, Parquet</span>
        <input type="file" className="sr-only" accept=".csv,.xlsx,.json,.parquet"
               onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <ul className="flex flex-wrap gap-2">
        {datasets.map((d) => (
          <li key={d.id}>
            <button onClick={() => open(d.id)} className={`btn ${selected === d.id ? "btn-primary" : "btn-ghost"}`}>
              {d.name} · {d.n_rows} × {d.n_cols}
            </button>
          </li>
        ))}
      </ul>

      {profile && (
        <section className="card overflow-x-auto">
          <h2 className="mb-3 font-medium">Profil des données (état courant) <span className="text-sm font-normal text-gray-500">({profile.n_duplicate_rows} ligne(s) dupliquée(s))</span></h2>
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-gray-500"><th className="py-1">Variable</th><th>Type</th><th>Manquants</th><th>Valeurs uniques</th><th>Aberrantes</th><th>Alertes</th></tr></thead>
            <tbody>
              {profile.columns.map((c) => (
                <tr key={c.name} className="border-b last:border-0">
                  <td className="py-1 font-medium">{c.name}</td><td>{c.kind}</td><td>{c.pct_missing} %</td><td>{c.n_unique}</td>
                  <td>{c.outliers ? c.outliers.count : "—"}</td>
                  <td className="text-amber-700">{[c.is_constant && "constante", c.format_warning].filter(Boolean).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button onClick={runDescriptive} className="btn btn-primary mt-4">Statistiques descriptives</button>
        </section>
      )}

      {selected && profile && (
        <>
          <TransformPanel datasetId={selected} columns={profile.columns} steps={steps}
                          onChange={() => refresh(selected).catch((e) => setError(e instanceof Error ? e.message : "Erreur"))} />
          <ChartPanel key={`${selected}-${steps.length}`} datasetId={selected} columns={profile.columns} />
        </>
      )}

      {desc && (
        <section className="card overflow-x-auto">
          <h2 className="mb-3 font-medium">Statistiques descriptives</h2>
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-gray-500"><th className="py-1">Variable</th><th>n</th><th>Moyenne</th><th>Médiane</th><th>Écart-type</th><th>Min</th><th>Max</th></tr></thead>
            <tbody>{Object.entries(desc).map(([k, v]) => (
              <tr key={k} className="border-b last:border-0"><td className="py-1 font-medium">{k}</td><td>{v.n}</td><td>{fmt(v.mean)}</td><td>{fmt(v.median)}</td><td>{fmt(v.std)}</td><td>{fmt(v.min)}</td><td>{fmt(v.max)}</td></tr>
            ))}</tbody>
          </table>
        </section>
      )}

      {preview && (
        <section className="card overflow-x-auto">
          <h2 className="mb-3 font-medium">Aperçu ({preview.rows.length} premières lignes sur {preview.n_rows})</h2>
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-gray-500">{preview.columns.map((c) => <th key={c} className="py-1 pr-4">{c}</th>)}</tr></thead>
            <tbody>{preview.rows.map((r, i) => (
              <tr key={i} className="border-b last:border-0">{preview.columns.map((c) => <td key={c} className="py-1 pr-4">{String(r[c] ?? "")}</td>)}</tr>
            ))}</tbody>
          </table>
        </section>
      )}
    </div>
  );
}
