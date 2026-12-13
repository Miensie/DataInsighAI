"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post } from "@/lib/api";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === "login";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await post(isLogin ? "/auth/login" : "/auth/register", {
        email: f.get("email"), password: f.get("password"),
        ...(isLogin ? {} : { full_name: f.get("full_name") ?? "" }),
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface p-6">
      <form onSubmit={onSubmit} className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold text-night">{isLogin ? "Connexion" : "Créer un compte"}</h1>
        {!isLogin && <input name="full_name" className="input" placeholder="Nom complet" autoComplete="name" />}
        <input name="email" type="email" required className="input" placeholder="E-mail" autoComplete="email" />
        <input name="password" type="password" required minLength={isLogin ? 1 : 10} className="input"
               placeholder={isLogin ? "Mot de passe" : "Mot de passe (10 caractères minimum)"}
               autoComplete={isLogin ? "current-password" : "new-password"} />
        {isLogin && <p className="text-right text-sm"><Link className="text-electric" href="/forgot-password">Mot de passe oublié ?</Link></p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "…" : isLogin ? "Se connecter" : "Créer mon compte"}</button>
        <p className="text-center text-sm text-gray-600">
          {isLogin ? <>Pas de compte ? <Link className="text-electric" href="/register">S&apos;inscrire</Link></>
                   : <>Déjà inscrit ? <Link className="text-electric" href="/login">Se connecter</Link></>}
        </p>
      </form>
    </main>
  );
}
