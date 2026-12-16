import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: LEGAL.notice.title.en,
  description: LEGAL.notice.description.en,
  alternates: { canonical: "/en/legal-notice", languages: { fr: "/mentions-legales", en: "/en/legal-notice" } },
};

export default function Page() { return <LegalPage doc="notice" locale="en" />; }
