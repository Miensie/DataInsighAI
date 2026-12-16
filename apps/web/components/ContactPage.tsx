import Link from "next/link";
import ContactForm from "@/components/ContactForm";
import Logo, { Mark } from "@/components/Logo";
import SetLang from "@/components/SetLang";
import { CONTACT } from "@/lib/contact";
import type { Locale } from "@/lib/i18n";

const T = {
  fr: { home: "/", other: "EN", otherHref: "/en/contact", login: "Se connecter", signupShort: "S'inscrire", signup: "Créer un compte",
    title: "Parlons de vos données",
    lede: "Une question sur une analyse, une démonstration pour votre équipe, une facture ou un partenariat : écrivez-nous.",
    direct: "Nous joindre directement", emailNote: "Réponse sous 48 h ouvrées.", waNote: "Pour une question rapide.",
    client: "Déjà client ? Indiquez l'adresse e-mail de votre compte : nous retrouverons votre espace plus vite.",
    write: "Écrire un message", writeNote: "Le bouton ouvre votre messagerie avec le message déjà rempli : il ne reste qu'à l'envoyer.",
    footer: "Analyse de données, statistiques et Machine Learning." },
  en: { home: "/en", other: "FR", otherHref: "/contact", login: "Log in", signupShort: "Sign up", signup: "Create an account",
    title: "Let's talk about your data",
    lede: "A question about an analysis, a demo for your team, an invoice or a partnership: write to us.",
    direct: "Reach us directly", emailNote: "Reply within 2 business days.", waNote: "For a quick question.",
    client: "Already a customer? Give the e-mail address of your account so we can find your workspace faster.",
    write: "Send a message", writeNote: "The button opens your e-mail app with the message filled in: you just have to send it.",
    footer: "Data analysis, statistics and Machine Learning." },
};

export default function ContactPage({ locale = "fr" }: { locale?: Locale }) {
  const t = T[locale];
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="graph-paper-night">
        <SetLang locale={locale} />
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6" aria-label="Navigation">
          <Link href={t.home} aria-label="DataEasy"><Logo /></Link>
          <div className="flex items-center gap-1 text-sm">
            <Link href={t.otherHref} hrefLang={locale === "fr" ? "en" : "fr"}
                  className="rounded-md border border-white/20 px-2 py-1 text-xs font-semibold text-blue-100 hover:text-white">{t.other}</Link>
            <Link href="/login" className="whitespace-nowrap px-2 py-2 font-medium text-white hover:text-blue-100 sm:px-3">{t.login}</Link>
            <Link href="/register" className="btn btn-primary ml-1 whitespace-nowrap px-3 sm:px-4"><span className="sm:hidden">{t.signupShort}</span><span className="hidden sm:inline">{t.signup}</span></Link>
          </div>
        </nav>
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6">
          <h1 className="anim-fade text-4xl text-white sm:text-5xl">{t.title}</h1>
          <p className="anim-fade mt-4 max-w-xl text-lg text-blue-100/85" style={{ animationDelay: ".12s" }}>
            {t.lede}
          </p>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <section aria-labelledby="direct" className="space-y-6">
          <h2 id="direct" className="display text-2xl text-night">{t.direct}</h2>
          <a href={`mailto:${CONTACT.email}`} className="group flex items-start gap-4 rounded-2xl border border-gray-200 p-5 transition-colors hover:border-electric">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-electric/10 text-electric" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6.5l8.5 6 8.5-6" /></svg>
            </span>
            <span><span className="block text-sm text-gray-500">E-mail</span>
              <span className="block font-semibold text-night group-hover:text-electric">{CONTACT.email}</span>
              <span className="mt-1 block text-sm text-gray-600">{t.emailNote}</span></span>
          </a>
          <a href={`https://wa.me/${CONTACT.whatsappDigits}`} target="_blank" rel="noreferrer"
             className="group flex items-start gap-4 rounded-2xl border border-gray-200 p-5 transition-colors hover:border-signal">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-signal/10 text-signal" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20z" /><path d="M9 9.5c.3 1.6 1.9 3.3 3.6 4 .6.2 1.1-.4 1.5-.8l1.4.7c-.2 1-1 1.7-2 1.6-3-.3-5.6-2.9-5.9-5.9-.1-1 .6-1.8 1.6-2l.7 1.4c-.4.4-1 .9-.9 1z" /></svg>
            </span>
            <span><span className="block text-sm text-gray-500">WhatsApp</span>
              <span className="tabular block font-semibold text-night group-hover:text-signal">{CONTACT.whatsappDisplay}</span>
              <span className="mt-1 block text-sm text-gray-600">{t.waNote}</span></span>
          </a>
          <p className="text-sm text-gray-600">{t.client}</p>
        </section>

        <section aria-labelledby="form-title" className="card p-6 sm:p-8">
          <h2 id="form-title" className="display text-2xl text-night">{t.write}</h2>
          <p className="mt-1 text-sm text-gray-600">{t.writeNote}</p>
          <ContactForm locale={locale} />
        </section>
      </main>

      <footer className="graph-paper-night">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-blue-100/80 sm:px-6">
          <Link href={t.home} className="inline-flex items-center gap-2 hover:text-white"><Mark className="h-5 w-5" /> DataEasy</Link>
          <span>{t.footer}</span>
        </div>
      </footer>
    </div>
  );
}
