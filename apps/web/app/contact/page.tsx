import type { Metadata } from "next";
import Link from "next/link";
import ContactForm from "@/components/ContactForm";
import Logo, { Mark } from "@/components/Logo";
import { CONTACT } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contactez l'équipe DataEasy par e-mail ou WhatsApp : questions, démonstration, facturation ou partenariat.",
};

export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="graph-paper-night">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6" aria-label="Navigation">
          <Link href="/" aria-label="DataEasy, accueil"><Logo /></Link>
          <div className="flex items-center gap-1 text-sm">
            <Link href="/login" className="whitespace-nowrap px-2 py-2 font-medium text-white hover:text-blue-100 sm:px-3">Se connecter</Link>
            <Link href="/register" className="btn btn-primary ml-1 whitespace-nowrap px-3 sm:px-4"><span className="sm:hidden">S&apos;inscrire</span><span className="hidden sm:inline">Créer un compte</span></Link>
          </div>
        </nav>
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6">
          <h1 className="anim-fade text-4xl text-white sm:text-5xl">Parlons de vos données</h1>
          <p className="anim-fade mt-4 max-w-xl text-lg text-blue-100/85" style={{ animationDelay: ".12s" }}>
            Une question sur une analyse, une démonstration pour votre équipe, une facture ou un partenariat : écrivez-nous.
          </p>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <section aria-labelledby="direct" className="space-y-6">
          <h2 id="direct" className="display text-2xl text-night">Nous joindre directement</h2>
          <a href={`mailto:${CONTACT.email}`} className="group flex items-start gap-4 rounded-2xl border border-gray-200 p-5 transition-colors hover:border-electric">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-electric/10 text-electric" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6.5l8.5 6 8.5-6" /></svg>
            </span>
            <span><span className="block text-sm text-gray-500">E-mail</span>
              <span className="block font-semibold text-night group-hover:text-electric">{CONTACT.email}</span>
              <span className="mt-1 block text-sm text-gray-600">Réponse sous 48 h ouvrées.</span></span>
          </a>
          <a href={`https://wa.me/${CONTACT.whatsappDigits}`} target="_blank" rel="noreferrer"
             className="group flex items-start gap-4 rounded-2xl border border-gray-200 p-5 transition-colors hover:border-signal">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-signal/10 text-signal" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20z" /><path d="M9 9.5c.3 1.6 1.9 3.3 3.6 4 .6.2 1.1-.4 1.5-.8l1.4.7c-.2 1-1 1.7-2 1.6-3-.3-5.6-2.9-5.9-5.9-.1-1 .6-1.8 1.6-2l.7 1.4c-.4.4-1 .9-.9 1z" /></svg>
            </span>
            <span><span className="block text-sm text-gray-500">WhatsApp</span>
              <span className="tabular block font-semibold text-night group-hover:text-signal">{CONTACT.whatsappDisplay}</span>
              <span className="mt-1 block text-sm text-gray-600">Pour une question rapide.</span></span>
          </a>
          <p className="text-sm text-gray-600">Déjà client ? Indiquez l&apos;adresse e-mail de votre compte : nous retrouverons votre espace plus vite.</p>
        </section>

        <section aria-labelledby="form-title" className="card p-6 sm:p-8">
          <h2 id="form-title" className="display text-2xl text-night">Écrire un message</h2>
          <p className="mt-1 text-sm text-gray-600">Le bouton ouvre votre messagerie avec le message déjà rempli : il ne reste qu&apos;à l&apos;envoyer.</p>
          <ContactForm />
        </section>
      </main>

      <footer className="graph-paper-night">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-blue-100/80 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2 hover:text-white"><Mark className="h-5 w-5" /> DataEasy</Link>
          <span>Analyse de données, statistiques et Machine Learning.</span>
        </div>
      </footer>
    </div>
  );
}
