import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideArticle } from "@/components/Guides";
import { GUIDES, findGuide } from "@/lib/guides";

type P = { params: Promise<{ slug: string }> };

export function generateStaticParams() { return GUIDES.map((g) => ({ slug: g.slug.fr })); }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const g = findGuide("fr", (await params).slug);
  if (!g) return {};
  return {
    title: g.title.fr, description: g.description.fr,
    alternates: { canonical: `/guides/${g.slug.fr}`, languages: { fr: `/guides/${g.slug.fr}`, en: `/en/guides/${g.slug.en}` } },
    openGraph: { type: "article", locale: "fr_FR", title: g.title.fr, description: g.description.fr },
  };
}

export default async function Page({ params }: P) {
  const g = findGuide("fr", (await params).slug);
  if (!g) notFound();
  return <GuideArticle locale="fr" guide={g} />;
}
