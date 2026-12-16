import { tr } from "@/lib/i18n";
/** Éléments communs aux résultats : interprétation en clair et avertissements. */
const TONES = {
  info: { box: "border-electric/20 bg-electric/[.05]", icon: "bg-electric text-white", label: tr("Interprétation") },
  good: { box: "border-signal/25 bg-signal/[.07]", icon: "bg-signal text-white", label: tr("Interprétation") },
  bad: { box: "border-alerte/25 bg-alerte/[.06]", icon: "bg-alerte text-white", label: tr("À surveiller") },
  warn: { box: "border-ambre/25 bg-ambre/[.07]", icon: "bg-ambre text-white", label: tr("À surveiller") },
};

export function Interpretation({ text, tone = "info" }: { text?: string | null; tone?: keyof typeof TONES }) {
  if (!text) return null;
  const t = TONES[tone];
  return (
    <div className={`flex gap-3 rounded-2xl border p-4 ${t.box}`}>
      <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${t.icon}`}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
        </svg>
      </span>
      <div className="text-sm leading-relaxed text-ink"><p className="mb-0.5 text-xs font-bold text-night">{t.label}</p>{text}</div>
    </div>
  );
}

export function Warn({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return (
    <ul className="space-y-1.5 rounded-2xl border border-ambre/25 bg-ambre/[.07] p-4 text-sm text-gray-800" role="note">
      {items.map((w) => (
        <li key={w} className="flex gap-2.5">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-ambre" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 3l10 18H2z M12 10v4 M12 17.5v.01" /></svg>
          <span>{w}</span>
        </li>
      ))}
    </ul>
  );
}
