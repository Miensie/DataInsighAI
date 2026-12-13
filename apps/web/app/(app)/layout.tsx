"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, post, type User } from "@/lib/api";

const live = [
  { href: "/dashboard", label: "Tableau de bord" },
  { href: "/projects", label: "Projets" },
  { href: "/statistical-analysis", label: "Analyse statistique" },
  { href: "/machine-learning", label: "Machine Learning" },
  { href: "/billing", label: "Offre et quotas" },
];
const soon = ["AI Assistant", "Visualizations", "Reports", "Settings"];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api<User>("/auth/me").then(setUser).catch(() => router.replace("/login"));
  }, [router]);

  if (!user) return <div className="p-8 text-sm text-gray-500">Chargement…</div>;
  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 bg-night p-4 text-sm text-blue-100">
        <div className="mb-6 text-lg font-semibold text-white">DataInsight <span className="text-electric">AI</span></div>
        <nav className="space-y-1" aria-label="Navigation principale">
          {live.map((l) => (
            <Link key={l.href} href={l.href}
              className={`block rounded-lg px-3 py-2 ${path.startsWith(l.href) ? "bg-electric text-white" : "hover:bg-white/10"}`}>{l.label}</Link>
          ))}
          <p className="px-3 pt-4 text-xs uppercase tracking-wide text-blue-300/70">Bientôt</p>
          {soon.map((s) => <span key={s} className="block cursor-not-allowed px-3 py-2 text-blue-300/50" aria-disabled>{s}</span>)}
        </nav>
        <button className="mt-8 px-3 text-blue-200 underline" onClick={async () => { await post("/auth/logout"); router.push("/"); }}>
          Se déconnecter
        </button>
      </aside>
      <div className="flex-1 bg-surface p-8">{children}</div>
    </div>
  );
}
