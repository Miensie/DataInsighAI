"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import CountUp from "@/components/CountUp";
import Icon, { type IconName } from "@/components/Icons";
import LiveFit from "@/components/LiveFit";
import Metiers from "@/components/Metiers";
import Photo from "@/components/Photo";
import Reveal from "@/components/Reveal";
import { SiteFooter, SiteNav } from "@/components/SiteChrome";
import PricingCards, { type PlanInfo, type PublicOffer } from "@/components/PricingCards";
import { ASSISTANT_ENABLED } from "@/lib/features";
import { api, type User } from "@/lib/api";
import { rememberLocale, type Locale } from "@/lib/i18n";
import { LANDING } from "@/lib/landing-text";

// Données structurées (schema.org) : aident Google à comprendre qu'il s'agit d'une application. Aucune note ni avis inventés.
// WebSite : indique à Google le nom du site à afficher (« DataEasy » plutôt que l'adresse).
const SITE = "https://dataeasy.inovgen.app/";
const jsonLd = (locale: Locale, faq: { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${SITE}#site`, name: "DataEasy", alternateName: ["Data Easy"], url: SITE, inLanguage: ["fr", "en"] },
    {
      "@type": "SoftwareApplication", name: "DataEasy", url: SITE, image: `${SITE}icon-512.png`,
      applicationCategory: "BusinessApplication", operatingSystem: "Web", inLanguage: locale,
      description: locale === "fr"
        ? "Logiciel d'analyse de données en ligne pour tous : ventes, qualité, enquêtes, finances, recherche. Statistiques, ACP, Machine Learning, graphiques et rapports."
        : "Online data analysis software for everyone: sales, quality, surveys, finance, research. Statistics, PCA, forecasting, Machine Learning, charts and reports.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "XOF", description: locale === "fr" ? "Offre gratuite" : "Free plan" },
    },
    { "@type": "FAQPage", inLanguage: locale,
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ],
});

const CAP_ICONS: IconName[] = ["sigma", "trend", "forecast", "brain", "layers", "chart", ASSISTANT_ENABLED ? "cpu" : "gauge", "team"];
const STEP_ICONS: IconName[] = ["upload", "wand", "search", "cpu", "file"];

function rows(T: (typeof LANDING)["fr"]): [string, (p: PlanInfo) => string | boolean][] {
  const n = (v: number) => v.toLocaleString(T.numberLocale);
  const R = T.rows;
  return [
    [R.projects, (p) => n(p.max_projects)],
    [R.datasets, (p) => n(p.max_datasets)],
    [R.fileSize, (p) => `${n(p.max_file_mb)} ${R.mb}`],
    [R.analyses, (p) => n(p.max_analyses_per_month)],
    ...(ASSISTANT_ENABLED ? [[R.tokens, (p: PlanInfo) => n(p.ai_tokens_per_month)]] as [string, (p: PlanInfo) => string][] : []),
    [R.pareto, (p) => !!p.pareto],
    [R.tests, (p) => p.hypothesis_tests],
    [R.quality, (p) => !!p.quality_tools],
    [R.export, (p) => p.can_export_reports],
    [R.multivariate, (p) => !!p.multivariate && !!p.pls],
    [R.forecasting, (p) => !!p.forecasting],
    [R.ml, (p) => p.machine_learning],
    [R.doe, (p) => !!p.doe],
    [R.validation, (p) => !!p.method_validation],
    [R.members, (p) => n(p.max_members)],
  ];
}

function Check({ on, yes, no }: { on: boolean; yes: string; no: string }) {
  return on
    ? <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4 text-signal" aria-label={yes}><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    : <span className="text-gray-300" aria-label={no}>-</span>;
}

/** Titre de section centré, avec une courte pastille au-dessus. */
function Heading({ pill, title, lede, light = false }: { pill: string; title: string; lede?: string; light?: boolean }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <span className={`inline-block rounded-full px-3.5 py-1 text-sm font-semibold ${light ? "bg-white/10 text-blue-100" : "bg-electric/10 text-electric"}`}>{pill}</span>
      <h2 className={`display mt-4 text-3xl leading-tight sm:text-[2.6rem] ${light ? "text-white" : "text-night"}`}>{title}</h2>
      {lede && <p className={`mt-4 text-lg leading-relaxed ${light ? "text-blue-100/85" : "text-gray-600"}`}>{lede}</p>}
    </div>
  );
}

export default function Landing({ locale = "fr" }: { locale?: Locale }) {
  const T = LANDING[locale];
  const fr = locale === "fr";
  const CAPABILITIES = [...T.capabilities, ASSISTANT_ENABLED ? T.assistantCapability : T.qualityCapability,
    { t: fr ? "Équipe" : "Team", d: fr
      ? "Offre Business : invitez jusqu'à 5 membres qui partagent les projets, les analyses et les modèles de l'espace."
      : "Business plan: invite up to 5 members who share the workspace's projects, analyses and models." }];
  const ROWS = rows(T);
  const [user, setUser] = useState<User | null>(null);
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  useEffect(() => { rememberLocale(locale); }, [locale]);
  useEffect(() => {
    api<User>("/auth/me").then(setUser).catch(() => {});
    api<PlanInfo[]>("/plans").then(setPlans).catch(() => setPlans([]));
    api<PublicOffer[]>("/billing/offers").then(setOffers).catch(() => {});
  }, []);
  const start = user ? "/dashboard" : "/register";
  const pills = fr
    ? { uses: "Par métier", steps: "Comment ça marche", demo: "En direct", methods: "Méthodes", pricing: "Offres", faq: "FAQ" }
    : { uses: "By field", steps: "How it works", demo: "Live", methods: "Methods", pricing: "Pricing", faq: "FAQ" };

  return (
    <div className="bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(locale, T.faq)) }} />

      <div className="hero-bg relative overflow-hidden">
        <div aria-hidden="true" className="blob blob-a -left-32 top-24 h-80 w-80 bg-electric/20" />
        <div aria-hidden="true" className="blob blob-b right-0 top-1/3 h-96 w-96 bg-signal/15" />
        <SiteNav locale={locale} otherHref={T.nav.switchHref} signedIn={!!user} links={[
          { href: "#usages", label: T.nav.uses }, { href: "#methodes", label: T.nav.methods }, { href: "#offres", label: T.nav.pricing },
          { href: fr ? "/guides" : "/en/guides", label: T.nav.guides }, { href: fr ? "/contact" : "/en/contact", label: T.nav.contact }]} />

        <header className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-16">
          <div>
            <p className="anim-fade inline-flex items-center gap-2 rounded-full border border-electric/20 bg-white px-3.5 py-1.5 text-sm font-medium text-night shadow-sm" style={{ animationDelay: ".05s" }}>
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60" /><span className="relative h-2 w-2 rounded-full bg-signal" /></span>
              {T.badge}
            </p>
            <h1 className="anim-fade mt-6 text-[2.6rem] font-extrabold leading-[1.05] text-night sm:text-[3.7rem]" style={{ animationDelay: ".15s" }}>
              {T.h1a}<br /><span className="bg-gradient-to-r from-electric to-[#5b8cff] bg-clip-text text-transparent">{T.h1b}</span>
            </h1>
            <p className="anim-fade mt-6 max-w-xl text-lg leading-relaxed text-gray-600" style={{ animationDelay: ".3s" }}>{T.lede}</p>
            <div className="anim-fade mt-8 flex flex-wrap gap-3" style={{ animationDelay: ".45s" }}>
              <Link href={start} className="btn btn-primary rounded-full px-6 py-3.5 text-base shadow-[0_14px_30px_-12px_rgba(47,107,255,.85)]">{user ? T.nav.open : T.ctaStart}</Link>
              <a href="#demo" className="btn rounded-full border border-gray-300 bg-white px-6 py-3.5 text-base text-night hover:border-electric hover:text-electric">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-electric/10 text-electric" aria-hidden="true">
                  <svg viewBox="0 0 12 12" className="h-3 w-3"><path d="M3 2l7 4-7 4z" fill="currentColor" /></svg>
                </span>{T.ctaDemo}</a>
            </div>
            <ul className="anim-fade mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-600" style={{ animationDelay: ".6s" }}>
              {T.heroChecks.map((c) => (
                <li key={c} className="flex items-center gap-2"><span className="grid h-5 w-5 place-items-center rounded-full bg-signal/15 text-signal"><Icon name="check" className="h-3.5 w-3.5" /></span>{c}</li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-[540px]">
            <svg aria-hidden="true" viewBox="0 0 200 200" className="spin-slow absolute -right-10 -top-10 h-44 w-44 text-electric/40">
              <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 8" />
            </svg>
            <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute -bottom-8 -left-8 h-28 w-28 text-electric/30">
              {Array.from({ length: 36 }, (_, k) => <circle key={k} cx={(k % 6) * 18 + 5} cy={Math.floor(k / 6) * 18 + 5} r="2" fill="currentColor" />)}
            </svg>
            <div className="anim-pop relative" style={{ animationDelay: ".3s" }}>
              <Photo src="/images/hero-analyste.jpg" alt={T.heroAlt} priority
                     className="aspect-[3/2] rounded-[28px] border-[6px] border-white shadow-[0_40px_80px_-30px_rgba(11,31,75,.55)]" />
            </div>

            <div className="anim-pop absolute -left-4 top-8 sm:-left-12" style={{ animationDelay: ".9s" }}>
              <div className="anim-float rounded-2xl bg-white p-4 shadow-[0_24px_50px_-20px_rgba(11,31,75,.45)]" style={{ animationDelay: "1.6s" }}>
                <p className="text-[11px] font-medium text-gray-500">{T.cards.anova}</p>
                <p className="mt-0.5 text-sm font-bold text-night">{T.cards.anovaResult}</p>
                <p className="tabular mt-1 text-xs text-gray-600">{T.cards.anovaStats}</p>
              </div>
            </div>
            <div className="anim-pop absolute -right-3 -top-6 sm:-right-8" style={{ animationDelay: "1.1s" }}>
              <div className="anim-float rounded-2xl bg-white p-4 shadow-[0_24px_50px_-20px_rgba(11,31,75,.45)]" style={{ animationDelay: "2.4s" }}>
                <p className="text-[11px] font-medium text-gray-500">{T.cards.distribution}</p>
                <svg viewBox="0 0 120 44" className="mt-1 h-11 w-28" aria-hidden="true">
                  {[8, 15, 26, 38, 42, 33, 21, 11, 5].map((h, k) => (
                    <rect key={k} x={k * 13 + 2} y={44 - h} width="10" height={h} rx="2" fill={k === 4 ? "#2f6bff" : "#c9d6f5"}
                          className="bar-pulse" style={{ animationDelay: `${k * 0.18}s` }} />
                  ))}
                </svg>
              </div>
            </div>
            <div className="anim-pop absolute -bottom-8 right-2 sm:-right-6" style={{ animationDelay: "1.3s" }}>
              <div className="anim-float flex items-center gap-3 rounded-2xl bg-white p-3.5 pr-5 shadow-[0_24px_50px_-20px_rgba(11,31,75,.45)]" style={{ animationDelay: "3s" }}>
                <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90" aria-hidden="true">
                  <circle cx="22" cy="22" r="18" fill="none" stroke="#e3eafb" strokeWidth="5" />
                  <circle cx="22" cy="22" r="18" fill="none" stroke="#0e9f7a" strokeWidth="5" strokeLinecap="round"
                          className="anim-draw" style={{ ["--len" as string]: 113, strokeDasharray: "88 113", animationDelay: "1.6s" } as React.CSSProperties} />
                </svg>
                <span><span className="block text-[11px] font-medium text-gray-500">{T.cards.cpk}</span>
                  <span className="block text-sm font-bold text-night">{T.cards.cpkValue}</span>
                  <span className="block text-[11px] text-signal">{T.cards.cpkNote}</span></span>
              </div>
            </div>
            <div className="anim-pop absolute -bottom-6 left-4 hidden sm:block" style={{ animationDelay: "1.5s" }}>
              <div className="flex items-center gap-3 rounded-2xl bg-night px-4 py-3 text-white shadow-[0_24px_50px_-20px_rgba(11,31,75,.7)]">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-signal/20 text-signal"><Icon name="file" className="h-4 w-4" /></span>
                <span><span className="block text-sm font-semibold">{T.cards.report}</span><span className="block text-[11px] text-blue-100/70">{T.cards.reportSub}</span></span>
              </div>
            </div>
            <p className="sr-only">{T.cards.srNote}</p>
          </div>
        </header>
      </div>

      <section aria-label={T.methodsLabel} className="border-y border-gray-100 bg-white">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:grid-cols-4">
          {T.stats.map(([v, k]) => (
            <div key={k} className="text-center">
              <dt className="sr-only">{k}</dt>
              <dd className="text-4xl font-extrabold text-night sm:text-5xl"><CountUp value={v} /></dd>
              <p className="mt-1 text-sm text-gray-600">{k}</p>
            </div>
          ))}
        </dl>
        <div className="marquee-wrap overflow-hidden pb-8">
          <ul className="marquee gap-3">
            {[...T.methods, ...T.methods].map((m, k) => (
              <li key={k} aria-hidden={k >= T.methods.length} className="flex items-center gap-2 whitespace-nowrap rounded-full border border-gray-200 bg-surface px-4 py-2 text-sm font-medium text-gray-700">
                <span className="h-1.5 w-1.5 rounded-full bg-electric" />{m}</li>
            ))}
          </ul>
        </div>
      </section>

      <main>
        <section id="usages" className="scroll-mt-20 bg-gradient-to-b from-surface to-white">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <Reveal><Heading pill={pills.uses} title={T.usesTitle} lede={T.usesLede} /></Reveal>
            <Reveal className="mt-14">
              <Metiers items={T.uses} locale={locale} cta={user ? T.nav.open : T.usesCta} ctaHref={start} toolsLabel={T.usesTools} answerLabel={T.usesAnswer} />
            </Reveal>
          </div>
        </section>

        <section id="parcours" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <Reveal><Heading pill={pills.steps} title={T.stepsTitle} lede={T.stepsLede} /></Reveal>
          <Reveal as="ol" className="relative mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
            <span aria-hidden="true" className="progress-line absolute left-[10%] right-[10%] top-8 hidden h-0.5 bg-gradient-to-r from-electric via-[#5b8cff] to-signal lg:block" />
            {T.steps.map((s, k) => (
              <li key={s.t} className="lift relative rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-[0_14px_40px_-30px_rgba(11,31,75,.5)]">
                <span className="step-dot relative mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-electric to-[#5b8cff] text-white shadow-[0_14px_30px_-12px_rgba(47,107,255,.8)]"
                      style={{ animationDelay: `${0.25 + k * 0.25}s` }}>
                  <Icon name={STEP_ICONS[k]} className="h-7 w-7" />
                  <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-night text-xs font-bold text-white ring-2 ring-white">{k + 1}</span>
                </span>
                <h3 className="mt-5 text-lg font-bold text-night">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{s.d}</p>
              </li>
            ))}
          </Reveal>
        </section>

        <section id="demo" className="relative scroll-mt-20 overflow-hidden bg-night">
          <div aria-hidden="true" className="blob blob-a -left-20 top-10 h-80 w-80 bg-electric/35" />
          <div aria-hidden="true" className="blob blob-b bottom-0 right-10 h-72 w-72 bg-signal/20" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-[0.85fr_1.15fr]">
            <Reveal>
              <span className="inline-block rounded-full bg-white/10 px-3.5 py-1 text-sm font-semibold text-blue-100">{pills.demo}</span>
              <h2 className="display mt-4 text-3xl leading-tight text-white sm:text-[2.6rem]">{T.demoTitle}</h2>
              <p className="mt-4 leading-relaxed text-blue-100/85">{T.demoLede}</p>
              <ul className="mt-7 space-y-3.5 text-sm text-blue-50">
                {T.demoPoints.map((t) => (
                  <li key={t} className="flex gap-3"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-signal/25 text-signal"><Icon name="check" className="h-3.5 w-3.5" /></span>{t}</li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={120}><LiveFit locale={locale} /></Reveal>
          </div>
        </section>

        <section id="methodes" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <Reveal><Heading pill={pills.methods} title={T.capabilitiesTitle} lede={T.capabilitiesLede} /></Reveal>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((c, k) => (
              <Reveal key={c.t} delay={(k % 4) * 80} className="lift group rounded-2xl border border-gray-100 bg-white p-6 shadow-[0_14px_40px_-30px_rgba(11,31,75,.5)]">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-electric/10 text-electric transition-colors duration-300 group-hover:bg-electric group-hover:text-white">
                  <Icon name={CAP_ICONS[k] ?? "chart"} className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-lg font-bold text-night">{c.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{c.d}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="offres" className="scroll-mt-20 bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <Reveal><Heading pill={pills.pricing} title={T.pricingTitle} lede={T.pricingLede} /></Reveal>
            {plans && plans.length === 0 && <p className="mt-10 text-center text-sm text-gray-500">{T.pricingError}</p>}
            {plans && plans.length > 0 && (
              <div className="mt-12">
                <PricingCards locale={locale} plans={plans} offers={offers} cta={(plan, _offer, hi) => (
                  <Link href={user ? (plan === "FREE" ? "/dashboard" : "/billing") : "/register"}
                        className={`btn w-full rounded-full py-2.5 ${hi ? "btn-primary" : plan === "FREE" ? "btn-ghost" : "btn-night"}`}>
                    {plan === "FREE" ? (user ? T.nav.open : T.ctaFree) : user ? T.ctaChoose : T.ctaCreate}
                  </Link>
                )} />
                <ul className="mt-10 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-gray-600">
                  {T.pricingPoints.map((t) => (
                    <li key={t} className="flex items-center gap-2"><span className="text-signal"><Icon name="check" className="h-4 w-4" /></span>{t}</li>
                  ))}
                </ul>
                <details className="group mt-10 rounded-2xl border border-gray-200 bg-white">
                  <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold text-night">
                    <span className="inline-block transition-transform group-open:rotate-90" aria-hidden="true">›</span> {T.compare}
                  </summary>
                  <div className="overflow-x-auto border-t border-gray-200">
                    <table className="w-full min-w-[640px] text-sm">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="px-5 py-4 text-left font-medium text-gray-500"><span className="sr-only">{T.limit}</span></th>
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
                                  {typeof v === "boolean" ? <Check on={v} yes={T.included} no={T.notIncluded} /> : v}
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

        <section id="faq" className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
          <Reveal><Heading pill={pills.faq} title={T.faqTitle} lede={T.faqLede} /></Reveal>
          <div className="mt-12 space-y-3">
            {T.faq.map((f, k) => (
              <details key={f.q} open={k === 0} className="group rounded-2xl border border-gray-200 bg-white px-6 py-1 transition-shadow open:shadow-[0_18px_40px_-28px_rgba(11,31,75,.45)]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-night">
                  {f.q}
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-electric/10 text-electric transition-transform duration-300 group-open:rotate-45">
                    <Icon name="plus" className="h-4 w-4" />
                  </span>
                </summary>
                <p className="pb-5 leading-relaxed text-gray-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="px-4 pb-24 sm:px-6">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-night">
            <div aria-hidden="true" className="absolute inset-0 opacity-40"><Photo src="/images/equipe.jpg" alt="" className="h-full w-full" /></div>
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-night via-night/90 to-electric/50" />
            <div aria-hidden="true" className="blob blob-b -right-10 -top-10 h-64 w-64 bg-electric/40" />
            <Reveal className="relative px-6 py-16 sm:px-14 sm:py-20">
              <h2 className="display max-w-xl text-3xl leading-tight text-white sm:text-[2.6rem]">{T.finalTitle}</h2>
              <p className="mt-4 max-w-lg text-lg text-blue-100/85">{T.finalLede}</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
                <Link href={start} className="btn rounded-full bg-white px-6 py-3.5 text-base text-night hover:bg-blue-50">{user ? T.nav.open : T.finalCta}</Link>
                <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-blue-100">
                  {T.finalPoints.map((t) => <li key={t} className="flex items-center gap-2"><Icon name="check" className="h-4 w-4 text-signal" />{t}</li>)}
                </ul>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <SiteFooter locale={locale} otherHref={T.nav.switchHref} />
    </div>
  );
}
