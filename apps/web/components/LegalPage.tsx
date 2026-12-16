import Link from "next/link";
import SetLang from "@/components/SetLang";
import { SiteFooter, SiteNav } from "@/components/SiteChrome";
import { EDITOR, LEGAL, legalHref } from "@/lib/legal";
import type { Locale } from "@/lib/i18n";

/** Page légale (mentions, confidentialité, conditions) dans le style du site public. */
export default function LegalPage({ doc, locale }: { doc: keyof typeof LEGAL; locale: Locale }) {
  const d = LEGAL[doc];
  const other: Locale = locale === "fr" ? "en" : "fr";
  const updated = new Date(EDITOR.updated).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SetLang locale={locale} />
      <div className="hero-bg"><SiteNav locale={locale} otherHref={legalHref(doc, other)} /></div>
      <main className="flex-1">
        <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
          <h1 className="display text-4xl font-extrabold leading-tight text-night sm:text-5xl">{d.title[locale]}</h1>
          <p className="mt-3 text-sm text-gray-500">{locale === "fr" ? "Mise à jour le" : "Updated on"} {updated}</p>
          <nav className="mt-6 flex flex-wrap gap-2 text-sm" aria-label={locale === "fr" ? "Documents légaux" : "Legal documents"}>
            {(Object.keys(LEGAL) as (keyof typeof LEGAL)[]).map((k) => (
              <Link key={k} href={legalHref(k, locale)} aria-current={k === doc ? "page" : undefined}
                    className={`rounded-full border px-3.5 py-1.5 font-medium ${k === doc ? "border-electric bg-electric text-white" : "border-gray-200 text-gray-700 hover:border-electric/60 hover:text-electric"}`}>
                {LEGAL[k].title[locale]}
              </Link>
            ))}
          </nav>
          <div className="mt-10 space-y-8">
            {d.body[locale].map((s) => (
              <section key={s.h}>
                <h2 className="text-xl font-bold text-night">{s.h}</h2>
                {s.p?.map((x) => <p key={x} className="mt-2.5 leading-relaxed text-ink">{x}</p>)}
                {s.list && <ul className="mt-2.5 list-disc space-y-1.5 pl-6 leading-relaxed text-ink">{s.list.map((x) => <li key={x}>{x}</li>)}</ul>}
              </section>
            ))}
          </div>
        </article>
      </main>
      <SiteFooter locale={locale} otherHref={legalHref(doc, other)} />
    </div>
  );
}
