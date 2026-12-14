"use client";
import { useEffect, useState } from "react";
import StripeCheckout from "@/components/StripeCheckout";
import { api, type Usage } from "@/lib/api";

type BillingConfig = { enabled: boolean; publishable_key: string | null; plans: Record<string, boolean> };

// Prix affichés : à renseigner d'après vos prix Stripe réels (voir STRIPE_INTEGRATION_TODO.md). Aucun montant inventé ici.
const LABELS: Record<string, string> = { STARTER: "Starter", PROFESSIONAL: "Professional", BUSINESS: "Business" };

export default function Billing() {
  const [u, setU] = useState<Usage | null>(null);
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  useEffect(() => {
    api<Usage>("/usage").then(setU).catch(() => {});
    api<BillingConfig>("/billing/config").then(setCfg).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-night">Offre et quotas</h1>
      {u && (
        <div className="card text-sm">
          <p>Offre actuelle : <strong>{u.plan}</strong></p>
          <p className="mt-1">Taille maximale d&apos;un fichier : {u.max_file_mb} Mo</p>
        </div>
      )}
      {cfg && !cfg.enabled && (
        <p className="text-sm text-gray-500">Le paiement en ligne n&apos;est pas encore activé (clés Stripe requises).</p>
      )}
      {cfg?.enabled && cfg.publishable_key && !plan && (
        <div className="grid gap-3 sm:grid-cols-3">
          {Object.entries(LABELS).map(([k, label]) => (
            <div key={k} className="card text-sm">
              <h2 className="font-semibold text-night">{label}</h2>
              <button className="btn btn-primary mt-3 w-full" disabled={!cfg.plans[k] || u?.plan === k} onClick={() => setPlan(k)}>
                {u?.plan === k ? "Offre actuelle" : cfg.plans[k] ? "Choisir" : "Indisponible"}
              </button>
            </div>
          ))}
        </div>
      )}
      {cfg?.publishable_key && plan && (
        <div className="card">
          <button className="btn btn-ghost mb-3" onClick={() => window.location.reload()}>← Changer d&apos;offre</button>
          <StripeCheckout plan={plan} publishableKey={cfg.publishable_key} />
        </div>
      )}
    </div>
  );
}
