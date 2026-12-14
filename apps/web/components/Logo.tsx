/* Marque : une droite ajustée et les résidus de trois observations (« l'ajustement et ses écarts »).
   Même dessin que public/icon.svg ; la tuile bleue reste lisible sur fond clair comme sur fond sombre. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function Mark({ className = "h-7 w-7", tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#2f6bff" />
      <g stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" strokeOpacity=".8">
        <line x1="19" y1="27" x2="19" y2="38" />
        <line x1="33" y1="45" x2="33" y2="33" />
        <line x1="46" y1="13" x2="46" y2="22" />
      </g>
      <line x1="9" y1="45.6" x2="55" y2="14.4" stroke="#0b1f4b" strokeWidth="4.6" strokeLinecap="round" />
      <circle cx="19" cy="26" r="4.4" fill="#ffffff" />
      <circle cx="33" cy="46" r="4.4" fill="#ffffff" />
      <circle cx="46" cy="12" r="4.4" fill="#ffffff" />
    </svg>
  );
}

export default function Logo({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark tone={tone} />
      <span className={`text-[1.05rem] font-semibold tracking-tight ${tone === "light" ? "text-white" : "text-night"}`}>
        Data<span className={tone === "light" ? "text-[#8fb0ff]" : "text-electric"}>Easy</span>
      </span>
    </span>
  );
}
