"use client";
import { useCallback, useEffect, useState } from "react";
import { KINDS } from "@/components/AnalysisPanel";
import DatasetPicker from "@/components/DatasetPicker";
import { api, post, type AnalysisRecord, type Project, type Usage } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import PlanNotice from "@/components/PlanNotice";
import Icon from "@/components/Icons";
import ShareButton from "@/components/ShareButton";
import { tr, trf, nf } from "@/lib/i18n";

type Report = { id: string; project_id: string; title: string; format: string; size_bytes: number; analysis_ids: string[]; created_at: string };
const FORMATS = [
  { id: "pdf", label: "PDF", hint: tr("mise en page prête à diffuser") },
  { id: "docx", label: tr("Word"), hint: "modifiable" },
  { id: "xlsx", label: tr("Excel"), hint: tr("valeurs numériques, une feuille par analyse") },
  { id: "csv", label: "CSV", hint: tr("indicateurs en format long") },
] as const;
const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
const label = (a: AnalysisRecord) => KIND_LABEL[a.kind] ?? a.result?.test ?? a.result?.model ?? (a.kind.startsWith("ml_") ? tr("Machine Learning") : a.kind);
const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} ${tr("Ko")}` : `${(b / 1048576).toLocaleString(nf(), { maximumFractionDigits: 1 })} ${tr("Mo")}`);

async function download(r: Report) {
  const get = () => fetch(`/api/reports/${r.id}/download`, { credentials: "same-origin" });
  let res = await get();
  if (res.status === 401) {
    await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin", headers: { "X-Requested-With": "DataInsight" } });
    res = await get();
  }
  if (!res.ok) throw new Error("Téléchargement impossible.");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = `${r.title}.${r.format}`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function ReportsPage() {
  const [project, setProject] = useState<Project | null>(null);
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [conclusion, setConclusion] = useState("");
  const [format, setFormat] = useState<string>("pdf");
  const [reports, setReports] = useState<Report[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);

  const loadReports = useCallback(() => api<Report[]>("/reports").then(setReports).catch(() => {}), []);
  useEffect(() => { loadReports(); api<Usage>("/usage").then(setUsage).catch(() => {}); }, [loadReports]);
  useEffect(() => {
    setAnalyses([]); setPicked([]);
    if (project) {
      setTitle((t) => t || trf("Rapport d'analyse - {0}", project.name));
      api<AnalysisRecord[]>(`/projects/${project.id}/analyses`).then(setAnalyses).catch(() => {});
    }
  }, [project]);

  const canExport = usage?.can_export_reports !== false;

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setBusy(true); setError(null);
    try {
      const r = await post<Report>(`/projects/${project.id}/reports`, { title, objective, conclusion, analysis_ids: picked, format });
      setFresh(r.id);
      await loadReports();
    } catch (err) { setError(err instanceof Error ? err.message : tr("Erreur")); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader icon="file" title={tr("Rapports")}
        lede={<>{tr("Un rapport rassemble des analyses déjà exécutées : présentation des données, objectif, méthodologie, résultats, graphiques, interprétations, conclusion et limites. Le nom et le logo de votre espace (Paramètres) figurent sur la page de titre.")}</>} />

      {!canExport && (
        <PlanNotice>{tr("L'export de rapports est inclus à partir de l'offre Starter.")}</PlanNotice>
      )}

      <DatasetPicker withDataset={false} onProject={setProject} />

      {project && (
        <form onSubmit={generate} className="card space-y-6 p-6">
          <fieldset>
            <legend className="flex w-full flex-wrap items-center justify-between gap-2 font-bold text-night"><span>{tr("Analyses à inclure")}</span><span className="rounded-full bg-electric/10 px-2.5 py-0.5 text-xs font-semibold text-electric">{picked.length}{tr(" / 30 choisies")}</span></legend>
            {analyses.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">{tr("Aucune analyse dans ce projet. Lancez-en depuis l'espace Analyser ou Machine Learning.")}</p>
            ) : (
              <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto">
                {analyses.map((a) => (
                  <li key={a.id}>
                    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors ${picked.includes(a.id) ? "border-electric/40 bg-electric/[.05]" : "border-gray-100 hover:bg-surface"}`}>
                      <input type="checkbox" className="mt-1 accent-electric" checked={picked.includes(a.id)} disabled={!picked.includes(a.id) && picked.length >= 30}
                             onChange={(e) => setPicked((p) => e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id))} />
                      <span className="min-w-0">
                        <span className="font-semibold text-ink">{label(a)}</span>
                        <span className="block truncate text-xs text-gray-500">
                          {Object.entries(a.params).filter(([k, v]) => v != null && v !== "" && typeof v !== "number" && typeof v !== "boolean" && !["chart", "freq", "aggregation"].includes(k)).map(([, v]) => (Array.isArray(v) ? v.join(", ") : String(v))).join(", ")}
                          {" | "}{new Date(a.created_at).toLocaleString(nf(), { dateStyle: "short", timeStyle: "short" })}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm md:col-span-2"><span className="mb-1.5 block font-medium text-gray-700">{tr("Titre")}</span>
              <input className="input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Objectif de l'étude")}</span>
              <textarea className="input min-h-28" maxLength={4000} value={objective} onChange={(e) => setObjective(e.target.value)}
                        placeholder={tr("Ex. : vérifier que la pureté est homogène entre les trois lots de décembre.")} /></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Conclusion")}</span>
              <textarea className="input min-h-28" maxLength={8000} value={conclusion} onChange={(e) => setConclusion(e.target.value)}
                        placeholder={tr("Laissez vide pour une synthèse des décisions statistiques, signalée comme automatique.")} /></label>
          </div>

          <fieldset>
            <legend className="mb-2 font-bold text-night">{tr("Format")}</legend>
            <div className="grid gap-2 sm:grid-cols-4">
              {FORMATS.map((f) => (
                <label key={f.id} className={`lift flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-sm ${format === f.id ? "border-electric bg-electric/[.05] ring-2 ring-electric/15" : "border-gray-100 bg-white"}`}>
                  <input type="radio" name="format" value={f.id} className="sr-only" checked={format === f.id} onChange={() => setFormat(f.id)} />
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[0.62rem] font-extrabold ${format === f.id ? "bg-electric text-white" : "bg-electric/10 text-electric"}`}>{({ docx: "DOC", xlsx: "XLS" } as Record<string, string>)[f.id] ?? f.id.toUpperCase()}</span>
                  <span><span className="font-semibold text-night">{f.label}</span>
                  <span className="block text-xs text-gray-500">{f.hint}</span></span>
                </label>
              ))}
            </div>
          </fieldset>

          {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
          <button className="btn btn-primary rounded-full px-6 py-3" disabled={busy || picked.length === 0 || !canExport}>
            {busy ? <><span className="compute-bars" aria-hidden="true"><span className="!bg-white" /><span className="!bg-white" /><span className="!bg-white" /></span>{tr("Mise en page du rapport…")}</> : <><Icon name="file" className="h-4 w-4" />{tr("Générer le rapport")}</>}
          </button>
        </form>
      )}

      <section className="card p-0">
        <h2 className="px-5 pt-5 font-bold text-night">{tr("Rapports générés")}</h2>
        {reports.length === 0 ? <p className="px-5 pb-5 pt-2 text-sm text-gray-500">{tr("Aucun rapport pour l'instant.")}</p> : (
          <ul className="mt-2 divide-y divide-gray-100">
            {reports.map((r) => (
              <li key={r.id} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 ${r.id === fresh ? "anim-fade bg-electric/[.04]" : ""}`}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-electric/10 text-[0.65rem] font-extrabold text-electric">{r.format.toUpperCase()}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{r.title}</span>
                    <span className="text-xs text-gray-500">{r.analysis_ids.length}{tr(" analyse(s) · ")}{size(r.size_bytes)} · {new Date(r.created_at).toLocaleString(nf(), { dateStyle: "short", timeStyle: "short" })}</span>
                  </span>
                </div>
                <span className="flex gap-2">
                  <button className="btn btn-ghost rounded-full px-3 py-1.5" onClick={() => download(r).catch((e) => setError(e.message))}>{tr("Télécharger")}</button>
                  <ShareButton targetType="report" targetId={r.id} label={r.title} />
                  <button className="btn rounded-full px-3 py-1.5 text-gray-500 hover:bg-alerte/10 hover:text-alerte"
                          onClick={async () => { await api(`/reports/${r.id}`, { method: "DELETE" }); loadReports(); }}>{tr("Supprimer")}</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
