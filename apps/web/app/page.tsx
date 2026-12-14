"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import LiveFit from "@/components/LiveFit";
import Logo, { Mark } from "@/components/Logo";
import { api, type User } from "@/lib/api";

const STEPS = [
  { t: "Importer", d: "CSV, Excel, JSON ou Parquet. Le profil est établi aussitôt : types, valeurs manquantes, doublons, valeurs aberrantes." },
  { t: "Préparer", d: "Neuf transformations traçables et annulables. Le fichier d'origine n'est jamais modifié." },
  { t: "Analyser", d: "24 méthodes statistiques et multivariées, avec la vérification de leurs conditions d'application." },
  { t: "Modéliser", d: "Régression et classification évaluées honnêtement, puis appliquées à vos nouvelles données." },
  { t: "Rapporter", d: "Rapport PDF, Word, Excel ou CSV à votre nom et avec votre logo." },
];

const CAPABILITIES = [
  { t: "Statistiques", d: "Descriptives, corrélations, tests t, ANOVA à un et deux facteurs, Welch, Tukey, Mann-Whitney, Wilcoxon, Kruskal-Wallis, Friedman, khi-deux, Shapiro-Wilk, Lilliefors, Levene, Bartlett." },
  { t: "Régressions", d: "Linéaire multiple avec diagnostics (VIF, Durbin-Watson, Breusch-Pagan, Cook), logistique, polynomiale, Ridge, Lasso, Elastic Net." },
  { t: "Machine Learning", d: "Modèles linéaires, arbres et forêts aléatoires, comparés sur les mêmes données. Enregistrez le meilleur et prédisez sur un nouveau fichier, export CSV." },
  { t: "Analyses multivariées", d: "Analyse en composantes principales (valeurs propres, corrélations, contributions), k-means avec coude et silhouette, classification hiérarchique avec dendrogramme." },
  { t: "Visualisations", d: "Histogrammes, barres, secteurs, courbes, nuages de points, boîtes à moustaches, violons, matrices de corrélation, ACP. Export SVG et PNG." },
  { t: "Assistant IA", d: "Questions en langage naturel ; l'assistant déclenche les vraies analyses et vous les explique." },
  { t: "Équipe", d: "Offre Business : invitez jusqu'à 10 membres qui partagent les projets, les analyses et les modèles de l'espace." },
  { t: "Sécurité", d: "Espaces isolés par organisation, mots de passe Argon2, consentement avant tout envoi à un fournisseur d'IA, suppression effective du compte." },
];

type PlanInfo = {
  plan: string; max_projects: number; max_datasets: number; max_file_mb: number; max_analyses_per_month: number;
  ai_tokens_per_month: number; can_export_reports: boolean; max_members: number; hypothesis_tests: boolean; multivariate?: boolean; machine_learning: boolean;
};
const n = (v: number) => v.toLocaleString("fr-FR");
const ROWS: [string, (p: PlanInfo) => string | boolean][] = [
  ["Projets", (p) => n(p.max_projects)],
  ["Jeux de données", (p) => n(p.max_datasets)],
  ["Taille maximale d'un fichier", (p) => `${n(p.max_file_mb)} Mo`],
  ["Analyses par mois", (p) => n(p.max_analyses_per_month)],
  ["Tokens d'assistant IA par mois", (p) => n(p.ai_tokens_per_month)],
  ["Tests de comparaison et régressions", (p) => p.hypothesis_tests],
  ["ACP, k-means et classification hiérarchique", (p) => !!p.multivariate],
  ["Machine Learning et prédictions", (p) => p.machine_learning],
  ["Export de rapports", (p) => p.can_export_reports],
  ["Membres", (p) => n(p.max_members)],
];

function Check({ on }: { on: boolean }) {
  return on
    ? <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4 text-signal" aria-label="inclus"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    : <span className="text-gray-300" aria-label="non inclus">—</span>;
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);
  useEffect(() => {
    api<User>("/auth/me").then(setUser).catch(() => {});
    api<PlanInfo[]>("/plans").then(setPlans).catch(() => setPlans([]));
  }, []);

  return (
    <div className="bg-white">
      <header className="graph-paper-night">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6" aria-label="Navigation">
          <Link href="/" aria-label="DataInsight AI, accueil"><Logo /></Link>
          <div className="flex items-center gap-2 text-sm">
            <a href="#methodes" className="hidden px-3 py-2 text-blue-100 hover:text-white md:inline">Méthodes</a>
            <a href="#offres" className="hidden px-3 py-2 text-blue-100 hover:text-white md:inline">Offres</a>
            {user ? <Link href="/dashboard" className="btn btn-primary">Ouvrir mon espace</Link> : <>
              <Link href="/login" className="px-3 py-2 font-medium text-white hover:text-blue-100">Se connecter</Link>
              <Link href="/register" className="btn btn-primary">Créer un compte</Link>
            </>}
          </div>
        </nav>

        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-[1fr_1.08fr] lg:pb-28 lg:pt-16">
          <div>
            <h1 className="text-[2.6rem] leading-[1.05] text-white sm:text-6xl">
              Des données brutes aux décisions, sans chiffre inventé.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-blue-100/90">
              Importez un fichier, nettoyez-le, lancez le bon test ou entraînez un modèle. Les résultats sont calculés
              par un moteur Python (SciPy, statsmodels, scikit-learn) ; l&apos;assistant IA vous les explique en français.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary px-5 py-3 text-base">
                {user ? "Ouvrir mon espace" : "Créer un compte gratuit"}
              </Link>
              <a href="#parcours" className="btn border border-white/25 px-5 py-3 text-base text-white hover:bg-white/10">Voir le parcours</a>
            </div>
          </div>
          <LiveFit />
        </section>
      </header>

      <main>
        <section id="parcours" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="display max-w-2xl text-4xl text-night">Du fichier au rapport, dans le même espace</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-5 md:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.t} className="relative">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-electric font-display text-lg text-night">{i + 1}</span>
                  {i < STEPS.length - 1 && <span className="hidden h-px flex-1 bg-trame md:block" aria-hidden="true" />}
                </div>
                <h3 className="mt-4 font-semibold text-night">{s.t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-gray-200 bg-surface">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="display text-4xl text-night">Un assistant qui montre ses calculs</h2>
              <dl className="mt-8 space-y-6">
                <div>
                  <dt className="font-semibold text-night">Le modèle de langage ne calcule rien</dt>
                  <dd className="mt-1 text-gray-600">Il choisit la méthode et déclenche l&apos;analyse dans le moteur. Chaque étape est visible et l&apos;analyse est enregistrée dans votre projet.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-night">Vos lignes restent chez vous</dt>
                  <dd className="mt-1 text-gray-600">Seuls le profil agrégé et les résultats sont transmis, après le consentement explicite du responsable de l&apos;espace.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-night">Les chiffres non vérifiés sont signalés</dt>
                  <dd className="mt-1 text-gray-600">Chaque nombre de la réponse est comparé aux résultats calculés ; ceux qu&apos;on ne retrouve pas sont mis en évidence.</dd>
                </div>
              </dl>
            </div>
            <figure className="rounded-2xl border border-gray-200 bg-white p-5 text-sm shadow-[0_24px_60px_-34px_rgba(11,31,75,.4)]">
              <figcaption className="mb-4 text-xs text-gray-500">Exemple d&apos;échange (valeurs illustratives)</figcaption>
              <p className="ml-auto w-fit max-w-[85%] rounded-xl bg-electric px-4 py-2 text-white">Les trois lots ont-ils la même pureté moyenne ?</p>
              <ul className="mt-4 space-y-1.5 border-l-2 border-trame pl-4 text-xs text-gray-600">
                <li>Lecture du profil des données <span className="text-signal">✓</span></li>
                <li>Analyse exécutée : test de Levene <span className="text-signal">✓</span></li>
                <li>Analyse exécutée : ANOVA à un facteur <span className="text-signal">✓</span></li>
              </ul>
              <div className="mt-4 rounded-xl border border-gray-200 bg-surface px-4 py-3 leading-relaxed text-ink">
                Les variances sont homogènes (Levene, p = 0,82), l&apos;ANOVA est donc applicable. Elle conclut à une différence
                entre les lots (F = 18,27 ; p &lt; 0,001), avec un effet élevé (η² = 0,39). Le lot C serait supérieur de 4,1 points.
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Chiffre non retrouvé dans les résultats calculés : 4,1. Vérifiez-le dans les analyses.
                </p>
              </div>
            </figure>
          </div>
        </section>

        <section id="methodes" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="display max-w-2xl text-4xl text-night">Les méthodes disponibles</h2>
          <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {CAPABILITIES.map((c) => (
              <div key={c.t} className="border-t border-gray-200 pt-5">
                <dt className="font-semibold text-night">{c.t}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-gray-600">{c.d}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="offres" className="border-t border-gray-200 bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="display text-4xl text-night">Offres</h2>
            <p className="mt-3 max-w-2xl text-gray-600">Commencez gratuitement. Les tarifs des offres payantes seront affichés à l&apos;ouverture du paiement en ligne.</p>
            {plans && plans.length === 0 && <p className="mt-10 text-sm text-gray-500">Les offres n&apos;ont pas pu être chargées.</p>}
            {plans && plans.length > 0 && (
            <div className="mt-10 overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="px-5 py-4 text-left font-medium text-gray-500"><span className="sr-only">Limite</span></th>
                    {plans.map((p) => (
                      <th key={p.plan} className={`px-4 py-4 text-center font-semibold ${p.plan === "PROFESSIONAL" ? "text-electric" : "text-night"}`}>
                        {p.plan.charAt(0) + p.plan.slice(1).toLowerCase()}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map(([k, get]) => (
                    <tr key={k} className="border-b border-gray-100 last:border-0">
                      <th scope="row" className="px-5 py-3 text-left font-normal text-gray-700">{k}</th>
                      {plans.map((p) => {
                        const v = get(p);
                        return (
                          <td key={p.plan} className={`tabular px-4 py-3 text-center ${p.plan === "PROFESSIONAL" ? "bg-electric/[.04]" : ""}`}>
                            {typeof v === "boolean" ? <Check on={v} /> : v}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}
            <Link href={user ? "/billing" : "/register"} className="btn btn-primary mt-8 px-5 py-3 text-base">
              {user ? "Voir mon offre" : "Commencer avec l'offre gratuite"}
            </Link>
          </div>
        </section>
      </main>

      <footer className="graph-paper-night">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-10 text-sm text-blue-100/80 sm:px-6">
          <span className="inline-flex items-center gap-2"><Mark className="h-5 w-5" /> DataInsight AI</span>
          <span>Analyse de données, statistiques et Machine Learning, en français.</span>
        </div>
      </footer>
    </div>
  );
}
