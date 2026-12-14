"use client";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const PALETTE = ["#2f6bff", "#0e9f7a", "#c98200", "#8a5cf6", "#d23f4e", "#06a1c4", "#0b1f4b", "#9aa6bc"];
const f = (v: unknown, d = 3) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toPrecision(d)).toLocaleString("fr-FR") : "—");

function Stat({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map(([k, v]) => <div key={k} className="rounded-lg bg-surface p-3"><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>)}
    </div>
  );
}

function Grid({ rows, first, cols, heat }: { rows: any[]; first: string; cols: string[]; heat?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">{first === "variable" ? "Variable" : first === "cluster" ? "Groupe" : first}</th>
          {cols.map((c) => <th key={c} className="py-1 pr-4">{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i} className="border-b last:border-0">
            <th className="py-1 pr-4 font-medium">{r[first]}</th>
            {cols.map((c) => {
              const v = r[c];
              const strong = heat != null && typeof v === "number" && Math.abs(v) >= heat;
              return <td key={c} className={`py-1 pr-4 ${strong ? "font-semibold text-electric" : ""}`}>{f(v)}</td>;
            })}
          </tr>))}</tbody>
      </table>
    </div>
  );
}

function Interpretation({ r }: { r: any }) {
  return (
    <>
      {r.warnings?.length > 0 && <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-800" role="note">{r.warnings.map((w: string) => <li key={w}>⚠ {w}</li>)}</ul>}
      {r.interpretation && <p className="rounded-lg bg-blue-50 p-3 text-sm text-night">{r.interpretation}</p>}
    </>
  );
}

function GroupScatter({ points, title }: { points: any[]; title: string }) {
  const groups = [...new Set(points.map((p) => p.group ?? "Observations"))];
  return (
    <figure>
      <figcaption className="mb-2 text-sm font-medium">{title}</figcaption>
      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ left: 8, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" dataKey="pc1" name="CP1" domain={["auto", "auto"]} label={{ value: "CP1", position: "insideBottom", offset: -8 }} tickFormatter={(v) => f(v, 2)} />
            <YAxis type="number" dataKey="pc2" name="CP2" domain={["auto", "auto"]} label={{ value: "CP2", angle: -90, position: "insideLeft" }} tickFormatter={(v) => f(v, 2)} />
            <Tooltip formatter={(v: any) => f(v)} />
            {groups.length > 1 && <Legend verticalAlign="top" />}
            {groups.map((g, i) => (
              <Scatter key={g} name={g} data={points.filter((p) => (p.group ?? "Observations") === g)} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.6} isAnimationActive={false} />
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function PCAView({ r }: { r: any }) {
  const comps = Object.keys(r.loadings?.[0] ?? {}).filter((k) => k !== "variable");
  const scree = r.components.map((c: any) => ({ name: c.component, "Variance (%)": c.variance_pct, "Cumul (%)": c.cumulative_pct }));
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-night">{r.test}</h3>
      <Stat items={[["Observations", r.n], ["Variables", r.columns.length], ["CP1 + CP2", `${f((r.components[0]?.variance_pct ?? 0) + (r.components[1]?.variance_pct ?? 0))} %`], ["Composantes (Kaiser)", r.kaiser_components]]} />
      {r.n_dropped > 0 && <p className="text-xs text-gray-500">{r.n_dropped} ligne(s) incomplète(s) exclue(s).</p>}
      <figure>
        <figcaption className="mb-2 text-sm font-medium">Éboulis des valeurs propres</figcaption>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={scree}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} allowDataOverflow tickFormatter={(v) => `${v} %`} />
              <Tooltip formatter={(v: any) => `${f(v)} %`} />
              <Legend verticalAlign="top" />
              <Bar dataKey="Variance (%)" fill={PALETTE[0]} isAnimationActive={false} />
              <Line dataKey="Cumul (%)" stroke={PALETTE[6]} strokeWidth={2} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <div>
        <h4 className="mb-1 text-sm font-medium">Valeurs propres</h4>
        <Grid rows={r.components.map((c: any) => ({ ...c, "Valeur propre": c.eigenvalue, "Variance (%)": c.variance_pct, "Cumul (%)": c.cumulative_pct }))}
              first="component" cols={["Valeur propre", "Variance (%)", "Cumul (%)"]} />
      </div>
      <div>
        <h4 className="mb-1 text-sm font-medium">Corrélations variables–composantes</h4>
        <Grid rows={r.loadings} first="variable" cols={comps} heat={0.7} />
        <p className="mt-1 text-xs text-gray-500">En bleu : corrélation de 0,7 ou plus en valeur absolue, la variable structure fortement la composante.</p>
      </div>
      <details className="text-sm"><summary className="cursor-pointer font-medium">Contributions des variables (%)</summary>
        <div className="mt-2"><Grid rows={r.contributions} first="variable" cols={comps} /></div></details>
      {r.scores?.length > 0 && <GroupScatter points={r.scores} title="Projection des observations sur le premier plan factoriel" />}
      <Interpretation r={r} />
    </div>
  );
}

function ClusterTable({ r }: { r: any }) {
  const means = Object.keys(r.clusters?.[0] ?? {}).filter((k) => k !== "cluster" && k !== "size");
  return <Grid rows={r.clusters.map((c: any) => ({ ...c, cluster: `Groupe ${c.cluster}`, Effectif: c.size }))} first="cluster"
               cols={["Effectif", ...means]} />;
}

export function KMeansView({ r }: { r: any }) {
  const elbow = r.elbow.map((e: any) => ({ k: e.k, Inertie: e.inertia, Silhouette: e.silhouette }));
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-night">{r.test}</h3>
      <Stat items={[["Observations", r.n], ["Groupes", r.k], ["Silhouette moyenne", f(r.silhouette, 2)], ["Inertie intra-groupes", f(r.inertia)]]} />
      <div>
        <h4 className="mb-1 text-sm font-medium">Profil des groupes (effectif et moyennes)</h4>
        <ClusterTable r={r} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[["Inertie", "Courbe du coude : cherchez la cassure"], ["Silhouette", "Silhouette : plus elle est haute, mieux les groupes sont séparés"]].map(([key, title], i) => (
          <figure key={key}>
            <figcaption className="mb-2 text-sm font-medium">{title}</figcaption>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={elbow}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="k" label={{ value: "k", position: "insideBottomRight", offset: -4 }} />
                  <YAxis tickFormatter={(v) => f(v, 2)} />
                  <Tooltip formatter={(v: any) => f(v)} />
                  <Line dataKey={key} stroke={PALETTE[i]} strokeWidth={2} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </figure>
        ))}
      </div>
      {r.projection && <GroupScatter points={r.projection} title="Groupes projetés sur le premier plan de l'ACP" />}
      <Interpretation r={r} />
    </div>
  );
}

function Dendrogram({ d }: { d: any }) {
  const W = 760, H = 300, P = 28;
  const xs = d.icoord.flat() as number[], ys = d.dcoord.flat() as number[];
  const xMax = Math.max(...xs, 10) + 5, yMax = Math.max(...ys, 1e-9);
  const X = (x: number) => P + (x / xMax) * (W - 2 * P);
  const Y = (y: number) => H - P - (y / yMax) * (H - 2 * P);
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} className="h-auto w-full" role="img" aria-label="Dendrogramme">
      <line x1={P} x2={P} y1={P} y2={H - P} stroke="#cbd2e1" />
      <text x={4} y={P - 8} fontSize="11" fill="#6b7280">Distance</text>
      {d.icoord.map((ic: number[], i: number) => (
        <polyline key={i} fill="none" stroke={PALETTE[0]} strokeWidth={1.5}
                  points={ic.map((x, j) => `${X(x)},${Y(d.dcoord[i][j])}`).join(" ")} />
      ))}
      {d.leaves.map((l: string, i: number) => (
        <text key={i} x={X(5 + 10 * i)} y={H - P + 14} fontSize="9" textAnchor="middle" fill="#4b5563">{l}</text>
      ))}
    </svg>
  );
}

export function HierarchicalView({ r }: { r: any }) {
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-night">{r.test}</h3>
      <Stat items={[["Observations", r.n], ["Groupes", r.k], ["Corrélation cophénétique", f(r.cophenetic_correlation, 2)], ["Lignes exclues", r.n_dropped]]} />
      <figure>
        <figcaption className="mb-2 text-sm font-medium">Dendrogramme (30 dernières fusions ; « (n) » = nombre d&apos;observations regroupées)</figcaption>
        <Dendrogram d={r.dendrogram} />
      </figure>
      <div>
        <h4 className="mb-1 text-sm font-medium">Profil des groupes (effectif et moyennes)</h4>
        <ClusterTable r={r} />
      </div>
      <Interpretation r={r} />
    </div>
  );
}

const ALGO: Record<string, string> = { linear: "Régression linéaire", logistic: "Régression logistique", random_forest: "Random Forest", decision_tree: "Arbre de décision", compare: "Comparaison" };

/** Résultat d'un entraînement ML (historique, rapports) : un modèle ou une comparaison. */
export function MLView({ r }: { r: any }) {
  const models = r.algorithm === "compare" ? r.models ?? [] : [r];
  const test = Object.keys(models[0]?.metrics ?? {});
  const cv = Object.keys(models[0]?.cross_validation?.metrics ?? {});
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-night">{r.task === "classification" ? "Classification" : "Régression"} — {ALGO[r.algorithm] ?? r.algorithm}</h3>
      <p className="text-sm text-gray-500">{r.n_train} lignes d&apos;entraînement, {r.n_test} lignes de test</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead><tr className="border-b text-gray-500"><th className="py-1 pr-4">Modèle</th>
            {test.map((m) => <th key={m} className="py-1 pr-4">Test {m}</th>)}{cv.map((m) => <th key={m} className="py-1 pr-4">Validation croisée {m}</th>)}</tr></thead>
          <tbody>{models.map((m: any) => (
            <tr key={m.algorithm} className="border-b last:border-0"><th className="py-1 pr-4 font-medium">{ALGO[m.algorithm] ?? m.algorithm}</th>
              {test.map((k) => <td key={k} className="py-1 pr-4">{f(m.metrics?.[k], 4)}</td>)}
              {cv.map((k) => <td key={k} className="py-1 pr-4">{f(m.cross_validation?.metrics?.[k]?.mean, 4)} ± {f(m.cross_validation?.metrics?.[k]?.std, 2)}</td>)}
            </tr>))}</tbody>
        </table>
      </div>
      {models.length === 1 && models[0].feature_importance?.length > 0 && (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={models[0].feature_importance.slice(0, 12)} layout="vertical" margin={{ left: 24 }}>
              <XAxis type="number" tickFormatter={(v) => f(v, 2)} />
              <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: any) => f(v)} />
              <Bar dataKey="importance" name="Importance" fill={PALETTE[0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
