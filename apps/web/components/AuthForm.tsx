"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Logo from "@/components/Logo";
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
    <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.1fr]">
      <aside className="graph-paper-night relative hidden flex-col justify-between p-10 lg:flex">
        <Link href="/" aria-label="Accueil"><Logo /></Link>
        <div>
          <p className="display max-w-md text-4xl leading-tight text-white">
            {isLogin ? "Reprenez vos analyses là où vous les avez laissées." : "Votre premier jeu de données analysé en quelques minutes."}
          </p>
          <p className="mt-4 max-w-md text-blue-100/80">
            Chaque résultat est calculé par le moteur scientifique et conservé avec ses paramètres, pour être reproduit à l&apos;identique.
          </p>
        </div>
        <svg viewBox="0 0 400 90" className="w-full max-w-md" aria-hidden="true">
          <path d="M0 70 C60 68 80 30 130 34 S220 72 270 50 S350 14 400 18" fill="none" stroke="#2f6bff" strokeWidth="2.5"
                className="anim-draw" style={{ ["--len" as string]: 520 } as React.CSSProperties} />
          {[[0, 70], [130, 34], [270, 50], [400, 18]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="4" fill="white" className="anim-settle" style={{ animationDelay: `${0.8 + i * 0.1}s` }} />
          ))}
        </svg>
      </aside>
      <div className="flex flex-col px-4 py-8 sm:px-10">
        <Link href="/" className="lg:hidden" aria-label="Accueil"><Logo tone="dark" /></Link>
        <form onSubmit={onSubmit} className="m-auto w-full max-w-sm space-y-4 py-10">
          <h1 className="text-3xl text-night">{isLogin ? "Connexion" : "Créer un compte"}</h1>
          <p className="text-sm text-gray-600">{isLogin ? "Accédez à vos projets." : "Offre gratuite, sans carte bancaire."}</p>
          {!isLogin && (
            <label className="block text-sm"><span className="mb-1 block text-gray-700">Nom complet</span>
              <input name="full_name" className="input" autoComplete="name" /></label>
          )}
          <label className="block text-sm"><span className="mb-1 block text-gray-700">E-mail</span>
            <input name="email" type="email" required className="input" autoComplete="email" /></label>
          <label className="block text-sm">
            <span className="mb-1 flex justify-between text-gray-700">Mot de passe
              {isLogin && <Link className="text-electric hover:underline" href="/forgot-password">Mot de passe oublié ?</Link>}
            </span>
            <input name="password" type="password" required minLength={isLogin ? 1 : 10} className="input"
                   autoComplete={isLogin ? "current-password" : "new-password"} />
            {!isLogin && <span className="mt-1 block text-xs text-gray-500">10 caractères minimum.</span>}
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alerte">{error}</p>}
          <button className="btn btn-primary w-full py-2.5" disabled={busy}>
            {busy ? <span className="compute-bars" aria-label="Envoi"><span className="!bg-white" /><span className="!bg-white" /><span className="!bg-white" /></span>
                  : isLogin ? "Se connecter" : "Créer mon compte"}
          </button>
          <p className="text-center text-sm text-gray-600">
            {isLogin ? <>Pas encore de compte ? <Link className="font-medium text-electric hover:underline" href="/register">Créer un compte</Link></>
                     : <>Déjà inscrit ? <Link className="font-medium text-electric hover:underline" href="/login">Se connecter</Link></>}
          </p>
        </form>
      </div>
    </main>
  );
}
