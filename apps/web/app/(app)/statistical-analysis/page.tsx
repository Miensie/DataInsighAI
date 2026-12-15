"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AnalysisPanel from "@/components/AnalysisPanel";
import AutoAnalysis from "@/components/AutoAnalysis";
import UsageTemplates from "@/components/UsageTemplates";
import { api, type ColumnProfile, type Dataset, type Project } from "@/lib/api";

type Profile = { columns: ColumnProfile[]; n_duplicate_rows: number };

export default function StatisticalAnalysisPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoStart, setAutoStart] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const pendingDataset = useRef<string | null>(null);

  useEffect(() => {
    api<Project[]>("/projects").then(setProjects).catch(() => {});
    // lien direct depuis le Data Explorer : ?project=…&dataset=…&auto=1 lance l'analyse automatique
    const q = new URLSearchParams(window.location.search);
    if (q.get("project")) {
      pendingDataset.current = q.get("dataset");
      setAutoStart(q.get("auto") === "1");
      setProjectId(q.get("project") ?? "");
    }
  }, []);

  useEffect(() => {
    setDatasets([]); setDatasetId(""); setProfile(null); setError(null);
    if (projectId) api<Dataset[]>(`/projects/${projectId}/datasets`).then((l) => {
      setDatasets(l);
      const want = pendingDataset.current;
      pendingDataset.current = null;
      if (want && l.some((d) => d.id === want)) setDatasetId(want);
    }).catch(() => {});
  }, [projectId]);

  useEffect(() => {
    setProfile(null); setError(null);
    // profil de l'état COURANT (après les transformations enregistrées dans le Data Explorer)
    if (datasetId) api<Profile>(`/datasets/${datasetId}/profile`).then(setProfile)
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur de chargement"));
  }, [datasetId]);

  const ds = datasets.find((d) => d.id === datasetId);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Analyser</h1>
        <p className="mt-1 text-sm text-gray-600">Lancez l&apos;analyse automatique de votre fichier, ou choisissez vous-même une méthode. Tous les résultats sont calculés par le moteur scientifique.</p>
      </div>
      <section className="card grid gap-4 md:grid-cols-2">
        <label className="text-sm">Projet
          <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Choisir…</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Jeu de données
          <select className="input" value={datasetId} onChange={(e) => { setAutoStart(false); setDatasetId(e.target.value); }} disabled={!projectId}>
            <option value="">Choisir…</option>{datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        {projectId && datasets.length === 0 && (
          <p className="text-sm text-gray-500 md:col-span-2">Ce projet ne contient aucun jeu de données. <Link className="text-electric" href={`/projects/${projectId}`}>Importer un fichier</Link></p>
        )}
        {ds && profile && (
          <p className="text-sm text-gray-600 md:col-span-2">
            {ds.n_rows} lignes × {profile.columns.length} variables{ds.transform_steps.length > 0 ? ` · ${ds.transform_steps.length} transformation(s) appliquée(s)` : ""} ·{" "}
            <Link className="text-electric" href={`/projects/${projectId}`}>Nettoyer ou transformer les données</Link>
          </p>
        )}
      </section>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!datasetId && !error && <p className="text-sm text-gray-500">Choisissez un projet puis un jeu de données pour commencer.</p>}
      {datasetId && profile && <AutoAnalysis key={`auto-${datasetId}`} datasetId={datasetId} autoStart={autoStart} onDone={() => setHistoryKey((k) => k + 1)} />}
      {datasetId && profile && <UsageTemplates key={`tpl-${datasetId}`} datasetId={datasetId} columns={profile.columns} onDone={() => setHistoryKey((k) => k + 1)} />}
      {datasetId && profile && (
        <div>
          <h2 className="mb-3 text-sm font-semibold text-night">Ou choisissez vous-même une méthode</h2>
          <AnalysisPanel key={`${datasetId}-${historyKey}`} projectId={projectId} datasetId={datasetId} columns={profile.columns} />
        </div>
      )}
    </div>
  );
}
