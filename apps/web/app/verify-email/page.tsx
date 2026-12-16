"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Logo from "@/components/Logo";
import { post } from "@/lib/api";
import { useLocale } from "@/lib/i18n";

const T = {
  fr: { checking: "Vérification du lien…", ok: "Adresse confirmée", okText: "Merci, votre espace DataEasy est activé.",
    open: "Ouvrir mon espace", fail: "Lien non valable", missing: "Ce lien est incomplet.",
    again: "Connectez-vous : un bandeau vous permet de recevoir un nouveau lien.", login: "Se connecter" },
  en: { checking: "Checking the link…", ok: "Address confirmed", okText: "Thank you, your DataEasy workspace is active.",
    open: "Open my workspace", fail: "Link not valid", missing: "This link is incomplete.",
    again: "Log in: a banner lets you get a new link.", login: "Log in" },
};

function Verify() {
  const t = T[useLocale()[0]];
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"busy" | "ok" | "error">(token ? "busy" : "error");
  const [error, setError] = useState<string | null>(token ? null : t.missing);
  const done = useRef(false);
  useEffect(() => {
    if (!token || done.current) return;
    done.current = true;
    post("/auth/verify-email", { token }).then(() => setState("ok"))
      .catch((e) => { setError(e instanceof Error ? e.message : t.fail); setState("error"); });
  }, [token, t.fail]);

  return (
    <main className="hero-bg grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-md text-center">
        <div className="mb-8 flex justify-center"><Logo tone="dark" /></div>
        <div className="card p-8" aria-live="polite">
          {state === "busy" && <><span className="compute-bars" aria-hidden="true"><span /><span /><span /></span><p className="mt-3 text-gray-600">{t.checking}</p></>}
          {state === "ok" && <>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-signal/15 text-signal">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <h1 className="mt-4 text-2xl font-extrabold text-night">{t.ok}</h1>
            <p className="mt-2 text-gray-600">{t.okText}</p>
            <Link href="/dashboard" className="btn btn-primary mt-6 rounded-full px-6 py-3">{t.open}</Link>
          </>}
          {state === "error" && <>
            <h1 className="text-2xl font-extrabold text-night">{t.fail}</h1>
            <p className="mt-2 text-gray-600">{error}</p>
            <p className="mt-1 text-sm text-gray-500">{t.again}</p>
            <Link href="/login" className="btn btn-primary mt-6 rounded-full px-6 py-3">{t.login}</Link>
          </>}
        </div>
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={null}><Verify /></Suspense>;
}
