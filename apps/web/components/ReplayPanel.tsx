"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { kindLabel } from "@/components/AnalysisPanel";
import Icon from "@/components/Icons";
import { describeStep } from "@/components/TransformPanel";
import { api, post, type Step } from "@/lib/api";
import { tr, trf, nf } from "@/lib/i18n";

type Source = { id: string; name: string; created_at: string; analyses: number; steps: number };
type Plan = {
  source: { id: string; name: string }; target: { id: string; name: string; steps: number }; steps: Step[];
  analyses: { id: string; kind: string; params: Record<string, unknown>; created_at: string }[];
  reports: { id: string; title: string; format: string; created_at: string; analyses: number }[];
};
type Result = {
  steps: { copied: number; skipped: string | null; error: string | null };
  analyses: { source_id: string; kind: string; new_id?: string; error?: string }[];
  reports: { source_id: string; title: string; new_id?: string; format?: string; error?: string }[];
};
type Job = { status: string; done: number; total: number; result?: Result; error?: string };

const day = (iso: string) => new Date(iso).toLocaleDateString(nf(), { day: "numeric", month: "short", year: "numeric" });
const cols = (p: Record<string, unknown>) => Object.entries(p).filter(([k, v]) => typeof v === "string" && v && !["method", "alternative", "chart", "freq", "aggregation", "algorithm"].includes(k) || Array.isArray(v))
  .map(([, v]) => (Array.isArray(v) ? v.join(", ") : String(v))).join(", ");

/** « Refaire le travail d'un autre fichier » : mêmes préparation, analyses et rapports sur la nouvelle version (ex. le mois suivant). */
export default function ReplayPanel({ projectId, datasetId, datasetName, onDone }:
  { projectId: string; datasetId: string; datasetName: string; onDone: () => void }) {
  const [sources, setSources] = useState<Source[]>([]);
  const [source, setSource] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [copySteps, setCopySteps] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [reports, setReports] = useState<string[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSources([]); setSource(""); setPlan(null); setJob(null); setError(null);
    api<Source[]>(`/datasets/${datasetId}/replay-sources`).then((s) => { setSources(s); if (s[0]) setSource(s[0].id); }).catch(() => {});
  }, [datasetId]);
  useEffect(() => {
    if (!source) return;
    setPlan(null); setJob(null);
    api<Plan>(`/datasets/${datasetId}/replay-plan?source=${source}`).then((p) => {
      setPlan(p); setPicked(p.analyses.map((a) => a.id)); setReports(p.reports.map((r) => r.id)); setCopySteps(p.steps.length > 0 && p.target.steps === 0);
    }).catch((e) => setError(e instanceof Error ? e.message : tr("Erreur")));
  }, [source, datasetId]);

  if (sources.length === 0) return null;
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  async function start() {
    setError(null); setJob({ status: "pending", done: 0, total: picked.length + reports.length });
    try {
      const { job_id } = await post<{ job_id: string }>(`/datasets/${datasetId}/replay`, { source_id: source, copy_steps: copySteps, analysis_ids: picked, report_ids: reports });
      for (;;) {
        await new Promise((r) => setTimeout(r, 1500));
        const j = await api<Job>(`/jobs/${job_id}`);
        setJob(j);
        if (j.status !== "pending") { if (j.status === "error") setError(j.error ?? tr("Erreur")); else onDone(); break; }
      }
    } catch (e) { setError(e instanceof Error ? e.message : tr("Erreur")); setJob(null); }
  }

  const running = job?.status === "pending";
  const res = job?.status === "done" ? job.result : null;
  const okA = res?.analyses.filter((a) => a.new_id).length ?? 0;
  const okR = res?.reports.filter((r) => r.new_id).length ?? 0;

  return (
    <section className="card space-y-5 p-6" aria-labelledby="replay-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#7c5cff]/10 text-[#7c5cff]"><Icon name="repeat" className="h-5 w-5" /></span>
          <div>
            <h2 id="replay-title" className="font-bold text-night">{tr("Refaire le travail d'un autre fichier")}</h2>
            <p className="text-sm text-gray-500">{trf("Nouvelle version du mois ? Reprenez la même préparation, les mêmes analyses et les mêmes rapports sur « {0} ».", datasetName)}</p>
          </div>
        </div>
        <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("À partir de")}</span>
          <select className="input rounded-xl" value={source} onChange={(e) => setSource(e.target.value)} disabled={running}>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name} ({trf(s.analyses > 1 ? "{0} analyses" : "{0} analyse", s.analyses)})</option>)}
          </select>
        </label>
      </div>

      {plan && !res && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            {plan.steps.length > 0 && (
              <div>
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" className="mt-1 accent-electric" checked={copySteps} disabled={running || plan.target.steps > 0} onChange={(e) => setCopySteps(e.target.checked)} />
                  <span><b className="text-night">{trf(plan.steps.length > 1 ? "Reprendre la préparation ({0} étapes)" : "Reprendre la préparation ({0} étape)", plan.steps.length)}</b>
                    {plan.target.steps > 0 && <span className="block text-xs text-gray-500">{tr("Ce fichier a déjà sa propre préparation : elle est conservée.")}</span>}</span>
                </label>
                <ol className="ml-7 mt-2 space-y-1 text-xs text-gray-600">{plan.steps.map((s, i) => <li key={i}>{i + 1}. {describeStep(s)}</li>)}</ol>
              </div>
            )}
            {plan.reports.length > 0 && (
              <div>
                <p className="text-sm font-bold text-night">{tr("Rapports à refaire")}</p>
                <ul className="mt-2 space-y-1.5">
                  {plan.reports.map((r) => (
                    <li key={r.id}><label className="flex items-start gap-3 text-sm">
                      <input type="checkbox" className="mt-1 accent-electric" checked={reports.includes(r.id)} disabled={running} onChange={() => toggle(reports, setReports, r.id)} />
                      <span><span className="font-semibold text-ink">{r.title}</span> <span className="text-xs text-gray-500">({r.format.toUpperCase()}, {day(r.created_at)})</span></span>
                    </label></li>
                  ))}
                </ul>
                <p className="ml-7 mt-1 text-xs text-gray-500">{tr("Même titre suivi du nom du nouveau fichier, même objectif et même conclusion.")}</p>
              </div>
            )}
          </div>
          <div>
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-night">{tr("Analyses à refaire (")}{picked.length} / {plan.analyses.length})</p>
              <button type="button" className="text-xs font-semibold text-electric hover:underline" disabled={running}
                      onClick={() => setPicked(picked.length === plan.analyses.length ? [] : plan.analyses.map((a) => a.id))}>
                {picked.length === plan.analyses.length ? tr("Tout décocher") : tr("Tout cocher")}</button>
            </div>
            <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
              {plan.analyses.map((a) => (
                <li key={a.id}><label className={`flex items-start gap-3 rounded-xl border px-3 py-2 text-sm ${picked.includes(a.id) ? "border-electric/30 bg-electric/[.04]" : "border-gray-100"}`}>
                  <input type="checkbox" className="mt-1 accent-electric" checked={picked.includes(a.id)} disabled={running} onChange={() => toggle(picked, setPicked, a.id)} />
                  <span><span className="font-semibold text-ink">{kindLabel(a.kind)}</span><span className="block text-xs text-gray-500">{cols(a.params)}</span></span>
                </label></li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-gray-500">{tr("Chaque analyse refaite compte dans le quota mensuel, comme si vous la lanciez vous-même.")}</p>
          </div>
        </div>
      )}

      {plan && !res && (
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className="btn btn-primary rounded-full px-6 py-3" onClick={start}
                  disabled={running || (picked.length === 0 && reports.length === 0 && !copySteps)}>
            <Icon name="repeat" className="h-4 w-4" />{running ? tr("Traitement en cours…") : trf("Refaire sur « {0} »", datasetName)}
          </button>
          {running && job && job.total > 0 && (
            <span className="flex min-w-[12rem] flex-1 items-center gap-3 text-sm text-gray-600">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full bg-electric transition-[width]" style={{ width: `${(100 * job.done) / job.total}%` }} /></span>
              {job.done} / {job.total}
            </span>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}

      {res && (
        <div className="panel-in space-y-3">
          <p className="inline-flex items-center gap-2 rounded-full bg-signal/10 px-3 py-1 text-sm font-semibold text-signal">
            <Icon name="check" className="h-4 w-4" />{trf("{0} et {1} refaits", trf(okA > 1 ? "{0} analyses" : "{0} analyse", okA), trf(okR > 1 ? "{0} rapports" : "{0} rapport", okR))}
            {res.steps.copied > 0 && trf(res.steps.copied > 1 ? ", préparation reprise ({0} étapes)" : ", préparation reprise ({0} étape)", res.steps.copied)}
          </p>
          {(res.steps.error || res.steps.skipped) && <p className="text-sm text-gray-600">{res.steps.error ?? res.steps.skipped}</p>}
          {[...res.analyses.filter((a) => a.error).map((a) => trf("{0} : {1}", kindLabel(a.kind), a.error)), ...res.reports.filter((r) => r.error).map((r) => trf("Rapport « {0} » : {1}", r.title, r.error))].length > 0 && (
            <ul className="space-y-1 rounded-2xl border border-ambre/25 bg-ambre/[.07] p-4 text-sm text-gray-800">
              {res.analyses.filter((a) => a.error).map((a) => <li key={a.source_id}>{kindLabel(a.kind)} : {a.error}</li>)}
              {res.reports.filter((r) => r.error).map((r) => <li key={r.source_id}>{trf("Rapport « {0} » : {1}", r.title, r.error)}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-3">
            <Link href={`/statistical-analysis?project=${projectId}&dataset=${datasetId}`} className="btn btn-primary rounded-full px-5">{tr("Voir les analyses")}</Link>
            {okR > 0 && <Link href="/reports" className="btn btn-ghost rounded-full px-5"><Icon name="file" className="h-4 w-4" />{tr("Voir les rapports")}</Link>}
          </div>
        </div>
      )}
    </section>
  );
}
