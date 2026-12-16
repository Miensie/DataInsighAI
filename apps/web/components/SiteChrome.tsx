"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Logo, { Mark } from "@/components/Logo";
import type { Locale } from "@/lib/i18n";
import { LEGAL, legalHref } from "@/lib/legal";

/** En-tête et pied de page communs aux pages publiques (accueil, guides, contact). */
const T = {
  fr: { home: "/", guides: "/guides", contact: "/contact", guidesL: "Guides", contactL: "Contact", login: "Se connecter",
    signup: "Créer un compte", signupShort: "S'inscrire", open: "Ouvrir mon espace", menu: "Menu", close: "Fermer le menu",
    tagline: "L'analyse de données pour tous : statistiques, prévisions, outils qualité et rapports, sans être statisticien.",
    product: "Produit", resources: "Ressources", company: "DataEasy", pricing: "Offres", uses: "Usages", methods: "Méthodes",
    allGuides: "Tous les guides", testGuide: "Quel test choisir ?", cpkGuide: "Capabilité Cp, Cpk", account: "Créer un compte",
    rights: "Tous droits réservés.", other: "English", otherShort: "EN" },
  en: { home: "/en", guides: "/en/guides", contact: "/en/contact", guidesL: "Guides", contactL: "Contact", login: "Log in",
    signup: "Create an account", signupShort: "Sign up", open: "Open my workspace", menu: "Menu", close: "Close menu",
    tagline: "Data analysis for everyone: statistics, forecasting, quality tools and reports, no statistician needed.",
    product: "Product", resources: "Resources", company: "DataEasy", pricing: "Pricing", uses: "Use cases", methods: "Methods",
    allGuides: "All guides", testGuide: "Which test to use?", cpkGuide: "Cp, Cpk capability", account: "Create an account",
    rights: "All rights reserved.", other: "Français", otherShort: "FR" },
};

export type NavLink = { href: string; label: string };

export function SiteNav({ locale, links, otherHref, signedIn = false }:
  { locale: Locale; links?: NavLink[]; otherHref: string; signedIn?: boolean }) {
  const t = T[locale];
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const items: NavLink[] = links ?? [{ href: t.guides, label: t.guidesL }, { href: t.contact, label: t.contactL }];
  return (
    <nav aria-label="Navigation"
         className={`sticky top-0 z-40 transition-[background-color,box-shadow] duration-300 ${scrolled || open ? "bg-white/90 shadow-[0_10px_30px_-18px_rgba(11,31,75,.35)] backdrop-blur" : "bg-transparent"}`}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href={t.home} aria-label="DataEasy"><Logo tone="dark" /></Link>
        <div className="hidden items-center gap-1 text-[0.94rem] font-medium md:flex">
          {items.map((l) => (
            <a key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-gray-700 transition-colors hover:bg-electric/5 hover:text-electric">{l.label}</a>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link href={otherHref} hrefLang={locale === "fr" ? "en" : "fr"} title={t.other}
                className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-bold text-gray-700 hover:border-electric hover:text-electric">{t.otherShort}</Link>
          {signedIn ? <Link href="/dashboard" className="btn btn-primary rounded-full px-5">{t.open}</Link> : <>
            <Link href="/login" className="hidden px-2 py-2 font-semibold text-night hover:text-electric sm:inline">{t.login}</Link>
            <Link href="/register" className="btn btn-primary rounded-full px-4 shadow-[0_10px_24px_-10px_rgba(47,107,255,.8)] sm:px-5">
              <span className="sm:hidden">{t.signupShort}</span><span className="hidden sm:inline">{t.signup}</span></Link>
          </>}
          <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 md:hidden" aria-expanded={open}
                  aria-label={open ? t.close : t.menu} onClick={() => setOpen((o) => !o)}>
            <svg viewBox="0 0 20 20" className="h-5 w-5 text-night" aria-hidden="true">
              {open ? <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    : <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-gray-100 bg-white px-4 pb-4 md:hidden">
          {items.map((l) => <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block border-b border-gray-100 py-3 font-medium text-night">{l.label}</a>)}
          {!signedIn && <Link href="/login" className="block py-3 font-medium text-night">{t.login}</Link>}
        </div>
      )}
    </nav>
  );
}

export function SiteFooter({ locale, otherHref }: { locale: Locale; otherHref: string }) {
  const t = T[locale];
  const cols: { h: string; links: NavLink[] }[] = [
    { h: t.product, links: [{ href: `${t.home}#usages`, label: t.uses }, { href: `${t.home}#methodes`, label: t.methods },
      { href: `${t.home}#offres`, label: t.pricing }, { href: "/register", label: t.account }] },
    { h: t.resources, links: [{ href: t.guides, label: t.allGuides },
      { href: `${t.guides}/${locale === "fr" ? "quel-test-statistique-choisir" : "which-statistical-test-to-use"}`, label: t.testGuide },
      { href: `${t.guides}/${locale === "fr" ? "capabilite-cp-cpk" : "process-capability-cp-cpk"}`, label: t.cpkGuide }] },
    { h: t.company, links: [{ href: t.contact, label: t.contactL }, { href: otherHref, label: t.other }] },
    { h: locale === "fr" ? "Légal" : "Legal", links: (Object.keys(LEGAL) as (keyof typeof LEGAL)[]).map((k) => ({ href: legalHref(k, locale), label: LEGAL[k].title[locale] })) },
  ];
  return (
    <footer className="relative overflow-hidden bg-night text-blue-100/80">
      <div aria-hidden="true" className="blob blob-a -right-24 -top-24 h-72 w-72 bg-electric/30" />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr_1fr_1.2fr]">
        <div>
          <Link href={t.home} aria-label="DataEasy"><Logo /></Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed">{t.tagline}</p>
        </div>
        {cols.map((c) => (
          <div key={c.h}>
            <h2 className="text-sm font-bold text-white">{c.h}</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map((l) => <li key={l.href + l.label}><Link href={l.href} className="transition-colors hover:text-white">{l.label}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs sm:px-6">
          <span className="inline-flex items-center gap-2"><Mark className="h-4 w-4" /> © {new Date().getFullYear()} DataEasy. {t.rights}</span>
          <span>dataeasy.inovgen.app</span>
        </div>
      </div>
    </footer>
  );
}
