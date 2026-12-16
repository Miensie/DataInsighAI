import type { Metadata } from "next";
import Landing from "@/components/Landing";

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { fr: "/", en: "/en", "x-default": "/" } },
};

export default function Home() {
  return <Landing locale="fr" />;
}
