import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: LEGAL.privacy.title.en,
  description: LEGAL.privacy.description.en,
  alternates: { canonical: "/en/privacy", languages: { fr: "/confidentialite", en: "/en/privacy" } },
};

export default function Page() { return <LegalPage doc="privacy" locale="en" />; }
