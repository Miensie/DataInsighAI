/* Marque : trois mesures et la droite qui les ajuste. */
export function Mark({ className = "h-7 w-7", tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const fg = tone === "light" ? "#ffffff" : "#0b1f4b";
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7" fill="none" stroke={fg} strokeOpacity=".35" strokeWidth="1.5" />
      <line x1="6" y1="24" x2="26" y2="8" stroke="#2f6bff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="9" cy="19" r="2.2" fill={fg} />
      <circle cx="16" cy="17.5" r="2.2" fill={fg} />
      <circle cx="23" cy="9" r="2.2" fill={fg} />
    </svg>
  );
}

export default function Logo({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark tone={tone} />
      <span className={`text-[1.05rem] font-semibold tracking-tight ${tone === "light" ? "text-white" : "text-night"}`}>
        DataInsight <span className="text-electric">AI</span>
      </span>
    </span>
  );
}
