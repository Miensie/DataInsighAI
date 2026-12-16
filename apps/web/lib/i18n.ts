"use client";
import { useEffect, useState } from "react";
import { EN } from "@/lib/en";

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

/* ----- Traduction de l'application (pages internes) -----
 * Les textes sont écrits en français dans le code et traduits par le dictionnaire EN (lib/en.ts).
 * La langue est lue une fois au chargement : changer de langue recharge la page (voir switchLocale). */

function initialLocale(): Locale {
  if (typeof window === "undefined") return "fr";
  return storedLocale() ?? (navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en");
}
let CURRENT: Locale = initialLocale();

/** Langue courante de l'application (lecture synchrone, utilisable hors composant). */
export const currentLocale = (): Locale => CURRENT;

/** Paramètres régionaux pour les nombres et les dates. */
export const nf = (): string => (CURRENT === "en" ? "en-US" : "fr-FR");

/** Texte traduit : la phrase française sert de clé ; sans traduction connue, le français est gardé. */
export function tr(fr: string): string {
  return CURRENT === "en" ? EN[fr] ?? fr : fr;
}

/** Texte traduit avec des valeurs : « Créé le {0} » → « Created on {0} », puis {0}, {1}… remplacés. */
export function trf(fr: string, ...args: unknown[]): string {
  return tr(fr).replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

/** Change la langue de l'application et recharge la page pour retraduire tous les textes. */
export function switchLocale(l: Locale): void {
  rememberLocale(l);
  CURRENT = l;
  window.location.reload();
}
