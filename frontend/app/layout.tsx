import type { Metadata } from "next";
import "./globals.css";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { Analytics } from "@vercel/analytics/react";
import NoteBanner from "@/components/layout/NoteBanner";

import { unstable_cache } from "next/cache";
import { ElectionRepository } from "@/lib/repositories/election.repository";
import WebSiteSchema from "@/components/seo/WebSiteSchema";

export const metadata: Metadata = {
  applicationName: "KnowYourMLA",
  appleWebApp: { title: "KnowYourMLA" },
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || "https://knowyourmla.info"),
  title: {
    default: "KnowYourMLA - Tamil Nadu MLA Directory & Election History",
    template: "%s | KnowYourMLA",
  },
  description: "Comprehensive source for MLA information, election history, and performance analytics across Tamil Nadu constituencies. Empowering citizens with data-driven political insights.",
  keywords: ["KnowYourMLA", "MLA", "Tamil Nadu Politics", "Election Data", "Constituency Analysis"],
  robots: "index, follow",
  alternates: {
    canonical: process.env.NEXT_PUBLIC_BASE_URL || "https://knowyourmla.info",
  },
  openGraph: {
    title: "KnowYourMLA - Tamil Nadu MLA Directory & Election History",
    description: "Comprehensive source for MLA information, election history, and performance analytics across Tamil Nadu constituencies.",
    url: process.env.NEXT_PUBLIC_BASE_URL || "https://knowyourmla.info",
    siteName: "KnowYourMLA",
    images: [
      {
        url: "/logo.png",
        width: 1536,
        height: 1024,
        alt: "KnowYourMLA Logo",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "KnowYourMLA",
    description: "Tamil Nadu MLA Directory & Election History",
    images: ["/logo.png"],
  },
};

const getElections = unstable_cache(
  async () => {
    try {
      const repo = new ElectionRepository();
      const records = await repo.getAllElections();
      return records
        .filter(r => r.type === "Assembly" && r.category === "General")
        .sort((a, b) => b.year - a.year)
        .map(r => ({
          year: r.year,
          label: `${r.year} Assembly`
        }));
    } catch (error) {
      console.error("Error fetching elections for navbar:", error);
      return [];
    }
  },
  ["layout-navbar-elections"],
  { revalidate: 604800, tags: ["elections"] }
);

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const elections = await getElections();

  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap" rel="stylesheet" />
        <link rel="preconnect" href="https://images.unsplash.com" />
      </head>
      <body suppressHydrationWarning className={`bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100 flex flex-col`}>
        <Navbar elections={elections} />
        <WebSiteSchema />

        <NoteBanner
          message="This site currently contains data for only the last 2 elections and may have some issues as we are still updating it. More election data will be added in the coming weeks."
        />

        <div className="flex-grow">
          {children}
        </div>
        <Footer />
        <Analytics />
      </body>
    </html>
  );
}
