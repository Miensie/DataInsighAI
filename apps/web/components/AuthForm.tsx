"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import Photo from "@/components/Photo";
import { ApiError, post } from "@/lib/api";
import { useLocale } from "@/lib/i18n";
import { legalHref } from "@/lib/legal";

const T = {
  fr: { home: "/", homeLabel: "Accueil", error: "Erreur",
    pitchLogin: "Reprenez vos analyses là où vous les avez laissées.", pitchRegister: "Votre premier jeu de données analysé en quelques minutes.",
    pitchNote: "Chaque résultat est calculé par le moteur scientifique et conservé avec ses paramètres, pour être reproduit à l'identique.",
    titleLogin: "Connexion", titleRegister: "Créer un compte", subLogin: "Accédez à vos projets.", subRegister: "Offre gratuite, sans carte bancaire.",
    name: "Nom complet", email: "E-mail", password: "Mot de passe", forgot: "Mot de passe oublié ?", min: "10 caractères minimum.", sending: "Envoi",
    submitLogin: "Se connecter", submitRegister: "Créer mon compte", noAccount: "Pas encore de compte ?", createAccount: "Créer un compte",
    already: "Déjà inscrit ?", login: "Se connecter", code: "Code de l'application d'authentification", codeHelp: "Téléphone perdu ? Saisissez un de vos codes de secours.",
    accept: ["En créant un compte, vous acceptez les ", "conditions d'utilisation", " et la ", "politique de confidentialité", "."] },
  en: { home: "/en", homeLabel: "Home", error: "Error",
    pitchLogin: "Pick up your analyses where you left them.", pitchRegister: "Your first dataset analyzed in minutes.",
    pitchNote: "Every result is calculated by the scientific engine and kept with its parameters, so it can be reproduced exactly.",
    titleLogin: "Log in", titleRegister: "Create an account", subLogin: "Access your projects.", subRegister: "Free plan, no credit card.",
    name: "Full name", email: "E-mail", password: "Password", forgot: "Forgot password?", min: "At least 10 characters.", sending: "Sending",
    submitLogin: "Log in", submitRegister: "Create my account", noAccount: "No account yet?", createAccount: "Create an account",
    already: "Already registered?", login: "Log in", code: "Authenticator app code", codeHelp: "Lost your phone? Enter one of your recovery codes.",
    accept: ["By creating an account, you accept the ", "terms of use", " and the ", "privacy policy", "."] },
};

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [lang] = useLocale();
  const t = T[lang];
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needCode, setNeedCode] = useState(false);  // double authentification activée sur ce compte
  const isLogin = mode === "login";
  // Réveille le serveur (Render gratuit) pendant que la personne saisit ses identifiants : sans attente visible
  useEffect(() => { fetch("/api/health", { cache: "no-store" }).catch(() => {}); }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await post(isLogin ? "/auth/login" : "/auth/register", {
        email: f.get("email"), password: f.get("password"),
        ...(isLogin ? (needCode ? { code: f.get("code") } : {}) : { full_name: f.get("full_name") ?? "" }),
      });
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiError && (err.detail as { code?: string })?.code === "totp_required") {
        setNeedCode(true);  // mot de passe correct : on demande le code, sans message d'erreur
        return;
      }
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-night p-10 lg:flex">
        <div aria-hidden="true" className="absolute inset-0"><Photo src={isLogin ? "/images/connexion.jpg" : "/images/inscription.jpg"} alt="" className="h-full w-full" imgClassName="anim-photo" /></div>
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-night via-night/80 to-night/40" />
        <Link href={t.home} aria-label={t.homeLabel} className="relative"><Logo /></Link>
        <div className="relative">
          <p className="display max-w-md text-4xl leading-tight text-white">
            {isLogin ? t.pitchLogin : t.pitchRegister}
          </p>
          <p className="mt-4 max-w-md text-blue-100/80">
            {t.pitchNote}
          </p>
        </div>
        <svg viewBox="0 0 400 90" className="relative w-full max-w-md" aria-hidden="true">
          <path d="M0 70 C60 68 80 30 130 34 S220 72 270 50 S350 14 400 18" fill="none" stroke="#2f6bff" strokeWidth="2.5"
                className="anim-draw" style={{ ["--len" as string]: 520 } as React.CSSProperties} />
          {[[0, 70], [130, 34], [270, 50], [400, 18]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="4" fill="white" className="anim-settle" style={{ animationDelay: `${0.8 + i * 0.1}s` }} />
          ))}
        </svg>
      </aside>
      <div className="flex flex-col px-4 py-8 sm:px-10">
        <Link href={t.home} className="lg:hidden" aria-label={t.homeLabel}><Logo tone="dark" /></Link>
        <form onSubmit={onSubmit} className="m-auto w-full max-w-sm space-y-4 py-10">
          <h1 className="text-3xl font-extrabold text-night">{isLogin ? t.titleLogin : t.titleRegister}</h1>
          <p className="text-sm text-gray-600">{isLogin ? t.subLogin : t.subRegister}</p>
          {!isLogin && (
            <label className="block text-sm"><span className="mb-1 block text-gray-700">{t.name}</span>
              <input name="full_name" className="input" autoComplete="name" /></label>
          )}
          <label className="block text-sm"><span className="mb-1 block text-gray-700">{t.email}</span>
            <input name="email" type="email" required className="input" autoComplete="email" /></label>
          <label className="block text-sm">
            <span className="mb-1 flex justify-between text-gray-700">{t.password}
              {isLogin && <Link className="text-electric hover:underline" href="/forgot-password">{t.forgot}</Link>}
            </span>
            <input name="password" type="password" required minLength={isLogin ? 1 : 10} className="input"
                   autoComplete={isLogin ? "current-password" : "new-password"} />
            {!isLogin && <span className="mt-1 block text-xs text-gray-500">{t.min}</span>}
          </label>
          {needCode && (
            <label className="block text-sm"><span className="mb-1 block text-gray-700">{t.code}</span>
              <input name="code" required autoFocus autoComplete="one-time-code" maxLength={20} className="input tracking-[0.2em]" />
              <span className="mt-1 block text-xs text-gray-500">{t.codeHelp}</span></label>
          )}
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alerte">{error}</p>}
          <button className="btn btn-primary w-full rounded-full py-3" disabled={busy}>
            {busy ? <span className="compute-bars" aria-label={t.sending}><span className="!bg-white" /><span className="!bg-white" /><span className="!bg-white" /></span>
                  : isLogin ? t.submitLogin : t.submitRegister}
          </button>
          {!isLogin && (
            <p className="text-center text-xs leading-relaxed text-gray-500">
              {t.accept[0]}<Link className="text-electric hover:underline" href={legalHref("terms", lang)} target="_blank">{t.accept[1]}</Link>
              {t.accept[2]}<Link className="text-electric hover:underline" href={legalHref("privacy", lang)} target="_blank">{t.accept[3]}</Link>{t.accept[4]}
            </p>
          )}
          <p className="text-center text-sm text-gray-600">
            {isLogin ? <>{t.noAccount} <Link className="font-medium text-electric hover:underline" href="/register">{t.createAccount}</Link></>
                     : <>{t.already} <Link className="font-medium text-electric hover:underline" href="/login">{t.login}</Link></>}
          </p>
        </form>
      </div>
    </main>
  );
}
