"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import CountUp from "@/components/CountUp";
import Icon, { type IconName } from "@/components/Icons";
import PageHeader from "@/components/PageHeader";
import { api, post, type Usage, type User } from "@/lib/api";

type Row = { organization: string; email: string; plan: string; plan_expires_at: string | null };
type Overview = {
  generated_at: string; currency_note: string;
  signups: { users: number; workspaces: number; last_7_days: number; last_30_days: number; by_week: { week: string; count: number }[] };
  activation: { users_with_analysis: number; share_users_with_analysis: number; funnel: { step: string; count: number }[] };
  sales: { count: number; amount: number; buyers: number; by_plan: { plan: string; count: number }[];
    by_month: { month: string; count: number; amount: number; renewals: number }[];
    recent: { date: string; email: string; organization: string; plan: string; days: number; amount: number | null; amount_text: string; renewal: boolean }[] };
  renewals: { buyers: number; renewed: number; rate: number; renewal_sales: number; active_passes: number;
    expiring_7_days: Row[]; lapsed: (Row & { last_plan: string; last_purchase: string })[] };
  recent_signups: { email: string; name: string; date: string; plan: string; analyses: number }[];
};

const fr = (v: number) => v.toLocaleString("fr-FR");
const pct = (v: number) => `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const planName = (p: string) => p.charAt(0) + p.slice(1).toLowerCase();
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const weekLabel = (w: string) => new Date(w).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

function Kpi({ icon, tone, label, value, sub }: { icon: IconName; tone: string; label: string; value: React.ReactNode; sub: React.ReactNode }) {
  return (
    <div className="lift rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_14px_40px_-32px_rgba(11,31,75,.5)]">
      <span className={`grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br text-white ${tone}`}><Icon name={icon} className="h-5 w-5" /></span>
      <p className="mt-4 text-sm text-gray-500">{label}</p>
      <p className="mt-0.5 text-3xl font-extrabold text-night">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{sub}</p>
    </div>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="px-5 pb-5 text-sm text-gray-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-left text-sm">
        <thead><tr className="border-y border-gray-100">{head.map((h) => <th key={h} className="px-5 py-2.5">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b last:border-0">{r.map((c, j) => <td key={j} className="px-5 py-2.5">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const [me, setMe] = useState<User | null>(null);
  const [o, setO] = useState<Overview | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => {
    api<Overview>("/admin/overview").then(setO).catch((e) => setError(e instanceof Error ? e.message : "Erreur"));
    api<Usage>("/usage").then(setUsage).catch(() => {});
  };
  useEffect(() => {
    api<User>("/auth/me").then((u) => { setMe(u); if (u.is_admin) load(); else router.replace("/dashboard"); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function setPlan(plan: string) {
    setBusy(plan); setError(null);
    try { await post("/admin/my-plan", { plan }); api<Usage>("/usage").then(setUsage); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(null); }
  }

  if (!me?.is_admin) return <span className="compute-bars" aria-label="Chargement"><span /><span /><span /></span>;
  const first = o?.activation.funnel[0]?.count || 0;

  return (
    <div className="space-y-7">
      <PageHeader icon="shield" title="Suivi administrateur"
        lede="Inscriptions, activation, ventes et renouvellements. Votre propre espace (et celui des autres administrateurs) n'est pas compté.">
        {o && <span className="rounded-full bg-white/10 px-3.5 py-1.5 text-sm">Mis à jour le {new Date(o.generated_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>}
        <button type="button" onClick={load} className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-night hover:bg-blue-50">Actualiser</button>
      </PageHeader>

      <section className="card p-6" aria-labelledby="test-title">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#7c5cff]/10 text-[#7c5cff]"><Icon name="wand" className="h-5 w-5" /></span>
            <div>
              <h2 id="test-title" className="font-bold text-night">Tester les offres sans payer</h2>
              <p className="text-sm text-gray-600">Passe votre espace sur l&apos;offre choisie, sans paiement et sans échéance. Revenez sur Free pour voir ce que voit un nouvel inscrit.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Offre de votre espace">
            {["FREE", "STARTER", "PROFESSIONAL", "BUSINESS"].map((p) => {
              const on = usage?.plan === p;
              return (
                <button key={p} type="button" role="radio" aria-checked={on} disabled={busy !== null} onClick={() => setPlan(p)}
                        className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${on ? "border-electric bg-electric text-white shadow-[0_10px_24px_-12px_rgba(47,107,255,.9)]" : "border-gray-200 bg-white text-ink hover:border-electric/60 hover:text-electric"}`}>
                  {busy === p ? "…" : planName(p)}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
      {!o && !error && <span className="compute-bars" aria-label="Chargement"><span /><span /><span /></span>}

      {o && (<>
        <section className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-label="Chiffres clés">
          <Kpi icon="people" tone="from-electric to-[#5b8cff]" label="Inscrits" value={<CountUp value={o.signups.users} duration={900} />}
               sub={<>+{fr(o.signups.last_7_days)} sur 7 jours, +{fr(o.signups.last_30_days)} sur 30 jours</>} />
          <Kpi icon="chart" tone="from-signal to-[#3cc49c]" label="Ont lancé une analyse" value={pct(o.activation.share_users_with_analysis)}
               sub={<>{fr(o.activation.users_with_analysis)} inscrit(s) sur {fr(o.signups.users)}</>} />
          <Kpi icon="money" tone="from-[#7c5cff] to-[#a08bff]" label="Ventes" value={<>{fr(o.sales.amount)} <span className="text-base font-semibold text-gray-500">FCFA</span></>}
               sub={<>{fr(o.sales.count)} pass vendu(s) à {fr(o.sales.buyers)} espace(s)</>} />
          <Kpi icon="repeat" tone="from-ambre to-[#f0b23d]" label="Renouvellement" value={pct(o.renewals.rate)}
               sub={<>{fr(o.renewals.renewed)} espace(s) sur {fr(o.renewals.buyers)} ont racheté ; {fr(o.renewals.active_passes)} pass en cours</>} />
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card min-w-0 p-6">
            <h2 className="font-bold text-night">Inscriptions par semaine</h2>
            <p className="text-sm text-gray-500">12 dernières semaines</p>
            <div className="mt-4 h-60">
              <ResponsiveContainer>
                <BarChart data={o.signups.by_week} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="week" tickFormatter={weekLabel} interval={1} />
                  <YAxis allowDecimals={false} />
                  <Tooltip labelFormatter={(l) => `Semaine du ${weekLabel(String(l))}`} formatter={(v) => [fr(Number(v)), "Inscrits"]} />
                  <Bar dataKey="count" fill="#2f6bff" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="card min-w-0 p-6">
            <h2 className="font-bold text-night">Ventes par mois</h2>
            <p className="text-sm text-gray-500">6 derniers mois, en FCFA ; la partie orange correspond aux renouvellements (en nombre)</p>
            <div className="mt-4 h-60">
              <ResponsiveContainer>
                <BarChart data={o.sales.by_month} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={monthLabel} />
                  <YAxis yAxisId="a" tickFormatter={(v) => fr(Number(v))} />
                  <YAxis yAxisId="n" orientation="right" allowDecimals={false} hide />
                  <Tooltip labelFormatter={(l) => monthLabel(String(l))}
                           formatter={(v, name) => [name === "amount" ? `${fr(Number(v))} FCFA` : fr(Number(v)), name === "amount" ? "Montant" : name === "count" ? "Pass vendus" : "Renouvellements"]} />
                  <Bar yAxisId="a" dataKey="amount" fill="#7c5cff" radius={[6, 6, 0, 0]} />
                  <Bar yAxisId="n" dataKey="renewals" fill="#c98200" radius={[6, 6, 0, 0]} barSize={10} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        <section className="card min-w-0 p-6">
          <h2 className="font-bold text-night">Du compte au paiement</h2>
          <p className="text-sm text-gray-500">Nombre d&apos;espaces à chaque étape, et part par rapport aux espaces créés</p>
          <ol className="mt-5 space-y-3">
            {o.activation.funnel.map((s, i) => {
              const share = first ? s.count / first : 0;
              return (
                <li key={s.step} className="grid grid-cols-[9rem_1fr_6.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_7rem]">
                  <span className="font-medium text-ink">{s.step}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-gray-100">
                    <span className="anim-fill block h-full rounded-full bg-gradient-to-r from-electric to-[#5b8cff]" style={{ width: `${Math.max(share * 100, s.count ? 2 : 0)}%`, animationDelay: `${i * 0.08}s` }} />
                  </span>
                  <span className="tabular text-right text-gray-600"><b className="text-night">{fr(s.count)}</b> ({pct(share)})</span>
                </li>
              );
            })}
          </ol>
          {o.sales.by_plan.length > 0 && (
            <p className="mt-5 flex flex-wrap gap-2 text-sm">
              {o.sales.by_plan.map((b) => <span key={b.plan} className="rounded-full bg-electric/10 px-3 py-1 font-semibold text-electric">{planName(b.plan)} : {fr(b.count)}</span>)}
            </p>
          )}
        </section>

        <div className="grid gap-6 xl:grid-cols-2">
          <section className="card min-w-0 p-0">
            <h2 className="px-5 pb-3 pt-5 font-bold text-night">Dernières ventes</h2>
            <Table empty="Aucune vente pour l'instant." head={["Client", "Pass", "Montant"]}
                   rows={o.sales.recent.map((s) => [<span key="c"><span className="block font-semibold text-ink">{s.organization}</span><span className="text-xs text-gray-500">{s.email}</span></span>,
                     <span key="p"><span className="block">{planName(s.plan)}, {s.days} j {s.renewal && <span className="ml-1 rounded-full bg-ambre/15 px-2 py-0.5 text-xs font-semibold text-ambre">renouvellement</span>}</span><span className="text-xs text-gray-500">{day(s.date)}</span></span>,
                     <span key="m" className="whitespace-nowrap font-semibold text-night">{s.amount_text || (s.amount != null ? `${fr(s.amount)} FCFA` : "-")}</span>])} />
          </section>
          <section className="card min-w-0 p-0">
            <h2 className="px-5 pb-3 pt-5 font-bold text-night">Pass qui se terminent sous 7 jours</h2>
            <Table empty="Aucun pass ne se termine cette semaine." head={["Client", "Offre", "Fin du pass"]}
                   rows={o.renewals.expiring_7_days.map((r) => [<span key="c"><span className="block font-semibold text-ink">{r.organization}</span><span className="text-xs text-gray-500">{r.email}</span></span>,
                     planName(r.plan), r.plan_expires_at ? day(r.plan_expires_at) : "-"])} />
            <h2 className="border-t border-gray-100 px-5 pb-3 pt-5 font-bold text-night">Clients revenus à l&apos;offre gratuite</h2>
            <Table empty="Aucun client n'a laissé expirer son pass." head={["Client", "Dernier pass", "Acheté le"]}
                   rows={o.renewals.lapsed.map((r) => [<span key="c"><span className="block font-semibold text-ink">{r.organization}</span><span className="text-xs text-gray-500">{r.email}</span></span>,
                     planName(r.last_plan), day(r.last_purchase)])} />
          </section>
        </div>

        <section className="card min-w-0 p-0">
          <h2 className="px-5 pb-3 pt-5 font-bold text-night">Derniers inscrits</h2>
          <Table empty="Aucun inscrit pour l'instant." head={["Date", "Nom", "E-mail", "Offre", "Analyses"]}
                 rows={o.recent_signups.map((u) => [day(u.date), u.name || "-", u.email, planName(u.plan),
                   <span key="a" className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.analyses ? "bg-signal/10 text-signal" : "bg-gray-100 text-gray-500"}`}>{fr(u.analyses)}</span>])} />
        </section>
        <p className="text-xs text-gray-500">{o.currency_note} Un pass est compté comme vendu quand Chariow a confirmé la vente et que l&apos;offre a été prolongée.</p>
      </>)}
    </div>
  );
}
