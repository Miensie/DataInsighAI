"use client";
import { useState } from "react";
import { CONTACT } from "@/lib/contact";
import type { Locale } from "@/lib/i18n";

const T = {
  fr: { subjects: ["Question sur une analyse", "Demande de démonstration", "Offres et facturation", "Partenariat", "Autre"],
    name: "Nom complet", email: "E-mail", company: "Entreprise ou établissement (facultatif)", subject: "Sujet", message: "Message",
    send: "Préparer l'e-mail", sent: "Votre messagerie s'est ouverte ? Envoyez le message. Sinon, écrivez directement à" },
  en: { subjects: ["Question about an analysis", "Demo request", "Plans and billing", "Partnership", "Other"],
    name: "Full name", email: "E-mail", company: "Company or institution (optional)", subject: "Subject", message: "Message",
    send: "Prepare the e-mail", sent: "Did your e-mail app open? Send the message. Otherwise, write directly to" },
};

/** Prépare un e-mail dans la messagerie du visiteur (lien mailto) : aucun message ne transite par nos serveurs. */
export default function ContactForm({ locale = "fr" }: { locale?: Locale }) {
  const t = T[locale];
  const [sent, setSent] = useState(false);
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const subject = `[DataEasy] ${f.get("subject")}`;
    const body = `${f.get("message")}\n\n${f.get("name")}${f.get("company") ? `, ${f.get("company")}` : ""}\n${f.get("email")}`;
    window.location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  }
  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
      <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{t.name}</span>
        <input name="name" required maxLength={120} className="input" autoComplete="name" /></label>
      <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{t.email}</span>
        <input name="email" type="email" required className="input" autoComplete="email" /></label>
      <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{t.company}</span>
        <input name="company" maxLength={120} className="input" autoComplete="organization" /></label>
      <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{t.subject}</span>
        <select name="subject" className="input">{t.subjects.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label className="block text-sm sm:col-span-2"><span className="mb-1.5 block font-medium text-gray-700">{t.message}</span>
        <textarea name="message" required minLength={10} maxLength={3000} rows={6} className="input resize-y" /></label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button className="btn btn-primary px-5 py-2.5">{t.send}</button>
        {sent && <p role="status" className="anim-fade text-sm text-gray-600">{t.sent} <a className="text-electric underline" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>.</p>}
      </div>
    </form>
  );
}
