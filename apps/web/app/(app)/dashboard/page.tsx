"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import CountUp from "@/components/CountUp";
import Icon, { type IconName } from "@/components/Icons";
import { api, post, type Project, type Usage, type User } from "@/lib/api";
import { ASSISTANT_ENABLED } from "@/lib/features";
import { tr, nf } from "@/lib/i18n";

type Activity = { event: string; label: string; kind: string | null; format: string | null; created_at: string };
const fr = (v: number) => v.toLocaleString(nf());

/** Jauge circulaire de quota : se remplit à l'arrivée, change de couleur près de la limite. */
function Ring({ label, used, limit, delay }: { label: string; used: number; limit: number; delay: number }) {
  const pct = Math.min(100, (100 * used) / Math.max(limit, 1));
  const color = pct >= 90 ? "#d23f4e" : pct >= 70 ? "#c98200" : "#2f6bff";
  const C = 2 * Math.PI * 26;
  return (
    <div className="flex items-center gap-4" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r="26" fill="none" stroke="#e8edf7" strokeWidth="7" />
        {used > 0 && <circle cx="32" cy="32" r="26" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
                className="anim-draw" style={{ ["--len" as string]: C, strokeDasharray: `${(C * Math.max(pct, used > 0 ? 2 : 0)) / 100} ${C}`, animationDelay: `${delay}s` } as React.CSSProperties} />}
      </svg>
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-700">{label}</p>
        <p className="tabular text-lg font-bold text-night">{fr(used)} <span className="text-sm font-medium text-gray-400">/ {fr(limit)}</span></p>
      </div>
    </div>
  );
}

function when(iso: string) {
  const d = new Date(iso), diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return tr("à l'instant");
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  return d.toLocaleDateString(nf(), { day: "numeric", month: "short" });
}

const ACTIONS: { href: string; t: string; d: string; icon: IconName; tone: string }[] = [
  { href: "/projects", t: tr("Importer des données"), d: tr("CSV, Excel, JSON ou Parquet"), icon: "upload", tone: "bg-electric/10 text-electric" },
  { href: "/statistical-analysis", t: tr("Analyser"), d: tr("Tests, régressions, ACP"), icon: "sigma", tone: "bg-signal/10 text-signal" },
  { href: "/forecasting", t: tr("Prévisions"), d: tr("Tendance et saisonnalité"), icon: "forecast", tone: "bg-[#7c5cff]/10 text-[#7c5cff]" },
  { href: "/quality", t: tr("Outils qualité"), d: tr("Pareto, capabilité, cartes"), icon: "gauge", tone: "bg-ambre/10 text-ambre" },
  { href: "/reports", t: tr("Rapports"), d: tr("PDF, Word, Excel ou CSV"), icon: "file", tone: "bg-alerte/10 text-alerte" },
];

export default function Dashboard() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hello, setHello] = useState(tr("Bonjour"));

  const load = () => {
    api<Usage>("/usage").then(setUsage).catch(() => {});
    api<Project[]>("/projects").then(setProjects).catch(() => {});
    api<Activity[]>("/activity").then(setActivity).catch(() => setActivity([]));
  };
  useEffect(() => {
    load();
    api<User>("/auth/me").then(setUser).catch(() => {});
    if (new Date().getHours() >= 18) setHello(tr("Bonsoir"));
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try { await post("/projects", { name }); setName(""); load(); }
    catch (err) { setError(err instanceof Error ? err.message : tr("Erreur")); }
  }

  const plan = usage ? usage.plan.charAt(0) + usage.plan.slice(1).toLowerCase() : "";
  const first = (user?.full_name || "").trim().split(/\s+/)[0];
  const counters: { k: string; v: number; icon: IconName; tone: string }[] = usage ? [
    { k: tr("Projets"), v: usage.projects.used, icon: "layers", tone: "from-electric to-[#5b8cff]" },
    { k: tr("Jeux de données"), v: usage.datasets.used, icon: "file", tone: "from-signal to-[#3cc49c]" },
    { k: tr("Analyses réalisées"), v: usage.analyses_total ?? 0, icon: "chart", tone: "from-[#7c5cff] to-[#a08bff]" },
    { k: tr("Modèles entraînés"), v: usage.models_trained ?? 0, icon: "brain", tone: "from-ambre to-[#f0b23d]" },
  ] : [];

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-3xl bg-night px-6 py-8 text-white sm:px-9">
        <div aria-hidden="true" className="blob blob-a -right-10 -top-16 h-64 w-64 bg-electric/50" />
        <div aria-hidden="true" className="blob blob-b bottom-[-60px] right-1/3 h-48 w-48 bg-signal/25" />
        <svg aria-hidden="true" viewBox="0 0 200 200" className="spin-slow absolute -right-12 top-1/2 hidden h-56 w-56 -translate-y-1/2 text-white/15 md:block">
          <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 8" />
        </svg>
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{hello}{first ? ` ${first}` : ""}</h1>
            <p className="mt-2 max-w-lg text-blue-100/85">{tr("Importez un fichier ou ouvrez un projet : DataEasy choisit les analyses et vous explique les résultats.")}</p>
            {usage && (
              <p className="mt-4 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white/10 px-3.5 py-1.5 text-sm">
                <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className="h-2 w-2 rounded-full bg-signal" />{tr("Offre")} {plan}</span>
                <Link href="/billing" className="whitespace-nowrap font-semibold text-white underline-offset-2 hover:underline">{usage.plan === "FREE" ? tr("Passer à une offre supérieure") : tr("Voir les offres")}</Link>
              </p>
            )}
          </div>
          <Link href="/projects" className="btn rounded-full bg-white px-5 py-3 text-night hover:bg-blue-50"><Icon name="upload" className="h-4 w-4" />{tr("Importer des données")}</Link>
        </div>
      </section>

      {usage && (
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label={tr("Chiffres clés")}>
          {counters.map((c) => (
            <div key={c.k} className="lift rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_14px_40px_-32px_rgba(11,31,75,.5)]">
              <span className={`grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br text-white ${c.tone}`}><Icon name={c.icon} className="h-5 w-5" /></span>
              <p className="mt-4 text-sm text-gray-500">{c.k}</p>
              <p className="mt-0.5 text-3xl font-extrabold text-night"><CountUp value={c.v} duration={900} /></p>
            </div>
          ))}
        </section>
      )}

      <section aria-labelledby="actions-title">
        <h2 id="actions-title" className="text-lg font-bold text-night">{tr("Actions rapides")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {ACTIONS.map((a) => (
            <Link key={a.href} href={a.href} className="lift group rounded-2xl border border-gray-100 bg-white p-4 shadow-[0_14px_40px_-34px_rgba(11,31,75,.5)]">
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${a.tone}`}><Icon name={a.icon} className="h-5 w-5" /></span>
              <span className="mt-3 block font-semibold text-night group-hover:text-electric">{a.t}</span>
              <span className="mt-0.5 block text-xs text-gray-500">{a.d}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_14px_40px_-34px_rgba(11,31,75,.5)]">
            <h2 className="font-bold text-night">{tr("Nouveau projet")}</h2>
            <form onSubmit={create} className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input className="input rounded-xl" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Ex. : Contrôle qualité des lots de décembre")} required maxLength={200} />
              <button className="btn btn-primary shrink-0 rounded-xl"><Icon name="plus" className="h-4 w-4" />{tr("Créer le projet")}</button>
            </form>
            {error && <p role="alert" className="mt-2 text-sm text-alerte">{error}</p>}
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white shadow-[0_14px_40px_-34px_rgba(11,31,75,.5)]">
            <div className="flex items-center justify-between px-5 pt-5">
              <h2 className="font-bold text-night">{tr("Projets récents")}</h2>
              {projects.length > 0 && <Link href="/projects" className="text-sm font-semibold text-electric hover:underline">{tr("Tout voir")}</Link>}
            </div>
            {projects.length === 0 ? (
              <div className="px-5 pb-6 pt-4 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-electric/10 text-electric"><Icon name="layers" className="h-7 w-7" /></span>
                <p className="mt-3 text-sm text-gray-600">{tr("Créez votre premier projet, puis importez-y un fichier de données.")}</p>
              </div>
            ) : (
              <ul className="mt-3 space-y-1 px-2 pb-3">
                {projects.slice(0, 6).map((p) => (
                  <li key={p.id}>
                    <Link href={`/projects/${p.id}`} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-electric/10 text-sm font-bold text-electric">{p.name.trim().charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink group-hover:text-electric">{p.name}</span>
                        <span className="text-xs text-gray-500">{tr("Créé le")} {new Date(p.created_at).toLocaleDateString(nf())}</span>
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
            <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_14px_40px_-34px_rgba(11,31,75,.5)]" aria-label={tr("Consommation des quotas")}>
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-night">{tr("Quotas")}</h2>
                <span className="rounded-full bg-electric/10 px-2.5 py-0.5 text-xs font-semibold text-electric">{plan}</span>
              </div>
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Ring label={tr("Projets")} used={usage.projects.used} limit={usage.projects.limit} delay={0.05} />
                <Ring label={tr("Jeux de données")} used={usage.datasets.used} limit={usage.datasets.limit} delay={0.15} />
                <Ring label={tr("Analyses ce mois-ci")} used={usage.analyses_this_month.used} limit={usage.analyses_this_month.limit} delay={0.25} />
                {ASSISTANT_ENABLED && usage.ai_tokens_per_month && <Ring label={tr("Tokens IA ce mois-ci")} used={usage.ai_tokens_per_month.used} limit={usage.ai_tokens_per_month.limit} delay={0.35} />}
              </div>
            </section>
          )}
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_14px_40px_-34px_rgba(11,31,75,.5)]">
            <h2 className="font-bold text-night">{tr("Dernières activités")}</h2>
            {activity && activity.length === 0 && <p className="mt-2 text-sm text-gray-500">{tr("Rien pour l'instant.")}</p>}
            {activity && activity.length > 0 && (
              <ol className="mt-4 space-y-4 border-l-2 border-electric/15 pl-5">
                {activity.slice(0, 8).map((a, i) => (
                  <li key={i} className="relative text-sm">
                    <span className="absolute -left-[27px] top-0.5 h-3 w-3 rounded-full border-[3px] border-white bg-electric shadow" aria-hidden="true" />
                    <span className="font-medium text-ink">{a.label}{a.kind ? ` : ${a.kind}` : ""}{a.format ? ` (${a.format.toUpperCase()})` : ""}</span>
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
