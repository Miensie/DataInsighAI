"use client";
import { useState } from "react";
import { CONTACT } from "@/lib/contact";

const SUBJECTS = ["Question sur une analyse", "Demande de démonstration", "Offres et facturation", "Partenariat", "Autre"];

/** Prépare un e-mail dans la messagerie du visiteur (lien mailto) : aucun message ne transite par nos serveurs. */
export default function ContactForm() {
  const [sent, setSent] = useState(false);
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const subject = `[DataEasy] ${f.get("subject")}`;
    const body = `${f.get("message")}\n\n— ${f.get("name")}${f.get("company") ? `, ${f.get("company")}` : ""}\n${f.get("email")}`;
    window.location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  }
  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
      <label className="block text-sm"><span className="mb-1 block text-gray-600">Nom complet</span>
        <input name="name" required maxLength={120} className="input" autoComplete="name" /></label>
      <label className="block text-sm"><span className="mb-1 block text-gray-600">E-mail</span>
        <input name="email" type="email" required className="input" autoComplete="email" /></label>
      <label className="block text-sm"><span className="mb-1 block text-gray-600">Entreprise ou établissement (facultatif)</span>
        <input name="company" maxLength={120} className="input" autoComplete="organization" /></label>
      <label className="block text-sm"><span className="mb-1 block text-gray-600">Sujet</span>
        <select name="subject" className="input">{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label className="block text-sm sm:col-span-2"><span className="mb-1 block text-gray-600">Message</span>
        <textarea name="message" required minLength={10} maxLength={3000} rows={6} className="input resize-y" /></label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button className="btn btn-primary px-5 py-2.5">Préparer l&apos;e-mail</button>
        {sent && <p role="status" className="anim-fade text-sm text-gray-600">Votre messagerie s&apos;est ouverte ? Envoyez le message. Sinon, écrivez directement à <a className="text-electric underline" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>.</p>}
      </div>
    </form>
  );
}
