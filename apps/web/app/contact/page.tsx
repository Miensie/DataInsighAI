import type { Metadata } from "next";
import ContactPage from "@/components/ContactPage";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contactez l'équipe DataEasy par e-mail ou WhatsApp : questions, démonstration, facturation ou partenariat.",
  alternates: { canonical: "/contact", languages: { fr: "/contact", en: "/en/contact" } },
};

export default function Page() { return <ContactPage locale="fr" />; }
