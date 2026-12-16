"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { post } from "@/lib/api";
import { useLocale } from "@/lib/i18n";

const T = {
  fr: { error: "Erreur", mismatch: "Les deux mots de passe ne sont pas identiques.", title: "Nouveau mot de passe",
    done: "Mot de passe mis à jour. Vous pouvez vous connecter.", login: "Se connecter", incomplete: "Lien incomplet.",
    newLink: "Demander un nouveau lien", pwd: "Nouveau mot de passe (10 caractères minimum)", confirm: "Confirmer le mot de passe", save: "Enregistrer" },
  en: { error: "Error", mismatch: "The two passwords do not match.", title: "New password",
    done: "Password updated. You can now log in.", login: "Log in", incomplete: "Incomplete link.",
    newLink: "Request a new link", pwd: "New password (at least 10 characters)", confirm: "Confirm the password", save: "Save" },
};

function ResetForm() {
  const t = T[useLocale()[0]];
  const token = useSearchParams().get("token") ?? "";
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const pwd = String(f.get("password") ?? "");
    if (pwd !== String(f.get("confirm") ?? "")) { setError(t.mismatch); return; }
    setBusy(true);
    try {
      await post("/auth/reset-password", { token, new_password: pwd });
      setDone(true);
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
        {done ? (
          <>
            <p role="status" className="text-sm text-gray-700">{t.done}</p>
            <Link className="btn btn-primary w-full" href="/login">{t.login}</Link>
          </>
        ) : !token ? (
          <p role="alert" className="text-sm text-red-600">
            {t.incomplete} <Link className="text-electric" href="/forgot-password">{t.newLink}</Link>
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <input name="password" type="password" required minLength={10} className="input" autoComplete="new-password"
                   placeholder={t.pwd} />
            <input name="confirm" type="password" required minLength={10} className="input" autoComplete="new-password"
                   placeholder={t.confirm} />
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error} {/lien|link|expir/i.test(error) && <Link className="text-electric underline" href="/forgot-password">{t.newLink}</Link>}
              </p>
            )}
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? "…" : t.save}</button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={null}><ResetForm /></Suspense>;
}
