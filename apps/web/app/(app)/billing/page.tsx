"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, post, type Usage, type User } from "@/lib/api";
import PricingCards, { type PlanInfo, type PublicOffer } from "@/components/PricingCards";
import PageHeader from "@/components/PageHeader";
import { tr, trf, nf } from "@/lib/i18n";

type Offer = PublicOffer;
type BillingConfig = { enabled: boolean; is_owner: boolean; plan: string; plan_expires_at: string | null; offers: Offer[] };
type PaymentRow = { id: string; offer_id: string; plan: string; days: number; status: string; amount: string | null; sale_id: string | null; created_at: string; period_end: string | null };

const PLAN_INFO: Record<string, { label: string; pitch: string }> = {
  STARTER: { label: tr("Starter"), pitch: tr("Tests de comparaison, régressions, cartes de contrôle et capabilité, export de rapports.") },
  PROFESSIONAL: { label: tr("Professional"), pitch: tr("Tout Starter, plus ACP, PLS, classifications, prévisions, Machine Learning et plans d'expériences.") },
  BUSINESS: { label: tr("Business"), pitch: tr("Tout Professional, plus étude R&R, validation de méthode, quotas les plus élevés et travail en équipe (jusqu'à 5 membres).") },
};
// Pays et indicatifs : Chariow choisit les moyens de paiement proposés (Mobile Money, carte…) selon le pays du client.
const COUNTRIES: [string, string, string][] = ([
  ["CI", tr("Côte d'Ivoire"), "225"], ["SN", tr("Sénégal"), "221"], ["BF", tr("Burkina Faso"), "226"], ["ML", tr("Mali"), "223"],
  ["BJ", tr("Bénin"), "229"], ["TG", tr("Togo"), "228"], ["NE", tr("Niger"), "227"], ["GN", tr("Guinée"), "224"],
  ["CM", tr("Cameroun"), "237"], ["GA", tr("Gabon"), "241"], ["CD", tr("RD Congo"), "243"], ["CG", tr("Congo"), "242"],
  ["TD", tr("Tchad"), "235"], ["CF", tr("Centrafrique"), "236"], ["MR", tr("Mauritanie"), "222"], ["MG", tr("Madagascar"), "261"],
  ["RW", tr("Rwanda"), "250"], ["BI", tr("Burundi"), "257"], ["DJ", tr("Djibouti"), "253"], ["KM", tr("Comores"), "269"],
  ["MA", tr("Maroc"), "212"], ["DZ", tr("Algérie"), "213"], ["TN", tr("Tunisie"), "216"], ["EG", tr("Égypte"), "20"],
  ["NG", tr("Nigeria"), "234"], ["GH", tr("Ghana"), "233"], ["KE", tr("Kenya"), "254"], ["ZA", tr("Afrique du Sud"), "27"],
  ["FR", tr("France"), "33"], ["BE", tr("Belgique"), "32"], ["CH", tr("Suisse"), "41"], ["LU", tr("Luxembourg"), "352"],
  ["DE", tr("Allemagne"), "49"], ["ES", tr("Espagne"), "34"], ["IT", tr("Italie"), "39"], ["PT", tr("Portugal"), "351"],
  ["NL", "Pays-Bas", "31"], ["GB", "Royaume-Uni", "44"], ["IE", tr("Irlande"), "353"],
  ["CA", tr("Canada"), "1"], ["US", tr("États-Unis"), "1"], ["HT", tr("Haïti"), "509"], ["BR", tr("Brésil"), "55"],
  ["AE", tr("Émirats arabes unis"), "971"], ["IN", tr("Inde"), "91"], ["CN", tr("Chine"), "86"],
] as [string, string, string][]).sort((x, y) => x[1].localeCompare(y[1], "fr"));
const PENDING = (status: string) => !["completed", "settled", "failed", "abandoned"].includes(status);
const STATUS: Record<string, string> = {
  initiated: tr("Créé"), awaiting_payment: tr("En attente de paiement"), completed: tr("Payé"), settled: tr("Payé"),
  failed: tr("Échec"), abandoned: tr("Abandonné"), payment: tr("En attente de paiement"),
};
const date = (iso: string) => new Date(iso).toLocaleDateString(nf(), { day: "numeric", month: "long", year: "numeric" });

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
        ? { id, ok: true, text: tr("Paiement confirmé : votre pass est actif.") }
        : ["failed", "abandoned"].includes(r.status)
          ? { id, ok: false, text: tr("Chariow indique que ce paiement n'a pas abouti.") }
          : { id, ok: false, text: tr("Chariow n'a pas encore confirmé ce paiement. Réessayez dans quelques minutes.") });
      api<PaymentRow[]>("/billing/payments").then(setPayments).catch(() => {});
      if (r.applied) {
        api<Usage>("/usage").then(setU).catch(() => {});
        api<BillingConfig>("/billing/config").then(setCfg).catch(() => {});
      }
    } catch (e) {
      setCheckMsg({ id, ok: false, text: e instanceof Error ? e.message : tr("Vérification impossible pour le moment.") });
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
    } catch (err) { setError(err instanceof Error ? err.message : tr("Erreur")); setBusy(false); }
  }

  const end = cfg?.plan_expires_at ? new Date(cfg.plan_expires_at) : null;
  const daysLeft = end ? Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86400000)) : null;
  const [first = "", ...rest] = (me?.full_name ?? "").trim().split(/\s+/);

  return (
    <div className="space-y-6">
      <PageHeader icon="card" title={tr("Offre et paiement")}
        lede={<>{tr("Les offres payantes sont des pass prépayés : vous payez une durée (Mobile Money, carte… selon votre pays), sans prélèvement automatique. À l'échéance, l'espace repasse en offre gratuite ; rachetez un pass pour prolonger.")}</>} />

      {u && (
        <section className="card flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-gray-500">{tr("Offre actuelle")}</p>
            <p className="display text-3xl text-night">{u.plan.charAt(0) + u.plan.slice(1).toLowerCase()}</p>
            {end && <p className="mt-1 text-sm text-gray-600">{tr("Valable jusqu'au")} {date(end.toISOString())} ({trf(daysLeft === 1 ? "{0} jour restant" : "{0} jours restants", daysLeft)})</p>}
          </div>
          {daysLeft !== null && daysLeft <= 7 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{tr("Votre pass arrive à échéance : rachetez-en un pour éviter le retour à l'offre gratuite.")}</p>}
        </section>
      )}

      {cfg && !cfg.enabled && <p className="text-sm text-gray-500">{tr("Le paiement en ligne n'est pas encore activé sur ce serveur.")}</p>}

      {cfg?.enabled && !offer && plans && plans.length > 0 && (
        <section aria-label={tr("Pass disponibles")} className="pt-4">
          <PricingCards plans={plans} offers={cfg.offers} current={u?.plan} cta={(plan, o, hi) => {
            if (plan === "FREE") {
              return <p className={`py-2.5 text-center text-sm ${hi ? "text-blue-100/80" : "text-gray-500"}`}>
                {u?.plan === "FREE" ? tr("Votre offre actuelle") : tr("Appliquée à la fin de votre pass")}</p>;
            }
            return (
              <button type="button" disabled={!cfg.is_owner || !o} onClick={() => { if (o) { setOffer(o); setError(null); } }}
                      className={`btn w-full py-2.5 ${hi ? "btn-primary" : "btn-night"}`}>
                {u?.plan === plan ? tr("Prolonger mon pass") : tr("Choisir cette offre")}
              </button>
            );
          }} />
          {!cfg.is_owner && <p className="mt-6 text-sm text-gray-500">{tr("Seul le propriétaire de l'espace peut acheter un pass.")}</p>}
          {u && u.plan !== "FREE" && <p className="mt-6 text-xs text-gray-500">{tr("Racheter le pass de votre offre actuelle ajoute sa durée à la date de fin. Passer à une autre offre démarre la nouvelle période dès le paiement, et le temps restant de votre offre actuelle y est ajouté au prorata du prix : rien n'est perdu.")}</p>}
        </section>
      )}

      {offer && (
        <form onSubmit={pay} className="card anim-fade max-w-xl space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-night">{offer.label}</h2>
            <span className="tabular font-semibold text-night">{offer.price}</span>
          </div>
          <p className="text-sm text-gray-600">{tr("Ces informations sont transmises à Chariow pour le paiement. Le reçu sera envoyé à")} {me?.email}.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Prénom")}</span>
              <input name="first_name" required maxLength={50} defaultValue={first} className="input" autoComplete="given-name" /></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Nom")}</span>
              <input name="last_name" required maxLength={50} defaultValue={rest.join(" ")} className="input" autoComplete="family-name" /></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Pays")}</span>
              <select name="phone_country" defaultValue="CI" className="input">{COUNTRIES.map(([c, l, d]) => <option key={c} value={c}>{l} (+{d})</option>)}</select></label>
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Téléphone")}</span>
              <input name="phone_number" required inputMode="numeric" pattern="[0-9 ]{6,20}" className="input" placeholder={tr("Numéro sans l'indicatif")} autoComplete="tel-national" /></label>
          </div>
          <p className="text-xs text-gray-500">{tr("Le pays détermine les moyens de paiement proposés par Chariow : Mobile Money, carte bancaire ou autre selon les pays. Le numéro accompagne votre commande, que vous payiez par Mobile Money ou par carte.")}</p>
          {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary rounded-full px-5" disabled={busy}>{busy ? tr("Redirection vers Chariow…") : tr("Payer avec Chariow")}</button>
            <p className="text-xs text-gray-500">{tr("En payant, vous acceptez les")} <Link href="/conditions" target="_blank" className="text-electric hover:underline">{tr("conditions générales de vente")}</Link> {tr("(pass prépayé, sans renouvellement automatique).")}</p>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setOffer(null)}>{tr("Annuler")}</button>
          </div>
        </form>
      )}

      <section className="card p-0">
        <h2 className="px-5 pt-5 font-semibold text-night">{tr("Historique des paiements")}</h2>
        {payments === null ? <p className="px-5 pb-5 pt-2 text-sm text-gray-500">{tr("Chargement…")}</p>
          : payments.length === 0 ? <p className="px-5 pb-5 pt-2 text-sm text-gray-500">{tr("Aucun paiement pour l'instant.")}</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="px-5 py-2 font-medium">{tr("Date")}</th><th className="px-3 py-2 font-medium">{tr("Pass")}</th>
                <th className="px-3 py-2 text-right font-medium">{tr("Montant")}</th><th className="px-3 py-2 font-medium">{tr("Statut")}</th><th className="px-5 py-2 font-medium">{tr("Valable jusqu'au")}</th>
              </tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-5 py-3">{new Date(p.created_at).toLocaleDateString(nf())}</td>
                    <td className="px-3 py-3">{PLAN_INFO[p.plan]?.label ?? p.plan} - {p.days}{tr(" jours")}</td>
                    <td className="tabular px-3 py-3 text-right">{p.amount ?? "-"}</td>
                    <td className="px-3 py-3">
                      <span className={["completed", "settled"].includes(p.status) ? "text-signal" : ["failed", "abandoned"].includes(p.status) ? "text-alerte" : "text-ambre"}>{STATUS[p.status] ?? p.status}</span>
                      {PENDING(p.status) && p.sale_id && (
                        <button type="button" onClick={() => verify(p.id)} disabled={checking !== null}
                                className="ml-3 text-xs font-medium text-electric underline-offset-2 hover:underline disabled:opacity-50">
                          {checking === p.id ? tr("Vérification…") : tr("Vérifier")}
                        </button>
                      )}
                      {checkMsg?.id === p.id && <p role="status" className={`mt-1 text-xs ${checkMsg.ok ? "text-signal" : "text-gray-600"}`}>{checkMsg.text}</p>}
                    </td>
                    <td className="px-5 py-3">{p.period_end ? new Date(p.period_end).toLocaleDateString(nf()) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-5 pb-4 text-xs text-gray-500">{tr("Les reçus de paiement sont envoyés par Chariow à l'adresse e-mail de votre compte. Vous avez payé mais le pass n'apparaît pas ? Cliquez sur « Vérifier » à côté du paiement en attente.")}</p>
      </section>
    </div>
  );
}
