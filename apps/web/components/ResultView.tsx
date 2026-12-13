"use client";
import ChartView from "@/components/Charts";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const fmt = (v: unknown, d = 4) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : Number(v.toPrecision(d)).toString()) : "—");
const fmtP = (p: number | null) => (p == null ? "—" : p < 0.0001 ? "< 0,0001" : p.toPrecision(3).replace(".", ","));
const fmtDf = (df: any) => (df == null ? "—" : typeof df === "object" ? Object.entries(df).map(([k, v]) => `${k === "between" ? "inter" : k === "within" ? "intra" : k} ${fmt(v as number)}`).join(" · ") : fmt(df));

function Table({ head, rows }: { head: string[]; rows: (string | number | null | React.ReactNode)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b text-gray-500">{head.map((h) => <th key={h} className="py-1 pr-4">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b last:border-0">{r.map((c, j) => <td key={j} className="py-1 pr-4">{c ?? "—"}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Warn({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-800" role="note">{items.map((w) => <li key={w}>⚠ {w}</li>)}</ul>;
}

function Assumptions({ a }: { a: any }) {
  if (!a || Object.keys(a).length === 0) return null;
  const lines: string[] = [];
  if (a.normality && typeof a.normality === "object")
    for (const [g, v] of Object.entries<any>(a.normality))
      lines.push(`Normalité (Shapiro-Wilk) — ${g} : ${v.p_value == null ? `n = ${v.n}, trop petit pour tester` : `p = ${fmtP(v.p_value)} ${v.ok ? "✓ compatible" : "✗ écart détecté"}`}`);
  if (a.homogeneity) lines.push(`Homogénéité des variances (Levene) : p = ${fmtP(a.homogeneity.p_value)} ${a.homogeneity.ok ? "✓ compatible" : "✗ variances différentes"}`);
  if (typeof a.normality_of_differences === "number") lines.push(`Normalité des différences (Shapiro-Wilk) : p = ${fmtP(a.normality_of_differences)}`);
  if (typeof a.share_expected_below_5 === "number") lines.push(`Effectifs théoriques < 5 : ${(a.share_expected_below_5 * 100).toFixed(0)} % des cases ${a.ok ? "✓" : "✗ (règle des 80 % non respectée)"}`);
  if (!lines.length) return null;
  return <div><h4 className="mb-1 text-sm font-medium">Vérification des conditions</h4><ul className="space-y-0.5 text-sm text-gray-700">{lines.map((l) => <li key={l}>{l}</li>)}</ul></div>;
}

function TestResult({ r }: { r: any }) {
  const reject = r.decision?.startsWith("Rejet");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-semibold text-night">{r.test}</h3>
        {r.decision && <span className={`rounded-full px-3 py-1 text-xs font-medium ${reject ? "bg-blue-100 text-blue-800" : "bg-gray-100 text-gray-700"}`}>{r.decision} (α = {r.alpha})</span>}
      </div>
      <dl className="grid gap-x-6 gap-y-1 text-sm md:grid-cols-2">
        <div><dt className="inline font-medium">H0 : </dt><dd className="inline">{r.h0}</dd></div>
        <div><dt className="inline font-medium">H1 : </dt><dd className="inline">{r.h1}</dd></div>
      </dl>
      {r.p_value !== undefined && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[["Statistique", fmt(r.statistic)], ["Degrés de liberté", fmtDf(r.df)], ["p-value", fmtP(r.p_value)],
            [r.effect_size?.name ?? "Taille d'effet", r.effect_size ? `${fmt(r.effect_size.value, 3)}${r.effect_size.magnitude ? ` (${r.effect_size.magnitude})` : ""}` : "—"]].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-surface p-3"><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>
          ))}
        </div>
      )}
      {r.groups && <Table head={["Groupe", "n", "Moyenne / médiane", "Écart-type"]}
        rows={Object.entries<any>(r.groups).map(([g, v]) => [g, v.n, fmt(v.mean ?? v.median), fmt(v.std)])} />}
      {r.pairs && <Table head={["Paire", "Différence de moyennes", "IC", "p ajustée", ""]}
        rows={r.pairs.map((p: any) => [`${p.group_a} vs ${p.group_b}`, fmt(p.mean_diff), `[${fmt(p.ci_lower, 3)} ; ${fmt(p.ci_upper, 3)}]`, fmtP(p.p_value), p.significant ? "✓ significative" : ""])} />}
      {r.ci_difference && <p className="text-sm">Différence de moyennes : <strong>{fmt(r.mean_difference)}</strong>, IC {Math.round(r.ci_difference.level * 100)} % [{fmt(r.ci_difference.lower)} ; {fmt(r.ci_difference.upper)}]</p>}
      <Assumptions a={r.assumptions} />
      {r.conditions && <details className="text-sm"><summary className="cursor-pointer font-medium">Conditions d&apos;application</summary><ul className="mt-1 list-disc pl-5 text-gray-700">{r.conditions.map((c: string) => <li key={c}>{c}</li>)}</ul></details>}
      {r.warning && <Warn items={[r.warning]} />}
      <p className="rounded-lg bg-blue-50 p-3 text-sm text-night">{r.interpretation}</p>
    </div>
  );
}

function Regression({ r }: { r: any }) {
  const res = r.residuals;
  const resData = res && {
    x: "Valeurs ajustées", y: "Résidus", color: null, pearson_r: null, n_total: res.fitted.length, n_shown: res.fitted.length,
    points: res.fitted.map((f: number, i: number) => ({ x: f, y: res.residuals[i] })),
  };
  const d = r.diagnostics;
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-night">{r.model}</h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["n", r.n], ["R²", fmt(r.r2)], ["R² ajusté", fmt(r.r2_adj)], ["RMSE", fmt(r.rmse)], ["MAE", fmt(r.mae)], ["MSE", fmt(r.mse)],
          ["MAPE", r.mape_percent == null ? "— (valeurs nulles)" : `${fmt(r.mape_percent)} %`], ["Err. std résiduelle", fmt(r.residual_std_error)],
          ["F", `${fmt(r.f_statistic)} (p ${fmtP(r.f_p_value)})`], ["Lignes ignorées (manquants)", r.n_dropped_missing]].map(([k, v]) => (
          <div key={String(k)} className="rounded-lg bg-surface p-3"><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>
        ))}
      </div>
      <Table head={["Terme", "Coefficient", "Err. std", "t", "p", "IC"]}
        rows={r.coefficients.map((c: any) => [c.term, fmt(c.estimate), fmt(c.std_error), fmt(c.t), fmtP(c.p_value), `[${fmt(c.ci_lower, 3)} ; ${fmt(c.ci_upper, 3)}]`])} />
      {r.vif && <p className="text-sm"><strong>VIF</strong> : {Object.entries<number>(r.vif).map(([k, v]) => `${k} = ${fmt(v, 3)}`).join(" · ")}</p>}
      {d && <p className="text-sm text-gray-700">
        Durbin-Watson = {fmt(d.durbin_watson, 3)} · Breusch-Pagan p = {fmtP(d.breusch_pagan.p_value)} · Shapiro (résidus) p = {fmtP(d.shapiro_residuals_p)} ·
        {" "}{d.influential_observations.length} observation(s) à forte influence (Cook &gt; 4/n)</p>}
      <Warn items={r.warnings} />
      {resData && <ChartView kind="scatter" data={resData} title="Résidus en fonction des valeurs ajustées" />}
      <p className="text-xs text-gray-500">{r.notes?.join(" ")}</p>
    </div>
  );
}

function Logistic({ r }: { r: any }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-night">{r.model}</h3>
      <p className="text-sm">Classe prédite : <strong>{r.positive_class}</strong> (référence : {r.negative_class}) · n = {r.n} · pseudo-R² de McFadden = {fmt(r.pseudo_r2_mcfadden)} · AIC = {fmt(r.aic)}</p>
      {!r.converged && <Warn items={["Le modèle n'a pas convergé : résultats peu fiables."]} />}
      <Table head={["Terme", "Coefficient", "Odds ratio", "IC de l'odds ratio", "p"]}
        rows={r.coefficients.map((c: any) => [c.term, fmt(c.estimate), fmt(c.odds_ratio), `[${fmt(c.or_ci_lower, 3)} ; ${fmt(c.or_ci_upper, 3)}]`, fmtP(c.p_value)])} />
      <p className="text-xs text-gray-500">{r.notes?.join(" ")}</p>
    </div>
  );
}

export default function ResultView({ kind, result }: { kind: string; result: any }) {
  if (kind === "descriptive")
    return <Table head={["Variable", "n", "Moyenne", "Médiane", "Écart-type", "CV", "Min", "Max", "Asymétrie", "IC 95 % moyenne"]}
      rows={Object.entries<any>(result).map(([k, v]) => [k, v.n, fmt(v.mean), fmt(v.median), fmt(v.std), fmt(v.cv, 3), fmt(v.min), fmt(v.max), fmt(v.skewness, 3), v.ci_mean ? `[${fmt(v.ci_mean.lower, 4)} ; ${fmt(v.ci_mean.upper, 4)}]` : "—"])} />;
  if (kind === "correlation") return <ChartView kind="heatmap" data={result} title={`Matrice de corrélation (${result.method})`} />;
  if (kind === "linear_regression") return <Regression r={result} />;
  if (kind === "logistic_regression") return <Logistic r={result} />;
  return <TestResult r={result} />;
}
