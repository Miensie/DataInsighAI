"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Dataset, type Project } from "@/lib/api";
import Icon from "@/components/Icons";
import { tr } from "@/lib/i18n";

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
    return (
      <section className="card py-10 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-electric/10 text-electric"><Icon name="layers" className="h-7 w-7" /></span>
        <p className="mt-3 text-sm text-gray-600">{tr("Aucun projet pour l'instant.")}</p>
        <Link className="btn btn-primary mt-4 rounded-full px-5" href="/projects">{tr("Créer un projet")}</Link>
      </section>
    );
  }
  return (
    <section className={`card grid gap-4 ${withDataset ? "md:grid-cols-2" : ""}`}>
      <label className="text-sm"><span className="mb-1.5 flex items-center gap-2 font-medium text-gray-700"><span className="grid h-6 w-6 place-items-center rounded-lg bg-electric/10 text-electric"><Icon name="layers" className="h-3.5 w-3.5" /></span>{tr("Projet")}</span>
        <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">{tr("Choisir…")}</option>{(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      {withDataset && (
        <label className="text-sm"><span className="mb-1.5 flex items-center gap-2 font-medium text-gray-700"><span className="grid h-6 w-6 place-items-center rounded-lg bg-signal/10 text-signal"><Icon name="file" className="h-3.5 w-3.5" /></span>{tr("Jeu de données")}</span>
          <select className="input" value={datasetId} disabled={!projectId}
                  onChange={(e) => { setDatasetId(e.target.value); onChange?.(datasets.find((d) => d.id === e.target.value) ?? null); }}>
            <option value="">{tr("Choisir…")}</option>{datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      )}
      {withDataset && projectId && datasets.length === 0 && (
        <p className="text-sm text-gray-500 md:col-span-2">{tr("Ce projet ne contient aucun jeu de données.")} <Link className="text-electric hover:underline" href={`/projects/${projectId}`}>{tr("Importer un fichier")}</Link></p>
      )}
    </section>
  );
}
