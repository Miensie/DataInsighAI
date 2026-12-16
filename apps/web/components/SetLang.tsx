"use client";
import { useEffect } from "react";
import { rememberLocale, type Locale } from "@/lib/i18n";

/** Met à jour la langue du document (attribut lang) et la mémorise : utilisé par les pages publiques /en. */
export default function SetLang({ locale }: { locale: Locale }) {
  useEffect(() => { rememberLocale(locale); }, [locale]);
  return null;
}
