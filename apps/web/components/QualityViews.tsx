"use client";
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const nf = (d = 3) => new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: d });
const n = (v: number | null | undefined, d = 4) => (typeof v === "number" && Number.isFinite(v) ? nf(d).format(v) : "—");
const RED = "#c0392b";
const NIGHT = "#0b1f4b";
const BLUE = "#2f6bff";

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-xl bg-surface p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`tabular mt-0.5 text-lg font-semibold ${tone === "good" ? "text-signal" : tone === "bad" ? "text-alerte" : "text-ink"}`}>{value}</p>
    </div>
  );
}

function Warn({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-800" role="note">{items.map((w) => <li key={w}>⚠ {w}</li>)}</ul>;
}

/** Une carte de Shewhart : valeurs, ligne centrale, limites (qui peuvent varier avec la taille des sous-groupes), signaux. */
function Chart({ title, points, signals = true, height = 260 }: { title: string; points: any[]; signals?: boolean; height?: number }) {
  const data = points.map((p, i) => ({ ...p, i: i + 1, signal: signals && p.rules?.length ? p.value : null }));
  return (
    <div>
      <h4 className="mb-1 text-sm font-medium text-night">{title}</h4>
      <div style={{ height }} className="w-full">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="#edf1f7" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={20} />
            <YAxis tick={{ fontSize: 11 }} width={64} domain={["auto", "auto"]} tickFormatter={(v) => n(v)} />
            <Tooltip formatter={(v: any, name: any) => [n(v), name]}
                     labelFormatter={(l, p: any) => `${l}${p?.[0]?.payload?.rules?.length ? ` — règle(s) ${p[0].payload.rules.join(", ")}` : ""}`} />
            <Line type="stepAfter" dataKey="ucl" name="LSC" stroke={RED} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            <Line type="stepAfter" dataKey="lcl" name="LIC" stroke={RED} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            <Line type="stepAfter" dataKey="cl" name="Ligne centrale" stroke={BLUE} dot={false} isAnimationActive={false} />
            <Line dataKey="value" name="Valeur" stroke={NIGHT} strokeWidth={1.5} dot={{ r: 2.5 }} isAnimationActive={false} />
            {signals && <Scatter dataKey="signal" name="Signal" fill={RED} isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function ControlChartView({ r }: { r: any }) {
  return (
    <div className="space-y-4">
      <p className={`rounded-xl p-3 text-sm ${r.in_control ? "bg-signal/10 text-ink" : "bg-red-50 text-red-900"}`}>{r.interpretation}</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Carte" value={<span className="text-sm font-medium">{r.chart_name}</span>} />
        <Stat label="Ligne centrale" value={n(r.center)} />
        <Stat label="σ estimé" value={n(r.sigma)} />
        <Stat label="Points hors limites" value={r.out_of_limits} tone={r.out_of_limits ? "bad" : "good"} />
      </div>
      <Chart title={r.chart_name} points={r.points} />
      {r.secondary && <Chart title={r.secondary.name} points={r.secondary.points} signals={false} height={180} />}
      {r.signals?.length > 0 && (
        <div>
          <h4 className="mb-1 text-sm font-medium text-night">Signaux (règles de Nelson)</h4>
          <ul className="space-y-1 text-sm text-gray-700">
            {r.signals.map((s: any) => (
              <li key={s.rule}><strong>Règle {s.rule}</strong> : {s.description}. Points : {s.points.slice(0, 12).join(", ")}{s.points.length > 12 ? "…" : ""}</li>
            ))}
          </ul>
        </div>
      )}
      <Warn items={r.warnings} />
    </div>
  );
}

export function CapabilityView({ r }: { r: any }) {
  const e: number[] = r.histogram.edges, c: number[] = r.histogram.counts;
  const w = e[1] - e[0];
  const total = c.reduce((a, b) => a + b, 0);
  const dens = (x: number) => Math.exp(-0.5 * ((x - r.mean) / r.sigma_overall) ** 2) / (r.sigma_overall * Math.sqrt(2 * Math.PI));
  const data = c.map((k, i) => { const x = (e[i] + e[i + 1]) / 2; return { x, count: k, normal: dens(x) * total * w }; });
  const tone = (v: number | null) => (v == null ? undefined : v >= 1.33 ? "good" : v < 1 ? "bad" : undefined);
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink">{r.interpretation}</p>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Cp" value={n(r.cp, 3)} tone={tone(r.cp)} />
        <Stat label="Cpk" value={n(r.cpk, 3)} tone={tone(r.cpk)} />
        <Stat label="Pp" value={n(r.pp, 3)} tone={tone(r.pp)} />
        <Stat label="Ppk" value={n(r.ppk, 3)} tone={tone(r.ppk)} />
        <Stat label="Niveau sigma (3 × Cpk)" value={n(r.sigma_level, 3)} />
        <Stat label="PPM attendus" value={n(r.expected_ppm.total, 3)} />
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 16, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="#edf1f7" />
            <XAxis dataKey="x" type="number" domain={[Math.min(e[0], r.lsl ?? e[0]), Math.max(e[e.length - 1], r.usl ?? e[e.length - 1])]}
                   tickFormatter={(v) => n(v)} tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} width={40} />
            <Tooltip formatter={(v: any, name: any) => [n(v), name]} labelFormatter={(l) => n(Number(l))} />
            <Bar dataKey="count" name="Mesures" fill={BLUE} fillOpacity={0.35} barSize={Math.max(4, 480 / data.length)} isAnimationActive={false} />
            <Line dataKey="normal" name="Loi normale" stroke={NIGHT} dot={false} isAnimationActive={false} />
            {r.lsl != null && <ReferenceLine x={r.lsl} stroke={RED} strokeDasharray="5 4" label={{ value: "LSL", fontSize: 11, position: "top" }} />}
            {r.usl != null && <ReferenceLine x={r.usl} stroke={RED} strokeDasharray="5 4" label={{ value: "USL", fontSize: 11, position: "top" }} />}
            {r.target != null && <ReferenceLine x={r.target} stroke={NIGHT} strokeDasharray="2 3" label={{ value: "Cible", fontSize: 11, position: "top" }} />}
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-gray-500">
        {r.n} mesures, moyenne {n(r.mean)}. σ intra = {n(r.sigma_within)} ({r.within_method}) pour Cp et Cpk ; σ global = {n(r.sigma_overall)} pour
        Pp et Ppk. Hors spécification observés : {r.observed.below} sous la LSL, {r.observed.above} au-dessus de la USL.
        Normalité (Shapiro-Wilk) : p = {n(r.normality.p_value, 3)}.
      </p>
      <Warn items={r.warnings} />
    </div>
  );
}

export function ParetoView({ r }: { r: any }) {
  const items = r.items.slice(0, 20);
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink">{r.interpretation}</p>
      <div className="h-72 w-full">
        <ResponsiveContainer>
          <ComposedChart data={items} margin={{ top: 8, right: 8, bottom: 40, left: 4 }}>
            <CartesianGrid stroke="#edf1f7" />
            <XAxis dataKey="category" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" interval={0} />
            <YAxis yAxisId="v" tick={{ fontSize: 11 }} width={56} tickFormatter={(v) => n(v)} />
            <YAxis yAxisId="c" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} width={40} tickFormatter={(v) => `${v} %`} />
            <Tooltip formatter={(v: any, name: any) => [name === "Cumul" ? `${n(v, 3)} %` : n(v), name]} />
            <Bar yAxisId="v" dataKey="value" name={r.weight ? `Total de ${r.weight}` : "Nombre"} isAnimationActive={false}>
              {items.map((it: any) => <Cell key={it.category} fill={it.vital ? BLUE : "#b8c4d6"} />)}
            </Bar>
            <Line yAxisId="c" dataKey="cumulative_percent" name="Cumul" stroke={NIGHT} dot={{ r: 2.5 }} isAnimationActive={false} />
            <ReferenceLine yAxisId="c" y={100 * r.threshold} stroke={RED} strokeDasharray="5 4" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">Catégorie</th><th className="py-1 pr-4">{r.weight ? `Total de ${r.weight}` : "Nombre"}</th><th className="py-1 pr-4">Part</th><th className="py-1 pr-4">Cumul</th></tr></thead>
          <tbody>{r.items.map((it: any) => (
            <tr key={it.category} className={`border-b last:border-0 ${it.vital ? "font-medium" : "text-gray-600"}`}>
              <td className="py-1 pr-4">{it.category}</td><td className="tabular py-1 pr-4">{n(it.value)}</td>
              <td className="tabular py-1 pr-4">{n(it.percent, 3)} %</td><td className="tabular py-1 pr-4">{n(it.cumulative_percent, 3)} %</td>
            </tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
