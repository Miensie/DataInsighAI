"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "@/components/Icons";
import { api, post, type Dataset, type Project, type Usage } from "@/lib/api";
import { tr, trf, nf } from "@/lib/i18n";

const TONES = ["bg-electric/10 text-electric", "bg-signal/10 text-signal", "bg-[#7c5cff]/10 text-[#7c5cff]", "bg-ambre/10 text-ambre", "bg-alerte/10 text-alerte"];
const tone = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
const fr = (v: number) => v.toLocaleString(nf());

export default function Projects() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [counts, setCounts] = useState<Record<string, { files: number; rows: number }>>({});
  const [usage, setUsage] = useState<Usage | null>(null);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api<Usage>("/usage").then(setUsage).catch(() => {});
    api<Project[]>("/projects").then((ps) => {
      setProjects(ps);
      ps.forEach((p) => api<Dataset[]>(`/projects/${p.id}/datasets`)
        .then((ds) => setCounts((c) => ({ ...c, [p.id]: { files: ds.length, rows: ds.reduce((a, d) => a + d.n_rows, 0) } })))
        .catch(() => {}));
    }).catch(() => setProjects([]));
  };
  useEffect(load, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try { await post("/projects", { name, description: desc }); setName(""); setDesc(""); setShowForm(false); load(); }
    catch (err) { setError(err instanceof Error ? err.message : tr("Erreur")); }
  }
  async function remove(id: string) {
    setError(null);
    try { await api(`/projects/${id}`, { method: "DELETE" }); setConfirm(null); load(); }
    catch (err) { setError(err instanceof Error ? err.message : tr("Erreur")); }
  }

  const list = (projects ?? []).filter((p) => (p.name + " " + p.description).toLowerCase().includes(q.trim().toLowerCase()));
  const full = usage ? usage.projects.used >= usage.projects.limit : false;

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-3xl bg-night px-6 py-8 text-white sm:px-9">
        <div aria-hidden="true" className="blob blob-a -right-10 -top-16 h-64 w-64 bg-electric/50" />
        <div aria-hidden="true" className="blob blob-b bottom-[-60px] left-1/3 h-48 w-48 bg-signal/25" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{tr("Projets et données")}</h1>
            <p className="mt-2 max-w-lg text-blue-100/85">{tr("Un projet regroupe vos fichiers, vos analyses et vos rapports sur un même sujet.")}</p>
            {usage && (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-sm">
                <span className="h-2 w-2 rounded-full bg-signal" />{fr(usage.projects.used)} / {fr(usage.projects.limit)} {tr("projets utilisés")}</p>
            )}
          </div>
          <button type="button" onClick={() => setShowForm((s) => !s)} disabled={full}
                  className="btn rounded-full bg-white px-5 py-3 text-night hover:bg-blue-50">
            <Icon name="plus" className="h-4 w-4" />{tr("Nouveau projet")}</button>
        </div>
      </section>

      {full && (
        <p className="rounded-2xl border border-ambre/30 bg-ambre/10 px-4 py-3 text-sm text-gray-700">
          {tr("Vous avez atteint le nombre maximal de projets de votre offre. Supprimez un projet ou")} <Link href="/billing" className="font-semibold text-electric hover:underline">{tr("passez à une offre supérieure")}</Link>.
        </p>
      )}

      {showForm && !full && (
        <form onSubmit={create} className="panel-in card grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">{tr("Nom du projet")}</span>
            <input className="input rounded-xl" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. : Ventes 2026" required maxLength={200} autoFocus /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Description (facultatif)</span>
            <input className="input rounded-xl" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={tr("Ex. : Comparaison des régions et prévisions")} maxLength={2000} /></label>
          <button className="btn btn-primary rounded-xl py-2.5">{tr("Créer le projet")}</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}

      {projects && projects.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-night">{trf(projects.length > 1 ? "{0} projets" : "{0} projet", fr(projects.length))}</h2>
          <label className="relative w-full sm:w-72">
            <span className="sr-only">{tr("Rechercher un projet")}</span>
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><Icon name="search" className="h-4 w-4" /></span>
            <input className="input rounded-full pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Rechercher un projet")} />
          </label>
        </div>
      )}

      {projects && projects.length === 0 && (
        <section className="card py-12 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-electric/10 text-electric"><Icon name="layers" className="h-8 w-8" /></span>
          <h2 className="mt-4 text-lg font-bold text-night">{tr("Aucun projet pour l'instant")}</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-gray-600">{tr("Créez votre premier projet, puis importez-y un fichier Excel, CSV, JSON ou Parquet.")}</p>
          <button type="button" onClick={() => setShowForm(true)} className="btn btn-primary mt-5 rounded-full px-5"><Icon name="plus" className="h-4 w-4" />{tr("Créer mon premier projet")}</button>
        </section>
      )}

      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => {
          const c = counts[p.id];
          return (
            <li key={p.id} className="lift group relative flex flex-col rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_14px_40px_-34px_rgba(11,31,75,.5)]">
              <div className="flex items-start gap-3">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-lg font-bold ${tone(p.name)}`}>{p.name.trim().charAt(0).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/projects/${p.id}`} className="block truncate font-bold text-night after:absolute after:inset-0 group-hover:text-electric">{p.name}</Link>
                  <p className="text-xs text-gray-500">{tr("Créé le")} {new Date(p.created_at).toLocaleDateString(nf())}</p>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-gray-600">{p.description || tr("Aucune description.")}</p>
              <div className="mt-4 flex items-center gap-4 border-t border-gray-100 pt-4 text-sm text-gray-600">
                <span className="inline-flex items-center gap-1.5"><Icon name="file" className="h-4 w-4 text-electric" />{c ? trf(c.files > 1 ? "{0} fichiers" : "{0} fichier", fr(c.files)) : "…"}</span>
                <span className="inline-flex items-center gap-1.5"><Icon name="chart" className="h-4 w-4 text-signal" />{c ? trf("{0} lignes", fr(c.rows)) : "…"}</span>
                <span className="relative z-10 ml-auto">
                  {confirm === p.id ? (
                    <span className="flex items-center gap-2">
                      <button type="button" onClick={() => remove(p.id)} className="rounded-full bg-alerte px-3 py-1 text-xs font-semibold text-white">{tr("Supprimer")}</button>
                      <button type="button" onClick={() => setConfirm(null)} className="text-xs text-gray-500 hover:underline">{tr("Annuler")}</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirm(p.id)} aria-label={trf("Supprimer le projet {0}", p.name)}
                            className="rounded-lg p-1.5 text-gray-400 opacity-60 transition hover:bg-alerte/10 hover:text-alerte group-hover:opacity-100">
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
                    </button>
                  )}
                </span>
              </div>
              {confirm === p.id && <p className="relative z-10 mt-2 text-xs text-alerte">{tr("Le projet, ses fichiers, ses modèles et ses rapports seront supprimés définitivement.")}</p>}
            </li>
          );
        })}
      </ul>
      {projects && projects.length > 0 && list.length === 0 && <p className="text-sm text-gray-500">{trf("Aucun projet ne correspond à « {0} ».", q)}</p>}
    </div>
  );
}
