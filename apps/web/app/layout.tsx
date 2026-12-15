import type { Metadata } from "next";
import "./globals.css";

// Adresse publique du site (balises de partage, adresse canonique). À définir dans Cloudflare si elle change.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://dataeasy.inovgen.app";
const DESCRIPTION = "DataEasy est un logiciel d'analyse de données en ligne pour tous, sans être statisticien : ventes, "
  + "qualité, enquêtes, finances, ressources humaines, recherche. Importez un fichier Excel ou CSV, posez votre question et "
  + "obtenez des résultats calculés et expliqués (tests, régressions, ACP, Machine Learning), des graphiques et un rapport "
  + "PDF ou Word. Offre gratuite.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "DataEasy — Logiciel d'analyse de données et de statistiques en ligne", template: "%s · DataEasy" },
  description: DESCRIPTION,
  applicationName: "DataEasy",
  // Ignoré par Google, mais lu par d'autres moteurs : sans effet négatif.
  keywords: ["analyse de données", "logiciel de statistiques", "analyse statistique en ligne", "ANOVA", "test t",
    "régression linéaire", "ACP", "Machine Learning", "analyse Excel", "rapport statistique", "analyse des ventes", "analyse d'enquête", "contrôle qualité", "Côte d'Ivoire", "Afrique"],
  openGraph: {
    type: "website", locale: "fr_FR", siteName: "DataEasy",
    title: "DataEasy — L'analyse de données, simplement et rigoureusement", description: DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "DataEasy, logiciel d'analyse de données en ligne" }],
  },
  twitter: { card: "summary_large_image", title: "DataEasy — Analyse de données en ligne", description: DESCRIPTION, images: ["/og.png"] },
  robots: { index: true, follow: true },
  icons: {
    // Google : icône carrée de 48 px ou d'un multiple de 48 (ici 48 et 192). Une seule déclaration par taille.
    icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
