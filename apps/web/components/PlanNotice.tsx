import Link from "next/link";
import type { ReactNode } from "react";
import { tr } from "@/lib/i18n";

/** Encadré « fonction réservée à une offre supérieure », identique sur toutes les pages. */
export default function PlanNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ambre/25 bg-gradient-to-r from-ambre/10 to-white px-5 py-4">
      <p className="flex items-center gap-3 text-sm text-gray-700">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ambre/15 text-ambre">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 11V8a6 6 0 0 1 12 0v3 M5 11h14v10H5z M12 15v2" /></svg>
        </span>
        <span>{children}</span>
      </p>
      <Link href="/billing" className="btn btn-primary rounded-full px-4">{tr("Voir les offres")}</Link>
    </div>
  );
}
