import type { Metadata } from "next";
import Landing from "@/components/Landing";

const DESCRIPTION = "DataEasy is online data analysis software for everyone, no statistician required: sales, quality, surveys, "
  + "finance, HR, research. Upload an Excel or CSV file and get calculated, explained results (tests, regression, PCA, "
  + "forecasting, Machine Learning, quality tools), charts and a PDF or Word report. Free plan.";

export const metadata: Metadata = {
  title: { absolute: "DataEasy | Online data analysis and statistics software" },
  description: DESCRIPTION,
  alternates: { canonical: "/en", languages: { fr: "/", en: "/en", "x-default": "/" } },
  openGraph: { type: "website", locale: "en_US", siteName: "DataEasy", title: "DataEasy | Data analysis made simple and rigorous",
    description: DESCRIPTION, images: [{ url: "/og.png", width: 1200, height: 630, alt: "DataEasy, online data analysis software" }] },
  twitter: { card: "summary_large_image", title: "DataEasy | Online data analysis", description: DESCRIPTION, images: ["/og.png"] },
};

export default function Home() {
  return <Landing locale="en" />;
}
