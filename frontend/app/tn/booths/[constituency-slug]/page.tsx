import React from "react";
import Link from "next/link";
import { ChevronRight, ArrowLeft } from "lucide-react";
import { PollingStationService } from "@/lib/services/polling-station.service";
import { buildMetadata } from "@/lib/seo/metadata";
import BreadcrumbSchema from "@/components/seo/BreadcrumbSchema";
import PollingStationFallback from "@/components/election/polling/PollingStationFallback";
import PollingStationFAQ from "@/components/election/polling/PollingStationFAQ";
import MultiElectionBoothDashboard from "@/components/election/polling/MultiElectionBoothDashboard";
import { LATEST_ELECTION_YEAR } from "@/lib/constants/elections";

export const revalidate = 86400;

interface PageProps {
  params: Promise<{
    "constituency-slug": string;
  }>;
  searchParams?: Promise<{
    year?: string;
  }>;
}

const pollingService = new PollingStationService();

export async function generateMetadata({ params, searchParams }: PageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const slug = resolvedParams["constituency-slug"].toLowerCase();
  const year = resolvedSearchParams?.year ? parseInt(resolvedSearchParams.year, 10) : undefined;

  const data = await pollingService.getConstituencyMultiElectionData(slug, year);
  const constName = data?.constituencyName || slug.toUpperCase().replace(/-/g, " ");

  if (!data) {
    return buildMetadata({
      title: `${constName} Polling Stations & Multi-Election Intelligence | KnowYourMLA`,
      description: `Polling station data and electoral demarcations for ${constName} are currently being updated.`,
      path: `/tn/booths/${slug}`,
    });
  }

  const activeYear = data.selectedYear;
  const yearsList = data.availableElectionYears.join(", ");

  return buildMetadata({
    title: `${constName} Polling Station Intelligence | ${activeYear} Booth Results & Demarcations`,
    description: `Explore all ${data.meta.total_stations || data.currentElectionData.totalPollingStations} polling stations in ${constName} assembly constituency. Longitudinal voter turnout, party dominance, booth demarcations across ${yearsList} elections.`,
    path: `/tn/booths/${slug}`,
    keywords: [
      `polling stations in ${constName}`,
      `${constName} polling station intelligence`,
      `${constName} booth level election results`,
      `${constName} historical voter turnout by booth`,
      `${constName} polling stations map`,
      `${constName} Form 20 EVM votes`,
      "Tamil Nadu multi-election polling station intelligence",
    ],
  });
}

export default async function ConstituencyBoothDashboardPage({ params, searchParams }: PageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const slug = resolvedParams["constituency-slug"].toLowerCase();
  const year = resolvedSearchParams?.year ? parseInt(resolvedSearchParams.year, 10) : undefined;

  const data = await pollingService.getConstituencyMultiElectionData(slug, year);

  if (!data) {
    const constName = slug.toUpperCase().replace(/-/g, " ");
    return (
      <div className="min-h-screen bg-page-bg py-24 px-4">
        <PollingStationFallback
          constituencyName={constName}
          constituencySlug={slug}
          year={year || parseInt(LATEST_ELECTION_YEAR, 10)}
        />
      </div>
    );
  }

  const breadcrumbItems = [
    { name: "Home", item: "/" },
    { name: "TN", item: "/tn" },
    { name: "Polling Stations", item: "/tn/booths" },
    { name: data.constituencyName, item: `/tn/booths/${slug}` },
  ];

  return (
    <div className="min-h-screen bg-page-bg">
      <BreadcrumbSchema items={breadcrumbItems} />

      {/* SECTION 1: CONSTITUENCY HERO (DARK NAVY HERO) */}
      <header className="bg-brand-dark py-12 md:py-16 relative overflow-hidden text-white border-b border-white/5">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-brand-gold/10 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-brand-green/20 rounded-full blur-[100px] -ml-32 -mb-32 pointer-events-none" />

        <div className="mx-auto max-w-7xl px-4 relative z-10 space-y-6">
          {/* Breadcrumb Navigation */}
          <nav className="flex items-center flex-wrap gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-white/50">
            <Link href="/" className="hover:text-white transition-colors">Home</Link>
            <ChevronRight size={12} className="text-white/20" />
            <Link href="/tn" className="hover:text-white transition-colors">TN</Link>
            <ChevronRight size={12} className="text-white/20" />
            <Link href="/tn/booths" className="hover:text-white transition-colors">Polling Stations</Link>
            <ChevronRight size={12} className="text-white/20" />
            <span className="text-brand-gold">{data.constituencyName}</span>
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pt-2">
            <div className="space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                {data.acNo > 0 && (
                  <span className="bg-brand-gold text-brand-dark px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                    AC {data.acNo}
                  </span>
                )}
                {data.meta.pc_name && (
                  <span className="bg-white/10 text-white px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                    PC {data.meta.pc_name}
                  </span>
                )}
                {data.meta.pc_category && (
                  <span className="bg-white/5 text-slate-300 border border-white/10 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                    {data.meta.pc_category}
                  </span>
                )}
                <span className="bg-brand-green/20 text-emerald-300 border border-brand-green/30 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                  {data.districtName} District
                </span>
              </div>

              <h1 className="text-3xl md:text-5xl lg:text-6xl font-black uppercase tracking-tighter leading-none">
                {data.constituencyName} <span className="text-brand-gold">Polling Station Intelligence</span>
              </h1>

              <p className="text-slate-300 text-xs md:text-sm font-medium max-w-3xl leading-relaxed">
                Explore polling station demographics, electoral boundaries, voting patterns and historical election performance across the constituency.
              </p>

              {/* Dynamic Available Election Coverage Years Badges */}
              <div className="flex items-center gap-2 flex-wrap pt-2">
                <span className="text-[10px] font-bold text-white/50 uppercase tracking-widest">
                  Election Coverage:
                </span>
                {data.availableElectionYears.map((yr) => (
                  <span
                    key={yr}
                    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      yr === data.selectedYear
                        ? "bg-brand-gold text-brand-dark shadow-sm"
                        : "bg-white/10 text-slate-300 border border-white/10"
                    }`}
                  >
                    {yr} Assembly
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                href={`/tn/constituency/${slug}`}
                className="inline-flex items-center gap-2 bg-white/10 hover:bg-white hover:text-brand-dark text-white font-black px-6 py-3.5 rounded-2xl text-[10px] uppercase tracking-widest transition-all border border-white/10"
              >
                <ArrowLeft size={14} /> Back to Constituency Profile
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Multi-Election Dashboard Area */}
      <main className="mx-auto max-w-7xl px-4 py-12 space-y-12">
        {/* Sections 2 through 7 */}
        <MultiElectionBoothDashboard data={data} />

        {/* Section 9: Frequently Asked Questions & Statutory Methodology */}
        <PollingStationFAQ constituencyName={data.constituencyName} year={data.selectedYear} />
      </main>
    </div>
  );
}
