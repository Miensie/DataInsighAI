import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: LEGAL.terms.title.fr,
  description: LEGAL.terms.description.fr,
  alternates: { canonical: "/conditions", languages: { fr: "/conditions", en: "/en/terms" } },
};

export default function Page() { return <LegalPage doc="terms" locale="fr" />; }
