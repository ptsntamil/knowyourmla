'use client';

import React, { useState, useMemo, useSyncExternalStore } from 'react';
import {
  Calendar,
  TrendingUp,
  Users,
  Award,
  AlertTriangle,
  Info,
  ShieldAlert,
  CheckCircle2,
  Trophy,
  Flame,
  MinusCircle,
  GitCompare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { MultiElectionConstituencyData } from '@/lib/services/polling-station.service';
import PartyBadge from '@/components/ui/PartyBadge';
import MultiElectionBoothDirectory from './MultiElectionBoothDirectory';

interface MultiElectionBoothDashboardProps {
  data: MultiElectionConstituencyData;
}

export default function MultiElectionBoothDashboard({ data }: MultiElectionBoothDashboardProps) {
  const [selectedYear, setSelectedYear] = useState<number>(data.selectedYear);
  const [compareYear, setCompareYear] = useState<number>(
    data.availableElectionYears.find((y) => y !== data.selectedYear) || data.availableElectionYears[1] || data.selectedYear
  );
  const [isCompareMode, setIsCompareMode] = useState<boolean>(false);
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Current selected election summary
  const selectedElectionSummary = useMemo(() => {
    return (
      data.historicalElections.find((h) => h.year === selectedYear) ||
      data.historicalElections[0]
    );
  }, [data.historicalElections, selectedYear]);

  // Comparison election summary
  const compareElectionSummary = useMemo(() => {
    return (
      data.historicalElections.find((h) => h.year === compareYear) ||
      data.historicalElections[1] ||
      data.historicalElections[0]
    );
  }, [data.historicalElections, compareYear]);

  // Current station list for directory and station-level KPIs
  const currentStations = data.currentElectionData.pollingStations;
  const stationsWithResults = useMemo(() => {
    return currentStations.filter((s) => s.totalVotes > 0);
  }, [currentStations]);

  const hasStationResults = stationsWithResults.length > 0;
  const totalStations = currentStations.length || data.meta.total_stations || selectedElectionSummary.totalPollingStations || 0;
  const resultCoveragePercentage = totalStations > 0
    ? parseFloat(((stationsWithResults.length / totalStations) * 100).toFixed(1))
    : 0.0;

  // Station-level Intelligence calculations (Strictly data-backed)
  const stationIntelligence = useMemo(() => {
    if (!hasStationResults) {
      return {
        highestTurnout: null,
        lowestTurnout: null,
        closestContest: null,
        largestMargin: null,
        highNotaStations: [],
        partyDominance: [] as { party: string; count: number; percentage: number }[],
        missingResultsCount: totalStations,
      };
    }

    const stationsWithValidTurnout = [...currentStations]
      .filter((s) => s.turnoutPercentage > 0)
      .sort((a, b) => b.turnoutPercentage - a.turnoutPercentage);

    const highestTurnout = stationsWithValidTurnout[0] || null;
    const lowestTurnout = stationsWithValidTurnout[stationsWithValidTurnout.length - 1] || null;

    const stationsWithMargin = [...stationsWithResults]
      .filter((s) => s.marginVotes > 0)
      .sort((a, b) => a.marginVotes - b.marginVotes);

    const closestContest = stationsWithMargin[0] || null;
    const largestMargin = stationsWithMargin[stationsWithMargin.length - 1] || null;

    const highNotaStations = currentStations.filter((s) => s.notaPercentage >= 2.0);

    // Party-wise station dominance count
    const partyCounts: Record<string, number> = {};
    stationsWithResults.forEach((s) => {
      const winner = s.candidateResults.find((c) => c.isWinner);
      const party = winner?.partyShort || 'IND';
      partyCounts[party] = (partyCounts[party] || 0) + 1;
    });

    const partyDominance = Object.entries(partyCounts)
      .map(([party, count]) => ({
        party,
        count,
        percentage: parseFloat(((count / stationsWithResults.length) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count);

    return {
      highestTurnout,
      lowestTurnout,
      closestContest,
      largestMargin,
      highNotaStations,
      partyDominance,
      missingResultsCount: totalStations - stationsWithResults.length,
    };
  }, [currentStations, stationsWithResults, hasStationResults, totalStations]);

  // Historical Chart Data (sorted chronologically for chart display)
  const chronologicalHistory = useMemo(() => {
    return [...data.historicalElections].sort((a, b) => a.year - b.year);
  }, [data.historicalElections]);

  const turnoutChartData = useMemo(() => {
    return chronologicalHistory.map((h) => ({
      year: String(h.year),
      turnout: h.turnoutPercentage ?? null,
      winner: h.winnerPartyShort || 'N/A',
      margin: h.winningMargin ?? null,
    }));
  }, [chronologicalHistory]);

  const electorGrowthChartData = useMemo(() => {
    return chronologicalHistory.map((h) => ({
      year: String(h.year),
      electors: h.totalElectors ?? 0,
      votesPolled: h.totalVotesPolled ?? 0,
    }));
  }, [chronologicalHistory]);

  // Delta calculations for compare mode
  const comparisonDelta = useMemo(() => {
    const elA = selectedElectionSummary;
    const elB = compareElectionSummary;

    const electorsA = elA.totalElectors || 0;
    const electorsB = elB.totalElectors || 0;
    const electorDiff = electorsA - electorsB;
    const electorPctChange = electorsB > 0 ? ((electorDiff / electorsB) * 100).toFixed(1) : null;

    const turnoutA = elA.turnoutPercentage || 0;
    const turnoutB = elB.turnoutPercentage || 0;
    const turnoutDiff = turnoutA && turnoutB ? (turnoutA - turnoutB).toFixed(2) : null;

    const marginA = elA.winningMargin || 0;
    const marginB = elB.winningMargin || 0;
    const marginDiff = marginA - marginB;

    const isSameWinner = elA.winnerName === elB.winnerName;
    const isSameParty = elA.winnerPartyShort === elB.winnerPartyShort;

    return {
      electorDiff,
      electorPctChange,
      turnoutDiff,
      marginDiff,
      isSameWinner,
      isSameParty,
    };
  }, [selectedElectionSummary, compareElectionSummary]);

  return (
    <div className="space-y-16">
      {/* SECTION 2: POLLING STATION OVERVIEW (KPI CARDS) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-brand-gold block">
              Electoral Snapshot • {selectedYear} Assembly
            </span>
            <h2 className="text-2xl md:text-3xl font-black text-brand-dark uppercase tracking-tight">
              Constituency & Polling Overview
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
              {data.constituencyName} AC {data.acNo}
            </span>
            {hasStationResults ? (
              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                <CheckCircle2 size={12} /> Form 20 Verified
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                <Info size={12} /> ECI Demarcation Active
              </span>
            )}
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {/* Total Polling Stations */}
          <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Total Stations</span>
            <div className="text-2xl md:text-3xl font-black text-brand-dark">
              {totalStations.toLocaleString()}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">ECI Designated</p>
          </div>

          {/* Total Electors */}
          <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Total Electors</span>
            <div className="text-2xl md:text-3xl font-black text-brand-gold" suppressHydrationWarning>
              {selectedElectionSummary.totalElectors
                ? selectedElectionSummary.totalElectors.toLocaleString()
                : 'Pre-Election'}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">Verified Electorate</p>
          </div>

          {/* Total Votes Polled */}
          <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Votes Polled</span>
            <div className="text-2xl md:text-3xl font-black text-blue-600" suppressHydrationWarning>
              {selectedElectionSummary.totalVotesPolled
                ? selectedElectionSummary.totalVotesPolled.toLocaleString()
                : 'Awaited'}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">EVM + Postal Ballots</p>
          </div>

          {/* Overall Turnout */}
          <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Turnout %</span>
            <div className="text-2xl md:text-3xl font-black text-brand-green" suppressHydrationWarning>
              {selectedElectionSummary.turnoutPercentage != null
                ? `${selectedElectionSummary.turnoutPercentage}%`
                : 'Awaited'}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">Poll Percentage</p>
          </div>

          {/* Stations With Results */}
          <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Result Coverage</span>
            <div className="text-2xl md:text-3xl font-black text-brand-dark" suppressHydrationWarning>
              {stationsWithResults.length}
            </div>
            <p className="text-[10px] text-slate-400 font-medium">{resultCoveragePercentage}% Stations Verified</p>
          </div>

          {/* Leading / Winning Party */}
          <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Elected MLA / Lead</span>
            <div className="flex items-center gap-2 pt-1">
              <PartyBadge
                party={selectedElectionSummary.winnerPartyShort}
                logoUrl={selectedElectionSummary.partyLogoUrl}
                colorBg={selectedElectionSummary.partyColorBg}
                colorText={selectedElectionSummary.partyColorText}
                colorBorder={selectedElectionSummary.partyColorBorder}
                showName={false}
              />
              <span className="font-black text-brand-dark text-sm truncate" title={selectedElectionSummary.winnerName}>
                {selectedElectionSummary.winnerName}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium">
              {selectedElectionSummary.winningMargin
                ? `Margin: ${selectedElectionSummary.winningMargin.toLocaleString()} votes`
                : 'Official Verdict'}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 3: ELECTION HISTORY & INTERACTIVE SELECTOR */}
      <section className="bg-white p-6 md:p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 block">
              Multi-Election Explorer
            </span>
            <h3 className="text-xl md:text-2xl font-black text-brand-dark uppercase tracking-tight">
              Select Election Year & Compare Cycles
            </h3>
          </div>

          {/* Compare Mode Toggle */}
          <button
            onClick={() => setIsCompareMode(!isCompareMode)}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              isCompareMode
                ? 'bg-brand-gold text-brand-dark shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <GitCompare size={14} />
            <span>{isCompareMode ? 'Exit Compare Mode' : 'Compare Two Elections'}</span>
          </button>
        </div>

        {/* Election Selector Pills */}
        <div className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider shrink-0">
              {isCompareMode ? 'Base Election (A):' : 'Active Election:'}
            </span>
            {data.availableElectionYears.map((yr) => {
              const isSelected = selectedYear === yr;
              const hist = data.historicalElections.find((h) => h.year === yr);
              return (
                <button
                  key={yr}
                  onClick={() => setSelectedYear(yr)}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
                    isSelected
                      ? 'bg-brand-dark text-white shadow-lg shadow-brand-dark/20 scale-105'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60'
                  }`}
                >
                  <Calendar size={13} className={isSelected ? 'text-brand-gold' : 'text-slate-400'} />
                  <span>{yr} Assembly</span>
                  {hist?.winnerPartyShort && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-black ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {hist.winnerPartyShort}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Secondary Selector when Compare Mode is Active */}
          {isCompareMode && (
            <div className="flex items-center gap-3 flex-wrap pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider shrink-0">
                Compare Against (B):
              </span>
              {data.availableElectionYears.map((yr) => {
                const isSelected = compareYear === yr;
                const hist = data.historicalElections.find((h) => h.year === yr);
                return (
                  <button
                    key={yr}
                    onClick={() => setCompareYear(yr)}
                    disabled={yr === selectedYear}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20 scale-105'
                        : yr === selectedYear
                        ? 'opacity-30 cursor-not-allowed bg-slate-100 text-slate-400'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60'
                    }`}
                  >
                    <span>{yr} Assembly</span>
                    {hist?.winnerPartyShort && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-black ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                        {hist.winnerPartyShort}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* COMPARISON DELTA CARD (Displayed in Compare Mode) */}
        {isCompareMode && (
          <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200 space-y-5 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <h4 className="font-black text-brand-dark uppercase tracking-tight text-sm flex items-center gap-2">
                <GitCompare size={16} className="text-blue-600" />
                <span>Constituency Shift Analysis: {selectedYear} vs {compareYear}</span>
              </h4>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                ECI Statutory Aggregate Comparison
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {/* Electorate Growth */}
              <div className="bg-white p-4 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Electorate Growth</span>
                <div className="text-lg font-black text-brand-dark mt-1">
                  {comparisonDelta.electorDiff !== 0 ? (
                    <span className={comparisonDelta.electorDiff > 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {comparisonDelta.electorDiff > 0 ? '+' : ''}{comparisonDelta.electorDiff.toLocaleString()}
                    </span>
                  ) : 'No change'}
                </div>
                {comparisonDelta.electorPctChange && (
                  <span className="text-[10px] font-bold text-slate-400">
                    ({comparisonDelta.electorPctChange}%)
                  </span>
                )}
              </div>

              {/* Turnout Shift */}
              <div className="bg-white p-4 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Turnout Shift</span>
                <div className="text-lg font-black text-brand-dark mt-1">
                  {comparisonDelta.turnoutDiff !== null ? (
                    <span className={parseFloat(comparisonDelta.turnoutDiff) >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {parseFloat(comparisonDelta.turnoutDiff) >= 0 ? '+' : ''}{comparisonDelta.turnoutDiff}%
                    </span>
                  ) : 'N/A'}
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  {selectedYear}: {selectedElectionSummary.turnoutPercentage || '—'}% vs {compareYear}: {compareElectionSummary.turnoutPercentage || '—'}%
                </span>
              </div>

              {/* Winner Transition */}
              <div className="bg-white p-4 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Winner Continuity</span>
                <div className="text-sm font-black text-brand-dark mt-1">
                  {comparisonDelta.isSameWinner ? (
                    <span className="text-emerald-600">Retained by {selectedElectionSummary.winnerName}</span>
                  ) : comparisonDelta.isSameParty ? (
                    <span className="text-blue-600">Retained by {selectedElectionSummary.winnerPartyShort} (New Candidate)</span>
                  ) : (
                    <span className="text-amber-600">Power Shift: {compareElectionSummary.winnerPartyShort} → {selectedElectionSummary.winnerPartyShort}</span>
                  )}
                </div>
              </div>

              {/* Winning Margin Shift */}
              <div className="bg-white p-4 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Winning Margin Shift</span>
                <div className="text-lg font-black text-brand-dark mt-1">
                  {comparisonDelta.marginDiff > 0 ? (
                    <span className="text-emerald-600">+{comparisonDelta.marginDiff.toLocaleString()}</span>
                  ) : comparisonDelta.marginDiff < 0 ? (
                    <span className="text-rose-600">{comparisonDelta.marginDiff.toLocaleString()}</span>
                  ) : (
                    <span>—</span>
                  )}
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  {selectedElectionSummary.winningMargin?.toLocaleString() || '—'} vs {compareElectionSummary.winningMargin?.toLocaleString() || '—'}
                </span>
              </div>
            </div>

            {/* Statutory Disclaimer inside compare card */}
            <div className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-500/10 p-3.5 rounded-xl border border-amber-500/20">
              <Info size={16} className="text-amber-700 shrink-0 mt-0.5" />
              <p>
                <strong>Statutory Demarcation Notice:</strong> Polling stations undergo periodic rationalisation and renumbering by the Election Commission of India. Station-level cross-cycle matching is statistically invalid without verified GIS concordance. The comparison above is calculated strictly at the statutory constituency aggregate level.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 4: HISTORICAL ELECTORAL PERFORMANCE (CHARTS & TIMELINE) */}
      <section className="space-y-6">
        <div>
          <span className="text-[10px] font-black uppercase tracking-[0.25em] text-brand-gold block">
            Longitudinal Electoral Intelligence
          </span>
          <h2 className="text-2xl md:text-3xl font-black text-brand-dark uppercase tracking-tight">
            Historical Electoral Performance
          </h2>
          <p className="text-xs text-slate-400 font-medium">
            Trends in voter participation, electorate size, and party dominance across verified assembly elections.
          </p>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Turnout Trend Line Chart */}
          <div className="bg-white p-6 md:p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-brand-dark uppercase tracking-tight">
                  Voter Turnout Trend (%)
                </h3>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Participation rate across election cycles
                </span>
              </div>
              <TrendingUp size={20} className="text-brand-green" />
            </div>

            <div className="h-[280px] w-full pt-4">
              {isMounted && turnoutChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={turnoutChartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fontWeight: 700, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[50, 100]} tick={{ fontSize: 11, fontWeight: 700, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                    <Tooltip
                      formatter={(value: unknown) => [`${value}%`, 'Turnout']}
                      contentStyle={{ borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="turnout"
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 5, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                      activeDot={{ r: 7 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                  Loading chart...
                </div>
              )}
            </div>
          </div>

          {/* Elector Growth Bar Chart */}
          <div className="bg-white p-6 md:p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-brand-dark uppercase tracking-tight">
                  Electorate Growth vs Votes Polled
                </h3>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Voter population expansion over time
                </span>
              </div>
              <Users size={20} className="text-blue-600" />
            </div>

            <div className="h-[280px] w-full pt-4">
              {isMounted && electorGrowthChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={electorGrowthChartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fontWeight: 700, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(val) => `${(val / 1000).toFixed(0)}k`} />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        Number(value).toLocaleString(),
                        name === 'electors' ? 'Total Electors' : 'Votes Polled',
                      ]}
                      contentStyle={{ borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)' }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700, paddingTop: 10 }} />
                    <Bar dataKey="electors" name="Total Electors" fill="#0D1B2A" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="votesPolled" name="Votes Polled" fill="#F4B63D" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                  Loading chart...
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Historical Winners Timeline Cards */}
        <div className="bg-white p-6 md:p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
          <h3 className="text-base font-black text-brand-dark uppercase tracking-tight flex items-center gap-2">
            <Trophy size={18} className="text-brand-gold" />
            <span>Historical Assembly Winners Timeline</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            {data.historicalElections.map((hist) => (
              <div
                key={hist.year}
                onClick={() => setSelectedYear(hist.year)}
                className={`p-5 rounded-2xl border transition-all cursor-pointer ${
                  selectedYear === hist.year
                    ? 'border-brand-gold bg-brand-gold/5 shadow-md'
                    : 'border-slate-100 hover:border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                  <span className="font-black text-brand-dark text-sm">{hist.year} Election</span>
                  <span className="text-[10px] font-bold text-slate-400">
                    {hist.turnoutPercentage ? `${hist.turnoutPercentage}% Poll` : 'Turnout Awaited'}
                  </span>
                </div>
                <div className="pt-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <PartyBadge
                      party={hist.winnerPartyShort}
                      logoUrl={hist.partyLogoUrl}
                      colorBg={hist.partyColorBg}
                      colorText={hist.partyColorText}
                      colorBorder={hist.partyColorBorder}
                      showName={false}
                    />
                    <div className="truncate">
                      <p className="font-black text-brand-dark text-xs truncate" title={hist.winnerName}>
                        {hist.winnerName}
                      </p>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {hist.winnerParty}
                      </span>
                    </div>
                  </div>
                  {hist.winningMargin ? (
                    <p className="text-[10px] text-slate-500 font-bold">
                      Won by <strong className="text-brand-gold">+{hist.winningMargin.toLocaleString()}</strong> votes
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 italic">Pre-election cycle</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: POLLING STATION INTELLIGENCE (INSIGHTS) */}
      <section className="space-y-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-[0.25em] text-brand-gold block">
            Station-Level Observations • {selectedYear} Assembly
          </span>
          <h2 className="text-2xl md:text-3xl font-black text-brand-dark uppercase tracking-tight">
            Polling Station Intelligence
          </h2>
          <p className="text-xs text-slate-400 font-medium">
            Granular insights derived from official ECI Form 20 booth tally records for {selectedYear}.
          </p>
        </div>

        {hasStationResults ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Highest Turnout Station */}
            {stationIntelligence.highestTurnout && (
              <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Highest Turnout Booth</span>
                  <Flame size={16} className="text-emerald-500" />
                </div>
                <div className="text-2xl font-black text-emerald-600">
                  {stationIntelligence.highestTurnout.turnoutPercentage.toFixed(1)}%
                </div>
                <p className="font-bold text-xs text-brand-dark line-clamp-1">
                  Booth {stationIntelligence.highestTurnout.pollingStationNo}: {stationIntelligence.highestTurnout.stationDetail?.building?.name || stationIntelligence.highestTurnout.pollingStationName}
                </p>
                <p className="text-[10px] text-slate-400 font-medium">
                  {stationIntelligence.highestTurnout.totalVotes.toLocaleString()} votes cast
                </p>
              </div>
            )}

            {/* Lowest Turnout Station */}
            {stationIntelligence.lowestTurnout && (
              <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Lowest Turnout Booth</span>
                  <MinusCircle size={16} className="text-amber-500" />
                </div>
                <div className="text-2xl font-black text-amber-600">
                  {stationIntelligence.lowestTurnout.turnoutPercentage.toFixed(1)}%
                </div>
                <p className="font-bold text-xs text-brand-dark line-clamp-1">
                  Booth {stationIntelligence.lowestTurnout.pollingStationNo}: {stationIntelligence.lowestTurnout.stationDetail?.building?.name || stationIntelligence.lowestTurnout.pollingStationName}
                </p>
                <p className="text-[10px] text-slate-400 font-medium">
                  {stationIntelligence.lowestTurnout.totalVotes.toLocaleString()} votes cast
                </p>
              </div>
            )}

            {/* Closest Contest */}
            {stationIntelligence.closestContest && (
              <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Closest Contest</span>
                  <Award size={16} className="text-blue-600" />
                </div>
                <div className="text-2xl font-black text-blue-600">
                  {stationIntelligence.closestContest.marginVotes.toLocaleString()} <span className="text-xs font-bold text-slate-400">vote margin</span>
                </div>
                <p className="font-bold text-xs text-brand-dark line-clamp-1">
                  Booth {stationIntelligence.closestContest.pollingStationNo}: {stationIntelligence.closestContest.winnerName}
                </p>
                <p className="text-[10px] text-slate-400 font-medium">
                  Margin: {stationIntelligence.closestContest.marginPercentage.toFixed(1)}%
                </p>
              </div>
            )}

            {/* NOTA Heavy Stations */}
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Significant NOTA</span>
                <ShieldAlert size={16} className="text-rose-500" />
              </div>
              <div className="text-2xl font-black text-rose-600">
                {stationIntelligence.highNotaStations.length} <span className="text-xs font-bold text-slate-400">Booths</span>
              </div>
              <p className="font-bold text-xs text-brand-dark">
                Booths with &gt;2.0% NOTA vote preference
              </p>
              <p className="text-[10px] text-slate-400 font-medium">
                Protest vote concentration
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-white p-8 rounded-2xl border border-slate-100 text-center space-y-2">
            <Info size={24} className="text-slate-400 mx-auto" />
            <p className="font-bold text-slate-600 text-sm">
              Form 20 booth results for {selectedYear} are currently being processed or awaited.
            </p>
            <p className="text-xs text-slate-400">
              Official ECI master demarcations are fully published below for all {totalStations} polling stations.
            </p>
          </div>
        )}

        {/* Party-wise Polling Station Dominance Summary */}
        {hasStationResults && stationIntelligence.partyDominance.length > 0 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Party-Wise Station Dominance ({selectedYear} Form 20)
            </span>
            <div className="flex items-center gap-4 flex-wrap">
              {stationIntelligence.partyDominance.map((p) => (
                <div key={p.party} className="flex items-center gap-2.5 bg-slate-50 px-4 py-2 rounded-xl border border-slate-100">
                  <span className="font-black text-brand-dark text-sm">{p.party}:</span>
                  <span className="font-black text-brand-gold text-sm">{p.count} Booths</span>
                  <span className="text-[10px] font-bold text-slate-400">({p.percentage}%)</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 6: POLLING STATION DIRECTORY (TABLE) */}
      <section className="space-y-4">
        <MultiElectionBoothDirectory
          stations={currentStations}
          constituencySlug={data.constituencySlug}
          year={selectedYear}
          lookups={data.currentElectionData.lookups}
        />
      </section>

      {/* SECTION 7: HISTORICAL POLLING STATION COMPARISON (STATUTORY CAVEAT & ADVISORY) */}
      <section className="bg-amber-500/10 border-2 border-amber-500/20 rounded-[2.5rem] p-8 md:p-10 space-y-6">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-amber-500/20 text-amber-800 rounded-2xl shrink-0">
            <AlertTriangle size={24} />
          </div>
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-800 block">
              ECI Demarcation Methodology & Data Notice
            </span>
            <h3 className="text-xl md:text-2xl font-black text-amber-950 uppercase tracking-tight">
              Historical Polling Station Comparison & ECI Rationalisation
            </h3>
          </div>
        </div>

        {/* Prominent Statutory Callout Box */}
        <div className="bg-white/80 backdrop-blur-sm p-6 rounded-2xl border border-amber-500/30 shadow-sm space-y-3">
          <p className="font-black text-amber-950 text-sm leading-relaxed">
            &quot;Station-level historical comparison is unavailable due to periodic ECI polling station rationalisation. Showing constituency-level historical trends.&quot;
          </p>
          <p className="text-xs text-amber-900/80 font-medium leading-relaxed">
            In Tamil Nadu, the Election Commission of India strictly rationalises polling stations prior to general elections. As per statutory guidelines, any polling station exceeding 1,200 electors in urban localities or 1,500 electors in rural areas is bifurcated into auxiliary booths. Polling stations are also renumbered sequentially based on revised territorial boundaries or relocated during school renovations.
          </p>
        </div>

        {/* Key Analytical Takeaways */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-white/60 p-5 rounded-2xl border border-amber-500/20 space-y-1.5">
            <h4 className="font-black text-amber-950 uppercase tracking-wider text-[11px]">
              1. Non-Identical Catchment Areas
            </h4>
            <p className="text-amber-900/80 font-medium leading-relaxed">
              Booth 15 in the 2021 Assembly Election does not encompass the exact geographic perimeter of Booth 15 in 2016 or 2011. Naive booth-number matching across elections produces false statistical signals.
            </p>
          </div>

          <div className="bg-white/60 p-5 rounded-2xl border border-amber-500/20 space-y-1.5">
            <h4 className="font-black text-amber-950 uppercase tracking-wider text-[11px]">
              2. Revenue Village Continuity
            </h4>
            <p className="text-amber-900/80 font-medium leading-relaxed">
              To evaluate local trends over time, researchers should examine the Revenue Village and Local Body aggregations available in our directory filters rather than individual station serial numbers.
            </p>
          </div>

          <div className="bg-white/60 p-5 rounded-2xl border border-amber-500/20 space-y-1.5">
            <h4 className="font-black text-amber-950 uppercase tracking-wider text-[11px]">
              3. Future Concordance Mapping
            </h4>
            <p className="text-amber-900/80 font-medium leading-relaxed">
              KnowYourMLA is developing geospatial GIS concordance crosswalks that map cadastral boundaries across election cycles to enable verified longitudinal booth analytics in future releases.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
