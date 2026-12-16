"use client";
import { useEffect, useState } from "react";

/** Langues de l'interface. Le français reste la langue par défaut ; l'anglais est choisi par le visiteur (lien EN,
 *  pages /en) et mémorisé dans le navigateur. */
export type Locale = "fr" | "en";
const KEY = "dataeasy.lang";

export function storedLocale(): Locale | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "en" || v === "fr" ? v : null;
  } catch { return null; }
}

export function rememberLocale(l: Locale): void {
  try { window.localStorage.setItem(KEY, l); } catch { /* navigation privée : sans effet */ }
  document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = l;
}

/** Langue de l'utilisateur : choix mémorisé, sinon langue du navigateur (français si elle commence par « fr »).
 *  Rendu initial en français pour éviter les écarts d'hydratation, puis bascule au montage. */
export function useLocale(): [Locale, (l: Locale) => void] {
  const [locale, setLocale] = useState<Locale>("fr");
  useEffect(() => {
    const l = storedLocale() ?? (navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en");
    setLocale(l);
    document.documentElement.lang = l;
  }, []);
  return [locale, (l: Locale) => { rememberLocale(l); setLocale(l); }];
}

/** Choisit le texte de la langue courante. */
export function pick<T>(locale: Locale, d: Record<Locale, T>): T {
  return d[locale];
}
