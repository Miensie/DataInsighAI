/** Petites icônes au trait (24 × 24), dessinées pour DataEasy. */
const P: Record<string, string> = {
  cart: "M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6.2 M9 20a1 1 0 1 0 0-.01 M17 20a1 1 0 1 0 0-.01",
  flask: "M9 3h6 M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3 M7.5 15h9",
  chat: "M4 5h16v11H9l-5 4z M8 9.5h8 M8 12.5h5",
  coins: "M12 7c4.4 0 8-1.1 8-2.5S16.4 2 12 2 4 3.1 4 4.5 7.6 7 12 7z M4 4.5v5C4 10.9 7.6 12 12 12s8-1.1 8-2.5v-5 M4 9.5v5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-5 M4 14.5v5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-5",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c.6-3.4 3.3-5.5 6.5-5.5s5.9 2.1 6.5 5.5 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18 14.8c2 .7 3.2 2.5 3.5 5.2",
  cap: "M2 9l10-5 10 5-10 5z M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5 M22 9v6",
  sigma: "M18 5H6l6 7-6 7h12",
  trend: "M3 17l6-6 4 4 8-8 M15 7h6v6",
  forecast: "M3 3v18h18 M7 15l4-5 3 3 3-4 M17 9l3-3 M15 17h.01 M18 15h.01",
  brain: "M12 3v18 M8 6a3 3 0 0 0-3 3 3 3 0 0 0-1 5.5A3 3 0 0 0 8 19h4 M16 6a3 3 0 0 1 3 3 3 3 0 0 1 1 5.5A3 3 0 0 1 16 19h-4 M8 6a3 3 0 0 1 4-2.8A3 3 0 0 1 16 6",
  layers: "M12 3l9 5-9 5-9-5z M3 13l9 5 9-5 M3 17.5l9 5 9-5",
  chart: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2",
  gauge: "M4 18a8 8 0 1 1 16 0 M12 18l4-6 M8 18h8",
  team: "M7 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M17 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M1.5 20c.5-3 2.7-5 5.5-5s5 2 5.5 5 M11.5 20c.5-3 2.7-5 5.5-5s5 2 5.5 5",
  upload: "M12 16V4 M7 9l5-5 5 5 M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  wand: "M4 20L15 9 M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z M19 11l.7 1.3L21 13l-1.3.7L19 15l-.7-1.3L17 13l1.3-.7z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M21 21l-5-5",
  cpu: "M7 7h10v10H7z M10 10h4v4h-4z M9 3v4 M15 3v4 M9 17v4 M15 17v4 M3 9h4 M3 15h4 M17 9h4 M17 15h4",
  file: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z M14 3v5h5 M9 13h6 M9 17h6",
  copy: "M9 9h11v11H9z M5 15H4V4h11v1",
  eraser: "M8 20h12 M4.5 15.5l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H7z M9 11l5 5",
  fill: "M4 20h16 M7 4v4 M17 4v4 M5 8h14v5a7 7 0 0 1-14 0z",
  scale: "M12 4v16 M5 8l-3 6a3 3 0 0 0 6 0z M19 8l-3 6a3 3 0 0 0 6 0z M5 8h14",
  type: "M4 7V5h16v2 M12 5v14 M9 19h6",
  pen: "M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4",
  filter: "M3 5h18l-7 8v6l-4 2v-8z",
  calc: "M5 3h14v18H5z M8 7h8 M8 11h.01 M12 11h.01 M16 11h.01 M8 15h.01 M12 15h.01 M16 15v3 M8 18h4",
  undo: "M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3",
  card: "M3 6h18v12H3z M3 10h18 M7 15h3",
  cog: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M12 2.5v3 M12 18.5v3 M4.6 4.6l2.1 2.1 M17.3 17.3l2.1 2.1 M2.5 12h3 M18.5 12h3 M4.6 19.4l2.1-2.1 M17.3 6.7l2.1-2.1",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z M9 12l2 2 4-4",
  money: "M3 7h18v10H3z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 10v4 M18 10v4",
  repeat: "M17 2l3 3-3 3 M4 11V9a4 4 0 0 1 4-4h12 M7 22l-3-3 3-3 M20 13v2a4 4 0 0 1-4 4H4",
  share: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8.6 13.5l6.8 4 M15.4 6.5l-6.8 4",
  calendar: "M4 6h16v15H4z M4 10h16 M8 3v4 M16 3v4",
  download: "M12 4v12 M7 11l5 5 5-5 M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14 M5 12h14",
};
export type IconName = keyof typeof P;
export default function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}
