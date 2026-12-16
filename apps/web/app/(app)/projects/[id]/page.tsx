"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/Icons";
import TransformPanel from "@/components/TransformPanel";
import { api, type ColumnProfile, type Dataset, type Project, type Step } from "@/lib/api";
import ReplayPanel from "@/components/ReplayPanel";
import { tr, trf, nf } from "@/lib/i18n";

const KIND: Record<string, { label: string; cls: string }> = {
  numeric: { label: tr("Numérique"), cls: "bg-electric/10 text-electric" },
  categorical: { label: tr("Catégorielle"), cls: "bg-[#7c5cff]/10 text-[#7c5cff]" },
  datetime: { label: tr("Date"), cls: "bg-signal/10 text-signal" },
  boolean: { label: "Oui / non", cls: "bg-ambre/10 text-ambre" },
};
const fr = (v: number) => v.toLocaleString(nf());
/** Aperçu : nombres arrondis à 4 décimales pour la lecture (le fichier garde ses valeurs exactes). */
const cell = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)
  ? v.toLocaleString(nf(), { maximumFractionDigits: 4 }) : v == null ? "" : String(v));
const size = (b: number) => (b < 1024 * 1024 ? `${fr(Math.max(1, Math.round(b / 1024)))} ${tr("Ko")}` : `${(b / 1024 / 1024).toLocaleString(nf(), { maximumFractionDigits: 1 })} ${tr("Mo")}`);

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
  const [busy, setBusy] = useState(false);
  const [project, setProject] = useState<Project | null>(null);
  useEffect(() => { api<Project>(`/projects/${id}`).then(setProject).catch(() => {}); }, [id]);

  const load = useCallback(() => { api<Dataset[]>(`/projects/${id}/datasets`).then(setDatasets).catch(() => {}); }, [id]);
  useEffect(load, [load]);

  async function upload(file: File) {
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    setBusy(true);
    try { const d = await api<Dataset>(`/projects/${id}/datasets`, { method: "POST", body: fd }); load(); open(d.id); }
    catch (e) { setError(e instanceof Error ? e.message : tr("Erreur d'import")); }
    finally { setBusy(false); }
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
    try { await refresh(dsId); } catch (e) { setError(e instanceof Error ? e.message : tr("Erreur")); }
  }


  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-night px-6 py-8 text-white sm:px-9">
        <div aria-hidden="true" className="blob blob-a -right-10 -top-16 h-64 w-64 bg-electric/50" />
        <div className="relative">
          <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-blue-100/80 hover:text-white">
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>{tr("Projets")}</Link>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{project?.name ?? tr("Projet")}</h1>
          <p className="mt-2 max-w-xl text-blue-100/85">{project?.description || tr("Importez vos fichiers, contrôlez leur qualité et préparez-les avant l'analyse.")}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <span className="rounded-full bg-white/10 px-3.5 py-1.5">{trf(datasets.length > 1 ? "{0} fichiers" : "{0} fichier", fr(datasets.length))}</span>
            <span className="rounded-full bg-white/10 px-3.5 py-1.5">{fr(datasets.reduce((a, d) => a + d.n_rows, 0))} {tr("lignes au total")}</span>
          </div>
        </div>
      </section>

      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
        className={`group flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed bg-white px-6 py-10 text-center transition-colors ${drag ? "border-electric bg-electric/5" : "border-gray-200 hover:border-electric/60"}`}>
        <span className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-electric to-[#5b8cff] text-white shadow-[0_14px_30px_-12px_rgba(47,107,255,.8)] transition-transform group-hover:-translate-y-1 ${busy ? "animate-pulse" : ""}`}>
          <Icon name="upload" className="h-6 w-6" />
        </span>
        <span className="mt-1 font-bold text-night">{busy ? tr("Import en cours…") : tr("Glissez un fichier ici ou cliquez pour choisir")}</span>
        <span className="text-sm text-gray-500">{tr("CSV, Excel (XLSX), JSON ou Parquet")}</span>
        <input type="file" className="sr-only" accept=".csv,.xlsx,.json,.parquet" disabled={busy}
               onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
      </label>
      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}

      {datasets.length > 0 && (
        <section aria-labelledby="files-title">
          <h2 id="files-title" className="text-lg font-bold text-night">{tr("Fichiers du projet")}</h2>
          <p className="text-sm text-gray-500">{tr("Choisissez un fichier pour voir son profil et le préparer.")}</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {datasets.map((d) => {
              const on = selected === d.id;
              return (
                <li key={d.id}>
                  <button type="button" onClick={() => open(d.id)} aria-pressed={on}
                          className={`lift flex w-full items-center gap-3 rounded-2xl border bg-white p-4 text-left ${on ? "border-electric ring-2 ring-electric/20" : "border-gray-100"}`}>
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${on ? "bg-electric text-white" : "bg-electric/10 text-electric"}`}><Icon name="file" className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-night">{d.name}</span>
                      <span className="tabular block text-xs text-gray-500">{fr(d.n_rows)} {tr("lignes ×")} {fr(d.n_cols)}{tr(" colonnes · ")}{size(d.size_bytes)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {selected && profile && (
        <section className="panel-in flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-electric/20 bg-gradient-to-r from-electric/10 via-white to-white p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-electric text-white"><Icon name="wand" className="h-5 w-5" /></span>
            <p className="text-sm text-gray-700"><span className="block font-bold text-night">{tr("Prêt à analyser ?")}</span>{tr("DataEasy peut examiner ce fichier et vous résumer ce qu'il y trouve, en un clic.")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/visualizations" className="text-sm font-medium text-electric hover:underline">{tr("Créer un graphique")}</Link>
            <Link href={`/statistical-analysis?project=${id}&dataset=${selected}&auto=1`} className="btn btn-primary rounded-full px-5">{tr("Analyser mon fichier")}</Link>
          </div>
        </section>
      )}

      {selected && profile && (
        <ReplayPanel projectId={id} datasetId={selected} datasetName={datasets.find((d) => d.id === selected)?.name ?? ""}
                     onDone={() => { load(); open(selected); }} />
      )}

      {profile && (
        <section className="card overflow-x-auto p-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5">
            <h2 className="font-bold text-night">{tr("Profil des données")} <span className="text-sm font-normal text-gray-500">{tr("(état courant)")}</span></h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${profile.n_duplicate_rows ? "bg-ambre/10 text-ambre" : "bg-signal/10 text-signal"}`}>
              {profile.n_duplicate_rows ? trf("{0} ligne(s) dupliquée(s)", fr(profile.n_duplicate_rows)) : tr("Aucune ligne dupliquée")}
            </span>
          </div>
          <table className="mt-3 w-full min-w-[640px] text-left text-sm">
            <thead><tr className="border-y border-gray-100 bg-surface text-xs font-semibold text-gray-500">
              <th className="px-5 py-2.5">{tr("Variable")}</th><th className="px-3">{tr("Type")}</th><th className="px-3">{tr("Manquants")}</th><th className="px-3">{tr("Valeurs uniques")}</th><th className="px-3">{tr("Aberrantes")}</th><th className="px-3">{tr("Alertes")}</th></tr></thead>
            <tbody>
              {profile.columns.map((c) => {
                const k = KIND[c.kind] ?? { label: c.kind, cls: "bg-gray-100 text-gray-600" };
                const alerts = [c.is_constant && "constante", c.format_warning].filter(Boolean).join(" · ");
                return (
                  <tr key={c.name} className="border-b border-gray-100 last:border-0 hover:bg-surface/60">
                    <td className="px-5 py-2.5 font-semibold text-ink">{c.name}</td>
                    <td className="px-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${k.cls}`}>{k.label}</span></td>
                    <td className="px-3">
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100"><span className={`block h-full rounded-full ${c.pct_missing > 20 ? "bg-alerte" : c.pct_missing > 0 ? "bg-ambre" : "bg-signal"}`} style={{ width: `${c.pct_missing > 0 ? Math.max(c.pct_missing, 4) : 0}%` }} /></span>
                        <span className="tabular text-gray-600">{c.pct_missing} %</span>
                      </span>
                    </td>
                    <td className="tabular px-3 text-gray-600">{fr(c.n_unique)}</td>
                    <td className="tabular px-3 text-gray-600">{c.outliers ? fr(c.outliers.count) : "-"}</td>
                    <td className="px-3 text-xs text-ambre">{alerts}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Le Data Explorer sert à importer, contrôler et préparer les données. Les analyses et les graphiques ont
          leurs propres espaces (Analyser, Visualisations) : on n'y renvoie que par le bandeau ci-dessus. */}
      {selected && profile && (
        <TransformPanel datasetId={selected} columns={profile.columns} steps={steps}
                        onChange={() => refresh(selected).catch((e) => setError(e instanceof Error ? e.message : tr("Erreur")))} />
      )}

      {preview && (
        <section className="card overflow-x-auto p-0">
          <h2 className="px-5 pt-5 font-bold text-night">{tr("Aperçu")} <span className="text-sm font-normal text-gray-500">({fr(preview.rows.length)} {tr("premières lignes sur")} {fr(preview.n_rows)}{tr(", nombres arrondis à 4 décimales pour l'affichage)")}</span></h2>
          <table className="mt-3 w-full text-left text-sm">
            <thead><tr className="border-y border-gray-100 bg-surface text-xs font-semibold text-gray-500">{preview.columns.map((c) => <th key={c} className={`whitespace-nowrap px-4 py-2.5 first:pl-5 ${typeof preview.rows[0]?.[c] === "number" ? "text-right" : ""}`}>{c}</th>)}</tr></thead>
            <tbody>{preview.rows.map((r, i) => (
              <tr key={i} className="border-b border-gray-100 last:border-0 hover:bg-surface/60">{preview.columns.map((c) => <td key={c} title={r[c] == null ? undefined : String(r[c])} className={`tabular whitespace-nowrap px-4 py-2 first:pl-5 ${typeof r[c] === "number" ? "text-right" : ""}`}>{cell(r[c])}</td>)}</tr>
            ))}</tbody>
          </table>
        </section>
      )}
    </div>
  );
}
