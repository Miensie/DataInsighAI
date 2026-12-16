import type { Metadata } from "next";
import ContactPage from "@/components/ContactPage";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact the DataEasy team by e-mail or WhatsApp: questions, demos, billing or partnerships.",
  alternates: { canonical: "/en/contact", languages: { fr: "/contact", en: "/en/contact" } },
  openGraph: { locale: "en_US" },
};

export default function Page() { return <ContactPage locale="en" />; }
