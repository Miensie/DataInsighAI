"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import LiveFit from "@/components/LiveFit";
import Logo, { Mark } from "@/components/Logo";
import Photo from "@/components/Photo";
import Reveal from "@/components/Reveal";
import HeroMedia from "@/components/HeroMedia";
import PricingCards, { type PlanInfo, type PublicOffer } from "@/components/PricingCards";
import { ASSISTANT_ENABLED } from "@/lib/features";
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
  { t: "Prévisions", d: "Lissage exponentiel (ETS) avec tendance et saisonnalité, choix du modèle par AICc, intervalle de prévision et contrôle sur le passé récent." },
  { t: "Machine Learning", d: "Modèles linéaires, arbres et forêts aléatoires, comparés sur les mêmes données. Enregistrez le meilleur et prédisez sur un nouveau fichier, export CSV." },
  { t: "Analyses multivariées", d: "Analyse en composantes principales (valeurs propres, corrélations, contributions), k-means avec coude et silhouette, classification hiérarchique avec dendrogramme." },
  { t: "Visualisations", d: "Histogrammes, barres, secteurs, courbes, nuages de points, boîtes à moustaches, violons, matrices de corrélation, ACP. Export SVG et PNG." },
  ASSISTANT_ENABLED
    ? { t: "Assistant IA", d: "Questions en langage naturel ; l'assistant déclenche les vraies analyses et vous les explique." }
    : { t: "Outils qualité", d: "Cartes de contrôle et règles de Nelson, capabilité (Cp, Cpk, Pp, Ppk), étude R&R, Pareto et plans d'expériences 2^k." },
  { t: "Équipe", d: "Offre Business : invitez jusqu'à 5 membres qui partagent les projets, les analyses et les modèles de l'espace." },
];

const METHODS = ["Test t de Welch", "ANOVA à deux facteurs", "Tukey HSD", "Mann-Whitney", "Kruskal-Wallis", "Khi-deux",
  "Shapiro-Wilk", "Régression multiple", "Régression logistique", "Lasso", "Elastic Net", "ACP", "k-means",
  "Classification hiérarchique", "Random Forest", "Validation croisée", "Prédictions CSV", "Rapport PDF"];

// Usages présentés à égalité : DataEasy s'adresse à tous. Uniquement des analyses que le logiciel sait faire aujourd'hui.
const USES = [
  { t: "Ventes et commerce", q: "Les ventes diffèrent-elles d'une région à l'autre ? Qu'est-ce qui les fait varier ?",
    d: "Part de chaque région ou produit dans le total, effet du prix ou des remises et prévision des prochains mois." },
  { t: "Qualité et production", q: "Les trois lots ont-ils la même teneur moyenne ?",
    d: "Capabilité (Cp, Cpk) face aux spécifications, Pareto des défauts, comparaison des lots et de leur dispersion." },
  { t: "Enquêtes et satisfaction", q: "La satisfaction dépend-elle de l'âge ou du canal d'achat ?",
    d: "Tableaux croisés, khi-deux, tests non paramétriques adaptés aux notes et aux échelles." },
  { t: "Finances et gestion", q: "Quels facteurs expliquent les écarts de coûts entre les sites ?",
    d: "Régression multiple avec diagnostics, pour savoir ce qui pèse vraiment." },
  { t: "Ressources humaines", q: "Les absences varient-elles selon le service ou l'ancienneté ?",
    d: "Comparaisons, corrélations et regroupement de profils (k-means, classification)." },
  { t: "Études et recherche", q: "Mon mémoire demande une ACP et des tests justifiés.",
    d: "Les 24 méthodes complètes, avec leurs conditions d'application et un rapport reproductible." },
];

// Photos : fichiers dans public/images (crédits dans PHOTO_CREDITS, affichés en pied de page)
const AUDIENCES = [
  { img: "/images/qualite.jpg", alt: "Technicienne de laboratoire analysant des échantillons",
    t: "Laboratoires et contrôle qualité", d: "Comparez des lots, vérifiez une méthode, suivez la dérive d'un procédé. Chaque test affiche ses conditions d'application." },
  { img: "/images/entreprise.jpg", alt: "Équipe discutant de graphiques de résultats",
    t: "Entreprises et équipes", d: "Ventes, production, satisfaction : passez du tableur à des conclusions chiffrées et partagez-les en rapport à votre logo." },
  { img: "/images/etudes.jpg", alt: "Étudiant travaillant sur des données avec un ordinateur portable",
    t: "Étudiants et chercheurs", d: "Mémoire, thèse ou article : les bonnes méthodes, des résultats reproductibles et une interprétation claire." },
];
// Données structurées (schema.org) : aident Google à comprendre qu'il s'agit d'une application. Aucune note ni avis inventés.
// WebSite : indique à Google le nom du site à afficher (« DataEasy » plutôt que l'adresse).
const SITE = "https://dataeasy.inovgen.app/";
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${SITE}#site`, name: "DataEasy", alternateName: ["Data Easy"], url: SITE, inLanguage: "fr" },
    {
      "@type": "SoftwareApplication", name: "DataEasy", url: SITE, image: `${SITE}icon-512.png`,
      applicationCategory: "BusinessApplication", operatingSystem: "Web", inLanguage: "fr",
      description: "Logiciel d'analyse de données en ligne pour tous : ventes, qualité, enquêtes, finances, recherche. Statistiques, ACP, Machine Learning, graphiques et rapports.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "XOF", description: "Offre gratuite" },
    },
  ],
};
const PHOTO_CREDITS: { who: string; url: string }[] = [];

const n = (v: number) => v.toLocaleString("fr-FR");
const ROWS: [string, (p: PlanInfo) => string | boolean][] = [
  ["Projets", (p) => n(p.max_projects)],
  ["Jeux de données", (p) => n(p.max_datasets)],
  ["Taille maximale d'un fichier", (p) => `${n(p.max_file_mb)} Mo`],
  ["Analyses par mois", (p) => n(p.max_analyses_per_month)],
  ...(ASSISTANT_ENABLED ? [["Tokens d'assistant IA par mois", (p: PlanInfo) => n(p.ai_tokens_per_month)]] as [string, (p: PlanInfo) => string][] : []),
  ["Tests de comparaison et régressions", (p) => p.hypothesis_tests],
  ["ACP, k-means et classification hiérarchique", (p) => !!p.multivariate],
  ["Prévisions (séries temporelles)", (p) => !!p.forecasting],
  ["Machine Learning et prédictions", (p) => p.machine_learning],
  ["Diagramme de Pareto", (p) => !!p.pareto],
  ["Plans d'expériences (2^k)", (p) => !!p.doe],
  ["Cartes de contrôle, capabilité, étude R&R", (p) => !!p.quality_tools],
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
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    api<User>("/auth/me").then(setUser).catch(() => {});
    api<PlanInfo[]>("/plans").then(setPlans).catch(() => setPlans([]));
    api<PublicOffer[]>("/billing/offers").then(setOffers).catch(() => {});
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const start = user ? "/dashboard" : "/register";

  return (
    <div className="bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <nav aria-label="Navigation"
           className={`fixed inset-x-0 top-0 z-30 transition-[background-color,box-shadow] duration-300 ${scrolled ? "bg-night/95 shadow-[0_8px_30px_-12px_rgba(0,0,0,.45)] backdrop-blur" : "bg-transparent"}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="DataEasy, accueil"><Logo /></Link>
          <div className="flex items-center gap-1 text-sm">
            <a href="#usages" className="hidden px-3 py-2 text-blue-100 hover:text-white md:inline">Usages</a>
            <a href="#demo" className="hidden px-3 py-2 text-blue-100 hover:text-white md:inline">Démonstration</a>
            <a href="#methodes" className="hidden px-3 py-2 text-blue-100 hover:text-white md:inline">Méthodes</a>
            <a href="#offres" className="hidden px-3 py-2 text-blue-100 hover:text-white md:inline">Offres</a>
            <Link href="/contact" className="hidden px-3 py-2 text-blue-100 hover:text-white md:inline">Contact</Link>
            {user ? <Link href="/dashboard" className="btn btn-primary ml-2">Ouvrir mon espace</Link> : <>
              <Link href="/login" className="whitespace-nowrap px-2 py-2 font-medium text-white hover:text-blue-100 sm:px-3">Se connecter</Link>
              <Link href="/register" className="btn btn-primary ml-1 whitespace-nowrap px-3 sm:px-4"><span className="sm:hidden">S&apos;inscrire</span><span className="hidden sm:inline">Créer un compte</span></Link>
            </>}
          </div>
        </div>
      </nav>

      <header className="graph-paper-night relative overflow-hidden">
        <HeroMedia />
        <section className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-28 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-36">
          <div>
            <p className="anim-fade inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-blue-100" style={{ animationDelay: ".05s" }}>
              <span className="h-1.5 w-1.5 rounded-full bg-signal" /> L&apos;analyse de données pour tous
            </p>
            <h1 className="anim-fade mt-5 text-[2.5rem] leading-[1.06] text-white sm:text-[3.6rem]" style={{ animationDelay: ".15s" }}>
              Vos données parlent.<br />DataEasy les fait comprendre.
            </h1>
            <p className="anim-fade mt-6 max-w-xl text-lg leading-relaxed text-blue-100/90" style={{ animationDelay: ".3s" }}>
              Importez un fichier Excel ou CSV : DataEasy choisit les analyses adaptées, les calcule avec
              un vrai moteur scientifique et vous rend des conclusions claires et un rapport prêt à partager. Ventes, qualité,
              enquêtes, finances ou recherche : aucune compétence en statistiques n&apos;est nécessaire.
            </p>
            <div className="anim-fade mt-8 flex flex-wrap gap-3" style={{ animationDelay: ".45s" }}>
              <Link href={start} className="btn btn-primary px-5 py-3 text-base">{user ? "Ouvrir mon espace" : "Commencer gratuitement"}</Link>
              <a href="#demo" className="btn border border-white/25 px-5 py-3 text-base text-white hover:bg-white/10">Voir un calcul en direct</a>
            </div>
            <dl className="anim-fade mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-white/10 pt-6" style={{ animationDelay: ".6s" }}>
              {[["24", "méthodes statistiques"], ["4", "formats de rapport"], ["5", "modèles par métier"]].map(([v, k]) => (
                <div key={k}><dt className="sr-only">{k}</dt><dd className="text-3xl font-semibold text-white">{v}</dd><p className="mt-1 text-xs leading-snug text-blue-100/75">{k}</p></div>
              ))}
            </dl>
          </div>

          <div className="relative hidden min-h-[460px] md:block">
            <div className="anim-pop absolute -left-4 top-10 sm:-left-10" style={{ animationDelay: ".9s" }}>
              <div className="anim-float rounded-2xl bg-white p-4 shadow-[0_24px_50px_-20px_rgba(0,0,0,.55)]" style={{ animationDelay: "1.6s" }}>
                <p className="text-[11px] text-gray-500">ANOVA à un facteur</p>
                <p className="mt-0.5 text-sm font-semibold text-night">Différence significative</p>
                <p className="tabular mt-1 text-xs text-gray-600">F = 18,27 · p &lt; 0,001</p>
              </div>
            </div>
            <div className="anim-pop absolute -right-3 top-0 sm:-right-6" style={{ animationDelay: "1.15s" }}>
              <div className="anim-float rounded-2xl bg-white p-4 shadow-[0_24px_50px_-20px_rgba(0,0,0,.55)]" style={{ animationDelay: "2.4s" }}>
                <p className="text-[11px] text-gray-500">Distribution</p>
                <svg viewBox="0 0 120 44" className="mt-1 h-11 w-28" aria-hidden="true">
                  {[8, 15, 26, 38, 42, 33, 21, 11, 5].map((h, i) => (
                    <rect key={i} x={i * 13 + 2} y={44 - h} width="10" height={h} rx="1.5" fill={i === 4 ? "#2f6bff" : "#c9d6f5"}
                          className="anim-settle" style={{ animationDelay: `${1.3 + i * 0.06}s` }} />
                  ))}
                </svg>
              </div>
            </div>
            <div className="anim-pop absolute -bottom-5 left-6 sm:left-10" style={{ animationDelay: "1.4s" }}>
              <div className="flex items-center gap-3 rounded-2xl bg-night px-4 py-3 text-white shadow-[0_24px_50px_-20px_rgba(0,0,0,.6)] ring-1 ring-white/10">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-signal/20 text-signal" aria-hidden="true">
                  <svg viewBox="0 0 16 16" className="h-4 w-4"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <span><span className="block text-sm font-medium">Rapport PDF prêt</span><span className="block text-[11px] text-blue-100/70">avec votre logo</span></span>
              </div>
            </div>
            <p className="sr-only">Les cartes posées sur la photo sont des exemples d&apos;écrans de DataEasy.</p>
          </div>
        </section>
      </header>

      <div className="marquee-wrap overflow-hidden border-b border-gray-200 bg-white py-5" aria-label="Méthodes disponibles">
        <ul className="marquee gap-3">
          {[...METHODS, ...METHODS].map((m, i) => (
            <li key={i} aria-hidden={i >= METHODS.length} className="whitespace-nowrap rounded-full border border-gray-200 bg-surface px-4 py-1.5 text-sm text-gray-700">{m}</li>
          ))}
        </ul>
      </div>

      <main>
        <section id="usages" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <Reveal>
            <h2 className="display max-w-2xl text-4xl leading-tight text-night">Une question sur vos données, quel que soit votre métier</h2>
            <p className="mt-4 max-w-2xl text-gray-600">Pour chaque métier, un modèle prêt à l&apos;emploi enchaîne les bonnes analyses.
              Ou laissez DataEasy examiner votre fichier en un clic : il choisit les méthodes, vérifie qu&apos;elles s&apos;appliquent à vos
              données et vous explique les résultats.</p>
          </Reveal>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {USES.map((u, i) => (
              <Reveal key={u.t} delay={(i % 3) * 90}
                      className="flex flex-col rounded-2xl border border-gray-200 bg-white p-6 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-24px_rgba(11,31,75,.35)]">
                <h3 className="font-semibold text-night">{u.t}</h3>
                <p className="mt-3 rounded-xl bg-surface px-4 py-3 text-sm italic text-ink">« {u.q} »</p>
                <p className="mt-3 text-sm leading-relaxed text-gray-600">{u.d}</p>
              </Reveal>
            ))}
          </div>
          <Link href={start} className="btn btn-primary mt-10 px-5 py-3 text-base">{user ? "Ouvrir mon espace" : "Essayer avec mon fichier"}</Link>
        </section>

        <section id="demo" className="bg-surface">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-[0.85fr_1.15fr]">
            <Reveal>
              <h2 className="display text-4xl leading-tight text-night">Un calcul en direct, pas une image</h2>
              <p className="mt-4 text-gray-600">Ce graphique est recalculé dans votre navigateur à chaque tirage : moindres carrés, intervalle de
                confiance à 95 %, R² et p-value. Dans DataEasy, le même principe s&apos;applique à vos fichiers, avec SciPy,
                statsmodels et scikit-learn côté serveur.</p>
              <ul className="mt-6 space-y-3 text-sm text-gray-700">
                {["Chaque résultat indique la méthode, les hypothèses et les conditions vérifiées",
                  "Le fichier d'origine n'est jamais modifié : chaque transformation peut être annulée",
                  "Les analyses sont enregistrées et peuvent être relancées à l'identique"].map((t) => (
                  <li key={t} className="flex gap-3"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-electric" />{t}</li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={120}><LiveFit /></Reveal>
          </div>
        </section>

        <section id="parcours" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <Reveal><h2 className="display max-w-2xl text-4xl leading-tight text-night">Du fichier au rapport, dans le même espace</h2></Reveal>
          <Reveal as="ol" className="relative mt-14 grid gap-10 md:grid-cols-5 md:gap-6">
            <span aria-hidden="true" className="progress-line absolute left-[18px] right-[18px] top-[18px] hidden h-0.5 bg-gradient-to-r from-electric to-signal md:block" />
            {STEPS.map((s, i) => (
              <li key={s.t} className="relative">
                <span className="step-dot relative grid h-9 w-9 place-items-center rounded-full bg-night text-sm font-semibold text-white ring-4 ring-white"
                      style={{ animationDelay: `${0.25 + i * 0.3}s` }}>{i + 1}</span>
                <h3 className="mt-4 font-semibold text-night">{s.t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{s.d}</p>
              </li>
            ))}
          </Reveal>
        </section>

        <section className="border-t border-gray-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <Reveal><h2 className="display max-w-2xl text-4xl leading-tight text-night">Pensé pour ceux qui décident avec des chiffres</h2></Reveal>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {AUDIENCES.map((a, i) => (
                <Reveal key={a.t} delay={i * 120} className="group">
                  <Photo src={a.img} alt={a.alt} className="aspect-[4/3] rounded-2xl" imgClassName="transition-transform duration-700 group-hover:scale-[1.04]" />
                  <h3 className="mt-5 text-lg font-semibold text-night">{a.t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{a.d}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
{ASSISTANT_ENABLED && (
        <section className="border-y border-gray-200 bg-surface">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:items-center">
            <Reveal>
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
            </Reveal>
            <Reveal delay={120}><figure className="rounded-2xl border border-gray-200 bg-white p-5 text-sm shadow-[0_24px_60px_-34px_rgba(11,31,75,.4)]">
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
            </figure></Reveal>
          </div>
        </section>
        )}

        <section id="methodes" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <h2 className="display max-w-2xl text-4xl text-night">Les méthodes disponibles</h2>
          <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {CAPABILITIES.map((c, i) => (
              <Reveal key={c.t} delay={(i % 2) * 90} className="border-t border-gray-200 pt-5">
                <dt className="font-semibold text-night">{c.t}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-gray-600">{c.d}</dd>
              </Reveal>
            ))}
          </dl>
        </section>

        <section id="offres" className="border-t border-gray-200 bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="display text-4xl text-night">Des offres simples, sans engagement</h2>
              <p className="mt-3 text-gray-600">Commencez gratuitement. Quand vous avez besoin de plus, achetez un pass pour la durée choisie :
                aucun prélèvement automatique, aucune surprise.</p>
            </div>
            {plans && plans.length === 0 && <p className="mt-10 text-center text-sm text-gray-500">Les offres n&apos;ont pas pu être chargées.</p>}
            {plans && plans.length > 0 && (
              <div className="mt-12">
                <PricingCards plans={plans} offers={offers} cta={(plan, _offer, hi) => (
                  <Link href={user ? (plan === "FREE" ? "/dashboard" : "/billing") : "/register"}
                        className={`btn w-full py-2.5 ${hi ? "btn-primary" : plan === "FREE" ? "btn-ghost" : "btn-night"}`}>
                    {plan === "FREE" ? (user ? "Ouvrir mon espace" : "Commencer gratuitement") : user ? "Choisir cette offre" : "Créer mon compte"}
                  </Link>
                )} />
                <ul className="mt-10 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-gray-600">
                  <li>Paiement par Mobile Money ou carte bancaire</li>
                  <li>Sans prélèvement automatique</li>
                  <li>À l&apos;échéance, retour à l&apos;offre gratuite</li>
                </ul>
                <details className="group mt-10 rounded-xl border border-gray-200 bg-white">
                  <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold text-night">
                    <span className="inline-block transition-transform group-open:rotate-90" aria-hidden="true">›</span> Comparer toutes les limites
                  </summary>
                  <div className="overflow-x-auto border-t border-gray-200">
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
                </details>
              </div>
            )}
          </div>
        </section>

        <section className="relative overflow-hidden bg-night">
          <div aria-hidden="true" className="absolute inset-0 opacity-35"><Photo src="/images/equipe.jpg" alt="" className="h-full w-full" /></div>
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-night via-night/90 to-night/40" />
          <Reveal className="relative mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <h2 className="display max-w-xl text-4xl leading-tight text-white">Votre prochaine analyse prend cinq minutes.</h2>
            <p className="mt-4 max-w-lg text-blue-100/85">Créez votre espace gratuitement, importez un fichier et lancez votre premier test. Sans carte bancaire.</p>
            <Link href={start} className="btn btn-primary mt-8 px-5 py-3 text-base">{user ? "Ouvrir mon espace" : "Créer mon espace gratuit"}</Link>
          </Reveal>
        </section>
      </main>

      <footer className="graph-paper-night border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-10 text-sm text-blue-100/80 sm:px-6">
          <span className="inline-flex items-center gap-2"><Mark className="h-5 w-5" /> DataEasy</span>
          <span>Analyse de données, statistiques et Machine Learning.</span>
          <Link href="/contact" className="underline-offset-4 hover:text-white hover:underline">Nous contacter</Link>
          {PHOTO_CREDITS.length > 0 && (
            <p className="w-full text-xs text-blue-100/55">Photos : {PHOTO_CREDITS.map((c, i) => (
              <span key={c.url}>{i > 0 && ", "}<a href={c.url} className="underline hover:text-white" target="_blank" rel="noreferrer">{c.who}</a></span>
            ))} sur Unsplash.</p>
          )}
        </div>
      </footer>
    </div>
  );
}
