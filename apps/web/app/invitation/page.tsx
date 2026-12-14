"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { api, post } from "@/lib/api";

function AcceptForm() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const [info, setInfo] = useState<{ email: string; organization_name: string } | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) { setInvalid("Lien incomplet."); return; }
    api<{ email: string; organization_name: string }>(`/team/invitations/lookup?token=${encodeURIComponent(token)}`)
      .then(setInfo).catch((e) => setInvalid(e instanceof Error ? e.message : "Invitation invalide."));
  }, [token]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const pwd = String(f.get("password") ?? "");
    if (pwd !== String(f.get("confirm") ?? "")) { setError("Les deux mots de passe ne sont pas identiques."); return; }
    setBusy(true);
    try {
      await post("/team/invitations/accept", { token, password: pwd, full_name: String(f.get("full_name") ?? "") });
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface p-6">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center"><Logo tone="dark" /></div>
        <div className="card space-y-4">
          <h1 className="text-xl font-semibold text-night">Rejoindre l&apos;espace</h1>
          {invalid ? (
            <p role="alert" className="text-sm text-alerte">{invalid} Demandez un nouveau lien à la personne qui vous a invité.</p>
          ) : !info ? (
            <span className="compute-bars" aria-label="Chargement"><span /><span /><span /></span>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <p className="text-sm text-gray-700">Vous êtes invité à rejoindre <strong>{info.organization_name}</strong> avec l&apos;adresse <strong>{info.email}</strong>. Choisissez votre mot de passe pour créer votre compte.</p>
              <label className="block text-sm"><span className="mb-1 block text-gray-600">Nom complet</span>
                <input name="full_name" maxLength={200} className="input" autoComplete="name" /></label>
              <label className="block text-sm"><span className="mb-1 block text-gray-600">Mot de passe (10 caractères minimum)</span>
                <input name="password" type="password" required minLength={10} className="input" autoComplete="new-password" /></label>
              <label className="block text-sm"><span className="mb-1 block text-gray-600">Confirmer le mot de passe</span>
                <input name="confirm" type="password" required minLength={10} className="input" autoComplete="new-password" /></label>
              {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
              <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Création du compte…" : "Rejoindre l'espace"}</button>
            </form>
          )}
          <p className="text-xs text-gray-500">Déjà un compte ? <Link href="/login" className="text-electric underline">Se connecter</Link></p>
        </div>
      </div>
    </main>
  );
}

export default function InvitationPage() {
  return <Suspense fallback={null}><AcceptForm /></Suspense>;
}
