"use client";
import { useRef } from "react";
import {
  Bar, BarChart, Brush, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";
import type { ChartKind } from "@/lib/api";
import { tr, trf, nf } from "@/lib/i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
const PALETTE = ["#2f6bff", "#0b1f4b", "#0e9f7a", "#c98200", "#8a5cf6", "#d23f4e", "#06a1c4", "#9aa6bc"];
export type ChartOptions = { legend: boolean; xLabel: string; yLabel: string };
const num = (v: number | null | undefined, d = 4) => (v == null ? "-" : Number(v.toPrecision(d)).toLocaleString(nf(), { maximumFractionDigits: 12, useGrouping: false }));

function Histogram({ d }: { d: any }) {
  const data = d.bins.map((b: any) => ({ label: `${num(b.start, 3)} – ${num(b.end, 3)}`, Effectif: b.count }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} barCategoryGap={1}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" interval="preserveStartEnd" tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} />
        <Tooltip />
        <Bar dataKey="Effectif" fill={PALETTE[0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Categories({ d }: { d: any }) {
  const data = d.categories.map((c: any) => ({ label: c.label, Effectif: c.count }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} />
        <Tooltip />
        <Bar dataKey="Effectif" fill={PALETTE[0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Scatterplot({ d, o }: { d: any; o: ChartOptions }) {
  const groups: Record<string, any[]> = {};
  for (const p of d.points) (groups[p.group ?? tr("Observations")] ??= []).push(p);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ left: 8, bottom: 16 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis type="number" dataKey="x" name={d.x} domain={["auto", "auto"]} label={{ value: o.xLabel || d.x, position: "insideBottom", offset: -8 }} />
        <YAxis type="number" dataKey="y" name={d.y} domain={["auto", "auto"]} label={{ value: o.yLabel || d.y, angle: -90, position: "insideLeft" }} />
        <Tooltip cursor={{ strokeDasharray: "3 3" }} />
        {o.legend && Object.keys(groups).length > 1 && <Legend verticalAlign="top" />}
        {Object.entries(groups).map(([g, pts], i) => (
          <Scatter key={g} name={g} data={pts} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.7} isAnimationActive={false} />
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  );
}

function Boxplot({ d }: { d: any }) {
  const W = 640, H = 320, m = { l: 56, r: 16, t: 16, b: 40 };
  const all: number[] = d.boxes.flatMap((b: any) => [b.whisker_low, b.whisker_high, ...b.outliers]);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.05; lo -= pad; hi += pad;
  const y = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const step = (W - m.l - m.r) / d.boxes.length, bw = Math.min(60, step * 0.5);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={trf("Boîtes à moustaches de {0}", d.value)} className="h-full w-full">
      <rect width={W} height={H} fill="white" />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="#e5e7eb" />
          <text x={m.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#374151">{num(t, 3)}</text>
        </g>
      ))}
      {d.boxes.map((b: any, i: number) => {
        const cx = m.l + step * (i + 0.5), c = PALETTE[i % PALETTE.length];
        return (
          <g key={b.label}>
            <line x1={cx} x2={cx} y1={y(b.whisker_low)} y2={y(b.whisker_high)} stroke="#374151" />
            <line x1={cx - bw / 4} x2={cx + bw / 4} y1={y(b.whisker_low)} y2={y(b.whisker_low)} stroke="#374151" />
            <line x1={cx - bw / 4} x2={cx + bw / 4} y1={y(b.whisker_high)} y2={y(b.whisker_high)} stroke="#374151" />
            <rect x={cx - bw / 2} y={y(b.q3)} width={bw} height={Math.max(1, y(b.q1) - y(b.q3))} fill={c} fillOpacity={0.35} stroke={c} />
            <line x1={cx - bw / 2} x2={cx + bw / 2} y1={y(b.median)} y2={y(b.median)} stroke="#111827" strokeWidth={2} />
            <circle cx={cx} cy={y(b.mean)} r={3} fill="white" stroke="#111827" />
            {b.outliers.map((o: number, k: number) => <circle key={k} cx={cx} cy={y(o)} r={2.5} fill="none" stroke={c} />)}
            <text x={cx} y={H - 20} textAnchor="middle" fontSize="12" fill="#374151">{b.label} (n={b.n})</text>
          </g>
        );
      })}
    </svg>
  );
}

function Heatmap({ d }: { d: any }) {
  const color = (v: number | null) => {
    if (v == null) return "#e5e7eb";
    const a = Math.min(1, Math.abs(v));
    return v >= 0 ? `rgba(47,107,255,${a})` : `rgba(245,158,11,${a})`;
  };
  return (
    <div className="h-full overflow-auto">
      <table className="border-collapse text-xs" aria-label={trf("Matrice de corrélation ({0})", d.method)}>
        <thead><tr><th />{d.columns.map((c: string) => <th key={c} className="px-2 pb-1 font-medium">{c}</th>)}</tr></thead>
        <tbody>
          {d.columns.map((r: string, i: number) => (
            <tr key={r}>
              <th className="pr-2 text-right font-medium">{r}</th>
              {d.matrix[i].map((v: number | null, j: number) => (
                <td key={j} style={{ background: color(v) }} className={`h-10 w-16 text-center ${v != null && Math.abs(v) > 0.6 ? "text-white" : ""}`}>{v == null ? "-" : v.toFixed(2).replace(".", ",")}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PieView({ d, o }: { d: any; o: ChartOptions }) {
  const data = d.categories.map((c: any) => ({ name: c.label, value: c.count }));
  if (d.other_count) data.push({ name: tr("Autres"), value: d.other_count });
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="45%" outerRadius="80%" paddingAngle={1} isAnimationActive={false}
             label={({ percent }: any) => `${(percent * 100).toLocaleString(nf(), { maximumFractionDigits: 1 })} %`}>
          {data.map((_: any, i: number) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Pie>
        <Tooltip />
        {o.legend && <Legend />}
      </PieChart>
    </ResponsiveContainer>
  );
}

function LineView({ d, o }: { d: any; o: ChartOptions }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={d.points} margin={{ left: 8, bottom: 16, right: 12 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="x" type={d.x_numeric ? "number" : "category"} domain={["auto", "auto"]} label={{ value: o.xLabel || d.x, position: "insideBottom", offset: -8 }} />
        <YAxis domain={["auto", "auto"]} label={{ value: o.yLabel || d.y, angle: -90, position: "insideLeft" }} />
        <Tooltip />
        {o.legend && <Legend verticalAlign="top" />}
        <Line type="monotone" dataKey="y" name={d.y} stroke={PALETTE[0]} strokeWidth={2} dot={d.points.length <= 60} isAnimationActive={false} />
        {d.points.length > 20 && <Brush dataKey="x" height={22} stroke={PALETTE[1]} travellerWidth={8} />}
      </LineChart>
    </ResponsiveContainer>
  );
}

function ViolinView({ d }: { d: any }) {
  const W = 640, H = 320, m = { l: 56, r: 16, t: 16, b: 40 };
  const vs = d.violins.filter((v: any) => v.density.length);
  const ys: number[] = vs.flatMap((v: any) => v.density.map((p: any) => p.y));
  if (!ys.length) return <p className="text-sm text-gray-500">{tr("Densité non estimable pour ces données.")}</p>;
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const maxD = Math.max(...vs.flatMap((v: any) => v.density.map((p: any) => p.d)));
  const y = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const step = (W - m.l - m.r) / d.violins.length, half = step * 0.4;
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={trf("Diagrammes en violon de {0}", d.value)} className="h-full w-full">
      <rect width={W} height={H} fill="white" />
      {ticks.map((t) => (
        <g key={t}><line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="#dfe5ef" />
          <text x={m.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#3a4559">{num(t, 3)}</text></g>
      ))}
      {d.violins.map((v: any, i: number) => {
        const cx = m.l + step * (i + 0.5), c = PALETTE[i % PALETTE.length];
        if (!v.density.length) return <text key={v.label} x={cx} y={H / 2} textAnchor="middle" fontSize="11" fill="#6b778d">{tr("n insuffisant")}</text>;
        const right = v.density.map((p: any) => `${cx + (p.d / maxD) * half},${y(p.y)}`);
        const left = [...v.density].reverse().map((p: any) => `${cx - (p.d / maxD) * half},${y(p.y)}`);
        return (
          <g key={v.label}>
            <path d={`M${right.join("L")}L${left.join("L")}Z`} fill={c} fillOpacity={0.22} stroke={c} />
            <rect x={cx - 4} y={y(v.q3)} width={8} height={Math.max(1, y(v.q1) - y(v.q3))} fill="#0b1f4b" rx={2} />
            <circle cx={cx} cy={y(v.median)} r={3} fill="white" />
            <text x={cx} y={H - 20} textAnchor="middle" fontSize="12" fill="#3a4559">{v.label} (n={v.n})</text>
          </g>
        );
      })}
    </svg>
  );
}

function PCAView({ d, o }: { d: any; o: ChartOptions }) {
  const groups: Record<string, any[]> = {};
  for (const p of d.scores) (groups[p.group ?? tr("Observations")] ??= []).push({ x: p.pc1, y: p.pc2 });
  const pct = (i: number) => (d.explained_variance_ratio[i] * 100).toLocaleString(nf(), { maximumFractionDigits: 1 });
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ left: 8, bottom: 16 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis type="number" dataKey="x" name="CP1" domain={["auto", "auto"]} label={{ value: o.xLabel || `CP1 (${pct(0)} %)`, position: "insideBottom", offset: -8 }} />
        <YAxis type="number" dataKey="y" name="CP2" domain={["auto", "auto"]} label={{ value: o.yLabel || `CP2 (${pct(1)} %)`, angle: -90, position: "insideLeft" }} />
        <ReferenceLine x={0} stroke="#9aa6bc" /><ReferenceLine y={0} stroke="#9aa6bc" />
        <Tooltip cursor={{ strokeDasharray: "3 3" }} />
        {o.legend && Object.keys(groups).length > 1 && <Legend verticalAlign="top" />}
        {Object.entries(groups).map(([g, pts], i) => (
          <Scatter key={g} name={g} data={pts} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.7} isAnimationActive={false} />
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  );
}

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href; a.download = name; a.click();
}

const DEFAULT_OPTIONS: ChartOptions = { legend: true, xLabel: "", yLabel: "" };

export default function ChartView({ kind, data, title, options = DEFAULT_OPTIONS }: { kind: ChartKind; data: any; title: string; options?: ChartOptions }) {
  const ref = useRef<HTMLDivElement>(null);

  function svgString(): string | null {
    const svg = ref.current?.querySelector("svg");
    if (!svg) return null;
    const c = svg.cloneNode(true) as SVGSVGElement;
    const r = svg.getBoundingClientRect();
    c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    c.setAttribute("width", String(r.width)); c.setAttribute("height", String(r.height));
    if (!c.getAttribute("viewBox")) c.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
    return new XMLSerializer().serializeToString(c);
  }
  function exportSvg() {
    const s = svgString(); if (!s) return;
    download(URL.createObjectURL(new Blob([s], { type: "image/svg+xml" })), `${title || "graphique"}.svg`);
  }
  function exportPng() {
    const s = svgString(); const svg = ref.current?.querySelector("svg"); if (!s || !svg) return;
    const r = svg.getBoundingClientRect(), scale = 2, img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = r.width * scale; cv.height = r.height * scale;
      const ctx = cv.getContext("2d")!; ctx.fillStyle = "white"; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height); download(cv.toDataURL("image/png"), `${title || "graphique"}.png`);
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  }

  const isHeat = kind === "heatmap";
  return (
    <figure>
      <figcaption className="mb-2 flex items-center justify-between">
        <span className="font-medium">{title}</span>
        {!isHeat && (
          <span className="flex gap-2">
            <button className="btn btn-ghost px-2 py-1 text-xs" onClick={exportSvg}>SVG</button>
            <button className="btn btn-ghost px-2 py-1 text-xs" onClick={exportPng}>PNG</button>
          </span>
        )}
      </figcaption>
      <div ref={ref} className="h-80 w-full">
        {kind === "histogram" && <Histogram d={data} />}
        {kind === "bar" && <Categories d={data} />}
        {kind === "scatter" && <Scatterplot d={data} o={options} />}
        {kind === "pie" && <PieView d={data} o={options} />}
        {kind === "line" && <LineView d={data} o={options} />}
        {kind === "violin" && <ViolinView d={data} />}
        {kind === "pca" && <PCAView d={data} o={options} />}
        {kind === "boxplot" && <Boxplot d={data} />}
        {kind === "heatmap" && <Heatmap d={data} />}
      </div>
      <p className="mt-2 text-xs text-gray-500">
        {kind === "scatter" && trf("{0} points affichés sur {1}{2}", data.n_shown, data.n_total, data.pearson_r != null ? trf(" · r de Pearson = {0} (corrélation ≠ causalité)", data.pearson_r.toLocaleString(nf(), { maximumFractionDigits: 3 })) : "")}
        {kind === "histogram" && trf("n = {0} · moyenne {1} · médiane {2}", data.n, num(data.mean), num(data.median))}
        {kind === "boxplot" && tr("Moustaches = valeurs dans 1,5 × IQR ; cercle plein = valeurs aberrantes ; cercle blanc = moyenne.")}
        {kind === "line" && `${data.n_total} observations${data.aggregated_mean ? tr(" · moyenne de y pour chaque valeur de x") : ""}${data.points.length > 20 ? tr(" · faites glisser la barre du bas pour zoomer") : ""}`}
        {kind === "violin" && tr("Densité par noyau gaussien (règle de Scott) ; barre = quartiles, point blanc = médiane.")}
        {kind === "pca" && trf("ACP sur {0} variables centrées-réduites · n = {1}{2} · variance expliquée CP1 + CP2 = {3} %", data.columns.length, data.n, data.n_dropped ? trf(" ({0} lignes incomplètes exclues)", data.n_dropped) : "", ((data.explained_variance_ratio[0] + data.explained_variance_ratio[1]) * 100).toLocaleString(nf(), { maximumFractionDigits: 1 }))}
        {kind === "pie" && `${trf("{0} observation(s)", data.n)}${data.other_count ? tr(" · « Autres » regroupe les modalités non affichées") : ""}`}
        {kind === "bar" && trf("{0} modalité(s){1}{2}", data.n_categories, data.other_count ? trf(" · {0} observation(s) dans les modalités non affichées", data.other_count) : "", data.n_missing ? ` · ${data.n_missing} manquant(s)` : "")}
      </p>
      {kind === "pca" && (
        <table className="mt-3 text-xs">
          <caption className="mb-1 text-left text-gray-500">{tr("Corrélations variables–composantes")}</caption>
          <thead><tr><th className="pr-4 text-left font-medium">{tr("Variable")}</th><th className="pr-4 text-right font-medium">CP1</th><th className="text-right font-medium">CP2</th></tr></thead>
          <tbody>{data.loadings.map((l: any) => (
            <tr key={l.variable}><td className="pr-4">{l.variable}</td><td className="pr-4 text-right">{num(l.pc1, 3)}</td><td className="text-right">{num(l.pc2, 3)}</td></tr>
          ))}</tbody>
        </table>
      )}
    </figure>
  );
}
