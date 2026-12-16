"use client";
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { Interpretation, Warn } from "@/components/ResultBits";
import { tr, trf, nf as localeTag } from "@/lib/i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
const nf = (d = 3) => new Intl.NumberFormat(localeTag(), { maximumSignificantDigits: d });
const n = (v: number | null | undefined, d = 4) => (typeof v === "number" && Number.isFinite(v) ? nf(d).format(v) : "-");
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
                     labelFormatter={(l, p: any) => `${l}${p?.[0]?.payload?.rules?.length ? trf(" - règle(s) {0}", p[0].payload.rules.join(", ")) : ""}`} />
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
      <Interpretation text={r.interpretation} tone={r.in_control ? "good" : "bad"} />
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label={tr("Carte")} value={<span className="text-sm font-medium">{r.chart_name}</span>} />
        <Stat label={tr("Ligne centrale")} value={n(r.center)} />
        <Stat label={tr("σ estimé")} value={n(r.sigma)} />
        <Stat label={tr("Points hors limites")} value={r.out_of_limits} tone={r.out_of_limits ? "bad" : "good"} />
      </div>
      <Chart title={r.chart_name} points={r.points} />
      {r.secondary && <Chart title={r.secondary.name} points={r.secondary.points} signals={false} height={180} />}
      {r.signals?.length > 0 && (
        <div>
          <h4 className="mb-1 text-sm font-medium text-night">{tr("Signaux (règles de Nelson)")}</h4>
          <ul className="space-y-1 text-sm text-gray-700">
            {r.signals.map((s: any) => (
              <li key={s.rule}><strong>{tr("Règle")} {s.rule}</strong> : {s.description}{tr(". Points : ")}{s.points.slice(0, 12).join(", ")}{s.points.length > 12 ? "…" : ""}</li>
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
      <Interpretation text={r.interpretation} />
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={tr("Cp")} value={n(r.cp, 3)} tone={tone(r.cp)} />
        <Stat label={tr("Cpk")} value={n(r.cpk, 3)} tone={tone(r.cpk)} />
        <Stat label={tr("Pp")} value={n(r.pp, 3)} tone={tone(r.pp)} />
        <Stat label={tr("Ppk")} value={n(r.ppk, 3)} tone={tone(r.ppk)} />
        <Stat label={tr("Niveau sigma (3 × Cpk)")} value={n(r.sigma_level, 3)} />
        <Stat label={tr("PPM attendus")} value={n(r.expected_ppm.total, 3)} />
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
        {r.n}{tr(" mesures, moyenne ")}{n(r.mean)}{tr(". σ intra = ")}{n(r.sigma_within)} ({r.within_method}{tr(") pour Cp et Cpk ; σ global =")} {n(r.sigma_overall)} {tr("pour Pp et Ppk. Hors spécification observés :")} {r.observed.below} {tr("sous la LSL,")} {r.observed.above} {tr("au-dessus de la USL. Normalité (Shapiro-Wilk) : p =")} {n(r.normality.p_value, 3)}.
      </p>
      <Warn items={r.warnings} />
    </div>
  );
}

export function ParetoView({ r }: { r: any }) {
  const items = r.items.slice(0, 20);
  return (
    <div className="space-y-4">
      <Interpretation text={r.interpretation} />
      <div className="h-72 w-full">
        <ResponsiveContainer>
          <ComposedChart data={items} margin={{ top: 8, right: 8, bottom: 40, left: 4 }}>
            <CartesianGrid stroke="#edf1f7" />
            <XAxis dataKey="category" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" interval={0} />
            <YAxis yAxisId="v" tick={{ fontSize: 11 }} width={56} tickFormatter={(v) => n(v)} />
            <YAxis yAxisId="c" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} width={40} tickFormatter={(v) => `${v} %`} />
            <Tooltip formatter={(v: any, name: any) => [name === "Cumul" ? `${n(v, 3)} %` : n(v), name]} />
            <Bar yAxisId="v" dataKey="value" name={r.weight ? trf("Total de {0}", r.weight) : tr("Nombre")} isAnimationActive={false}>
              {items.map((it: any) => <Cell key={it.category} fill={it.vital ? BLUE : "#b8c4d6"} />)}
            </Bar>
            <Line yAxisId="c" dataKey="cumulative_percent" name="Cumul" stroke={NIGHT} dot={{ r: 2.5 }} isAnimationActive={false} />
            <ReferenceLine yAxisId="c" y={100 * r.threshold} stroke={RED} strokeDasharray="5 4" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">{tr("Catégorie")}</th><th className="py-1 pr-4">{r.weight ? trf("Total de {0}", r.weight) : tr("Nombre")}</th><th className="py-1 pr-4">{tr("Part")}</th><th className="py-1 pr-4">{tr("Cumul")}</th></tr></thead>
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

const OP_COLORS = ["#0b1f4b", "#2f6bff", "#16a34a", "#d97706", "#9333ea", "#c0392b"];

export function GageRRView({ r }: { r: any }) {
  const ref = r.grr_tolerance_percent ?? r.grr_percent;
  const tone = ref < 10 ? "good" : ref > 30 ? "bad" : undefined;
  const comps = r.components.filter((c: any) => !c.source.startsWith("  ") && c.source !== "Variation totale")
    .map((c: any) => ({ ...c, name: c.source.startsWith("R&R") ? tr("R&R total") : c.source.startsWith("Variation entre") ? tr("Pièces") : c.source.split(" (")[0] }));
  const ops: string[] = Object.keys(r.operator_means);
  const parts: string[] = [...new Set<string>(r.part_operator_means.map((x: any) => x.part))]
    .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  const inter = parts.map((p) => Object.fromEntries([["part", p], ...r.part_operator_means.filter((x: any) => x.part === p).map((x: any) => [x.operator, x.mean])]));
  return (
    <div className="space-y-4">
      <Interpretation text={r.interpretation} tone={tone === "bad" ? "bad" : tone === "good" ? "good" : "warn"} />
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label={tr("%R&R (variation de l'étude)")} value={`${n(r.grr_percent, 3)} %`} tone={r.grr_tolerance_percent == null ? tone : undefined} />
        <Stat label={tr("%R&R (tolérance)")} value={r.grr_tolerance_percent == null ? "-" : `${n(r.grr_tolerance_percent, 3)} %`} tone={r.grr_tolerance_percent == null ? undefined : tone} />
        <Stat label={tr("Catégories distinctes (ndc)")} value={r.ndc ?? "-"} tone={r.ndc >= 5 ? "good" : "bad"} />
        <Stat label={tr("Plan")} value={<span className="text-sm font-medium">{r.n_parts} {tr("pièces ×")} {r.n_operators} {tr("opérateurs ×")} {r.n_replicates}{tr(" mesures")}</span>} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="mb-1 text-sm font-medium text-night">{tr("Composantes de la variation")}</h4>
          <div className="h-56 w-full"><ResponsiveContainer>
            <ComposedChart data={comps} margin={{ top: 8, right: 8, bottom: 4, left: 4 }}>
              <CartesianGrid stroke="#edf1f7" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={40} tickFormatter={(v) => `${v} %`} />
              <Tooltip formatter={(v: any, name: any) => [`${n(v, 3)} %`, name]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="contribution_percent" name="% contribution" fill={BLUE} isAnimationActive={false} />
              <Bar dataKey="study_var_percent" name="% variation de l'étude" fill={NIGHT} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer></div>
        </div>
        <div>
          <h4 className="mb-1 text-sm font-medium text-night">{tr("Moyennes par pièce et par opérateur")}</h4>
          <div className="h-56 w-full"><ResponsiveContainer>
            <ComposedChart data={inter} margin={{ top: 8, right: 8, bottom: 4, left: 4 }}>
              <CartesianGrid stroke="#edf1f7" />
              <XAxis dataKey="part" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={56} domain={["auto", "auto"]} tickFormatter={(v) => n(v)} />
              <Tooltip formatter={(v: any, name: any) => [n(v), name]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {ops.map((o, i) => <Line key={o} dataKey={o} name={trf("Opérateur {0}", o)} stroke={OP_COLORS[i % OP_COLORS.length]} dot={{ r: 2.5 }} isAnimationActive={false} />)}
            </ComposedChart>
          </ResponsiveContainer></div>
          <p className="text-xs text-gray-500">{tr("Des courbes qui se croisent signalent une interaction : les opérateurs ne mesurent pas toutes les pièces de la même façon.")}</p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">{tr("Source")}</th><th className="py-1 pr-4">{tr("Variance")}</th><th className="py-1 pr-4">{tr("% contribution")}</th><th className="py-1 pr-4">{tr("Écart-type")}</th><th className="py-1 pr-4">{tr("% variation de l'étude")}</th>{r.tolerance && <th className="py-1 pr-4">{tr("% tolérance")}</th>}</tr></thead>
          <tbody>{r.components.map((c: any) => (
            <tr key={c.source} className={`border-b last:border-0 ${c.source.startsWith("R&R") ? "font-semibold" : c.source.startsWith("  ") ? "text-gray-500" : ""}`}>
              <td className="whitespace-pre py-1 pr-4">{c.source}</td><td className="tabular py-1 pr-4">{n(c.variance)}</td>
              <td className="tabular py-1 pr-4">{n(c.contribution_percent, 3)} %</td><td className="tabular py-1 pr-4">{n(c.std_dev)}</td>
              <td className="tabular py-1 pr-4">{n(c.study_var_percent, 3)} %</td>{r.tolerance && <td className="tabular py-1 pr-4">{n(c.tolerance_percent, 3)} %</td>}
            </tr>))}</tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">{tr("Méthode ANOVA (AIAG). Interaction pièces × opérateurs")} {r.interaction_kept ? tr("conservée") : tr("regroupée avec la répétabilité")} (p = {n(r.interaction_p_value, 3)}{tr("). Critères usuels : %R&R < 10 % acceptable, 10 à 30 % à discuter, > 30 % inacceptable ; ndc ≥ 5.")}</p>
    </div>
  );
}

export function DOEView({ r }: { r: any }) {
  const effects = r.effects.slice(0, 15);
  const ip = r.interaction_plot;
  const ipData = ip ? [...new Set<any>(ip.cells.map((c: any) => c.a))].map((a) =>
    Object.fromEntries([["a", String(a)], ...ip.cells.filter((c: any) => c.a === a).map((c: any) => [String(c.b), c.mean])])) : [];
  const bLevels = ip ? [...new Set<string>(ip.cells.map((c: any) => String(c.b)))] : [];
  return (
    <div className="space-y-4">
      <Interpretation text={r.interpretation} />
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label={tr("Essais analysés")} value={r.n_runs} />
        <Stat label={tr("Moyenne générale")} value={n(r.mean)} />
        <Stat label="R²" value={r.r2 == null ? "-" : `${n(100 * r.r2, 3)} %`} />
        <Stat label={tr("Méthode")} value={<span className="text-sm font-medium">{r.replicated ? tr("Test t (avec répétitions)") : tr("Lenth (sans répétition)")}</span>} />
      </div>
      <div>
        <h4 className="mb-1 text-sm font-medium text-night">{tr("Effets classés par importance")}</h4>
        <div style={{ height: 40 + 26 * effects.length }} className="w-full">
          <ResponsiveContainer>
            <ComposedChart data={effects} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid stroke="#edf1f7" />
              <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => n(v)} />
              <YAxis type="category" dataKey="term" width={150} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: any) => [n(v), tr("Effet")]} />
              <ReferenceLine x={0} stroke="#94a3b8" />
              <Bar dataKey="effect" name="Effet" isAnimationActive={false}>
                {effects.map((e: any) => <Cell key={e.term} fill={e.significant ? BLUE : "#b8c4d6"} />)}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="text-xs text-gray-500">{tr("En bleu : effets significatifs au seuil")} {n(r.alpha)}{r.lenth_margin ? trf(" (marge de Lenth : {0})", n(r.lenth_margin)) : ""}{tr(". Un effet positif augmente la réponse quand le facteur passe du niveau bas au niveau haut.")}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {r.main_effects.map((m: any) => (
          <div key={m.factor} className="rounded-xl border border-gray-200 p-3">
            <h4 className="text-sm font-medium text-night">{trf("Effet de « {0} »", m.factor)}</h4>
            <div className="h-36 w-full"><ResponsiveContainer>
              <ComposedChart data={[{ x: String(m.low), y: m.mean_low }, { x: String(m.high), y: m.mean_high }]} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <XAxis dataKey="x" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={48} domain={["auto", "auto"]} tickFormatter={(v) => n(v)} />
                <Tooltip formatter={(v: any) => [n(v), tr("Moyenne")]} />
                <Line dataKey="y" stroke={NIGHT} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer></div>
          </div>
        ))}
        {ip && (
          <div className="rounded-xl border border-gray-200 p-3">
            <h4 className="text-sm font-medium text-night">{trf("Interaction « {0} × {1} »", ip.a, ip.b)}</h4>
            <div className="h-36 w-full"><ResponsiveContainer>
              <ComposedChart data={ipData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <XAxis dataKey="a" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={48} domain={["auto", "auto"]} tickFormatter={(v) => n(v)} />
                <Tooltip formatter={(v: any, name: any) => [n(v), name]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {bLevels.map((b, i) => <Line key={b} dataKey={b} name={`${ip.b} = ${b}`} stroke={OP_COLORS[i]} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />)}
              </ComposedChart>
            </ResponsiveContainer></div>
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">{tr("Terme")}</th><th className="py-1 pr-4">{tr("Effet")}</th><th className="py-1 pr-4">{tr("Coefficient")}</th><th className="py-1 pr-4">{r.replicated ? "p-value" : tr("t de Lenth")}</th><th className="py-1 pr-4">{tr("Significatif")}</th></tr></thead>
          <tbody>{r.effects.map((e: any) => (
            <tr key={e.term} className={`border-b last:border-0 ${e.significant ? "font-medium" : "text-gray-600"}`}>
              <td className="py-1 pr-4">{e.term}</td><td className="tabular py-1 pr-4">{n(e.effect)}</td><td className="tabular py-1 pr-4">{n(e.coefficient)}</td>
              <td className="tabular py-1 pr-4">{r.replicated ? (e.p_value < 0.001 ? "< 0,001" : n(e.p_value, 3)) : n(e.t, 3)}</td><td className="py-1 pr-4">{e.significant ? "oui" : "non"}</td>
            </tr>))}</tbody>
        </table>
      </div>
      {r.curvature && <p className="text-sm text-gray-700">{tr("Points au centre : moyenne")} {n(r.curvature.center_mean)}{tr(" contre ")}{n(r.curvature.corner_mean)} {tr("aux coins")}{r.curvature.p_value != null && <> (p = {n(r.curvature.p_value, 3)})</>}.</p>}
      <Warn items={r.warnings} />
    </div>
  );
}
