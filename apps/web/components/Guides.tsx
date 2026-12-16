import Link from "next/link";
import { SiteFooter, SiteNav } from "@/components/SiteChrome";
import SetLang from "@/components/SetLang";
import { GUIDES, type Guide } from "@/lib/guides";
import type { Locale } from "@/lib/i18n";

const SITE = "https://dataeasy.inovgen.app";
const T = {
  fr: { home: "/", guides: "/guides", contact: "/contact", indexTitle: "Guides pratiques d'analyse de données",
    indexLede: "Des explications claires sur les méthodes statistiques et les outils qualité, avec la façon de les appliquer à vos propres fichiers.",
    read: "Lire le guide", others: "Autres guides", cta: "Essayez sur vos données", ctaLede: "Créez votre espace gratuit, importez un fichier Excel ou CSV et obtenez le résultat en quelques minutes.",
    signup: "Créer un compte gratuit", login: "Se connecter", all: "Tous les guides", other: "English", otherHref: "/en/guides",
    footer: "Analyse de données, statistiques et Machine Learning." },
  en: { home: "/en", guides: "/en/guides", contact: "/en/contact", indexTitle: "Practical data analysis guides",
    indexLede: "Clear explanations of statistical methods and quality tools, and how to apply them to your own files.",
    read: "Read the guide", others: "More guides", cta: "Try it on your data", ctaLede: "Create your free workspace, upload an Excel or CSV file and get the result in minutes.",
    signup: "Create a free account", login: "Log in", all: "All guides", other: "Français", otherHref: "/guides",
    footer: "Data analysis, statistics and Machine Learning." },
};

function Shell({ locale, otherHref, children }: { locale: Locale; otherHref: string; children: React.ReactNode }) {
  const t = T[locale];
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SetLang locale={locale} />
      <div className="hero-bg"><SiteNav locale={locale} otherHref={otherHref} /></div>
      <main className="flex-1">{children}</main>
      <SiteFooter locale={locale} otherHref={otherHref} />
    </div>
  );
}

export function GuideIndex({ locale }: { locale: Locale }) {
  const t = T[locale];
  return (
    <Shell locale={locale} otherHref={t.otherHref}>
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <h1 className="display text-4xl font-extrabold text-night sm:text-5xl">{t.indexTitle}</h1>
        <p className="mt-4 max-w-2xl text-lg text-gray-600">{t.indexLede}</p>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2">
          {GUIDES.map((g) => (
            <li key={g.id}>
              <Link href={`${t.guides}/${g.slug[locale]}`} className="lift block h-full rounded-2xl border border-gray-100 bg-white p-6 shadow-[0_14px_40px_-30px_rgba(11,31,75,.5)]">
                <h2 className="font-semibold text-night">{g.title[locale]}</h2>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{g.description[locale]}</p>
                <span className="mt-4 inline-block text-sm font-medium text-electric">{t.read}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}

export function GuideArticle({ locale, guide }: { locale: Locale; guide: Guide }) {
  const t = T[locale];
  const other: Locale = locale === "fr" ? "en" : "fr";
  const otherHref = `${T[other].guides}/${guide.slug[other]}`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Article", headline: guide.title[locale], description: guide.description[locale],
    inLanguage: locale, url: `${SITE}${t.guides}/${guide.slug[locale]}`,
    publisher: { "@type": "Organization", name: "DataEasy", url: SITE },
  };
  return (
    <Shell locale={locale} otherHref={otherHref}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <p className="text-sm"><Link href={t.guides} className="text-electric hover:underline">{t.all}</Link></p>
        <h1 className="display mt-3 text-4xl leading-tight text-night sm:text-5xl">{guide.title[locale]}</h1>
        <p className="mt-4 text-lg leading-relaxed text-gray-600">{guide.description[locale]}</p>
        <div className="mt-10 space-y-9">
          {guide.body[locale].map((s) => (
            <section key={s.h}>
              <h2 className="text-2xl font-semibold text-night">{s.h}</h2>
              {s.p.map((x) => <p key={x} className="mt-3 leading-relaxed text-ink">{x}</p>)}
              {s.list && <ul className="mt-3 list-disc space-y-2 pl-6 leading-relaxed text-ink">{s.list.map((x) => <li key={x}>{x}</li>)}</ul>}
            </section>
          ))}
        </div>
        <aside className="relative mt-14 overflow-hidden rounded-3xl bg-night p-8 text-white"><div aria-hidden="true" className="blob blob-a -right-16 -top-16 h-56 w-56 bg-electric/40" /><div className="relative">
          <h2 className="display text-2xl">{t.cta}</h2>
          <p className="mt-2 max-w-xl text-blue-100/85">{t.ctaLede}</p>
          <Link href="/register" className="btn mt-6 rounded-full bg-white px-5 py-2.5 text-night hover:bg-blue-50">{guide.tool[locale]}</Link>
        </div></aside>
        <nav className="mt-14" aria-label={t.others}>
          <h2 className="text-lg font-semibold text-night">{t.others}</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {GUIDES.filter((g) => g.id !== guide.id).map((g) => (
              <li key={g.id}><Link href={`${t.guides}/${g.slug[locale]}`} className="text-electric hover:underline">{g.title[locale]}</Link></li>
            ))}
          </ul>
        </nav>
      </article>
    </Shell>
  );
}
