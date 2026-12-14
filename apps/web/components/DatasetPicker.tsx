"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Dataset, type Project } from "@/lib/api";

/** Choix projet → jeu de données, partagé par les espaces Visualisations, Assistant IA, etc. */
export default function DatasetPicker({ onChange, withDataset = true, onProject }: {
  onChange?: (ds: Dataset | null) => void; withDataset?: boolean; onProject?: (p: Project | null) => void;
}) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectId, setProjectId] = useState("");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [datasetId, setDatasetId] = useState("");

  useEffect(() => { api<Project[]>("/projects").then(setProjects).catch(() => setProjects([])); }, []);
  useEffect(() => {
    setDatasets([]); setDatasetId(""); onChange?.(null);
    onProject?.(projects?.find((p) => p.id === projectId) ?? null);
    if (projectId && withDataset) api<Dataset[]>(`/projects/${projectId}/datasets`).then(setDatasets).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  if (projects && projects.length === 0) {
    return <p className="card text-sm text-gray-600">Aucun projet. <Link className="font-medium text-electric hover:underline" href="/dashboard">Créez un projet</Link> puis importez un fichier.</p>;
  }
  return (
    <section className={`card grid gap-4 ${withDataset ? "md:grid-cols-2" : ""}`}>
      <label className="text-sm"><span className="mb-1 block text-gray-600">Projet</span>
        <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">Choisir…</option>{(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      {withDataset && (
        <label className="text-sm"><span className="mb-1 block text-gray-600">Jeu de données</span>
          <select className="input" value={datasetId} disabled={!projectId}
                  onChange={(e) => { setDatasetId(e.target.value); onChange?.(datasets.find((d) => d.id === e.target.value) ?? null); }}>
            <option value="">Choisir…</option>{datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      )}
      {withDataset && projectId && datasets.length === 0 && (
        <p className="text-sm text-gray-500 md:col-span-2">Ce projet ne contient aucun jeu de données. <Link className="text-electric hover:underline" href={`/projects/${projectId}`}>Importer un fichier</Link></p>
      )}
    </section>
  );
}
