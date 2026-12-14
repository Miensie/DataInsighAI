"use client";
import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";

/** Ajoute la classe « is-in » quand l'élément entre à l'écran (une seule fois). Les styles sont dans globals.css. */
export default function Reveal({ as: Tag = "div", className = "", delay = 0, children, ...rest }:
  { as?: ElementType; className?: string; delay?: number; children: ReactNode; id?: string }) {
  const ref = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setInView(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } },
      { rootMargin: "0px 0px -12% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${inView ? "is-in" : ""} ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined} {...rest}>
      {children}
    </Tag>
  );
}
