import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  Building,
  ChevronRight,
  Info,
  Calendar,
  CheckCircle2,
  Award
} from "lucide-react";
import { PollingStationService } from "@/lib/services/polling-station.service";
import { buildMetadata } from "@/lib/seo/metadata";
import BreadcrumbSchema from "@/components/seo/BreadcrumbSchema";
import JsonLd from "@/components/seo/JsonLd";
import PartyBadge from "@/components/ui/PartyBadge";
import { getAcNoFromSlug } from "@/lib/utils/constituency-ac-map";
import { LATEST_ELECTION_YEAR } from "@/lib/constants/elections";

export const revalidate = 86400;

interface PageProps {
  params: Promise<{
    "constituency-slug": string;
    "station-slug": string;
  }>;
  searchParams?: Promise<{
    year?: string;
  }>;
}

const service = new PollingStationService();

export async function generateMetadata({ params, searchParams }: PageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const slug = resolvedParams["constituency-slug"].toLowerCase();
  const stationSlug = resolvedParams["station-slug"].toLowerCase();
  const year = parseInt(resolvedSearchParams?.year || LATEST_ELECTION_YEAR);

  const cleanPsNo = stationSlug.replace(/^(station|ps)[-_]/i, "").trim();
  const detail = await service.getStationDetail(slug, cleanPsNo, year);

  if (!detail || !detail.station) {
    return buildMetadata({
      title: `Booth ${cleanPsNo} Not Found | KnowYourMLA`,
      description: `Details for polling station ${cleanPsNo} in ${slug} are not available at this time.`,
      path: `/tn/booths/${slug}/station-${cleanPsNo}`,
      noIndex: true,
    });
  }

  const acNo = detail.masterDetail?.ac_no || getAcNoFromSlug(slug) || "";
  const bldName = detail.station.stationDetail?.building?.name || detail.station.pollingStationName || `Polling Station ${cleanPsNo}`;

  return buildMetadata({
    title: `Booth ${cleanPsNo} – ${bldName}, ${detail.constituencyName} | KnowYourMLA`,
    description: `Explore Booth ${cleanPsNo} at ${bldName}, ${detail.constituencyName}${acNo ? ` (AC ${acNo})` : ""}. View candidate-wise voting results, voter turnout, winning margin, electoral demarcation and available historical election records.`,
    path: `/tn/booths/${slug}/station-${cleanPsNo}`,
    keywords: [
      `Booth ${cleanPsNo} ${detail.constituencyName}`,
      `Polling Station ${cleanPsNo} ${detail.constituencyName}`,
      `${bldName} results`,
      `${detail.constituencyName} booth results`,
      `Form 20 ${detail.constituencyName} booth ${cleanPsNo}`,
    ],
  });
}

export default async function IndividualPollingStationPage({ params, searchParams }: PageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const slug = resolvedParams["constituency-slug"].toLowerCase();
  const stationSlug = resolvedParams["station-slug"].toLowerCase();
  const year = parseInt(resolvedSearchParams?.year || LATEST_ELECTION_YEAR);

  const cleanPsNo = stationSlug.replace(/^(station|ps)[-_]/i, "").trim();
  const [detail, multiData] = await Promise.all([
    service.getStationDetail(slug, cleanPsNo, year),
    service.getConstituencyMultiElectionData(slug, year),
  ]);

  if (!detail || !detail.station) {
    notFound();
  }

  const availableYears = multiData?.availableElectionYears || [2026, 2021, 2016, 2011];
  const station = detail.station;
  const master = station.stationDetail || detail.masterDetail;
  const bld = master?.building;
  const areas = master?.areas || [];
  const hasVotes = station.totalVotes > 0;
  const hasElectors = !!(station.electors && station.electors > 0);
  const hasTurnout = station.turnoutPercentage > 0;
  const acNo = master?.ac_no || multiData?.acNo || getAcNoFromSlug(slug) || 0;

  const breadcrumbItems = [
    { name: "Home", item: "/" },
    { name: "Tamil Nadu", item: "/tn" },
    { name: "Polling Stations", item: "/tn/booths" },
    { name: detail.constituencyName, item: `/tn/booths/${slug}` },
    { name: `Booth ${cleanPsNo}`, item: `/tn/booths/${slug}/station-${cleanPsNo}` },
  ];

  const webPageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `Booth ${cleanPsNo} – ${bld?.name || station.pollingStationName}, ${detail.constituencyName}`,
    description: `Official polling station details, Form 20 EVM voting results, and demographic demarcations for Booth ${cleanPsNo} in ${detail.constituencyName} (AC ${acNo}), Tamil Nadu.`,
    url: `https://knowyourmla.info/tn/booths/${slug}/station-${cleanPsNo}`,
    inLanguage: "en-IN",
    isPartOf: {
      "@type": "WebSite",
      name: "KnowYourMLA",
      url: "https://knowyourmla.info",
    },
  };

  const datasetSchema = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: `Polling Station ${cleanPsNo} Form 20 Election Data – ${detail.constituencyName}`,
    description: `Official candidate-wise EVM voting tallies, turnout, and statutory revenue demarcations for Polling Station ${cleanPsNo} (${bld?.name || station.pollingStationName}) in ${detail.constituencyName} constituency (AC ${acNo}), Tamil Nadu.`,
    temporalCoverage: `${year}`,
    spatialCoverage: {
      "@type": "Place",
      name: bld?.name || station.pollingStationName,
      address: {
        "@type": "PostalAddress",
        streetAddress: bld?.location || undefined,
        addressLocality: detail.constituencyName,
        addressRegion: "Tamil Nadu",
        postalCode: bld?.pincode || undefined,
        addressCountry: "IN",
      },
    },
    creator: {
      "@type": "Organization",
      name: "KnowYourMLA",
      url: "https://knowyourmla.info",
    },
    license: "https://eci.gov.in",
  };

  return (
    <div className="min-h-screen bg-page-bg pb-24">
      <BreadcrumbSchema items={breadcrumbItems} />
      <JsonLd data={webPageSchema} />
      <JsonLd data={datasetSchema} />

      {/* Hero Header */}
      <header className="bg-brand-dark py-12 md:py-16 relative overflow-hidden text-white border-b border-white/5">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-brand-gold/10 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-brand-green/20 rounded-full blur-[100px] -ml-32 -mb-32 pointer-events-none" />

        <div className="mx-auto max-w-7xl px-4 relative z-10 space-y-6">
          {/* Breadcrumb Navigation */}
          <nav className="flex items-center flex-wrap gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-white/50">
            <Link href="/" className="hover:text-white transition-colors">Home</Link>
            <ChevronRight size={12} className="text-white/20" />
            <Link href="/tn" className="hover:text-white transition-colors">Tamil Nadu</Link>
            <ChevronRight size={12} className="text-white/20" />
            <Link href="/tn/booths" className="hover:text-white transition-colors">Polling Stations</Link>
            <ChevronRight size={12} className="text-white/20" />
            <Link href={`/tn/booths/${slug}`} className="hover:text-white transition-colors">{detail.constituencyName}</Link>
            <ChevronRight size={12} className="text-white/20" />
            <span className="text-brand-gold">Booth {cleanPsNo}</span>
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pt-2">
            <div className="space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="bg-brand-gold text-brand-dark px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-sm">
                  Booth {cleanPsNo} of {detail.totalStationsInAc}
                </span>
                <span className="bg-white/10 text-white px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                  AC {acNo} • {detail.constituencyName}
                </span>
                {detail.districtName && (
                  <span className="bg-white/5 text-slate-300 border border-white/10 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                    District: {detail.districtName}
                  </span>
                )}
                {master?.station_type && (
                  <span className="bg-white/5 text-slate-300 border border-white/10 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                    {master.station_type}
                  </span>
                )}
              </div>
              <h1 className="text-2xl md:text-4xl lg:text-5xl font-black uppercase tracking-tighter leading-tight">
                POLLING STATION {cleanPsNo} – {bld?.name || station.pollingStationName || `Station ${cleanPsNo}`}
              </h1>
              <p className="text-slate-300 text-xs md:text-sm font-medium flex items-center gap-2 flex-wrap">
                <MapPin size={15} className="text-brand-gold shrink-0" />
                <span>{bld?.location || "Tamil Nadu"}</span>
                {bld?.pincode && <span>• Postal PIN: {bld.pincode}</span>}
                {bld?.category && <span>• Facility Category: {bld.category}</span>}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                href={`/tn/booths/${slug}`}
                className="inline-flex items-center gap-2 bg-white/10 hover:bg-white hover:text-brand-dark text-white font-black px-6 py-3.5 rounded-2xl text-[10px] uppercase tracking-widest transition-all border border-white/10 shadow-sm"
              >
                <ArrowLeft size={14} /> Back to All Booths in {detail.constituencyName}
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-12 space-y-12">
        {/* Horizontal Election Year Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white border border-slate-100 shadow-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mr-2">
              <Calendar size={14} className="text-brand-gold" /> Election Year:
            </span>
            {availableYears.map((yr) => (
              <Link
                key={yr}
                href={`/tn/booths/${slug}/station-${cleanPsNo}?year=${yr}`}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                  yr === year
                    ? "bg-brand-dark text-white shadow-md ring-2 ring-brand-gold/40"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60"
                }`}
              >
                {yr} Assembly
              </Link>
            ))}
          </div>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
            Viewing {year} Assembly Records
          </span>
        </div>

        {/* Statutory Demarcation & Rationalisation Notice */}
        <div className="p-4.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-950 text-xs flex items-start gap-3 leading-relaxed">
          <Info size={18} className="text-amber-700 shrink-0 mt-0.5" />
          <p>
            <strong>Electoral Demarcation Notice:</strong> Polling station identification, facility location, and revenue demarcations reflect official records for the <strong>{year} Tamil Nadu Assembly Election</strong>. Direct booth-to-booth comparisons across prior election cycles are unverified due to periodic Election Commission of India (ECI) booth rationalisation and sequential renumbering.
          </p>
        </div>

        {/* Key Performance Indicators (5 Metrics) */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 md:gap-5">
          {/* Card 1: Total Votes Polled */}
          <div className="bg-white p-5 md:p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Total Votes Polled</span>
            <div className="text-2xl md:text-3xl font-black text-brand-dark" suppressHydrationWarning>
              {hasVotes ? station.totalVotes.toLocaleString() : "Not available"}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">
              {hasVotes ? `Valid votes: ${station.validVotes.toLocaleString()}` : "Form 20 Ingestion Pending"}
            </p>
          </div>

          {/* Card 2: Valid Votes */}
          <div className="bg-white p-5 md:p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Valid Votes</span>
            <div className="text-2xl md:text-3xl font-black text-brand-dark" suppressHydrationWarning>
              {hasVotes ? station.validVotes.toLocaleString() : "Not available"}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">
              {hasVotes && station.totalVotes > 0 ? `${((station.validVotes / station.totalVotes) * 100).toFixed(1)}% of total polled` : "EVM Form 20 tally"}
            </p>
          </div>

          {/* Card 3: Voter Turnout */}
          <div className="bg-white p-5 md:p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Voter Turnout</span>
            <div className="text-2xl md:text-3xl font-black text-brand-green" suppressHydrationWarning>
              {hasTurnout ? `${station.turnoutPercentage.toFixed(1)}%` : "Not available"}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">
              {hasElectors ? `${station.totalVotes.toLocaleString()} / ${station.electors?.toLocaleString()} Electors` : "Booth elector count not available"}
            </p>
          </div>

          {/* Card 4: Winning Margin */}
          <div className="bg-white p-5 md:p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Winning Margin</span>
            <div className="text-2xl md:text-3xl font-black text-brand-gold" suppressHydrationWarning>
              {hasVotes && station.marginVotes > 0 ? `${station.marginVotes.toLocaleString()} votes` : "Not available"}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">
              {hasVotes && station.marginPercentage > 0 ? `${station.marginPercentage.toFixed(1)}% Vote Margin` : "Single Booth Contest"}
            </p>
          </div>

          {/* Card 5: NOTA Votes */}
          <div className="bg-white p-5 md:p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-1 col-span-2 md:col-span-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">NOTA Votes</span>
            <div className="text-2xl md:text-3xl font-black text-rose-600" suppressHydrationWarning>
              {hasVotes ? `${station.notaVotes.toLocaleString()}` : "0"}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">
              {hasVotes && station.notaPercentage > 0 ? `${station.notaPercentage.toFixed(1)}% of Valid Votes` : "Protest Ballots"}
            </p>
          </div>
        </div>

        {/* Results & Demarcations Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Candidate Results Breakdown Table (2 Columns Span) */}
          <div className="lg:col-span-2 space-y-8">
            <section className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-6 md:p-8 border-b border-slate-50 flex items-center justify-between flex-wrap gap-4">
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-brand-dark uppercase tracking-tight">
                    Candidate Results Breakdown
                  </h2>
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mt-0.5">
                    Official candidate-wise EVM tallies recorded in Form 20 Final Result Sheet for {year}
                  </p>
                </div>
                {station.winnerName && station.winnerName !== "Pre-Election" && station.winnerName !== "Awaited" && (
                  <div className="flex items-center gap-1.5 bg-brand-green/10 text-brand-green border border-brand-green/20 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                    <Award size={13} />
                    <span>Leading: {station.winnerName} ({station.winnerVoteShare.toFixed(1)}%)</span>
                  </div>
                )}
              </div>

              {station.candidateResults.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-50 bg-slate-50/50">
                        <th className="px-6 md:px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          Candidate & Party
                        </th>
                        <th className="px-6 md:px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">
                          Votes
                        </th>
                        <th className="px-6 md:px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">
                          Vote Share
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {station.candidateResults.map((cand, i) => (
                        <tr
                          key={cand.candidateId || i}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            cand.isWinner ? "bg-brand-green/5" : ""
                          }`}
                        >
                          {/* Candidate & Party Info */}
                          <td className="px-6 md:px-8 py-4.5">
                            <div className="flex items-center gap-3">
                              <PartyBadge
                                party={cand.partyShort}
                                logoUrl={cand.partyLogoUrl}
                                colorBg={cand.partyColorBg}
                                colorText={cand.partyColorText}
                                colorBorder={cand.partyColorBorder}
                                showName={false}
                              />
                              <div>
                                <div className="font-black text-brand-dark text-sm flex items-center gap-2 flex-wrap">
                                  {cand.profileUrl ? (
                                    <Link
                                      href={cand.profileUrl}
                                      className="hover:text-brand-gold hover:underline transition-colors"
                                    >
                                      {cand.name}
                                    </Link>
                                  ) : (
                                    <span>{cand.name}</span>
                                  )}
                                  {cand.isWinner && (
                                    <span className="bg-brand-green text-white px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest">
                                      Booth Winner
                                    </span>
                                  )}
                                  {cand.isRunnerUp && (
                                    <span className="bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest">
                                      Runner-up
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mt-0.5">
                                  {cand.party}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Votes */}
                          <td className="px-6 md:px-8 py-4.5 text-right font-black text-brand-dark text-sm" suppressHydrationWarning>
                            {cand.votes.toLocaleString()}
                          </td>

                          {/* Vote Share with Progress Bar */}
                          <td className="px-6 md:px-8 py-4.5 text-right">
                            <div className="flex flex-col items-end">
                              <span className="font-black text-brand-dark text-sm">
                                {cand.voteShare.toFixed(1)}%
                              </span>
                              <div className="w-24 h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    cand.isWinner ? "bg-brand-green" : "bg-brand-gold"
                                  }`}
                                  style={{ width: `${Math.min(cand.voteShare, 100)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {/* NOTA Row */}
                      <tr className="hover:bg-slate-50/80 transition-colors bg-slate-50/30">
                        <td className="px-6 md:px-8 py-4.5">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-slate-200 text-slate-600 flex items-center justify-center font-black text-[9px] tracking-widest shrink-0">
                              NOTA
                            </div>
                            <div>
                              <div className="font-black text-brand-dark text-sm">None of the Above</div>
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                Statutory Independent Option
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 md:px-8 py-4.5 text-right font-black text-brand-dark text-sm" suppressHydrationWarning>
                          {station.notaVotes.toLocaleString()}
                        </td>
                        <td className="px-6 md:px-8 py-4.5 text-right">
                          <div className="flex flex-col items-end">
                            <span className="font-black text-brand-dark text-sm">
                              {station.notaPercentage.toFixed(1)}%
                            </span>
                            <div className="w-24 h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                              <div
                                className="h-full bg-rose-500 rounded-full"
                                style={{ width: `${Math.min(station.notaPercentage, 100)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-600">
                    Candidate-wise Form 20 tallies for {year} are not yet indexed for this station.
                  </p>
                  <p className="text-xs text-slate-400">
                    Official electoral boundaries and demarcated residential areas are detailed in the facility overview.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Demarcation & Facility Details */}
          <div className="space-y-8">
            {/* Facility Details Card */}
            <div className="bg-white rounded-[2.5rem] border border-slate-100 p-6 md:p-8 shadow-sm space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                <div className="p-2.5 rounded-xl bg-brand-gold/10 text-brand-gold">
                  <Building size={20} />
                </div>
                <div>
                  <h3 className="font-black text-brand-dark uppercase tracking-tight text-base">Facility Details</h3>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Official ECI Demarcation</span>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Building Category</span>
                  <span className="font-bold text-brand-dark bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100 block">
                    {bld?.category || "Educational / Public Facility"}
                  </span>
                </div>

                {bld?.name && (
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Building Name</span>
                    <span className="font-bold text-brand-dark block">{bld.name}</span>
                  </div>
                )}

                {bld?.location && (
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Location / Village</span>
                    <span className="font-bold text-brand-dark block">{bld.location}</span>
                  </div>
                )}

                {bld?.pincode && (
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Postal Pincode</span>
                    <span className="font-bold text-brand-dark block">{bld.pincode}</span>
                  </div>
                )}

                {(bld?.facing || bld?.wing_portion) && (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    {bld.facing && (
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">Facing</span>
                        <span className="font-bold text-brand-dark">{bld.facing}</span>
                      </div>
                    )}
                    {bld.wing_portion && (
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">Wing / Portion</span>
                        <span className="font-bold text-brand-dark">{bld.wing_portion}</span>
                      </div>
                    )}
                  </div>
                )}

                {bld?.room_no && (
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Room Designation</span>
                    <span className="font-bold text-brand-dark block">{bld.room_no}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Electoral Areas Served Card */}
            <div className="bg-white rounded-[2.5rem] border border-slate-100 p-6 md:p-8 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <MapPin size={18} className="text-brand-green" />
                  <h3 className="font-black text-brand-dark uppercase tracking-tight text-base">Electoral Areas Served</h3>
                </div>
                <span className="text-[10px] font-black bg-brand-green/10 text-brand-green px-2.5 py-1 rounded-full">
                  {areas.length} {areas.length === 1 ? "Area" : "Areas"}
                </span>
              </div>

              {areas.length > 0 ? (
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                  {areas.map((area, idx) => (
                    <div key={idx} className="py-3.5 space-y-1 text-xs">
                      <div className="font-black text-brand-dark flex items-center justify-between">
                        <span>{area.locality || area.local_body_name || `Area ${area.area_no}`}</span>
                        {area.is_revenue_village && (
                          <span className="text-[8px] bg-brand-green/10 text-brand-green border border-brand-green/20 px-2 py-0.5 rounded font-bold uppercase">
                            Revenue Village
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 text-[11px] font-medium leading-relaxed">
                        {area.raw_text || `${area.local_body_name || ''} ${area.locality || ''}`}
                      </p>
                      {area.ward_nos && area.ward_nos.length > 0 && (
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                          Ward: {area.ward_nos.join(", ")}
                        </p>
                      )}
                      {(area.door_from || area.door_to) && (
                        <p className="text-[10px] text-slate-400 font-medium">
                          Door Range: {area.door_from || "1"} to {area.door_to || "End"}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Demarcated residential streets are detailed in the official constituency polling handbook.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Data Sources & Methodology Section */}
        <section className="bg-white rounded-[2.5rem] border border-slate-100 p-8 md:p-10 shadow-sm space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="p-2.5 rounded-xl bg-brand-dark/5 text-brand-dark">
              <Info size={20} className="text-brand-gold" />
            </div>
            <div>
              <h2 className="text-xl md:text-2xl font-black text-brand-dark uppercase tracking-tight">
                Data Sources & Calculation Methodology
              </h2>
              <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mt-0.5">
                Statutory transparency standards, official ECI documentation and statistical definitions
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-600 leading-relaxed">
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
              <h3 className="font-black text-brand-dark uppercase tracking-wider text-[11px] flex items-center gap-2">
                <Building size={14} className="text-brand-gold" /> 1. ECI Polling Station Demarcation
              </h3>
              <p>
                Building details, institutional categories, revenue villages, ward boundaries, and demarcated residential streets are extracted from the official <strong>Election Commission of India (ECI)</strong> Polling Station Handbooks published by the Chief Electoral Officer, Tamil Nadu.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
              <h3 className="font-black text-brand-dark uppercase tracking-wider text-[11px] flex items-center gap-2">
                <Calendar size={14} className="text-brand-green" /> 2. Form 20 EVM Polling Results
              </h3>
              <p>
                Candidate-wise EVM vote counts, postal ballots, and NOTA tallies are ingested from statutory <strong>Form 20 Final Result Sheets</strong> certified by the Returning Officer under Rule 56C(2) of the Conduct of Elections Rules, 1961.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
              <h3 className="font-black text-brand-dark uppercase tracking-wider text-[11px] flex items-center gap-2">
                <CheckCircle2 size={14} className="text-brand-gold" /> 3. Mathematical Metric Formulas
              </h3>
              <ul className="space-y-1.5 list-disc list-inside">
                <li><strong>Candidate Vote Share:</strong> (Candidate Votes ÷ Valid Votes) × 100.</li>
                <li><strong>Voter Turnout:</strong> (Votes Polled ÷ Total Electors) × 100. Displayed only when verified registered booth elector figures are available.</li>
                <li><strong>Winning Margin:</strong> Winner Votes − Runner-up Votes.</li>
              </ul>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
              <h3 className="font-black text-brand-dark uppercase tracking-wider text-[11px] flex items-center gap-2">
                <MapPin size={14} className="text-amber-600" /> 4. Periodic Booth Rationalisation Caveat
              </h3>
              <p>
                Polling stations undergo periodic rationalisation and sequential renumbering by the Election Commission before major election cycles. Identical booth numbers across different elections do not imply identical geographical boundaries or facilities.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 font-medium gap-2">
            <span>Data verified against statutory Form 20 records and CEO Tamil Nadu publications.</span>
            <span>Last updated: {new Date().getFullYear()} Election Intelligence Cycle</span>
          </div>
        </section>

        {/* Navigation Bar (Strict Adjacent Booth Navigation) */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-200">
          <div>
            {detail.prevStationNo ? (
              <Link
                href={`/tn/booths/${slug}/station-${detail.prevStationNo}${year ? `?year=${year}` : ''}`}
                className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-brand-dark hover:text-brand-gold transition-colors"
              >
                <ArrowLeft size={16} /> Previous: Booth {detail.prevStationNo}
              </Link>
            ) : (
              <span className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                First Polling Station
              </span>
            )}
          </div>

          <Link
            href={`/tn/booths/${slug}${year ? `?year=${year}` : ''}`}
            className="text-xs font-black uppercase tracking-widest text-slate-500 hover:text-brand-dark transition-colors"
          >
            All {detail.totalStationsInAc} Booths in {detail.constituencyName}
          </Link>

          <div>
            {detail.nextStationNo ? (
              <Link
                href={`/tn/booths/${slug}/station-${detail.nextStationNo}${year ? `?year=${year}` : ''}`}
                className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-brand-dark hover:text-brand-gold transition-colors"
              >
                Next: Booth {detail.nextStationNo} <ArrowRight size={16} />
              </Link>
            ) : (
              <span className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                Last Polling Station
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
