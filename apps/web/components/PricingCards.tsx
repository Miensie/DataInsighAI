"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ASSISTANT_ENABLED } from "@/lib/features";

/** Limites d'une offre, telles que renvoyées par GET /plans (source unique : plans.py). */
export type PlanInfo = {
  plan: string; max_projects: number; max_datasets: number; max_file_mb: number; max_analyses_per_month: number;
  ai_tokens_per_month: number; can_export_reports: boolean; max_members: number; hypothesis_tests: boolean;
  multivariate?: boolean; machine_learning: boolean; forecasting?: boolean; pareto?: boolean; quality_tools?: boolean; doe?: boolean;
};
/** Pass en vente, tel que renvoyé par GET /billing/offers ou /billing/config (prix = texte affiché tel quel). */
export type PublicOffer = { id: string; plan: string; days: number; label: string; price: string; price_note?: string };

const NAMES: Record<string, string> = { FREE: "Free", STARTER: "Starter", PROFESSIONAL: "Professional", BUSINESS: "Business" };
const TAGLINES: Record<string, string> = {
  FREE: "Pour découvrir DataEasy sur vos propres fichiers.",
  STARTER: "Pour les étudiants et les indépendants.",
  PROFESSIONAL: "Pour les consultants et les analystes.",
  BUSINESS: "Pour les équipes qui partagent projets, modèles et rapports.",
};
const HIGHLIGHT = "PROFESSIONAL";
const n = (v: number) => v.toLocaleString("fr-FR");

/** « 7 000 FCFA » -> montant « 7 000 » + unité « FCFA » (sinon le texte entier sert de montant). */
function splitPrice(s: string): { amount: string; unit: string } {
  const m = s.trim().match(/^([\d\s  .,]+)\s*(.*)$/);
  return m ? { amount: m[1].trim(), unit: m[2].trim() } : { amount: s.trim(), unit: "" };
}

function features(p: PlanInfo): [string, boolean][] {
  return [
    [`${n(p.max_projects)} projets, ${n(p.max_datasets)} jeux de données`, true],
    [`Fichiers jusqu'à ${n(p.max_file_mb)} Mo`, true],
    [`${n(p.max_analyses_per_month)} analyses par mois`, true],
    ...(ASSISTANT_ENABLED ? [[`${n(p.ai_tokens_per_month)} jetons d'assistant IA par mois`, true] as [string, boolean]] : []),
    ["Statistiques descriptives et corrélations", true],
    ["Tests de comparaison et régressions", p.hypothesis_tests],
    ["ACP, k-means et classification hiérarchique", !!p.multivariate],
    ["Prévisions sur les prochains mois", !!p.forecasting],
    ["Machine Learning et prédictions", p.machine_learning],
    ["Pareto et plans d'expériences", !!p.pareto && !!p.doe],
    ["Cartes de contrôle, capabilité (Cp, Cpk), étude R&R", !!p.quality_tools],
    ["Rapports PDF, Word et Excel à votre logo", p.can_export_reports],
    [p.max_members > 1 ? `Équipe jusqu'à ${n(p.max_members)} membres` : "1 utilisateur", true],
  ];
}

function Tick({ on, dark }: { on: boolean; dark: boolean }) {
  return on ? (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? "text-sky-300" : "text-signal"}`}>
      <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? "text-white/30" : "text-gray-300"}`}>
      <path d="M4 8h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Grille de prix « à la SaaS » : une carte par offre, l'offre recommandée mise en avant, choix de la durée du pass
 * quand plusieurs durées sont en vente. Le bouton de chaque carte est fourni par la page (accueil ou facturation).
 */
export default function PricingCards({ plans, offers, current, cta }: {
  plans: PlanInfo[];
  offers: PublicOffer[];
  current?: string;
  cta: (plan: string, offer: PublicOffer | null, highlighted: boolean) => ReactNode;
}) {
  const durations = useMemo(() => [...new Set(offers.map((o) => o.days))].sort((a, b) => a - b), [offers]);
  const [days, setDays] = useState<number | null>(null);
  const selected = days ?? durations[0] ?? 30;
  const unit = offers.length ? splitPrice(offers[0].price).unit : "";

  const offerFor = (plan: string) => {
    const list = offers.filter((o) => o.plan === plan);
    return list.find((o) => o.days === selected) ?? list[0] ?? null;
  };

  return (
    <div>
      {durations.length > 1 && (
        <div role="radiogroup" aria-label="Durée du pass" className="mx-auto mb-8 flex w-fit rounded-full border border-gray-300 bg-white p-1 text-sm">
          {durations.map((d) => (
            <button key={d} type="button" role="radio" aria-checked={d === selected} onClick={() => setDays(d)}
                    className={`rounded-full px-4 py-1.5 font-medium transition-colors ${d === selected ? "bg-night text-white" : "text-gray-600 hover:text-night"}`}>
              {d} jours
            </button>
          ))}
        </div>
      )}

      <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const hi = p.plan === HIGHLIGHT;
          const offer = p.plan === "FREE" ? null : offerFor(p.plan);
          const price = p.plan === "FREE" ? { amount: "0", unit } : offer?.price ? splitPrice(offer.price) : null;
          const isCurrent = current === p.plan;
          return (
            <article key={p.plan} aria-label={`Offre ${NAMES[p.plan] ?? p.plan}`}
                     className={`relative flex flex-col rounded-2xl border p-6 transition-[transform,box-shadow] duration-300 ease-out-quart hover:-translate-y-1 ${
                       hi ? "border-night bg-night text-white shadow-[0_24px_60px_-24px_rgba(11,31,75,.65)] lg:-my-3 lg:py-9"
                          : "border-gray-200 bg-white text-ink hover:shadow-[0_18px_40px_-24px_rgba(11,31,75,.35)]"}`}>
              {hi && <span className="absolute -top-3 left-6 rounded-full bg-electric px-3 py-1 text-xs font-semibold text-white">Recommandé</span>}
              {isCurrent && <span className={`absolute right-5 top-5 rounded-full px-2.5 py-0.5 text-xs font-medium ${hi ? "bg-white/15 text-white" : "bg-signal/10 text-signal"}`}>Votre offre</span>}

              <h3 className={`text-lg font-semibold ${hi ? "text-white" : "text-night"}`}>{NAMES[p.plan] ?? p.plan}</h3>
              <p className={`mt-1 text-sm sm:min-h-[2.5rem] ${hi ? "text-blue-100/80" : "text-gray-600"}`}>{TAGLINES[p.plan]}</p>

              <div className="mt-5 sm:min-h-[5.5rem]">
                {price ? (
                  <>
                    <p className="flex items-baseline gap-1.5">
                      <span className="display tabular text-4xl">{price.amount}</span>
                      {price.unit && <span className={`text-sm font-medium ${hi ? "text-blue-100/80" : "text-gray-500"}`}>{price.unit}</span>}
                    </p>
                    <p className={`mt-1 text-sm ${hi ? "text-blue-100/80" : "text-gray-500"}`}>
                      {p.plan === "FREE" ? "sans limite de durée" : `pass de ${offer?.days} jours`}
                    </p>
                    {offer?.price_note && <p className={`text-xs ${hi ? "text-blue-100/60" : "text-gray-400"}`}>{offer.price_note}</p>}
                  </>
                ) : (
                  <p className={`pt-2 text-sm ${hi ? "text-blue-100/80" : "text-gray-500"}`}>Prix bientôt disponible</p>
                )}
              </div>

              <div className="mt-5">{cta(p.plan, offer, hi)}</div>

              <ul className={`mt-6 space-y-2.5 border-t pt-6 text-sm ${hi ? "border-white/15" : "border-gray-200"}`}>
                {features(p).map(([label, on]) => (
                  <li key={label} className={`flex gap-2.5 ${on ? "" : hi ? "text-white/40" : "text-gray-400"}`}>
                    <Tick on={on} dark={hi} />
                    <span>{on ? label : <><span className="sr-only">Non inclus : </span>{label}</>}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
