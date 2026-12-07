import React from "react";
import Link from "next/link";
import { ArrowUpRight, BarChart3, Users, Vote, Percent, TrendingUp, TrendingDown, CheckCircle2, AlertCircle } from "lucide-react";
import SectionHeader from "@/components/ui/SectionHeader";
import Badge from "@/components/ui/Badge";
import { ConstituencyPollingKpis } from "@/lib/services/polling-station.service";

interface ConstituencyPollingStationSectionProps {
  slug: string;
  constituencyName: string;
  kpis: ConstituencyPollingKpis;
}

export default function ConstituencyPollingStationSection({
  slug,
  constituencyName,
  kpis,
}: ConstituencyPollingStationSectionProps) {
  const kpiCards = [
    {
      label: "Total Polling Stations",
      value: kpis.totalPollingStations > 0 ? kpis.totalPollingStations.toLocaleString() : "N/A",
      subtext: "Official ECI Demarcated Booths",
      icon: BarChart3,
      color: "bg-brand-dark/5 text-brand-dark border-brand-dark/10",
      accent: "text-brand-dark",
    },
    {
      label: "Total Electors",
      value: kpis.totalElectors ? kpis.totalElectors.toLocaleString() : "Pre-Election",
      subtext: kpis.totalElectors ? "Verified Registered Voters" : "ECI SSR List In Progress",
      icon: Users,
      color: "bg-brand-gold/5 text-brand-gold border-brand-gold/10",
      accent: "text-brand-gold",
    },
    {
      label: "Total Votes Polled",
      value: kpis.totalVotesPolled ? kpis.totalVotesPolled.toLocaleString() : "Awaited",
      subtext: kpis.totalVotesPolled ? "Recorded In Ballots" : "Post-Election Counting",
      icon: Vote,
      color: "bg-blue-50 text-blue-600 border-blue-100",
      accent: "text-blue-700",
    },
    {
      label: "Overall Turnout",
      value: kpis.overallTurnout ? `${kpis.overallTurnout}%` : "Awaited",
      subtext: kpis.overallTurnout ? "Voter Participation Rate" : "Constituency Benchmark",
      icon: Percent,
      color: "bg-brand-green/5 text-brand-green border-brand-green/10",
      accent: "text-brand-green",
    },
  ];

  return (
    <section className="space-y-8" id="polling-station-intelligence">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <SectionHeader
            title="Polling Station Intelligence"
            subtitle={`Polling station-wise voting data and electoral trends in ${constituencyName}.`}
            badge={<Badge variant="gold" dot>Booth Intelligence</Badge>}
          />
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {kpiCards.map((card, i) => (
          <div
            key={i}
            className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-1 group flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-snug">
                {card.label}
              </span>
              <div className={`p-2.5 rounded-xl border ${card.color} group-hover:scale-110 transition-transform`}>
                <card.icon size={18} />
              </div>
            </div>
            <div>
              <div className={`text-2xl md:text-3xl font-black tracking-tight mb-1 ${card.accent}`} suppressHydrationWarning>
                {card.value}
              </div>
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                {card.subtext}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Highlights Strip & CTA Banner */}
      <div className="bg-white rounded-[2.5rem] border border-slate-100 p-8 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            {/* Highest Turnout Station */}
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-brand-green/5 border border-brand-green/10">
              <div className="p-2 rounded-xl bg-brand-green/10 text-brand-green">
                <TrendingUp size={18} />
              </div>
              <div>
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">
                  Highest Turnout
                </span>
                <span className="text-sm font-black text-brand-dark">
                  {kpis.highestTurnoutStation
                    ? `PS ${kpis.highestTurnoutStation.ps_no} (${kpis.highestTurnoutStation.turnout}%)`
                    : "Form 20 Awaited"}
                </span>
              </div>
            </div>

            {/* Lowest Turnout Station */}
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-100">
              <div className="p-2 rounded-xl bg-rose-100 text-rose-600">
                <TrendingDown size={18} />
              </div>
              <div>
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">
                  Lowest Turnout
                </span>
                <span className="text-sm font-black text-brand-dark">
                  {kpis.lowestTurnoutStation
                    ? `PS ${kpis.lowestTurnoutStation.ps_no} (${kpis.lowestTurnoutStation.turnout}%)`
                    : "Form 20 Awaited"}
                </span>
              </div>
            </div>

            {/* Coverage Indicator */}
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-brand-gold/5 border border-brand-gold/10">
              <div className="p-2 rounded-xl bg-brand-gold/10 text-brand-gold">
                {kpis.hasResults ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              </div>
              <div>
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">
                  Result Coverage
                </span>
                <span className="text-sm font-black text-brand-dark">
                  {kpis.hasResults
                    ? `${kpis.stationsWithResults}/${kpis.totalPollingStations} Booths (${kpis.resultCoveragePercentage}%)`
                    : `${kpis.totalPollingStations} Booths Demarcated`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* CTA Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <div className="space-y-1 text-center sm:text-left">
            <h4 className="text-base font-black text-brand-dark uppercase tracking-tight">
              Explore All {kpis.totalPollingStations} Polling Stations in {constituencyName}
            </h4>
            <p className="text-xs font-medium text-slate-500">
              Search booths by building name, revenue village, ward, and pincode with complete candidate performance metrics.
            </p>
          </div>
          <Link
            href={`/tn/booths/${slug}`}
            className="inline-flex items-center gap-2 bg-brand-gold text-brand-dark font-black px-8 py-4 rounded-2xl uppercase tracking-widest text-[11px] hover:bg-brand-dark hover:text-white hover:scale-105 transition-all shadow-md shrink-0"
          >
            <span>Explore All Polling Stations</span>
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}
