"use client";
import Link from "next/link";
import { useState } from "react";
import { post } from "@/lib/api";

export default function ForgotPasswordPage() {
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
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface p-6">
      <div className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold text-night">Mot de passe oublié</h1>
        {sent ? (
          <p role="status" className="text-sm text-gray-700">
            Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d&apos;être envoyé.
            Le lien est valable 1 heure.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <p className="text-sm text-gray-600">Saisissez l&apos;adresse e-mail de votre compte.</p>
            <input name="email" type="email" required className="input" placeholder="E-mail" autoComplete="email" />
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? "…" : "Envoyer le lien"}</button>
          </form>
        )}
        <p className="text-center text-sm text-gray-600">
          <Link className="text-electric" href="/login">Retour à la connexion</Link>
        </p>
      </div>
    </main>
  );
}
