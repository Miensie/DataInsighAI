"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, post, type Project, type Usage } from "@/lib/api";

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, Math.round((100 * used) / Math.max(limit, 1)));
  return (
    <div className="card">
      <div className="flex justify-between text-sm"><span>{label}</span><span className="text-gray-500">{used} / {limit}</span></div>
      <div className="mt-3 h-2 rounded bg-gray-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-2 rounded bg-electric" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api<Usage>("/usage").then(setUsage).catch(() => {});
    api<Project[]>("/projects").then(setProjects).catch(() => {});
  };
  useEffect(load, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try { await post("/projects", { name }); setName(""); load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Erreur"); }
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold text-night">Tableau de bord</h1>
      {usage && (
        <section className="grid gap-4 md:grid-cols-3" aria-label="Consommation des quotas">
          <Meter label="Projets" used={usage.projects.used} limit={usage.projects.limit} />
          <Meter label="Jeux de données" used={usage.datasets.used} limit={usage.datasets.limit} />
          <Meter label="Analyses ce mois-ci" used={usage.analyses_this_month.used} limit={usage.analyses_this_month.limit} />
        </section>
      )}
      <section className="card">
        <h2 className="mb-3 font-medium">Nouveau projet</h2>
        <form onSubmit={create} className="flex gap-3">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du projet" required />
          <button className="btn btn-primary">Créer</button>
        </form>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </section>
      <section>
        <h2 className="mb-3 font-medium">Projets récents</h2>
        {projects.length === 0 ? <p className="text-sm text-gray-500">Aucun projet pour l&apos;instant.</p> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {projects.slice(0, 6).map((p) => (
              <li key={p.id}><Link href={`/projects/${p.id}`} className="card block hover:border-electric">{p.name}</Link></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
