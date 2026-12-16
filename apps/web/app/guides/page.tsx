import type { Metadata } from "next";
import { GuideIndex } from "@/components/Guides";

export const metadata: Metadata = {
  title: "Guides d'analyse de données et d'outils qualité",
  description: "Quel test statistique choisir, ANOVA, khi-deux, prévision des ventes, cartes de contrôle, capabilité Cp/Cpk, Pareto, étude R&R : des guides clairs et pratiques.",
  alternates: { canonical: "/guides", languages: { fr: "/guides", en: "/en/guides" } },
};

export default function Page() { return <GuideIndex locale="fr" />; }
