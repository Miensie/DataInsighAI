"use client";
import Link from "next/link";
import { useState } from "react";
import { post } from "@/lib/api";
import { useLocale } from "@/lib/i18n";

const T = {
  fr: { error: "Erreur", title: "Mot de passe oublié",
    sent: "Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d'être envoyé. Le lien est valable 1 heure.",
    prompt: "Saisissez l'adresse e-mail de votre compte.", email: "E-mail", send: "Envoyer le lien", back: "Retour à la connexion" },
  en: { error: "Error", title: "Forgot password",
    sent: "If an account exists for this address, a reset e-mail has just been sent. The link is valid for 1 hour.",
    prompt: "Enter the e-mail address of your account.", email: "E-mail", send: "Send the link", back: "Back to log in" },
};

export default function ForgotPasswordPage() {
  const t = T[useLocale()[0]];
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    try {
      await post("/auth/forgot-password", { email });
      setSent(true); // même message que le compte existe ou non (pas d'énumération de comptes)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface p-6">
      <div className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold text-night">{t.title}</h1>
        {sent ? (
          <p role="status" className="text-sm text-gray-700">
            {t.sent}
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <p className="text-sm text-gray-600">{t.prompt}</p>
            <input name="email" type="email" required className="input" placeholder={t.email} autoComplete="email" />
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? "…" : t.send}</button>
          </form>
        )}
        <p className="text-center text-sm text-gray-600">
          <Link className="text-electric" href="/login">{t.back}</Link>
        </p>
      </div>
    </main>
  );
}
