import type { ReactNode } from "react";
import Icon, { type IconName } from "@/components/Icons";

/** Bandeau de titre des pages de l'application (même style que le tableau de bord). */
export default function PageHeader({ icon, title, lede, children }: { icon: IconName; title: string; lede?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-night px-6 py-8 text-white sm:px-9">
      <div aria-hidden="true" className="blob blob-a -right-10 -top-16 h-64 w-64 bg-electric/50" />
      <div aria-hidden="true" className="blob blob-b bottom-[-60px] left-1/3 h-48 w-48 bg-signal/20" />
      <svg aria-hidden="true" viewBox="0 0 200 200" className="spin-slow absolute -right-12 top-1/2 hidden h-56 w-56 -translate-y-1/2 text-white/15 md:block">
        <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 8" />
      </svg>
      <span aria-hidden="true" className="anim-float absolute right-10 top-1/2 hidden -translate-y-1/2 md:block">
        <span className="grid h-20 w-20 place-items-center rounded-3xl bg-white/10 text-white ring-1 ring-white/15 backdrop-blur">
          <Icon name={icon} className="h-10 w-10" />
        </span>
      </span>
      <div className="relative max-w-2xl md:pr-28">
        <h1 className="flex items-center gap-3 text-3xl font-extrabold sm:text-4xl">
          <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 md:hidden"><Icon name={icon} className="h-5 w-5" /></span>
          {title}
        </h1>
        {lede && <p className="mt-2 leading-relaxed text-blue-100/85">{lede}</p>}
        {children && <div className="mt-4 flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </section>
  );
}
