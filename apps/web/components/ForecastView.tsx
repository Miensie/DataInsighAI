"use client";
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Warn } from "@/components/ResultBits";
import { tr, trf, nf as localeTag } from "@/lib/i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
const nf = new Intl.NumberFormat(localeTag(), { maximumFractionDigits: 1 });
const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? nf.format(v) : "-");
const pc = (v: number | null | undefined) => (typeof v === "number" ? `${v >= 0 ? "+" : ""}${nf.format(v)} %` : "-");
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeTag(), { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const UNIT: Record<string, string> = { D: "jours", W: "semaines", M: "mois", Q: "trimestres", Y: tr("années") };

/** Prévision : courbe observée, prévision en pointillés et bande d'incertitude, puis lecture en clair. */
export default function ForecastView({ r }: { r: any }) {
  const last = r.history[r.history.length - 1];
  const data = [
    // le dernier point observé sert aussi de départ à la prévision : les deux courbes se raccordent
    ...r.history.map((p: any) => (p === last ? { date: p.date, observe: p.value, prevision: p.value, bande: [p.value, p.value] }
                                              : { date: p.date, observe: p.value })),
    ...r.forecast.map((p: any) => ({ date: p.date, prevision: p.mean, bande: [p.lower, p.upper] })),
  ];
  const level = Math.round(100 * (r.confidence ?? 0.95));
  const sm = r.summary ?? {};
  const bt = r.backtest;
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-ink">
        {tr("Sur les")} <strong>{r.horizon}{tr(" prochains ")}{UNIT[r.frequency] ?? tr("périodes")}</strong>, {trf("« {0} » devrait atteindre en moyenne", r.value)}{" "}
        <strong>{n(sm.forecast_mean)}</strong> {tr("par période (")}{r.aggregation === "sum" ? tr("somme") : tr("moyenne")} {r.frequency_label}{tr("), contre")}{" "}
        {n(sm.recent_mean)} {tr("sur les")} {r.horizon}{tr(" derniers, soit ")}<strong>{pc(sm.change_percent)}</strong>.
        {r.aggregation === "sum" && <> {tr("Total prévu sur la période :")} {n(sm.forecast_total)}.</>}
      </p>
      <div className="h-72 w-full">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="#edf1f7" />
            <XAxis dataKey="date" tickFormatter={day} minTickGap={36} tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={(v) => n(v)} tick={{ fontSize: 11 }} width={64} />
            <Tooltip labelFormatter={(l) => day(String(l))}
                     formatter={(v: any, name: any) => [Array.isArray(v) ? `${n(v[0])} à ${n(v[1])}` : n(v), name]} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Area dataKey="bande" name={`Intervalle ${level} %`} stroke="none" fill="#2f6bff" fillOpacity={0.15} isAnimationActive={false} />
            <Line dataKey="observe" name="Observé" stroke="#0b1f4b" strokeWidth={1.8} dot={false} isAnimationActive={false} />
            <Line dataKey="prevision" name="Prévision" stroke="#2f6bff" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-xl bg-surface p-3"><p className="text-xs text-gray-500">{tr("Modèle retenu")}</p><p className="mt-0.5 text-ink">{r.model}</p></div>
        <div className="rounded-xl bg-surface p-3"><p className="text-xs text-gray-500">{tr("Historique utilisé")}</p><p className="mt-0.5 text-ink">{r.n_periods} {tr("périodes (")}{r.frequency_label})</p></div>
        <div className="rounded-xl bg-surface p-3"><p className="text-xs text-gray-500">{tr("Fiabilité sur le passé récent")}</p>
          <p className="mt-0.5 text-ink">{bt ? <>{tr("Erreur moyenne")} {bt.mape_percent != null ? `${nf.format(bt.mape_percent)} %` : n(bt.mae)}
            {bt.improvement_percent != null && <>, {bt.improvement_percent > 0 ? trf("{0} % plus précis", nf.format(bt.improvement_percent)) : tr("pas plus précis")} {tr("qu'une prévision naïve")}</>}</> : tr("non mesurable (historique trop court)")}</p></div>
      </div>
      {r.warnings?.length > 0 && (
        <Warn items={r.warnings} />
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-gray-600">{tr("Valeurs prévues (")}{r.forecast.length})</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">{tr("Période")}</th><th className="py-1 pr-4">{tr("Prévision")}</th><th className="py-1 pr-4">{tr("Borne basse")}</th><th className="py-1 pr-4">{tr("Borne haute")}</th></tr></thead>
            <tbody>{r.forecast.map((p: any) => (
              <tr key={p.date} className="border-b last:border-0"><td className="py-1 pr-4">{day(p.date)}</td><td className="tabular py-1 pr-4">{n(p.mean)}</td><td className="tabular py-1 pr-4">{n(p.lower)}</td><td className="tabular py-1 pr-4">{n(p.upper)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </details>
      <p className="text-xs text-gray-500">{tr("Une prévision prolonge les tendances et les saisons observées : elle ne connaît pas les événements à venir (promotion, rupture, nouveau client). L'intervalle donne la zone où la valeur réelle devrait tomber dans")} {level} {tr("% des cas si le passé se répète.")}</p>
    </div>
  );
}
