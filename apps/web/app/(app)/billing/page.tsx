"use client";
import { useEffect, useMemo, useState } from "react";
import { api, post, type BillingPlan, type Usage } from "@/lib/api";

export default function Billing() {
  const [u, setU] = useState<Usage | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const number = useMemo(() => new Intl.NumberFormat("fr-FR"), []);

  useEffect(() => {
    Promise.all([
      api<Usage>("/usage"),
      api<{ plans: BillingPlan[] }>("/billing/plans"),
    ]).then(([usage, result]) => {
      setU(usage);
      setPlans(result.plans);
    }).catch((e) => setError(e instanceof Error ? e.message : "Impossible de charger les offres."));
  }, []);

  async function checkout(plan: BillingPlan["plan"]) {
    setError(null);
    setBusy(plan);
    try {
      const result = await post<{ checkout_url: string }>("/billing/checkout", { plan });
      window.location.assign(result.checkout_url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'ouvrir le paiement Novakou.");
      setBusy(null);
    }
  }

  const active = Boolean(u && u.plan !== "FREE");
  const labels: Record<BillingPlan["plan"], string> = {
    STARTER: "Starter",
    PROFESSIONAL: "Professional",
    BUSINESS: "Business",
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-night">Offre et quotas</h1>
      {u && <section className="card space-y-1 text-sm">
        <p>Offre actuelle : <strong>{u.plan}</strong></p>
        {u.plan_expires_at && <p>Valable jusqu&apos;au {new Date(u.plan_expires_at).toLocaleDateString("fr-FR")}</p>}
        <p>Taille maximale d&apos;un fichier : {u.max_file_mb} Mo</p>
      </section>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <section className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => (
          <article key={plan.plan} className="card flex flex-col gap-3">
            <h2 className="font-semibold text-night">{labels[plan.plan]}</h2>
            <p className="text-2xl font-semibold">{number.format(plan.amount_xof)} <span className="text-sm font-normal">FCFA / mois</span></p>
            <button
              className="btn btn-primary mt-auto"
              disabled={!plan.checkout_available || active || busy !== null}
              onClick={() => checkout(plan.plan)}
            >
              {busy === plan.plan ? "Ouverture de Novakou…" : active ? "Forfait déjà actif" : "S'abonner avec Novakou"}
            </button>
            {!plan.checkout_available && <p className="text-xs text-gray-500">Lien de paiement en cours de configuration.</p>}
          </article>
        ))}
      </section>
      <p className="text-sm text-gray-600">
        Utilisez à la caisse Novakou la même adresse e-mail que votre compte DataInsight AI. L&apos;offre est activée uniquement après confirmation du webhook signé; la page de retour ne suffit pas à confirmer le paiement.
      </p>
    </div>
  );
}
