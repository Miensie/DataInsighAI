import Link from "next/link";
import Logo, { Mark } from "@/components/Logo";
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
      <header className="graph-paper-night">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6" aria-label="Navigation">
          <Link href={t.home} aria-label="DataEasy"><Logo /></Link>
          <div className="flex items-center gap-1 text-sm">
            <Link href={t.guides} className="hidden px-3 py-2 text-blue-100 hover:text-white sm:inline">{t.all}</Link>
            <Link href={otherHref} hrefLang={locale === "fr" ? "en" : "fr"}
                  className="rounded-md border border-white/20 px-2 py-1 text-xs font-semibold text-blue-100 hover:text-white">{locale === "fr" ? "EN" : "FR"}</Link>
            <Link href="/login" className="whitespace-nowrap px-2 py-2 font-medium text-white hover:text-blue-100 sm:px-3">{t.login}</Link>
            <Link href="/register" className="btn btn-primary ml-1 whitespace-nowrap px-3 sm:px-4">{t.signup}</Link>
          </div>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="graph-paper-night">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-blue-100/80 sm:px-6">
          <Link href={t.home} className="inline-flex items-center gap-2 hover:text-white"><Mark className="h-5 w-5" /> DataEasy</Link>
          <span>{t.footer}</span>
          <Link href={t.contact} className="hover:text-white">Contact</Link>
        </div>
      </footer>
    </div>
  );
}

export function GuideIndex({ locale }: { locale: Locale }) {
  const t = T[locale];
  return (
    <Shell locale={locale} otherHref={t.otherHref}>
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <h1 className="display text-4xl text-night sm:text-5xl">{t.indexTitle}</h1>
        <p className="mt-4 max-w-2xl text-lg text-gray-600">{t.indexLede}</p>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2">
          {GUIDES.map((g) => (
            <li key={g.id}>
              <Link href={`${t.guides}/${g.slug[locale]}`} className="block h-full rounded-2xl border border-gray-200 p-6 transition-colors hover:border-electric">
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
        <aside className="mt-14 rounded-2xl bg-night p-8 text-white">
          <h2 className="display text-2xl">{t.cta}</h2>
          <p className="mt-2 max-w-xl text-blue-100/85">{t.ctaLede}</p>
          <Link href="/register" className="btn btn-primary mt-6 px-5 py-2.5">{guide.tool[locale]}</Link>
        </aside>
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
