"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { Interpretation, Warn } from "@/components/ResultBits";
import { nf, tr } from "@/lib/i18n";

const NIGHT = "#0b1f4b", ELECTRIC = "#2f6bff", RED = "#d64045";
const f = (v: unknown, d = 4) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toPrecision(d)).toLocaleString(nf(), { maximumFractionDigits: 12 }) : "-");

function Grid({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm tabular-nums">
      <thead><tr>{head.map((h) => <th key={h} className="px-2 py-1.5 text-left font-medium text-gray-600">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-gray-100">{r.map((c, j) => <td key={j} className="px-2 py-1.5">{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

function Tiles({ items }: { items: [string, string | number][] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map(([k, v]) => <div key={k} className="rounded-lg bg-surface p-3"><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>)}
    </div>
  );
}

/** Régression PLS : qualité de prédiction, choix des composantes, VIP. */
export function PLSView({ r }: { r: any }) {
  const pts = r.points.map((p: any) => ({ x: p.observed, y: p.predicted_cv }));
  const lo = Math.min(...pts.map((p: any) => p.x)), hi = Math.max(...pts.map((p: any) => p.x));
  const maxVip = Math.max(...r.coefficients.map((c: any) => c.vip), 1);
  return (
    <div className="space-y-5">
      <Interpretation text={r.interpretation} tone={r.q2 >= 0.5 ? "good" : "warn"} />
      <Tiles items={[["n", r.n], [tr("Composantes"), r.n_components], ["R²", f(r.r2_calibration, 3)], ["Q²", f(r.q2, 3)],
        ["RMSEC", f(r.rmsec)], ["RMSECV", f(r.rmsecv)], [tr("Variables"), r.n_features], [tr("Plis de validation croisée"), r.cv_folds]]} />
      <figure>
        <figcaption className="mb-2 font-medium">{tr("Valeurs prédites en validation croisée")}</figcaption>
        <div className="h-72 w-full"><ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ left: 8, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" dataKey="x" domain={["auto", "auto"]} label={{ value: tr("Observé"), position: "insideBottom", offset: -8 }} />
            <YAxis type="number" dataKey="y" domain={["auto", "auto"]} label={{ value: tr("Prédit"), angle: -90, position: "insideLeft" }} />
            <Tooltip />
            <Scatter data={pts} fill={ELECTRIC} fillOpacity={0.6} isAnimationActive={false} />
            <Line data={[{ x: lo, y: lo }, { x: hi, y: hi }]} dataKey="y" stroke={NIGHT} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer></div>
      </figure>
      <div>
        <h4 className="mb-2 text-sm font-medium">{tr("Importance des variables (VIP)")}</h4>
        <div className="space-y-1">
          {[...r.coefficients].sort((a: any, b: any) => b.vip - a.vip).map((c: any) => (
            <div key={c.term} className="grid grid-cols-[180px_1fr_60px] items-center gap-3 text-sm">
              <span className="truncate" title={c.term}>{c.term}</span>
              <div className="h-2 rounded bg-gray-100"><div className="h-2 rounded" style={{ width: `${Math.round((100 * c.vip) / maxVip)}%`, background: c.vip >= 1 ? ELECTRIC : "#b8c4d6" }} /></div>
              <span className="text-right tabular-nums">{f(c.vip, 3)}</span>
            </div>
          ))}
        </div>
      </div>
      <Grid head={[tr("Composantes"), "RMSECV", "Q²"]} rows={r.cv_path.map((p: any) => [p.n_components === r.n_components ? `${p.n_components} ✓` : p.n_components, f(p.rmsecv), f(p.q2, 3)])} />
      <Grid head={[tr("Variable"), tr("Coefficient"), "VIP"]} rows={[...r.coefficients.map((c: any) => [c.term, f(c.coef), f(c.vip, 3)]), [tr("Constante"), f(r.intercept), ""]]} />
      <Warn items={r.warnings} />
      <ul className="list-disc space-y-1 pl-5 text-xs text-gray-500">{r.notes?.map((n: string) => <li key={n}>{n}</li>)}</ul>
    </div>
  );
}

/** Profil d'exactitude : recouvrement et intervalles de tolérance par niveau, face aux limites ±λ. */
const C8 = ([["Linéaire", "linear"], ["Logarithmique", "log"], ["Exponentielle", "exp"], ["Puissance", "power"]] as const)
  .flatMap(([label, form]) => [false, true].map((weighted) => ({ label, form, weighted })));

export function AccuracyView({ r }: { r: any }) {
  const data = r.levels.map((l: any) => ({ x: l.x_mean, rec: l.recovery, lo: l.low_rel, hi: l.high_rel }));
  const la = [100 * (1 - r.lambda), 100 * (1 + r.lambda)];
  const ys = [...data.flatMap((d: any) => [d.lo, d.hi]), ...la];
  return (
    <div className="space-y-5">
      {(r.method_name || r.material) && <p className="text-sm text-ink">{[r.method_name, r.material].filter(Boolean).join(" | ")}</p>}
      <Interpretation text={r.interpretation} tone={r.valid ? "good" : "bad"} />
      <Tiles items={[[tr("Méthode"), r.method], [tr("Proportion β"), `${Math.round(100 * r.beta)} %`], [tr("Limites d'acceptation"), `± ${Math.round(100 * r.lambda)} %`],
        [tr("Niveaux acceptés"), `${r.levels.filter((l: any) => l.accepted).length} / ${r.levels.length}`]]} />
      <figure>
        <figcaption className="mb-2 font-medium">{tr("Profil d'exactitude")}</figcaption>
        <div className="h-80 w-full"><ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ left: 8, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" dataKey="x" domain={["auto", "auto"]} label={{ value: tr("Valeur de référence"), position: "insideBottom", offset: -8 }} />
            <YAxis domain={[Math.floor(Math.min(...ys) - 1), Math.ceil(Math.max(...ys) + 1)]} label={{ value: "%", angle: -90, position: "insideLeft" }} />
            <Tooltip formatter={(v: any) => f(v)} />
            <Legend verticalAlign="top" />
            {la.map((y) => <ReferenceLine key={y} y={y} stroke={RED} strokeWidth={1.5} />)}
            <ReferenceLine y={100} stroke="#b8c4d6" />
            <Line name={tr("Recouvrement")} dataKey="rec" stroke={NIGHT} strokeWidth={2} isAnimationActive={false} />
            <Line name={tr("Limite basse de tolérance")} dataKey="lo" stroke={ELECTRIC} strokeDasharray="5 4" isAnimationActive={false} />
            <Line name={tr("Limite haute de tolérance")} dataKey="hi" stroke={ELECTRIC} strokeDasharray="5 4" isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer></div>
        <p className="mt-1 text-xs text-gray-500">{tr("En rouge : limites d'acceptation. La méthode est valide là où les deux limites de tolérance restent entre les lignes rouges.")}</p>
      </figure>
      <Grid head={[tr("Niveau"), r.unit ? `${tr("Référence")} (${r.unit})` : tr("Référence"), r.unit ? `${tr("Retrouvé")} (${r.unit})` : tr("Retrouvé"), tr("Biais (%)"), tr("Recouvrement (%)"), tr("CV répét. (%)"), tr("CV FI (%)"), tr("Tolérance (%)"), tr("Accepté")]}
        rows={r.levels.map((l: any) => [l.level, f(l.x_mean), f(l.z_mean), f(l.bias_rel, 3), f(l.recovery, 4), f(l.cv_r, 3), f(l.cv_fi, 3),
          `[${f(l.low_rel, 4)} ; ${f(l.high_rel, 4)}]`, l.accepted ? "✓" : "✗"])} />
      {r.calibration?.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-medium">{tr("Étalonnage par série")}</h4>
          <Grid head={[tr("Série"), tr("Modèle"), tr("Pente"), tr("Ordonnée"), "R²", "RMSE", tr("Défaut d'ajustement")]}
            rows={r.calibration.map((c: any) => [c.series, `${tr(c.form_label)}${c.weighted ? tr(" (pondéré)") : ""}`, f(c.slope), f(c.intercept), f(c.r2, 5), f(c.rmse),
              c.lack_of_fit?.significant == null ? "-" : c.lack_of_fit.significant ? tr("Oui") : tr("Non")])} />
        </div>
      )}
      {r.calibration?.[0]?.candidates?.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-medium">{tr("Comparaison des 8 modèles (RMSE par série, le modèle retenu en gras)")}</h4>
          <div className="overflow-x-auto"><table className="w-full text-sm tabular-nums">
            <thead><tr><th className="px-2 py-1.5 text-left font-medium text-gray-600">{tr("Série")}</th>
              {C8.map((c) => <th key={c.form + c.weighted} className="px-2 py-1.5 text-left font-medium text-gray-600">{tr(c.label)}{c.weighted ? tr(" (pondéré)") : ""}</th>)}</tr></thead>
            <tbody>{r.calibration.map((s: any) => (
              <tr key={s.series} className="border-t border-gray-100"><td className="whitespace-nowrap px-2 py-1.5">{s.series}</td>
                {C8.map((h) => {
                  const c = s.candidates?.find((x: any) => x.form === h.form && x.weighted === h.weighted);
                  const chosen = h.form === s.form && h.weighted === s.weighted;
                  return <td key={h.form + h.weighted} className={`px-2 py-1.5 ${chosen ? "font-bold text-night" : ""}`}>{c ? f(c.rmse) : "-"}</td>;
                })}</tr>))}</tbody>
          </table></div>
        </div>
      )}
      <Warn items={r.warnings} />
      <ul className="list-disc space-y-1 pl-5 text-xs text-gray-500">{r.notes?.map((n: string) => <li key={n}>{n}</li>)}</ul>
    </div>
  );
}
