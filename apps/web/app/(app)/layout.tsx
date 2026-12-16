"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ErrorMonitoring from "@/components/ErrorMonitoring";
import Logo from "@/components/Logo";
import { ASSISTANT_ENABLED } from "@/lib/features";
import { api, post, type User } from "@/lib/api";
import { currentLocale, storedLocale, switchLocale, tr, type Locale } from "@/lib/i18n";

/* Icônes au trait (24 × 24), dessinées pour l'application */
const LOGOUT = "M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M16 17l5-5-5-5M21 12H9";

const I = {
  dashboard: "M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 7h6V4h-6z",
  projects: "M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z",
  stats: "M4 19h16M7 16V9M12 16V5M17 16v-4",
  ml: "M6 6a2 2 0 1 0 0 .01M18 6a2 2 0 1 0 0 .01M12 18a2 2 0 1 0 0 .01M7.5 7.5l3.5 8.5M16.5 7.5L13 16M8 6h8",
  viz: "M4 19h16M4 19V5M7 15l4-5 3 3 5-7",
  forecast: "M4 19h16M4 15l4-4 3 2 3-4M14 9l2-2 1.5 1M18 6l2-1",
  quality: "M4 6h16M4 18h16M4 12h3l2-4 3 8 2-4h6",
  ai: "M12 3v3M12 18v3M3 12h3M18 12h3M7 7l1.8 1.8M15.2 15.2L17 17M7 17l1.8-1.8M15.2 8.8L17 7M9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  reports: "M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h6",
  billing: "M3 7h18v10H3zM3 10h18M7 14h3",
  admin: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z M9 12l2 2 4-4",
  settings: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 15H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9.6 4.4V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z",
};

const NAV: { href: string; label: string; icon: keyof typeof I }[] = [
  { href: "/dashboard", label: tr("Tableau de bord"), icon: "dashboard" },
  { href: "/projects", label: tr("Projets et données"), icon: "projects" },
  { href: "/statistical-analysis", label: tr("Analyser"), icon: "stats" },
  { href: "/forecasting", label: tr("Prévisions"), icon: "forecast" },
  { href: "/quality", label: tr("Outils qualité"), icon: "quality" },
  { href: "/machine-learning", label: tr("Machine Learning"), icon: "ml" },
  { href: "/visualizations", label: tr("Visualisations"), icon: "viz" },
  ...(ASSISTANT_ENABLED ? [{ href: "/ai-assistant", label: tr("Assistant IA"), icon: "ai" as const }] : []),
  { href: "/reports", label: tr("Rapports"), icon: "reports" },
  { href: "/billing", label: tr("Offre et paiement"), icon: "billing" },
  { href: "/settings", label: tr("Paramètres"), icon: "settings" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

/** Adresse e-mail pas encore confirmée : on peut consulter, mais pas créer. Bouton pour renvoyer le lien. */
function VerifyBanner({ email }: { email: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function resend() {
    setBusy(true);
    try { setMsg((await post<{ message: string }>("/auth/resend-verification")).message); }
    catch (e) { setMsg(e instanceof Error ? e.message : tr("Envoi impossible")); }
    finally { setBusy(false); }
  }
  return (
    <div role="status" className="mx-auto mb-6 flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-electric/25 bg-gradient-to-r from-electric/10 to-white px-5 py-4">
      <p className="flex items-center gap-3 text-sm text-gray-700">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-electric text-white">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 6h18v12H3z M3.5 6.5l8.5 6 8.5-6" /></svg>
        </span>
        <span><b className="text-night">{tr("Confirmez votre adresse e-mail.")}</b> {tr("Ouvrez le lien envoyé à")} {email} {tr("pour activer votre espace (pensez aux courriers indésirables).")}{msg && <span className="block text-electric">{msg}</span>}</span>
      </p>
      <button type="button" onClick={resend} disabled={busy} className="btn btn-primary rounded-full px-4">{busy ? tr("Envoi…") : tr("Renvoyer le lien")}</button>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const [marker, setMarker] = useState<{ top: number; height: number } | null>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Menu du compte : se ferme au clic à l'extérieur, avec Échap et à chaque changement de page
  useEffect(() => {
    if (!menu) return;
    const click = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", click); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [menu]);

  useEffect(() => {
    api<User>("/auth/me").then((u) => {
      // Langue : le choix fait dans ce navigateur l'emporte ; sinon celle enregistrée sur le compte
      const saved = storedLocale();
      if (saved && u.locale && saved !== u.locale) {
        api("/auth/me", { method: "PATCH", body: JSON.stringify({ locale: saved }) }).catch(() => {});
      } else if (!saved && u.locale && u.locale !== currentLocale()) {
        switchLocale(u.locale);
        return;
      }
      setUser(u);
    }).catch(() => router.replace("/login"));
  }, [router]);

  async function changeLocale(l: Locale) {
    if (l === currentLocale()) return;
    await api("/auth/me", { method: "PATCH", body: JSON.stringify({ locale: l }) }).catch(() => {});
    switchLocale(l);
  }
  useEffect(() => { setOpen(false); setMenu(false); }, [path]);

  async function logout() {
    await post("/auth/logout").catch(() => {});
    router.push("/");
  }

  // Repère actif qui glisse d'une entrée à l'autre (répond à la navigation)
  const active = [...NAV, { href: "/admin" }].find((n) => path.startsWith(n.href))?.href ?? (path.startsWith("/return") ? "/billing" : null);
  useLayoutEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>(`[data-href="${active}"]`);
    setMarker(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
  }, [active, user, open]);

  if (!user) {
    return (
      <div className="grid min-h-screen place-items-center bg-surface">
        <span className="compute-bars" aria-label={tr("Chargement")} suppressHydrationWarning><span /><span /><span /></span>
      </div>
    );
  }
  const nav = user.is_admin ? [...NAV, { href: "/admin", label: tr("Suivi administrateur"), icon: "admin" as const }] : NAV;
  const initials = (user.full_name || user.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");

  const sidebar = (
    <aside className="flex h-full w-64 flex-col border-r border-gray-100 bg-white px-4 py-5 text-sm text-gray-600">
      <Link href="/dashboard" className="mb-8 shrink-0 px-2"><Logo tone="dark" /></Link>
      <p className="mb-2 shrink-0 px-3 text-xs font-semibold text-gray-400">{tr("Espace de travail")}</p>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 [scrollbar-width:thin]">
      <nav ref={navRef} className="relative space-y-0.5" aria-label={tr("Navigation principale")}>
        {marker && (
          <span aria-hidden="true" className="absolute left-0 right-0 rounded-xl bg-gradient-to-r from-electric to-[#5b8cff] shadow-[0_10px_24px_-12px_rgba(47,107,255,.9)] transition-[transform,height] duration-300 ease-[cubic-bezier(.25,1,.5,1)]"
                style={{ transform: `translateY(${marker.top}px)`, height: marker.height, top: 0 }} />
        )}
        {nav.map((n) => {
          const on = n.href === active;
          return (
            <Link key={n.href} href={n.href} data-href={n.href} aria-current={on ? "page" : undefined}
                  className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition-colors ${on ? "text-white" : "hover:bg-electric/5 hover:text-electric"}`}>
              <Icon d={I[n.icon]} />{n.label}
            </Link>
          );
        })}
      </nav>
      </div>
      <div className="relative mt-3 shrink-0 border-t border-gray-100 pt-3" ref={menuRef}>
        {menu && (
          <div role="menu" aria-label={tr("Mon compte")}
               className="anim-fade absolute bottom-full left-0 right-0 z-10 mb-2 rounded-2xl border border-gray-100 bg-white p-2 shadow-[0_18px_40px_-16px_rgba(11,31,75,.35)]">
            <p className="truncate px-3 pb-2 pt-1 text-xs text-gray-500">{user.email}</p>
            <div className="flex items-center justify-between rounded-xl px-3 py-2">
              <span className="text-gray-600">{tr("Langue")}</span>
              <div className="flex rounded-full bg-surface p-0.5 text-xs" role="group" aria-label={tr("Langue")}>
                {(["fr", "en"] as const).map((l) => (
                  <button key={l} type="button" onClick={() => changeLocale(l)} aria-pressed={currentLocale() === l}
                          className={`rounded-full px-3 py-1 font-semibold transition-colors ${currentLocale() === l ? "bg-white text-night shadow-sm" : "text-gray-500 hover:text-electric"}`}>
                    {l.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <Link href="/settings" role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-electric/5 hover:text-electric">
              <Icon d={I.settings} />{tr("Paramètres")}
            </Link>
            <button type="button" role="menuitem" onClick={logout}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-alerte hover:bg-alerte/5">
              <Icon d={LOGOUT} />{tr("Se déconnecter")}
            </button>
          </div>
        )}
        <div className="flex items-center gap-2 rounded-2xl bg-surface p-2">
          <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu"
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-1 text-left hover:bg-white">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-electric to-[#5b8cff] text-xs font-bold text-white">{initials}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-night">{user.full_name || tr("Mon compte")}</span>
              <span className="block text-xs text-gray-500">{currentLocale() === "en" ? "English" : "Français"}</span>
            </span>
            <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${menu ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <button type="button" onClick={logout} title={tr("Se déconnecter")} aria-label={tr("Se déconnecter")}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-gray-500 hover:bg-white hover:text-alerte">
            <Icon d={LOGOUT} />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-[#f5f7fc] lg:flex">
      <div className="sticky top-0 hidden h-screen lg:block">{sidebar}</div>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-gray-100 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/dashboard"><Logo tone="dark" /></Link>
        <button className="rounded-lg p-2 text-night hover:bg-gray-100" aria-expanded={open} aria-controls="mobile-nav"
                onClick={() => setOpen((o) => !o)} aria-label={open ? tr("Fermer le menu") : tr("Ouvrir le menu")}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" id="mobile-nav">
          <button className="absolute inset-0 bg-night/50" aria-label={tr("Fermer le menu")} onClick={() => setOpen(false)} />
          <div className="anim-fade relative h-full w-64">{sidebar}</div>
        </div>
      )}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10">
        {user.email_verified === false && <VerifyBanner email={user.email} />}
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      <ErrorMonitoring />
    </div>
  );
}
