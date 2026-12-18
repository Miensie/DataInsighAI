"use client";
import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import ChartView from "@/components/Charts";
import ForecastView from "@/components/ForecastView";
import { AccuracyView, PLSView } from "@/components/ChemometricsViews";
import { CapabilityView, ControlChartView, DOEView, GageRRView, ParetoView } from "@/components/QualityViews";
import { HierarchicalView, KMeansView, MLView, PCAView } from "@/components/MultivariateView";
import { Interpretation, Warn } from "@/components/ResultBits";
import { tr, trf, nf } from "@/lib/i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const fmt = (v: unknown, d = 4) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : Number(v.toPrecision(d)).toLocaleString(nf(), { maximumFractionDigits: 12, useGrouping: false })) : "-");
const fmtP = (p: number | null) => (p == null ? "-" : p < 0.0001 ? "< 0,0001" : p.toPrecision(3).replace(".", ","));
const fmtDf = (df: any) => (df == null ? "-" : typeof df === "object" ? Object.entries(df).map(([k, v]) => `${k === "between" ? "inter" : k === "within" ? "intra" : k} ${fmt(v as number)}`).join(" · ") : fmt(df));

function Table({ head, rows }: { head: string[]; rows: (string | number | null | React.ReactNode)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b text-gray-500">{head.map((h) => <th key={h} className="py-1 pr-4">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b last:border-0">{r.map((c, j) => <td key={j} className="py-1 pr-4">{c ?? "-"}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}


function Assumptions({ a }: { a: any }) {
  if (!a || Object.keys(a).length === 0) return null;
  const lines: string[] = [];
  if (a.normality && typeof a.normality === "object")
    for (const [g, v] of Object.entries<any>(a.normality))
      lines.push(trf("Normalité (Shapiro-Wilk) - {0} : {1}", g, v.p_value == null ? trf("n = {0}, trop petit pour tester", v.n) : `p = ${fmtP(v.p_value)} ${v.ok ? tr("✓ compatible") : tr("✗ écart détecté")}`));
  if (a.homogeneity) lines.push(trf("Homogénéité des variances (Levene) : p = {0} {1}", fmtP(a.homogeneity.p_value), a.homogeneity.ok ? "✓ compatible" : "✗ variances différentes"));
  if (typeof a.normality_of_differences === "number") lines.push(trf("Normalité des différences (Shapiro-Wilk) : p = {0}", fmtP(a.normality_of_differences)));
  if (typeof a.share_expected_below_5 === "number") lines.push(trf("Effectifs théoriques < 5 : {0} % des cases {1}", (a.share_expected_below_5 * 100).toFixed(0), a.ok ? "✓" : "✗ (règle des 80 % non respectée)"));
  if (!lines.length) return null;
  return <div><h4 className="mb-1 text-sm font-medium">{tr("Vérification des conditions")}</h4><ul className="space-y-0.5 text-sm text-gray-700">{lines.map((l) => <li key={l}>{l}</li>)}</ul></div>;
}

function TestResult({ r }: { r: any }) {
  const reject = r.decision?.startsWith("Rejet");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-semibold text-night">{r.test}</h3>
        {r.decision && <span className={`rounded-full px-3 py-1 text-xs font-medium ${reject ? "bg-blue-100 text-blue-800" : "bg-gray-100 text-gray-700"}`}>{r.decision} (α = {fmt(r.alpha)})</span>}
      </div>
      <dl className="grid gap-x-6 gap-y-1 text-sm md:grid-cols-2">
        <div><dt className="inline font-medium">H0 : </dt><dd className="inline">{r.h0}</dd></div>
        <div><dt className="inline font-medium">H1 : </dt><dd className="inline">{r.h1}</dd></div>
      </dl>
      {r.p_value !== undefined && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[[tr("Statistique"), fmt(r.statistic)], [tr("Degrés de liberté"), fmtDf(r.df)], ["p-value", fmtP(r.p_value)],
            [r.effect_size?.name ?? tr("Taille d'effet"), r.effect_size ? `${fmt(r.effect_size.value, 3)}${r.effect_size.magnitude ? ` (${r.effect_size.magnitude})` : ""}` : "-"]].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-surface p-3"><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>
          ))}
        </div>
      )}
      {r.groups && <Table head={[tr("Groupe"), "n", tr("Moyenne / médiane"), tr("Écart-type")]}
        rows={Object.entries<any>(r.groups).map(([g, v]) => [g, v.n, fmt(v.mean ?? v.median), fmt(v.std)])} />}
      {r.measures && <Table head={[tr("Condition"), tr("Médiane"), tr("Rang moyen")]}
        rows={Object.entries<any>(r.measures).map(([c, v]) => [c, fmt(v.median), fmt(v.mean_rank, 3)])} />}
      {r.pairs && <Table head={[tr("Paire"), tr("Différence de moyennes"), "IC", tr("p ajustée"), ""]}
        rows={r.pairs.map((p: any) => [`${p.group_a} vs ${p.group_b}`, fmt(p.mean_diff), `[${fmt(p.ci_lower, 3)} ; ${fmt(p.ci_upper, 3)}]`, fmtP(p.p_value), p.significant ? "✓ significative" : ""])} />}
      {r.ci_difference && <p className="text-sm">{tr("Différence de moyennes :")} <strong>{fmt(r.mean_difference)}</strong>, IC {Math.round(r.ci_difference.level * 100)} % [{fmt(r.ci_difference.lower)} ; {fmt(r.ci_difference.upper)}]</p>}
      <Assumptions a={r.assumptions} />
      {r.conditions && <details className="text-sm"><summary className="cursor-pointer font-medium">{tr("Conditions d'application")}</summary><ul className="mt-1 list-disc pl-5 text-gray-700">{r.conditions.map((c: string) => <li key={c}>{c}</li>)}</ul></details>}
      {r.warning && <Warn items={[r.warning]} />}
      <Interpretation text={r.interpretation} />
    </div>
  );
}

function Regression({ r }: { r: any }) {
  const res = r.residuals;
  const resData = res && {
    x: tr("Valeurs ajustées"), y: tr("Résidus"), color: null, pearson_r: null, n_total: res.fitted.length, n_shown: res.fitted.length,
    points: res.fitted.map((f: number, i: number) => ({ x: f, y: res.residuals[i] })),
  };
  const d = r.diagnostics;
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-night">{r.model}</h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["n", r.n], ["R²", fmt(r.r2)], [tr("R² ajusté"), fmt(r.r2_adj)], ["RMSE", fmt(r.rmse)], ["MAE", fmt(r.mae)], ["MSE", fmt(r.mse)],
          ["MAPE", r.mape_percent == null ? tr("- (valeurs nulles)") : `${fmt(r.mape_percent)} %`], [tr("Err. std résiduelle"), fmt(r.residual_std_error)],
          ["F", `${fmt(r.f_statistic)} (p ${fmtP(r.f_p_value)})`], [tr("Lignes ignorées (manquants)"), r.n_dropped_missing]].map(([k, v]) => (
          <div key={String(k)} className="rounded-lg bg-surface p-3"><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>
        ))}
      </div>
      <Table head={[tr("Terme"), tr("Coefficient"), "Err. std", "t", "p", "IC"]}
        rows={r.coefficients.map((c: any) => [c.term, fmt(c.estimate), fmt(c.std_error), fmt(c.t), fmtP(c.p_value), `[${fmt(c.ci_lower, 3)} ; ${fmt(c.ci_upper, 3)}]`])} />
      {r.vif && <p className="text-sm"><strong>VIF</strong> : {Object.entries<number>(r.vif).map(([k, v]) => `${k} = ${fmt(v, 3)}`).join(" · ")}</p>}
      {d && <p className="text-sm text-gray-700">
        Durbin-Watson = {fmt(d.durbin_watson, 3)} {tr("· Breusch-Pagan p =")} {fmtP(d.breusch_pagan.p_value)} {tr("· Shapiro (résidus) p =")} {fmtP(d.shapiro_residuals_p)} ·
        {" "}{d.influential_observations.length} {tr("observation(s) à forte influence (Cook > 4/n)")}</p>}
      <Warn items={r.warnings} />
      {resData && <ChartView kind="scatter" data={resData} title={tr("Résidus en fonction des valeurs ajustées")} />}
      <p className="text-xs text-gray-500">{r.notes?.join(" ")}</p>
    </div>
  );
}

function Logistic({ r }: { r: any }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-night">{r.model}</h3>
      <p className="text-sm">{tr("Classe prédite :")} <strong>{r.positive_class}</strong> {tr("(référence :")} {r.negative_class}) · n = {r.n} {tr("· pseudo-R² de McFadden =")} {fmt(r.pseudo_r2_mcfadden)}{tr(" · AIC = ")}{fmt(r.aic)}</p>
      {!r.converged && <Warn items={[tr("Le modèle n'a pas convergé : résultats peu fiables.")]} />}
      <Table head={[tr("Terme"), tr("Coefficient"), tr("Odds ratio"), tr("IC de l'odds ratio"), "p"]}
        rows={r.coefficients.map((c: any) => [c.term, fmt(c.estimate), fmt(c.odds_ratio), `[${fmt(c.or_ci_lower, 3)} ; ${fmt(c.or_ci_upper, 3)}]`, fmtP(c.p_value)])} />
      <p className="text-xs text-gray-500">{r.notes?.join(" ")}</p>
    </div>
  );
}

function AnovaTwoWay({ r }: { r: any }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-night">{r.test}</h3>
      <p className="text-sm text-gray-600">n = {r.n}{r.n_dropped_missing ? trf(" ({0} ligne(s) ignorée(s) : valeurs manquantes)", r.n_dropped_missing) : ""}{tr(" · plan ")}{r.balanced ? tr("équilibré") : tr("déséquilibré")}</p>
      <Table head={[tr("Effet"), tr("Somme des carrés"), "ddl", "F", "p", "η² partiel", ""]}
        rows={[...r.effects.map((e: any) => [e.effect, fmt(e.ss), fmt(e.df), fmt(e.f), fmtP(e.p_value), fmt(e.partial_eta2, 3), e.significant ? tr("✓ significatif") : ""]),
               [tr("Résidus"), fmt(r.residual.ss), fmt(r.residual.df), "", "", "", ""]]} />
      <Table head={[tr("Facteur A"), tr("Facteur B"), "n", tr("Moyenne"), tr("Écart-type")]}
        rows={r.cells.map((c: any) => [c.a, c.b, c.n, fmt(c.mean), fmt(c.std)])} />
      <Assumptions a={r.assumptions} />
      {r.warning && <Warn items={[r.warning]} />}
      {r.conditions && <details className="text-sm"><summary className="cursor-pointer font-medium">{tr("Conditions d'application")}</summary><ul className="mt-1 list-disc pl-5 text-gray-700">{r.conditions.map((c: string) => <li key={c}>{c}</li>)}</ul></details>}
      <Interpretation text={r.interpretation} />
    </div>
  );
}

function FitChart({ c, xLabel, yLabel }: { c: any; xLabel: string; yLabel: string }) {
  const line = c.x.map((x: number, i: number) => ({ x, fit: c.fit[i], lo: c.ci_lower[i], hi: c.ci_upper[i] }));
  const pts = c.points.x.map((x: number, i: number) => ({ x, y: c.points.y[i] }));
  return (
    <figure>
      <figcaption className="mb-2 font-medium">{tr("Courbe ajustée et intervalle de confiance")} {Math.round(c.confidence * 100)} {tr("% de la moyenne")}</figcaption>
      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ left: 8, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" dataKey="x" domain={["auto", "auto"]} label={{ value: xLabel, position: "insideBottom", offset: -8 }} />
            <YAxis type="number" domain={["auto", "auto"]} label={{ value: yLabel, angle: -90, position: "insideLeft" }} />
            <Tooltip />
            <Legend verticalAlign="top" />
            <Scatter name="Observations" data={pts} dataKey="y" fill="#2f6bff" fillOpacity={0.5} isAnimationActive={false} />
            <Line name="Courbe ajustée" data={line} dataKey="fit" stroke="#111827" dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line name="IC (bas)" data={line} dataKey="lo" stroke="#f59e0b" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
            <Line name="IC (haut)" data={line} dataKey="hi" stroke="#f59e0b" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

function Polynomial({ r }: { r: any }) {
  return (
    <div className="space-y-4">
      <Regression r={r} />
      {r.curve && <FitChart c={r.curve} xLabel={r.polynomial.feature} yLabel={r.polynomial.target} />}
      <p className="text-xs text-gray-500">{tr("x est centré sur sa moyenne (")}{fmt(r.polynomial.centered_on)}{tr(") avant le calcul des puissances : les coefficients se lisent par rapport à cette valeur.")}</p>
    </div>
  );
}

function Regularized({ r }: { r: any }) {
  const maxAbs = Math.max(...r.coefficients.map((c: any) => Math.abs(c.coef_standardized)), 1e-12);
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-night">{r.model}</h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["n", r.n], [tr("Variables (après codage)"), r.n_features], [tr("Variables retenues"), `${r.n_nonzero} / ${r.n_features}`], [tr("Pénalité α"), fmt(r.alpha, 3)],
          ...(r.l1_ratio != null ? [[tr("Part L1 (l1_ratio)"), fmt(r.l1_ratio, 3)]] : []),
          [tr("R² (entraînement)"), fmt(r.r2_train)], [tr("RMSE (entraînement)"), fmt(r.rmse_train)], [tr("RMSE (validation croisée)"), fmt(r.cv_rmse)], [tr("R² validation croisée (approx.)"), fmt(r.cv_r2_approx)]].map(([k, v]) => (
          <div key={String(k)} className="rounded-lg bg-surface p-3"><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>
        ))}
      </div>
      <div>
        <h4 className="mb-2 text-sm font-medium">{tr("Coefficients standardisés (comparables entre variables)")}</h4>
        <div className="space-y-1">
          {r.coefficients.map((c: any) => (
            <div key={c.term} className="grid grid-cols-[180px_1fr_70px] items-center gap-3 text-sm">
              <span className="truncate" title={c.term}>{c.term}</span>
              <div className="h-2 rounded bg-gray-100"><div className="h-2 rounded" style={{ width: `${Math.round((100 * Math.abs(c.coef_standardized)) / maxAbs)}%`, background: c.coef_standardized >= 0 ? "#2f6bff" : "#f59e0b" }} /></div>
              <span className="text-right tabular-nums">{fmt(c.coef_standardized, 3)}</span>
            </div>
          ))}
        </div>
        <p className="mt-1 text-xs text-gray-500">{tr("Bleu = effet positif, orange = effet négatif.")}</p>
      </div>
      <Table head={[tr("Terme"), tr("Coef. standardisé"), tr("Coef. (échelle d'origine)"), tr("Retenue")]}
        rows={[...r.coefficients.map((c: any) => [c.term, fmt(c.coef_standardized), fmt(c.coef_original), c.selected ? "✓" : "- (nul)"]), [tr("Constante"), "", fmt(r.intercept), ""]]} />
      <Warn items={r.warnings} />
      <ul className="list-disc space-y-1 pl-5 text-xs text-gray-500">{r.notes?.map((n: string) => <li key={n}>{n}</li>)}</ul>
    </div>
  );
}

export default function ResultView({ kind, result }: { kind: string; result: any }) {
  if (kind === "descriptive")
    return <Table head={[tr("Variable"), "n", tr("Moyenne"), tr("Médiane"), tr("Écart-type"), "CV", tr("Min"), tr("Max"), tr("Asymétrie"), "IC 95 % moyenne"]}
      rows={Object.entries<any>(result).map(([k, v]) => [k, v.n, fmt(v.mean), fmt(v.median), fmt(v.std), fmt(v.cv, 3), fmt(v.min), fmt(v.max), fmt(v.skewness, 3), v.ci_mean ? `[${fmt(v.ci_mean.lower, 4)} ; ${fmt(v.ci_mean.upper, 4)}]` : "-"])} />;
  if (kind === "correlation") return <ChartView kind="heatmap" data={result} title={trf("Matrice de corrélation ({0})", result.method)} />;
  if (kind === "linear_regression") return <Regression r={result} />;
  if (kind === "polynomial_regression") return <Polynomial r={result} />;
  if (kind === "regularized_regression") return <Regularized r={result} />;
  if (kind === "anova_twoway") return <AnovaTwoWay r={result} />;
  if (kind === "logistic_regression") return <Logistic r={result} />;
  if (kind === "pca_analysis") return <PCAView r={result} />;
  if (kind === "kmeans") return <KMeansView r={result} />;
  if (kind === "hierarchical_clustering") return <HierarchicalView r={result} />;
  if (kind.startsWith("ml_")) return <MLView r={result} />;
  if (kind === "forecast") return <ForecastView r={result} />;
  if (kind === "control_chart") return <ControlChartView r={result} />;
  if (kind === "capability") return <CapabilityView r={result} />;
  if (kind === "pareto") return <ParetoView r={result} />;
  if (kind === "gage_rr") return <GageRRView r={result} />;
  if (kind === "doe_factorial") return <DOEView r={result} />;
  if (kind === "pls_regression") return <PLSView r={result} />;
  if (kind === "accuracy_profile") return <AccuracyView r={result} />;
  return <TestResult r={result} />;
}
