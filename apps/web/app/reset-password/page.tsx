"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { post } from "@/lib/api";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const pwd = String(f.get("password") ?? "");
    if (pwd !== String(f.get("confirm") ?? "")) { setError("Les deux mots de passe ne sont pas identiques."); return; }
    setBusy(true);
    try {
      await post("/auth/reset-password", { token, new_password: pwd });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface p-6">
      <div className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold text-night">Nouveau mot de passe</h1>
        {done ? (
          <>
            <p role="status" className="text-sm text-gray-700">Mot de passe mis à jour. Vous pouvez vous connecter.</p>
            <Link className="btn btn-primary w-full" href="/login">Se connecter</Link>
          </>
        ) : !token ? (
          <p role="alert" className="text-sm text-red-600">
            Lien incomplet. <Link className="text-electric" href="/forgot-password">Demander un nouveau lien</Link>
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <input name="password" type="password" required minLength={10} className="input" autoComplete="new-password"
                   placeholder="Nouveau mot de passe (10 caractères minimum)" />
            <input name="confirm" type="password" required minLength={10} className="input" autoComplete="new-password"
                   placeholder="Confirmer le mot de passe" />
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error} {/lien|expir/i.test(error) && <Link className="text-electric underline" href="/forgot-password">Demander un nouveau lien</Link>}
              </p>
            )}
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? "…" : "Enregistrer"}</button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={null}><ResetForm /></Suspense>;
}
