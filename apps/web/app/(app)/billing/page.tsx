"use client";
import { useEffect, useState } from "react";
import { api, post, type Usage, type User } from "@/lib/api";

type Offer = { id: string; plan: string; days: number; label: string; price: string };
type BillingConfig = { enabled: boolean; is_owner: boolean; plan: string; plan_expires_at: string | null; offers: Offer[] };
type PaymentRow = { id: string; offer_id: string; plan: string; days: number; status: string; amount: string | null; created_at: string; period_end: string | null };

const PLAN_INFO: Record<string, { label: string; pitch: string }> = {
  STARTER: { label: "Starter", pitch: "Tests d'hypothèses, régressions, ACP et classifications, export de rapports." },
  PROFESSIONAL: { label: "Professional", pitch: "Tout Starter, plus le Machine Learning et les prédictions sur de nouvelles données." },
  BUSINESS: { label: "Business", pitch: "Tout Professional, quotas les plus élevés et travail en équipe (jusqu'à 10 membres)." },
};
// Pays proposés pour l'indicatif téléphonique (Chariow choisit les moyens de paiement selon le pays du client)
const COUNTRIES: [string, string][] = [
  ["CI", "Côte d'Ivoire (+225)"], ["SN", "Sénégal (+221)"], ["BF", "Burkina Faso (+226)"], ["ML", "Mali (+223)"],
  ["BJ", "Bénin (+229)"], ["TG", "Togo (+228)"], ["NE", "Niger (+227)"], ["GN", "Guinée (+224)"],
  ["CM", "Cameroun (+237)"], ["GA", "Gabon (+241)"], ["CD", "RD Congo (+243)"], ["CG", "Congo (+242)"],
  ["FR", "France (+33)"], ["BE", "Belgique (+32)"], ["CA", "Canada (+1)"], ["US", "États-Unis (+1)"],
];
const STATUS: Record<string, string> = {
  initiated: "Créé", awaiting_payment: "En attente de paiement", completed: "Payé", settled: "Payé",
  failed: "Échec", abandoned: "Abandonné", payment: "En attente de paiement",
};
const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default function Billing() {
  const [u, setU] = useState<Usage | null>(null);
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  const [me, setMe] = useState<User | null>(null);
  const [payments, setPayments] = useState<PaymentRow[] | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Usage>("/usage").then(setU).catch(() => {});
    api<BillingConfig>("/billing/config").then(setCfg).catch(() => {});
    api<User>("/auth/me").then(setMe).catch(() => {});
    api<PaymentRow[]>("/billing/payments").then(setPayments).catch(() => setPayments([]));
  }, []);

  async function pay(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!offer) return;
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const r = await post<{ checkout_url: string | null; payment_id: string }>("/billing/checkout", {
        offer_id: offer.id, first_name: f.get("first_name"), last_name: f.get("last_name"),
        phone_number: String(f.get("phone_number") ?? "").replace(/\D/g, ""), phone_country: f.get("phone_country"),
      });
      window.location.assign(r.checkout_url ?? `/return?ref=${r.payment_id}`); // page de paiement Chariow
    } catch (err) { setError(err instanceof Error ? err.message : "Erreur"); setBusy(false); }
  }

  const end = cfg?.plan_expires_at ? new Date(cfg.plan_expires_at) : null;
  const daysLeft = end ? Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86400000)) : null;
  const [first = "", ...rest] = (me?.full_name ?? "").trim().split(/\s+/);
  const byPlan = (cfg?.offers ?? []).reduce<Record<string, Offer[]>>((acc, o) => ((acc[o.plan] ??= []).push(o), acc), {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Offre et paiement</h1>
        <p className="page-lede">
          Les offres payantes sont des pass prépayés : vous payez une durée (Mobile Money, carte… selon votre pays), sans
          prélèvement automatique. À l&apos;échéance, l&apos;espace repasse en offre gratuite ; rachetez un pass pour prolonger.
        </p>
      </div>

      {u && (
        <section className="card flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-gray-500">Offre actuelle</p>
            <p className="display text-3xl text-night">{u.plan.charAt(0) + u.plan.slice(1).toLowerCase()}</p>
            {end && <p className="mt-1 text-sm text-gray-600">Valable jusqu&apos;au {date(end.toISOString())} ({daysLeft} jour{daysLeft === 1 ? "" : "s"} restant{daysLeft === 1 ? "" : "s"})</p>}
          </div>
          {daysLeft !== null && daysLeft <= 7 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Votre pass arrive à échéance : rachetez-en un pour éviter le retour à l&apos;offre gratuite.</p>}
        </section>
      )}

      {cfg && !cfg.enabled && <p className="text-sm text-gray-500">Le paiement en ligne n&apos;est pas encore activé sur ce serveur.</p>}

      {cfg?.enabled && !offer && (
        <section className="grid gap-4 md:grid-cols-3" aria-label="Pass disponibles">
          {(["STARTER", "PROFESSIONAL", "BUSINESS"] as const).filter((p) => byPlan[p]).map((p) => (
            <div key={p} className={`card flex flex-col ${p === "PROFESSIONAL" ? "ring-1 ring-electric" : ""}`}>
              <h2 className="font-semibold text-night">{PLAN_INFO[p].label}</h2>
              <p className="mt-1 flex-1 text-sm text-gray-600">{PLAN_INFO[p].pitch}</p>
              <div className="mt-4 space-y-2">
                {byPlan[p].map((o) => (
                  <button key={o.id} disabled={!cfg.is_owner} onClick={() => { setOffer(o); setError(null); }}
                          className="flex w-full items-baseline justify-between gap-3 rounded-lg border border-gray-300 px-3 py-2.5 text-left text-sm transition-colors hover:border-electric hover:bg-electric/[.04] disabled:opacity-50">
                    <span>{o.days} jours</span>
                    <span className="tabular font-semibold text-night">{o.price || "Voir le prix"}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!cfg.is_owner && <p className="text-sm text-gray-500 md:col-span-3">Seul le propriétaire de l&apos;espace peut acheter un pass.</p>}
          {u && u.plan !== "FREE" && <p className="text-xs text-gray-500 md:col-span-3">Racheter le pass de votre offre actuelle ajoute sa durée à la date de fin. Passer à une autre offre démarre une nouvelle période dès le paiement (le temps restant n&apos;est pas reporté).</p>}
        </section>
      )}

      {offer && (
        <form onSubmit={pay} className="card anim-fade max-w-xl space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-night">{offer.label}</h2>
            <span className="tabular font-semibold text-night">{offer.price}</span>
          </div>
          <p className="text-sm text-gray-600">Ces informations sont transmises à Chariow pour le paiement. Le reçu sera envoyé à {me?.email}.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block text-gray-600">Prénom</span>
              <input name="first_name" required maxLength={50} defaultValue={first} className="input" autoComplete="given-name" /></label>
            <label className="text-sm"><span className="mb-1 block text-gray-600">Nom</span>
              <input name="last_name" required maxLength={50} defaultValue={rest.join(" ")} className="input" autoComplete="family-name" /></label>
            <label className="text-sm"><span className="mb-1 block text-gray-600">Pays</span>
              <select name="phone_country" defaultValue="CI" className="input">{COUNTRIES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}</select></label>
            <label className="text-sm"><span className="mb-1 block text-gray-600">Téléphone (Mobile Money)</span>
              <input name="phone_number" required inputMode="numeric" pattern="[0-9 ]{6,20}" className="input" placeholder="07 00 00 00 00" autoComplete="tel-national" /></label>
          </div>
          {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={busy}>{busy ? "Redirection vers Chariow…" : "Payer avec Chariow"}</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setOffer(null)}>Annuler</button>
          </div>
        </form>
      )}

      <section className="card p-0">
        <h2 className="px-5 pt-5 font-semibold text-night">Historique des paiements</h2>
        {payments === null ? <p className="px-5 pb-5 pt-2 text-sm text-gray-500">Chargement…</p>
          : payments.length === 0 ? <p className="px-5 pb-5 pt-2 text-sm text-gray-500">Aucun paiement pour l&apos;instant.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="px-5 py-2 font-medium">Date</th><th className="px-3 py-2 font-medium">Pass</th>
                <th className="px-3 py-2 text-right font-medium">Montant</th><th className="px-3 py-2 font-medium">Statut</th><th className="px-5 py-2 font-medium">Valable jusqu&apos;au</th>
              </tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-5 py-3">{new Date(p.created_at).toLocaleDateString("fr-FR")}</td>
                    <td className="px-3 py-3">{PLAN_INFO[p.plan]?.label ?? p.plan} — {p.days} jours</td>
                    <td className="tabular px-3 py-3 text-right">{p.amount ?? "—"}</td>
                    <td className="px-3 py-3"><span className={["completed", "settled"].includes(p.status) ? "text-signal" : ["failed", "abandoned"].includes(p.status) ? "text-alerte" : "text-ambre"}>{STATUS[p.status] ?? p.status}</span></td>
                    <td className="px-5 py-3">{p.period_end ? new Date(p.period_end).toLocaleDateString("fr-FR") : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-5 pb-4 text-xs text-gray-500">Les reçus de paiement sont envoyés par Chariow à l&apos;adresse e-mail de votre compte.</p>
      </section>
    </div>
  );
}
