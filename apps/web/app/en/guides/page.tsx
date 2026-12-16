import type { Metadata } from "next";
import { GuideIndex } from "@/components/Guides";

export const metadata: Metadata = {
  title: "Data analysis and quality tools guides",
  description: "Which statistical test to use, ANOVA, chi-square, sales forecasting, control charts, Cp/Cpk capability, Pareto, gage R&R: clear, practical guides.",
  alternates: { canonical: "/en/guides", languages: { fr: "/guides", en: "/en/guides" } },
  openGraph: { locale: "en_US", title: "DataEasy guides", description: "Practical guides to statistics and quality tools." },
};

export default function Page() { return <GuideIndex locale="en" />; }
