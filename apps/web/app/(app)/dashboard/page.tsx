"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, post, type Project, type Usage } from "@/lib/api";
import { ASSISTANT_ENABLED } from "@/lib/features";

type Activity = { event: string; label: string; kind: string | null; format: string | null; created_at: string };
const fr = (v: number) => v.toLocaleString("fr-FR");

function Meter({ label, used, limit, delay }: { label: string; used: number; limit: number; delay: number }) {
  const pct = Math.min(100, (100 * used) / Math.max(limit, 1));
  const tone = pct >= 90 ? "bg-alerte" : pct >= 70 ? "bg-ambre" : "bg-electric";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-gray-700">{label}</span>
        <span className="tabular text-gray-500">{fr(used)} / {fr(limit)}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-label={label}
           aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`anim-fill h-full rounded-full ${tone}`} style={{ width: `${Math.max(pct, used > 0 ? 1.5 : 0)}%`, animationDelay: `${delay}s` }} />
      </div>
    </div>
  );
}

function when(iso: string) {
  const d = new Date(iso), diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "à l'instant";
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export default function Dashboard() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api<Usage>("/usage").then(setUsage).catch(() => {});
    api<Project[]>("/projects").then(setProjects).catch(() => {});
    api<Activity[]>("/activity").then(setActivity).catch(() => setActivity([]));
  };
  useEffect(load, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try { await post("/projects", { name }); setName(""); load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Erreur"); }
  }

  const counters = usage ? [
    { k: "Projets", v: usage.projects.used },
    { k: "Jeux de données", v: usage.datasets.used },
    { k: "Analyses réalisées", v: usage.analyses_total ?? 0 },
    { k: "Modèles entraînés", v: usage.models_trained ?? 0 },
  ] : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Tableau de bord</h1>
          {usage && <p className="page-lede">Offre {usage.plan.charAt(0) + usage.plan.slice(1).toLowerCase()} · <Link href="/billing" className="text-electric hover:underline">voir les offres</Link></p>}
        </div>
      </div>

      {usage && (
        <section className="grid grid-cols-2 overflow-hidden rounded-xl border border-gray-200 bg-white md:grid-cols-4" aria-label="Chiffres clés">
          {counters.map((c, i) => (
            <div key={c.k} className={`px-5 py-5 ${i % 2 ? "border-l" : ""} ${i >= 2 ? "border-t md:border-t-0" : ""} md:border-l md:first:border-l-0 border-gray-200`}>
              <p className="text-sm text-gray-500">{c.k}</p>
              <p className="display tabular mt-1 text-4xl text-night">{fr(c.v)}</p>
            </div>
          ))}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          <section className="card">
            <h2 className="font-semibold text-night">Nouveau projet</h2>
            <form onSubmit={create} className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. : Contrôle qualité des lots de décembre" required maxLength={200} />
              <button className="btn btn-primary shrink-0">Créer le projet</button>
            </form>
            {error && <p role="alert" className="mt-2 text-sm text-alerte">{error}</p>}
          </section>

          <section className="card p-0">
            <h2 className="px-5 pt-5 font-semibold text-night">Projets récents</h2>
            {projects.length === 0 ? (
              <p className="px-5 pb-5 pt-2 text-sm text-gray-500">Créez votre premier projet, puis importez-y un fichier de données.</p>
            ) : (
              <ul className="mt-2 divide-y divide-gray-100">
                {projects.slice(0, 6).map((p) => (
                  <li key={p.id}>
                    <Link href={`/projects/${p.id}`} className="group flex items-center justify-between gap-4 px-5 py-3 hover:bg-gray-50">
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink group-hover:text-electric">{p.name}</span>
                        <span className="text-xs text-gray-500">Créé le {new Date(p.created_at).toLocaleDateString("fr-FR")}</span>
                      </span>
                      <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-electric" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          {usage && (
            <section className="card space-y-4" aria-label="Consommation des quotas">
              <h2 className="font-semibold text-night">Quotas</h2>
              <Meter label="Projets" used={usage.projects.used} limit={usage.projects.limit} delay={0.05} />
              <Meter label="Jeux de données" used={usage.datasets.used} limit={usage.datasets.limit} delay={0.12} />
              <Meter label="Analyses ce mois-ci" used={usage.analyses_this_month.used} limit={usage.analyses_this_month.limit} delay={0.19} />
              {ASSISTANT_ENABLED && usage.ai_tokens_per_month && <Meter label="Tokens IA ce mois-ci" used={usage.ai_tokens_per_month.used} limit={usage.ai_tokens_per_month.limit} delay={0.26} />}
            </section>
          )}
          <section className="card">
            <h2 className="font-semibold text-night">Dernières activités</h2>
            {activity && activity.length === 0 && <p className="mt-2 text-sm text-gray-500">Rien pour l&apos;instant.</p>}
            {activity && activity.length > 0 && (
              <ol className="mt-4 space-y-3 border-l border-trame pl-4">
                {activity.slice(0, 8).map((a, i) => (
                  <li key={i} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-electric" aria-hidden="true" />
                    <span className="text-ink">{a.label}{a.kind ? ` : ${a.kind}` : ""}{a.format ? ` (${a.format.toUpperCase()})` : ""}</span>
                    <span className="block text-xs text-gray-500">{when(a.created_at)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
