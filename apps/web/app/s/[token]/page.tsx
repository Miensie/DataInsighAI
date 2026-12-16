import type { Metadata } from "next";
import SharedView from "@/components/SharedView";

// Contenu de clients : jamais indexé par les moteurs de recherche.
export const metadata: Metadata = {
  title: "Résultat partagé",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedView token={token} />;
}
