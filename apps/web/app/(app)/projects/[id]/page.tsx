"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import TransformPanel from "@/components/TransformPanel";
import { api, type ColumnProfile, type Dataset, type Step } from "@/lib/api";

type Preview = { columns: string[]; rows: Record<string, unknown>[]; n_rows: number };
type Profile = { columns: ColumnProfile[]; n_duplicate_rows: number };

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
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
    setSteps(meta.transform_steps); setProfile(prof); setPreview(prev);
  }, []);

  async function open(dsId: string) {
    setSelected(dsId); setError(null);
    try { await refresh(dsId); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
  }


  return (
    <div className="space-y-6">
      <h1 className="page-title">Data Explorer</h1>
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

      {selected && profile && (
        <section className="card flex flex-wrap items-center justify-between gap-3 border-electric/30 bg-gradient-to-r from-electric/[.06] to-transparent">
          <p className="text-sm text-gray-700"><span className="font-semibold text-night">Prêt à analyser ?</span> DataEasy peut examiner ce fichier
            et vous résumer ce qu&apos;il y trouve, en un clic.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/visualizations" className="text-sm font-medium text-electric hover:underline">Créer un graphique</Link>
            <Link href={`/statistical-analysis?project=${id}&dataset=${selected}&auto=1`} className="btn btn-primary">Analyser mon fichier</Link>
          </div>
        </section>
      )}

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
        </section>
      )}

      {/* Le Data Explorer sert à importer, contrôler et préparer les données. Les analyses et les graphiques ont
          leurs propres espaces (Analyser, Visualisations) : on n'y renvoie que par le bandeau ci-dessus. */}
      {selected && profile && (
        <TransformPanel datasetId={selected} columns={profile.columns} steps={steps}
                        onChange={() => refresh(selected).catch((e) => setError(e instanceof Error ? e.message : "Erreur"))} />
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
