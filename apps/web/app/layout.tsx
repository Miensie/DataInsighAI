import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DataInsight AI — De vos données brutes aux décisions intelligentes",
  description: "Plateforme d'analyse de données, de statistiques et de Machine Learning.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        {/* Stripe.js DOIT être chargé depuis js.stripe.com (jamais copié ni empaqueté). Aucun paiement n'a lieu sans clés. */}
        <script src="https://js.stripe.com/dahlia/stripe.js" async />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
