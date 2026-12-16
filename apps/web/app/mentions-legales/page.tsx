import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: LEGAL.notice.title.fr,
  description: LEGAL.notice.description.fr,
  alternates: { canonical: "/mentions-legales", languages: { fr: "/mentions-legales", en: "/en/legal-notice" } },
};

export default function Page() { return <LegalPage doc="notice" locale="fr" />; }
