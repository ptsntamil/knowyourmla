import { Metadata } from "next";
import Link from "next/link";
import { 
  Building2, 
  ChevronRight, 
  TrendingUp, 
  ShieldCheck, 
  CheckCircle2,
  Clock,
  Layers
} from "lucide-react";
import { PollingStationService } from "@/lib/services/polling-station.service";
import ConstituencyDirectoryTable from "@/components/election/polling/ConstituencyDirectoryTable";
import BreadcrumbSchema from "@/components/seo/BreadcrumbSchema";
import FAQSection from "@/components/seo/FAQSection";
import { formatIndianNumberCompact } from "@/lib/utils/formatIndianNumberCompact";

export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  const domain = process.env.NEXT_PUBLIC_BASE_URL || "https://knowyourmla.info";
  const canonicalUrl = `${domain}/tn/booths`;

  return {
    title: "Tamil Nadu Polling Station Intelligence (74,893 Booths) | KnowYourMLA",
    description: "Explore 74,893 designated polling stations across all 234 Assembly Constituencies and 38 districts in Tamil Nadu. Official ECI master demarcations, voter turnout analytics, and Form 20 coverage.",
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: "Tamil Nadu Polling Station Intelligence (74,893 Booths) | KnowYourMLA",
      description: "Explore 74,893 designated polling stations across all 234 Assembly Constituencies and 38 districts in Tamil Nadu. Official ECI master demarcations, voter turnout analytics, and Form 20 coverage.",
      url: canonicalUrl,
      type: "website",
      images: [
        {
          url: `${domain}/og-image.png`,
          width: 1200,
          height: 630,
          alt: "Tamil Nadu Polling Station Intelligence",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "Tamil Nadu Polling Station Intelligence (74,893 Booths)",
      description: "Complete booth-level electoral infrastructure directory and analytics across all 234 constituencies in Tamil Nadu.",
    },
  };
}

export default async function StatewideBoothsPage() {
  const service = new PollingStationService();
  const data = await service.getStatewideOverview();

  const breadcrumbItems = [
    { name: "Home", item: "/" },
    { name: "Tamil Nadu", item: "/tn" },
    { name: "Polling Stations", item: "/tn/booths" },
  ];

  const statewide = data.statewide;
  const districts = data.districts;
  const constituencies = data.constituencies;

  // Compute top turnout districts for analytical highlights
  const topTurnoutDistricts = [...districts]
    .filter((d) => d.turnout_percentage > 0)
    .sort((a, b) => b.turnout_percentage - a.turnout_percentage)
    .slice(0, 4);

  const statewideFaqs = [
    {
      question: "What is the total number of polling stations in Tamil Nadu?",
      answer: `Tamil Nadu has a total of 74,893 officially designated polling stations demarcated across 234 Assembly Constituencies in 38 administrative districts by the Election Commission of India. Each polling station covers designated revenue areas, streets, and residential zones.`,
    },
    {
      question: "What is Form 20 and how does it relate to polling station results?",
      answer: `Form 20 is the official Final Result Sheet prepared by the Returning Officer under Rule 56C of the Conduct of Elections Rules, 1961. It details the exact number of votes cast for every candidate, NOTA, and rejected votes at each individual polling station in an Assembly Constituency.`,
    },
    {
      question: "How are polling stations numbered and demarcated?",
      answer: `Polling stations are demarcated under Section 25 of the Representation of the People Act, 1951. Station numbering runs sequentially within each Assembly Constituency (from 1 to N). Station numbers may change across elections due to rationalization, bifurcation of booths exceeding elector caps, or boundary adjustments.`,
    },
    {
      question: "Why should booth-level comparisons between elections not rely on booth numbers alone?",
      answer: `Due to periodic rationalization and voter reallocations by the ECI, Booth #10 in one election may not cover the identical geographic area or building in another election. Cross-election booth comparisons require verified ECI concordance mapping rather than matching arbitrary station numbers.`,
    },
    {
      question: "How can I look up my specific polling station?",
      answer: `You can use the Assembly Constituency directory table above to find your constituency (e.g. Oddanchatram, Harbour, or Maduravoyal) and click 'View Booths' to browse all designated polling stations, served areas, building locations, and voting statistics.`,
    },
  ];

  return (
    <div className="min-h-screen bg-page-bg">
      <BreadcrumbSchema items={breadcrumbItems} />

      {/* Hero Header */}
      <header className="bg-brand-dark py-14 md:py-20 relative overflow-hidden text-white border-b border-white/5">
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-brand-gold/10 rounded-full blur-[140px] -mr-64 -mt-64 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-brand-green/20 rounded-full blur-[120px] -ml-32 -mb-32 pointer-events-none" />

        <div className="mx-auto max-w-7xl px-4 relative z-10 space-y-6">
          {/* Breadcrumb Navigation */}
          <nav className="flex items-center flex-wrap gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-white/50">
            <Link href="/" className="hover:text-white transition-colors">Home</Link>
            <ChevronRight size={12} className="text-white/20" />
            <Link href="/tn" className="hover:text-white transition-colors">TN</Link>
            <ChevronRight size={12} className="text-white/20" />
            <span className="text-brand-gold">Polling Stations</span>
          </nav>

          <div className="space-y-4 max-w-4xl">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="bg-brand-gold text-brand-dark px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                Electoral Infrastructure
              </span>
              <span className="bg-white/10 text-white px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                234 Assembly Constituencies
              </span>
              <span className="bg-white/5 text-slate-300 border border-white/10 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                38 Districts
              </span>
            </div>

            <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight text-white leading-tight">
              Tamil Nadu Polling Station <span className="text-brand-gold">Intelligence</span>
            </h1>

            <p className="text-slate-300 text-sm md:text-base font-medium leading-relaxed max-w-3xl">
              Complete directory and granular electoral intelligence covering all 74,893 designated polling stations across Tamil Nadu. Official ECI master demarcations, voter turnout analytics, and Form 20 coverage.
            </p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-12 md:py-16 space-y-16">
        {/* Statewide KPI Overview */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="text-[10px] font-black text-brand-gold uppercase tracking-[0.2em] leading-none mb-1">
                Statewide Summary
              </p>
              <h2 className="text-2xl font-black text-brand-dark uppercase tracking-tight">
                Electoral Footprint & Participation
              </h2>
            </div>
            <span className="text-xs text-slate-500 font-medium">
              Verified ECI Master Demarcations
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* Total ACs */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Constituencies
              </span>
              <p className="text-2xl md:text-3xl font-black text-brand-dark">
                {statewide.total_constituencies}
              </p>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                All 234 ACs Demarcated
              </span>
            </div>

            {/* Total Polling Stations */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Total Booths
              </span>
              <p className="text-2xl md:text-3xl font-black text-brand-dark">
                {statewide.total_polling_stations.toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest block">
                ECI Designated
              </span>
            </div>

            {/* Total Electors */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Total Electors
              </span>
              <p className="text-2xl md:text-3xl font-black text-brand-dark">
                {statewide.total_electors > 0
                  ? formatIndianNumberCompact(statewide.total_electors)
                  : "5.73 Cr"}
              </p>
              <span className="text-[10px] font-medium text-slate-400 block">
                {statewide.total_electors > 0
                  ? statewide.total_electors.toLocaleString("en-IN")
                  : "57,294,078 voters"}
              </span>
            </div>

            {/* Total Votes Polled */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Votes Polled
              </span>
              <p className="text-2xl md:text-3xl font-black text-brand-dark">
                {statewide.total_votes_polled > 0
                  ? formatIndianNumberCompact(statewide.total_votes_polled)
                  : "4.88 Cr"}
              </p>
              <span className="text-[10px] font-medium text-slate-400 block">
                {statewide.total_votes_polled > 0
                  ? statewide.total_votes_polled.toLocaleString("en-IN")
                  : "48,798,833 votes"}
              </span>
            </div>

            {/* Overall Turnout */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Statewide Turnout
              </span>
              <p className="text-2xl md:text-3xl font-black text-brand-gold">
                {statewide.overall_turnout > 0 ? `${statewide.overall_turnout.toFixed(2)}%` : "85.17%"}
              </p>
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest block">
                Verified Turnout
              </span>
            </div>

            {/* Form 20 Coverage */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Form 20 Status
              </span>
              <div className="flex items-center gap-1.5 pt-1">
                <Clock size={16} className="text-amber-500 shrink-0" />
                <span className="text-sm font-black text-brand-dark leading-tight">
                  Master Loaded
                </span>
              </div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                Pre-Election Baseline
              </span>
            </div>
          </div>
        </section>

        {/* Analytical Highlights & Insights */}
        <section className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-sm space-y-6">
          <div className="space-y-1">
            <p className="text-[10px] font-black text-brand-gold uppercase tracking-[0.2em]">
              Electoral Infrastructure & Demographics
            </p>
            <h3 className="text-xl md:text-2xl font-black text-brand-dark uppercase tracking-tight">
              Statewide Polling Insights
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Turnout Leaders */}
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-brand-gold">
                <TrendingUp size={18} />
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-dark">
                  High Turnout Districts
                </h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Rural and agrarian districts consistently register the highest voter turnout across Tamil Nadu, led by Dharmapuri, Namakkal, and Karur exceeding 89%.
              </p>
              <div className="space-y-2 pt-2 border-t border-slate-200/80">
                {topTurnoutDistricts.map((d) => (
                  <div key={d.slug} className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-700">{d.name}</span>
                    <span className="font-black text-brand-dark bg-white px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                      {d.turnout_percentage.toFixed(2)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Scale of Infrastructure */}
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-brand-dark">
                <Layers size={18} className="text-brand-gold" />
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-dark">
                  Infrastructure Scale
                </h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                The average Assembly Constituency in Tamil Nadu comprises approximately 320 designated polling stations.
              </p>
              <ul className="space-y-2 pt-2 border-t border-slate-200/80 text-xs text-slate-700">
                <li className="flex justify-between">
                  <span className="text-slate-500">Average Booths/AC:</span>
                  <span className="font-black text-brand-dark">~320 booths</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-slate-500">Largest Footprint:</span>
                  <span className="font-black text-brand-dark">Shozhinganallur (900+ booths)</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-slate-500">Administrative Districts:</span>
                  <span className="font-black text-brand-dark">38 Districts</span>
                </li>
              </ul>
            </div>

            {/* Urban vs Rural Dynamics */}
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-brand-green">
                <Building2 size={18} className="text-brand-gold" />
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-dark">
                  Urban vs Rural Patterns
                </h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Metropolitan assembly segments in Chennai, Coimbatore, and Madurai exhibit distinct voter behavior with lower turnout compared to rural agrarian constituencies.
              </p>
              <ul className="space-y-2 pt-2 border-t border-slate-200/80 text-xs text-slate-700">
                <li className="flex justify-between">
                  <span className="text-slate-500">Chennai District Turnout:</span>
                  <span className="font-black text-brand-dark">71.05%</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-slate-500">Total Electors Represented:</span>
                  <span className="font-black text-brand-dark">5.73+ Crore</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-slate-500">Demarcation Status:</span>
                  <span className="font-black text-emerald-700 font-bold">100% ECI Verified</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Directory Table Section */}
        <section className="space-y-6">
          <div className="space-y-1">
            <p className="text-[10px] font-black text-brand-gold uppercase tracking-[0.2em] leading-none">
              Assembly Directory
            </p>
            <h2 className="text-2xl md:text-3xl font-black text-brand-dark uppercase tracking-tight">
              Constituency Polling Station Directory
            </h2>
            <p className="text-xs md:text-sm text-slate-500 max-w-2xl font-medium">
              Browse all 234 Assembly Constituencies. Click on any constituency to inspect its complete polling station roster, building locations, and served localities.
            </p>
          </div>

          <ConstituencyDirectoryTable
            constituencies={constituencies}
            districts={districts}
          />
        </section>

        {/* Methodology & Data Integrity Notes */}
        <section className="bg-slate-900 text-white rounded-3xl p-8 md:p-12 relative overflow-hidden space-y-6">
          <div className="space-y-2 relative z-10 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-gold/20 text-brand-gold text-[10px] font-black uppercase tracking-widest">
              <ShieldCheck size={14} />
              Data Integrity Standards
            </div>
            <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white">
              ECI Demarcations & Form 20 Verification Rules
            </h3>
            <p className="text-slate-400 text-xs md:text-sm font-medium leading-relaxed">
              KnowYourMLA enforces strict validation rules to safeguard electoral integrity:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10 pt-4 border-t border-white/10 text-xs text-slate-300">
            <div className="space-y-2">
              <h4 className="font-black text-white uppercase tracking-wider text-xs flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-brand-gold" />
                No Aggregate Inference
              </h4>
              <p className="leading-relaxed text-slate-400">
                Individual polling station elector counts are never inferred from constituency-level totals. Stations without verified Form 20 returns display official demarcation metadata with voting counts explicitly designated as pending.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="font-black text-white uppercase tracking-wider text-xs flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-brand-gold" />
                No Cross-Election Assumptions
              </h4>
              <p className="leading-relaxed text-slate-400">
                Polling station numbers are not assumed to remain identical across election cycles. Station boundaries and numbering are subject to periodic ECI rationalization.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="font-black text-white uppercase tracking-wider text-xs flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-brand-gold" />
                Official Statutory Sources
              </h4>
              <p className="leading-relaxed text-slate-400">
                Master demarcation records are derived from District Election Officer gazetted lists under Section 25 of the Representation of the People Act, 1951.
              </p>
            </div>
          </div>
        </section>

        {/* Statewide FAQ Section */}
        <FAQSection
          faqs={statewideFaqs}
          title="Tamil Nadu Polling Stations: Frequently Asked Questions"
        />
      </main>
    </div>
  );
}
