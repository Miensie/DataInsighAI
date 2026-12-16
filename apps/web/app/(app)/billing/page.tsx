"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, post, type Usage, type User } from "@/lib/api";
import PricingCards, { type PlanInfo, type PublicOffer } from "@/components/PricingCards";
import PageHeader from "@/components/PageHeader";

type Offer = PublicOffer;
type BillingConfig = { enabled: boolean; is_owner: boolean; plan: string; plan_expires_at: string | null; offers: Offer[] };
type PaymentRow = { id: string; offer_id: string; plan: string; days: number; status: string; amount: string | null; sale_id: string | null; created_at: string; period_end: string | null };

const PLAN_INFO: Record<string, { label: string; pitch: string }> = {
  STARTER: { label: "Starter", pitch: "Tests d'hypothèses, régressions, ACP et classifications, export de rapports." },
  PROFESSIONAL: { label: "Professional", pitch: "Tout Starter, plus le Machine Learning et les prédictions sur de nouvelles données." },
  BUSINESS: { label: "Business", pitch: "Tout Professional, quotas les plus élevés et travail en équipe (jusqu'à 5 membres)." },
};
// Pays et indicatifs : Chariow choisit les moyens de paiement proposés (Mobile Money, carte…) selon le pays du client.
const COUNTRIES: [string, string, string][] = ([
  ["CI", "Côte d'Ivoire", "225"], ["SN", "Sénégal", "221"], ["BF", "Burkina Faso", "226"], ["ML", "Mali", "223"],
  ["BJ", "Bénin", "229"], ["TG", "Togo", "228"], ["NE", "Niger", "227"], ["GN", "Guinée", "224"],
  ["CM", "Cameroun", "237"], ["GA", "Gabon", "241"], ["CD", "RD Congo", "243"], ["CG", "Congo", "242"],
  ["TD", "Tchad", "235"], ["CF", "Centrafrique", "236"], ["MR", "Mauritanie", "222"], ["MG", "Madagascar", "261"],
  ["RW", "Rwanda", "250"], ["BI", "Burundi", "257"], ["DJ", "Djibouti", "253"], ["KM", "Comores", "269"],
  ["MA", "Maroc", "212"], ["DZ", "Algérie", "213"], ["TN", "Tunisie", "216"], ["EG", "Égypte", "20"],
  ["NG", "Nigeria", "234"], ["GH", "Ghana", "233"], ["KE", "Kenya", "254"], ["ZA", "Afrique du Sud", "27"],
  ["FR", "France", "33"], ["BE", "Belgique", "32"], ["CH", "Suisse", "41"], ["LU", "Luxembourg", "352"],
  ["DE", "Allemagne", "49"], ["ES", "Espagne", "34"], ["IT", "Italie", "39"], ["PT", "Portugal", "351"],
  ["NL", "Pays-Bas", "31"], ["GB", "Royaume-Uni", "44"], ["IE", "Irlande", "353"],
  ["CA", "Canada", "1"], ["US", "États-Unis", "1"], ["HT", "Haïti", "509"], ["BR", "Brésil", "55"],
  ["AE", "Émirats arabes unis", "971"], ["IN", "Inde", "91"], ["CN", "Chine", "86"],
] as [string, string, string][]).sort((x, y) => x[1].localeCompare(y[1], "fr"));
const PENDING = (status: string) => !["completed", "settled", "failed", "abandoned"].includes(status);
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
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [checkMsg, setCheckMsg] = useState<{ id: string; text: string; ok: boolean } | null>(null);

  useEffect(() => {
    api<Usage>("/usage").then(setU).catch(() => {});
    api<BillingConfig>("/billing/config").then(setCfg).catch(() => {});
    api<User>("/auth/me").then(setMe).catch(() => {});
    api<PaymentRow[]>("/billing/payments").then(setPayments).catch(() => setPayments([]));
    api<PlanInfo[]>("/plans").then(setPlans).catch(() => setPlans([]));
  }, []);

  /** Relit chez Chariow un paiement resté en attente (si la notification de Chariow n'est jamais arrivée). */
  async function verify(id: string) {
    setChecking(id); setCheckMsg(null);
    try {
      const r = await api<{ status: string; applied: boolean }>(`/billing/payments/${encodeURIComponent(id)}`);
      setCheckMsg(r.applied
        ? { id, ok: true, text: "Paiement confirmé : votre pass est actif." }
        : ["failed", "abandoned"].includes(r.status)
          ? { id, ok: false, text: "Chariow indique que ce paiement n'a pas abouti." }
          : { id, ok: false, text: "Chariow n'a pas encore confirmé ce paiement. Réessayez dans quelques minutes." });
      api<PaymentRow[]>("/billing/payments").then(setPayments).catch(() => {});
      if (r.applied) {
        api<Usage>("/usage").then(setU).catch(() => {});
        api<BillingConfig>("/billing/config").then(setCfg).catch(() => {});
      }
    } catch (e) {
      setCheckMsg({ id, ok: false, text: e instanceof Error ? e.message : "Vérification impossible pour le moment." });
    } finally { setChecking(null); }
  }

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

  return (
    <div className="space-y-6">
      <PageHeader icon="card" title="Offre et paiement"
        lede={<>Les offres payantes sont des pass prépayés : vous payez une durée (Mobile Money, carte… selon votre pays), sans
          prélèvement automatique. À l&apos;échéance, l&apos;espace repasse en offre gratuite ; rachetez un pass pour prolonger.</>} />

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

      {cfg?.enabled && !offer && plans && plans.length > 0 && (
        <section aria-label="Pass disponibles" className="pt-4">
          <PricingCards plans={plans} offers={cfg.offers} current={u?.plan} cta={(plan, o, hi) => {
            if (plan === "FREE") {
              return <p className={`py-2.5 text-center text-sm ${hi ? "text-blue-100/80" : "text-gray-500"}`}>
                {u?.plan === "FREE" ? "Votre offre actuelle" : "Appliquée à la fin de votre pass"}</p>;
            }
            return (
              <button type="button" disabled={!cfg.is_owner || !o} onClick={() => { if (o) { setOffer(o); setError(null); } }}
                      className={`btn w-full py-2.5 ${hi ? "btn-primary" : "btn-night"}`}>
                {u?.plan === plan ? "Prolonger mon pass" : "Choisir cette offre"}
              </button>
            );
          }} />
          {!cfg.is_owner && <p className="mt-6 text-sm text-gray-500">Seul le propriétaire de l&apos;espace peut acheter un pass.</p>}
          {u && u.plan !== "FREE" && <p className="mt-6 text-xs text-gray-500">Racheter le pass de votre offre actuelle ajoute sa durée à la date de fin. Passer à une autre offre démarre la nouvelle période dès le paiement, et le temps restant de votre offre actuelle y est ajouté au prorata du prix : rien n&apos;est perdu.</p>}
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
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">Prénom</span>
              <input name="first_name" required maxLength={50} defaultValue={first} className="input" autoComplete="given-name" /></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">Nom</span>
              <input name="last_name" required maxLength={50} defaultValue={rest.join(" ")} className="input" autoComplete="family-name" /></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">Pays</span>
              <select name="phone_country" defaultValue="CI" className="input">{COUNTRIES.map(([c, l, d]) => <option key={c} value={c}>{l} (+{d})</option>)}</select></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">Téléphone</span>
              <input name="phone_number" required inputMode="numeric" pattern="[0-9 ]{6,20}" className="input" placeholder="Numéro sans l'indicatif" autoComplete="tel-national" /></label>
          </div>
          <p className="text-xs text-gray-500">Le pays détermine les moyens de paiement proposés par Chariow : Mobile Money, carte bancaire ou autre selon
            les pays. Le numéro accompagne votre commande, que vous payiez par Mobile Money ou par carte.</p>
          {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary rounded-full px-5" disabled={busy}>{busy ? "Redirection vers Chariow…" : "Payer avec Chariow"}</button>
            <p className="text-xs text-gray-500">En payant, vous acceptez les <Link href="/conditions" target="_blank" className="text-electric hover:underline">conditions générales de vente</Link> (pass prépayé, sans renouvellement automatique).</p>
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
                    <td className="px-3 py-3">{PLAN_INFO[p.plan]?.label ?? p.plan} - {p.days} jours</td>
                    <td className="tabular px-3 py-3 text-right">{p.amount ?? "-"}</td>
                    <td className="px-3 py-3">
                      <span className={["completed", "settled"].includes(p.status) ? "text-signal" : ["failed", "abandoned"].includes(p.status) ? "text-alerte" : "text-ambre"}>{STATUS[p.status] ?? p.status}</span>
                      {PENDING(p.status) && p.sale_id && (
                        <button type="button" onClick={() => verify(p.id)} disabled={checking !== null}
                                className="ml-3 text-xs font-medium text-electric underline-offset-2 hover:underline disabled:opacity-50">
                          {checking === p.id ? "Vérification…" : "Vérifier"}
                        </button>
                      )}
                      {checkMsg?.id === p.id && <p role="status" className={`mt-1 text-xs ${checkMsg.ok ? "text-signal" : "text-gray-600"}`}>{checkMsg.text}</p>}
                    </td>
                    <td className="px-5 py-3">{p.period_end ? new Date(p.period_end).toLocaleDateString("fr-FR") : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-5 pb-4 text-xs text-gray-500">Les reçus de paiement sont envoyés par Chariow à l&apos;adresse e-mail de votre compte.
          Vous avez payé mais le pass n&apos;apparaît pas ? Cliquez sur « Vérifier » à côté du paiement en attente.</p>
      </section>
    </div>
  );
}
