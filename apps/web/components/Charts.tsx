"use client";
import { useRef } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";
import type { ChartKind } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
const PALETTE = ["#2f6bff", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#6b7280"];
const num = (v: number | null | undefined, d = 4) => (v == null ? "—" : Number(v.toPrecision(d)).toString());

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

function Scatterplot({ d }: { d: any }) {
  const groups: Record<string, any[]> = {};
  for (const p of d.points) (groups[p.group ?? "Observations"] ??= []).push(p);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ left: 8, bottom: 16 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis type="number" dataKey="x" name={d.x} domain={["auto", "auto"]} label={{ value: d.x, position: "insideBottom", offset: -8 }} />
        <YAxis type="number" dataKey="y" name={d.y} domain={["auto", "auto"]} label={{ value: d.y, angle: -90, position: "insideLeft" }} />
        <Tooltip cursor={{ strokeDasharray: "3 3" }} />
        {Object.keys(groups).length > 1 && <Legend verticalAlign="top" />}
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
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Boîtes à moustaches de ${d.value}`} className="h-full w-full">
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
      <table className="border-collapse text-xs" aria-label={`Matrice de corrélation (${d.method})`}>
        <thead><tr><th />{d.columns.map((c: string) => <th key={c} className="px-2 pb-1 font-medium">{c}</th>)}</tr></thead>
        <tbody>
          {d.columns.map((r: string, i: number) => (
            <tr key={r}>
              <th className="pr-2 text-right font-medium">{r}</th>
              {d.matrix[i].map((v: number | null, j: number) => (
                <td key={j} style={{ background: color(v) }} className={`h-10 w-16 text-center ${v != null && Math.abs(v) > 0.6 ? "text-white" : ""}`}>{v == null ? "—" : v.toFixed(2)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href; a.download = name; a.click();
}

export default function ChartView({ kind, data, title }: { kind: ChartKind; data: any; title: string }) {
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
        {kind === "scatter" && <Scatterplot d={data} />}
        {kind === "boxplot" && <Boxplot d={data} />}
        {kind === "heatmap" && <Heatmap d={data} />}
      </div>
      <p className="mt-2 text-xs text-gray-500">
        {kind === "scatter" && `${data.n_shown} points affichés sur ${data.n_total}${data.pearson_r != null ? ` · r de Pearson = ${data.pearson_r.toFixed(3)} (corrélation ≠ causalité)` : ""}`}
        {kind === "histogram" && `n = ${data.n} · moyenne ${num(data.mean)} · médiane ${num(data.median)}`}
        {kind === "boxplot" && "Moustaches = valeurs dans 1,5 × IQR ; cercle plein = valeurs aberrantes ; cercle blanc = moyenne."}
        {kind === "bar" && `${data.n_categories} modalité(s)${data.other_count ? ` · ${data.other_count} observation(s) dans les modalités non affichées` : ""}${data.n_missing ? ` · ${data.n_missing} manquant(s)` : ""}`}
      </p>
    </figure>
  );
}
