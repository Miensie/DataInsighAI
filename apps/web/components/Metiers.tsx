"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Icon, { type IconName } from "@/components/Icons";
import Photo from "@/components/Photo";
import type { Locale } from "@/lib/i18n";

export type Metier = { t: string; q: string; d: string; img: string; alt: string; icon: IconName; tools: string[] };

const DUR = 6500;

/** Questions par métier : onglets qui défilent seuls (pause au survol ou au clavier), photo et question du métier choisi. */
export default function Metiers({ items, locale, cta, ctaHref, toolsLabel, answerLabel }:
  { items: Metier[]; locale: Locale; cta: string; ctaHref: string; toolsLabel: string; answerLabel: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [auto, setAuto] = useState(true);
  useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) setAuto(false); }, []);
  useEffect(() => {
    if (!auto || paused) return;
    const id = setTimeout(() => setI((k) => (k + 1) % items.length), DUR);
    return () => clearTimeout(id);
  }, [i, paused, auto, items.length]);
  const m = items[i];
  const quote = (s: string) => (locale === "fr" ? `« ${s} »` : `“${s}”`);

  return (
    <div className={`grid gap-8 lg:grid-cols-[0.9fr_1.6fr] ${paused ? "tab-paused" : ""}`}
         onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
         onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
      <div role="tablist" aria-orientation="vertical" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        {items.map((it, k) => {
          const on = k === i;
          return (
            <button key={it.t} role="tab" aria-selected={on} aria-controls="metier-panel" id={`metier-tab-${k}`} onClick={() => setI(k)}
                    className={`relative flex shrink-0 items-center gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 text-left transition-all duration-300 lg:w-full ${on
                      ? "border-electric/30 bg-white shadow-[0_18px_40px_-24px_rgba(47,107,255,.6)]" : "border-transparent bg-white/60 hover:bg-white"}`}>
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${on ? "bg-electric text-white" : "bg-electric/10 text-electric"}`}>
                <Icon name={it.icon} />
              </span>
              <span className={`whitespace-nowrap font-semibold lg:whitespace-normal ${on ? "text-night" : "text-gray-600"}`}>{it.t}</span>
              {on && auto && <span key={`p${i}`} aria-hidden="true" className="tab-progress absolute inset-x-0 bottom-0 h-0.5 bg-electric" style={{ ["--dur" as string]: `${DUR}ms` }} />}
            </button>
          );
        })}
      </div>

      <div id="metier-panel" role="tabpanel" aria-labelledby={`metier-tab-${i}`} key={i} className="panel-in">
        <div className="relative">
          <Photo src={m.img} alt={m.alt} className="aspect-[16/9] rounded-3xl shadow-[0_30px_60px_-30px_rgba(11,31,75,.55)]" />
          <div aria-hidden="true" className="absolute inset-0 rounded-3xl bg-gradient-to-t from-night/70 via-night/10 to-transparent" />
          <p className="absolute bottom-4 left-4 right-4 max-w-xl rounded-2xl bg-white/95 px-5 py-4 text-[0.98rem] font-semibold leading-snug text-night shadow-lg backdrop-blur sm:bottom-6 sm:left-6">
            <span className="mb-1 flex items-center gap-2 text-xs font-medium text-electric"><Icon name="chat" className="h-4 w-4" />{m.t}</span>
            {quote(m.q)}
          </p>
          <div aria-hidden="true" className="anim-float absolute -right-3 -top-5 hidden rounded-2xl bg-white p-3 shadow-[0_20px_40px_-18px_rgba(11,31,75,.5)] sm:block">
            <svg viewBox="0 0 96 40" className="h-10 w-24">
              {[14, 22, 30, 19, 36, 27].map((h, k) => (
                <rect key={k} x={k * 16 + 2} y={40 - h} width="11" height={h} rx="2.5" fill={k === 4 ? "#2f6bff" : "#cddafb"}
                      className="bar-pulse" style={{ animationDelay: `${k * 0.25}s` }} />
              ))}
            </svg>
          </div>
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-[1.3fr_1fr]">
          <div>
            <h3 className="text-sm font-bold text-electric">{answerLabel}</h3>
            <p className="mt-2 leading-relaxed text-gray-700">{m.d}</p>
            <Link href={ctaHref} className="btn btn-primary mt-5 rounded-full px-5 py-2.5">{cta}</Link>
          </div>
          <div>
            <h3 className="text-sm font-bold text-night">{toolsLabel}</h3>
            <ul className="mt-3 space-y-2">
              {m.tools.map((x) => (
                <li key={x} className="flex items-center gap-2.5 text-sm text-gray-700">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-signal/15 text-signal"><Icon name="check" className="h-3.5 w-3.5" /></span>{x}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
