import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideArticle } from "@/components/Guides";
import { GUIDES, findGuide } from "@/lib/guides";

type P = { params: Promise<{ slug: string }> };

export function generateStaticParams() { return GUIDES.map((g) => ({ slug: g.slug.en })); }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const g = findGuide("en", (await params).slug);
  if (!g) return {};
  return {
    title: g.title.en, description: g.description.en,
    alternates: { canonical: `/en/guides/${g.slug.en}`, languages: { fr: `/guides/${g.slug.fr}`, en: `/en/guides/${g.slug.en}` } },
    openGraph: { type: "article", locale: "en_US", title: g.title.en, description: g.description.en },
  };
}

export default async function Page({ params }: P) {
  const g = findGuide("en", (await params).slug);
  if (!g) notFound();
  return <GuideArticle locale="en" guide={g} />;
}
