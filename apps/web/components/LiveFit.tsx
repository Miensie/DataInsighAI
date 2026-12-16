"use client";
import { useMemo, useState } from "react";
import { normal, ols, rng, tQuantile } from "@/lib/stats";

/* Démonstration de la page d'accueil : un échantillon SIMULÉ (étiqueté comme tel), ajusté en direct par moindres
   carrés. Les valeurs affichées sont réellement calculées à partir des points dessinés. */
const W = 520, H = 330, M = { l: 48, r: 18, t: 18, b: 42 };
const X0 = 180, X1 = 240, Y0 = 96, Y1 = 100;

function sample(seed: number) {
  const r = rng(seed * 7919 + 13);
  const slope = 0.03 + r() * 0.035;
  return Array.from({ length: 22 }, () => {
    const x = X0 + 4 + r() * (X1 - X0 - 8);
    return { x, y: 96.6 + slope * (x - X0) + normal(r) * 0.32 };
  });
}

const TXT = {
  fr: { num: "fr-FR", obs: "Observations", slope: "Pente (%/°C)", p: "p-value (pente)", title: "Pureté selon la température de compoundage",
    sample: "Échantillon simulé n°", aria: (n: number, r2: string) => `Nuage de ${n} points simulés et droite de régression, R² = ${r2}`,
    xLabel: "Température (°C)", yLabel: "Pureté (%)", note: "Droite des moindres carrés et intervalle de confiance à 95 % de la moyenne, recalculés à chaque tirage.",
    redraw: "Tirer un nouvel échantillon" },
  en: { num: "en-US", obs: "Observations", slope: "Slope (%/°C)", p: "p-value (slope)", title: "Purity versus compounding temperature",
    sample: "Simulated sample no. ", aria: (n: number, r2: string) => `Scatter of ${n} simulated points and regression line, R² = ${r2}`,
    xLabel: "Temperature (°C)", yLabel: "Purity (%)", note: "Least-squares line and 95% confidence interval of the mean, recalculated with each draw.",
    redraw: "Draw a new sample" },
};

export default function LiveFit({ locale = "fr" }: { locale?: "fr" | "en" }) {
  const t = TXT[locale];
  const fr = (v: number, d: number) => v.toLocaleString(t.num, { minimumFractionDigits: d, maximumFractionDigits: d });
  const pText = (p: number) => (p < 0.001 ? `< ${fr(0.001, 3)}` : fr(p, 3));
  const [seed, setSeed] = useState(1);
  const pts = useMemo(() => sample(seed), [seed]);
  const fit = useMemo(() => ols(pts.map((p) => p.x), pts.map((p) => p.y)), [pts]);
  const sx = (x: number) => M.l + ((x - X0) / (X1 - X0)) * (W - M.l - M.r);
  const sy = (y: number) => M.t + (1 - (y - Y0) / (Y1 - Y0)) * (H - M.t - M.b);
  const tq = tQuantile(0.975, fit.df);
  const grid = Array.from({ length: 41 }, (_, i) => X0 + 2 + (i * (X1 - X0 - 4)) / 40);
  const band = grid.map((x) => {
    const yh = fit.intercept + fit.slope * x;
    const h = tq * fit.s * Math.sqrt(1 / fit.n + (x - fit.mx) ** 2 / fit.sxx);
    return { x, lo: yh - h, hi: yh + h };
  });
  const bandPath = `M${band.map((b) => `${sx(b.x)},${sy(b.hi)}`).join("L")}L${[...band].reverse().map((b) => `${sx(b.x)},${sy(b.lo)}`).join("L")}Z`;
  const xa = X0 + 2, xb = X1 - 2;
  const lineLen = Math.hypot(sx(xb) - sx(xa), sy(fit.intercept + fit.slope * xb) - sy(fit.intercept + fit.slope * xa));
  const readout = [
    { k: t.obs, v: String(fit.n) },
    { k: t.slope, v: `${fr(fit.slope, 4)} ± ${fr(fit.seSlope, 4)}` },
    { k: "R²", v: fr(fit.r2, 3) },
    { k: t.p, v: pText(fit.p) },
  ];

  return (
    <figure className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_24px_60px_-30px_rgba(11,31,75,.45)]">
      <div className="flex items-baseline justify-between gap-4 border-b border-gray-200 px-5 py-3">
        <figcaption className="text-sm font-medium text-night">{t.title}</figcaption>
        <span className="text-xs text-gray-500">{t.sample}{seed}</span>
      </div>
      <div className="graph-paper">
        <svg key={seed} viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img"
             aria-label={t.aria(fit.n, fr(fit.r2, 3))}>
          {[96, 97, 98, 99, 100].map((v) => (
            <g key={v}>
              <line x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} stroke="#c9d2e1" strokeWidth=".8" />
              <text x={M.l - 8} y={sy(v) + 4} textAnchor="end" fontSize="11" fill="#4e5a70">{v}</text>
            </g>
          ))}
          {[180, 195, 210, 225, 240].map((v) => (
            <text key={v} x={sx(v)} y={H - M.b + 18} textAnchor="middle" fontSize="11" fill="#4e5a70">{v}</text>
          ))}
          <text x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#6b778d">{t.xLabel}</text>
          <text x={12} y={(M.t + H - M.b) / 2} textAnchor="middle" fontSize="11" fill="#6b778d" transform={`rotate(-90 12 ${(M.t + H - M.b) / 2})`}>{t.yLabel}</text>
          <path d={bandPath} fill="#2f6bff" fillOpacity=".12" className="anim-band" style={{ animationDelay: "1.55s" }} />
          {pts.map((p, i) => (
            <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="4.2" fill="#0b1f4b" className="anim-settle"
                    style={{ animationDelay: `${0.05 + i * 0.035}s` }} />
          ))}
          <line x1={sx(xa)} y1={sy(fit.intercept + fit.slope * xa)} x2={sx(xb)} y2={sy(fit.intercept + fit.slope * xb)}
                stroke="#2f6bff" strokeWidth="2.6" strokeLinecap="round" className="anim-draw"
                style={{ ["--len" as string]: lineLen, animationDelay: "0.95s" } as React.CSSProperties} />
        </svg>
      </div>
      <dl key={`r${seed}`} className="grid grid-cols-2 border-t border-gray-200 sm:grid-cols-[0.8fr_1.5fr_0.7fr_1fr]">
        {readout.map((r, i) => (
          <div key={r.k} className="anim-fade border-gray-200 px-4 py-3 [&:not(:first-child)]:sm:border-l" style={{ animationDelay: `${1.9 + i * 0.08}s` }}>
            <dt className="text-xs text-gray-500">{r.k}</dt>
            <dd className="tabular mt-0.5 whitespace-nowrap text-[0.95rem] font-semibold text-night">{r.v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-5 py-3">
        <p className="text-xs text-gray-600">{t.note}</p>
        <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setSeed((s) => s + 1)}>{t.redraw}</button>
      </div>
    </figure>
  );
}
