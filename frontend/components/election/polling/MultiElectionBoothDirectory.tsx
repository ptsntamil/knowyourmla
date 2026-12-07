'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  MapPin,
  Building,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';
import { PollingStationAnalysis } from '@/lib/services/election-analytics.service';
import { PollingStationLookups } from '@/lib/repositories/polling-station.repository';
import PartyBadge from '@/components/ui/PartyBadge';

interface MultiElectionBoothDirectoryProps {
  stations: PollingStationAnalysis[];
  constituencySlug: string;
  year: number;
  lookups?: PollingStationLookups;
  stationLinkPrefix?: string;
}

type SortKey = 'no' | 'turnout' | 'margin' | 'total' | 'electors';
type SortOrder = 'asc' | 'desc';

export default function MultiElectionBoothDirectory({
  stations,
  constituencySlug,
  year,
  lookups,
  stationLinkPrefix,
}: MultiElectionBoothDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRevenueVillage, setSelectedRevenueVillage] = useState<string>('');
  const [selectedWard, setSelectedWard] = useState<string>('');
  const [selectedArea, setSelectedArea] = useState<string>('');
  const [selectedParty, setSelectedParty] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('no');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const ITEMS_PER_PAGE = 50;
  const linkPrefix = stationLinkPrefix || `/tn/booths/${constituencySlug}`;

  // 1. Revenue Village options from lookups or station details
  const revenueVillageOptions = useMemo(() => {
    if (lookups?.local_bodies && lookups.local_bodies.length > 0) {
      const rvs = lookups.local_bodies.filter((lb) => lb.is_revenue_village !== false);
      const list = rvs.length > 0 ? rvs : lookups.local_bodies;
      return list
        .map((lb) => ({
          id: lb.id,
          name: lb.names[0] || lb.id,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    }

    const map = new Map<string, string>();
    stations.forEach((s) => {
      s.stationDetail?.areas?.forEach((a) => {
        if (a.local_body_id && !map.has(a.local_body_id)) {
          map.set(a.local_body_id, a.local_body_name || a.local_body_canonical || a.local_body_id);
        }
      });
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [lookups, stations]);

  // 2. Ward options (contextual based on RV)
  const wardOptions = useMemo(() => {
    if (!selectedRevenueVillage) {
      const allWards = new Set<string>();
      stations.forEach((s) => {
        s.stationDetail?.areas?.forEach((a) => {
          a.ward_nos?.forEach((w) => allWards.add(String(w)));
        });
      });
      return Array.from(allWards).sort((a, b) => {
        const numA = parseInt(a, 10);
        const numB = parseInt(b, 10);
        return !isNaN(numA) && !isNaN(numB) ? numA - numB : a.localeCompare(b);
      });
    }

    const wardSet = new Set<string>();
    if (lookups?.wards && lookups.wards[selectedRevenueVillage]) {
      Object.keys(lookups.wards[selectedRevenueVillage]).forEach((w) => wardSet.add(w));
    }
    stations.forEach((s) => {
      const inThisRV = s.stationDetail?.areas?.some((a) => a.local_body_id === selectedRevenueVillage);
      if (inThisRV) {
        s.stationDetail?.areas?.forEach((a) => {
          if (a.local_body_id === selectedRevenueVillage) {
            a.ward_nos?.forEach((w) => wardSet.add(String(w)));
          }
        });
      }
    });
    return Array.from(wardSet).sort((a, b) => {
      const numA = parseInt(a, 10);
      const numB = parseInt(b, 10);
      return !isNaN(numA) && !isNaN(numB) ? numA - numB : a.localeCompare(b);
    });
  }, [selectedRevenueVillage, lookups, stations]);

  // 3. Area options
  const areaOptions = useMemo(() => {
    const areaMap = new Map<string, string>();
    stations.forEach((s) => {
      s.stationDetail?.areas?.forEach((a) => {
        if (!selectedRevenueVillage || a.local_body_id === selectedRevenueVillage) {
          const areaName = a.locality || a.local_body_name || (a.area_no != null ? String(a.area_no) : undefined);
          if (areaName && !areaMap.has(areaName)) {
            areaMap.set(areaName, areaName);
          }
        }
      });
    });
    return Array.from(areaMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedRevenueVillage, stations]);

  // 4. Winning Party options
  const partyOptions = useMemo(() => {
    const pSet = new Set<string>();
    stations.forEach((s) => {
      const winnerCand = s.candidateResults.find((c) => c.isWinner);
      if (winnerCand && winnerCand.partyShort && winnerCand.partyShort !== 'IND') {
        pSet.add(winnerCand.partyShort);
      }
    });
    return Array.from(pSet).sort();
  }, [stations]);

  // Handle filter changes
  const handleRevenueVillageChange = (val: string) => {
    setSelectedRevenueVillage(val);
    setSelectedWard('');
    setSelectedArea('');
    setCurrentPage(1);
  };

  const handleClearAllFilters = () => {
    setSearchQuery('');
    setSelectedRevenueVillage('');
    setSelectedWard('');
    setSelectedArea('');
    setSelectedParty('');
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery ||
    selectedRevenueVillage ||
    selectedWard ||
    selectedArea ||
    selectedParty
  );

  const toggleRow = (psNo: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(psNo)) newExpanded.delete(psNo);
    else newExpanded.add(psNo);
    setExpandedRows(newExpanded);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  // Filter & sort stations
  const filteredAndSortedStations = useMemo(() => {
    const result = stations.filter((s) => {
      // 1. Text Search Query
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const psNoStr = s.pollingStationNo.toString().toLowerCase();
        const winner = s.winnerName.toLowerCase();
        const bldName = s.stationDetail?.building?.name?.toLowerCase() || '';
        const bldLoc = s.stationDetail?.building?.location?.toLowerCase() || '';
        const bldPin = s.stationDetail?.building?.pincode || '';
        const psName = s.pollingStationName?.toLowerCase() || '';
        const areasMatch = s.stationDetail?.areas?.some((a) =>
          (a.locality && a.locality.toLowerCase().includes(q)) ||
          (a.local_body_name && a.local_body_name.toLowerCase().includes(q)) ||
          (a.raw_text && a.raw_text.toLowerCase().includes(q))
        );

        const matches =
          psNoStr.includes(q) ||
          winner.includes(q) ||
          bldName.includes(q) ||
          bldLoc.includes(q) ||
          bldPin.includes(q) ||
          psName.includes(q) ||
          Boolean(areasMatch);

        if (!matches) return false;
      }

      // 2. Revenue Village Filter
      if (selectedRevenueVillage) {
        const rvIds = s.stationDetail?.filters?.rv_ids || [];
        const lbIds = s.stationDetail?.filters?.local_body_ids || [];
        const inAreas = s.stationDetail?.areas?.some((a) => a.local_body_id === selectedRevenueVillage);
        const matchesRV = rvIds.includes(selectedRevenueVillage) || lbIds.includes(selectedRevenueVillage) || Boolean(inAreas);
        if (!matchesRV) return false;
      }

      // 3. Ward Filter
      if (selectedWard) {
        const matchesWard = s.stationDetail?.areas?.some((a) =>
          a.ward_nos?.some((w) => String(w) === selectedWard)
        );
        if (!matchesWard) return false;
      }

      // 4. Area Filter
      if (selectedArea) {
        const matchesArea = s.stationDetail?.areas?.some(
          (a) => a.locality === selectedArea || a.local_body_name === selectedArea || String(a.area_no) === selectedArea
        );
        if (!matchesArea) return false;
      }

      // 5. Party Filter
      if (selectedParty) {
        const winner = s.candidateResults.find((c) => c.isWinner);
        if (winner?.partyShort !== selectedParty) return false;
      }

      return true;
    });

    // Sort
    result.sort((a, b) => {
      let comparison = 0;
      switch (sortKey) {
        case 'turnout':
          comparison = (a.turnoutPercentage || 0) - (b.turnoutPercentage || 0);
          break;
        case 'margin':
          comparison = (a.marginVotes || 0) - (b.marginVotes || 0);
          break;
        case 'total':
          comparison = (a.totalVotes || 0) - (b.totalVotes || 0);
          break;
        case 'electors':
          comparison = (a.electors || 0) - (b.electors || 0);
          break;
        case 'no':
        default: {
          const numA = parseInt(a.pollingStationNo, 10);
          const numB = parseInt(b.pollingStationNo, 10);
          if (!isNaN(numA) && !isNaN(numB)) {
            comparison = numA - numB;
          } else {
            comparison = a.pollingStationNo.localeCompare(b.pollingStationNo);
          }
          break;
        }
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [stations, searchQuery, selectedRevenueVillage, selectedWard, selectedArea, selectedParty, sortKey, sortOrder]);

  const totalPages = Math.ceil(filteredAndSortedStations.length / ITEMS_PER_PAGE) || 1;
  const paginatedStations = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAndSortedStations.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAndSortedStations, currentPage]);

  return (
    <div className="space-y-6">
      {/* Search & Filter Toolbar */}
      <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl md:text-2xl font-black text-brand-dark uppercase tracking-tight">
              Polling Station Directory
            </h3>
            <p className="text-xs text-slate-400 font-medium">
              Explore demarcated booths, facilities, turnout, and candidate performance for {year} Assembly.
            </p>
          </div>
          <div className="text-xs font-bold text-slate-500 bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 shrink-0">
            Showing <span className="font-black text-brand-dark">{filteredAndSortedStations.length}</span> of {stations.length} Polling Stations
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Search Box */}
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search booth, building, village..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-brand-dark placeholder:text-slate-400 focus:outline-none focus:border-brand-gold focus:bg-white transition-all"
            />
          </div>

          {/* Revenue Village Dropdown */}
          <div>
            <select
              value={selectedRevenueVillage}
              onChange={(e) => handleRevenueVillageChange(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-brand-dark focus:outline-none focus:border-brand-gold focus:bg-white transition-all"
            >
              <option value="">All Revenue Villages</option>
              {revenueVillageOptions.map((rv) => (
                <option key={rv.id} value={rv.id}>
                  {rv.name}
                </option>
              ))}
            </select>
          </div>

          {/* Ward Dropdown */}
          <div>
            <select
              value={selectedWard}
              onChange={(e) => {
                setSelectedWard(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-brand-dark focus:outline-none focus:border-brand-gold focus:bg-white transition-all"
            >
              <option value="">All Wards</option>
              {wardOptions.map((w) => (
                <option key={w} value={w}>
                  Ward {w}
                </option>
              ))}
            </select>
          </div>

          {/* Area Dropdown */}
          <div>
            <select
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-brand-dark focus:outline-none focus:border-brand-gold focus:bg-white transition-all"
            >
              <option value="">All Localities / Areas</option>
              {areaOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          {/* Winning Party Dropdown */}
          <div>
            <select
              value={selectedParty}
              onChange={(e) => {
                setSelectedParty(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-brand-dark focus:outline-none focus:border-brand-gold focus:bg-white transition-all"
            >
              <option value="">All Winning Parties</option>
              {partyOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Clear Filters Bar */}
        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-400 font-medium">Filtered results active</span>
            <button
              onClick={handleClearAllFilters}
              className="inline-flex items-center gap-1.5 text-rose-600 hover:text-rose-700 font-black uppercase text-[10px] tracking-wider transition-colors"
            >
              <RotateCcw size={12} /> Clear Filters
            </button>
          </div>
        )}
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-brand-dark text-white border-b border-white/10 select-none">
                <th className="p-5 font-black uppercase tracking-wider text-[11px] sticky left-0 z-20 bg-brand-dark">
                  <button onClick={() => handleSort('no')} className="inline-flex items-center gap-1.5 hover:text-brand-gold transition-colors">
                    Booth & Facility
                    {sortKey === 'no' ? (sortOrder === 'asc' ? <ArrowUp size={14} className="text-brand-gold" /> : <ArrowDown size={14} className="text-brand-gold" />) : <ArrowUpDown size={14} className="opacity-40" />}
                  </button>
                </th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px]">Location Demarcation</th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px] text-right">
                  <button onClick={() => handleSort('electors')} className="inline-flex items-center gap-1.5 hover:text-brand-gold transition-colors ml-auto">
                    Electors
                    {sortKey === 'electors' ? (sortOrder === 'asc' ? <ArrowUp size={14} className="text-brand-gold" /> : <ArrowDown size={14} className="text-brand-gold" />) : <ArrowUpDown size={14} className="opacity-40" />}
                  </button>
                </th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px] text-right">
                  <button onClick={() => handleSort('total')} className="inline-flex items-center gap-1.5 hover:text-brand-gold transition-colors ml-auto">
                    Votes Polled
                    {sortKey === 'total' ? (sortOrder === 'asc' ? <ArrowUp size={14} className="text-brand-gold" /> : <ArrowDown size={14} className="text-brand-gold" />) : <ArrowUpDown size={14} className="opacity-40" />}
                  </button>
                </th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px] text-right">
                  <button onClick={() => handleSort('turnout')} className="inline-flex items-center gap-1.5 hover:text-brand-gold transition-colors ml-auto">
                    Turnout %
                    {sortKey === 'turnout' ? (sortOrder === 'asc' ? <ArrowUp size={14} className="text-brand-gold" /> : <ArrowDown size={14} className="text-brand-gold" />) : <ArrowUpDown size={14} className="opacity-40" />}
                  </button>
                </th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px]">Leading Candidate & Party</th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px] text-right">Vote Share</th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px] text-right">
                  <button onClick={() => handleSort('margin')} className="inline-flex items-center gap-1.5 hover:text-brand-gold transition-colors ml-auto">
                    Margin
                    {sortKey === 'margin' ? (sortOrder === 'asc' ? <ArrowUp size={14} className="text-brand-gold" /> : <ArrowDown size={14} className="text-brand-gold" />) : <ArrowUpDown size={14} className="opacity-40" />}
                  </button>
                </th>
                <th className="p-5 font-black uppercase tracking-wider text-[11px] text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedStations.map((station, index) => {
                const bld = station.stationDetail?.building;
                const areas = station.stationDetail?.areas || [];
                const firstArea = areas[0];
                const winnerCand = station.candidateResults.find((c) => c.isWinner);
                const hasVotes = station.totalVotes > 0;
                const isExpanded = expandedRows.has(station.pollingStationNo);

                return (
                  <React.Fragment key={station.pollingStationNo}>
                    <tr
                      onClick={() => toggleRow(station.pollingStationNo)}
                      className={`cursor-pointer transition-colors ${
                        index % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
                      } hover:bg-brand-gold/5 ${isExpanded ? 'bg-brand-gold/10' : ''}`}
                    >
                      {/* Booth & Facility (Sticky left) */}
                      <td className="p-5 sticky left-0 z-10 bg-inherit shadow-sm min-w-[220px] max-w-[280px]">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-brand-dark text-sm">
                              Booth {station.pollingStationNo}
                            </span>
                            {station.boothType === 'STRONGHOLD' && (
                              <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-emerald-100 text-emerald-800">
                                Decisive
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-bold text-slate-600 line-clamp-1" title={bld?.name || station.pollingStationName}>
                            {bld?.name || station.pollingStationName || `Polling Station ${station.pollingStationNo}`}
                          </p>
                          {bld?.location && (
                            <span className="text-[10px] text-slate-400 font-medium flex items-center gap-1 line-clamp-1">
                              <MapPin size={10} className="text-brand-gold shrink-0" />
                              {bld.location}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Location Demarcation */}
                      <td className="p-5 min-w-[180px] max-w-[240px]">
                        <div className="space-y-0.5">
                          <p className="font-bold text-slate-700 text-xs">
                            {firstArea?.local_body_name || bld?.location || 'Tamil Nadu'}
                          </p>
                          <div className="text-[10px] text-slate-400 font-medium flex items-center gap-1.5 flex-wrap">
                            {firstArea?.ward_nos && firstArea.ward_nos.length > 0 && (
                              <span>Ward: {firstArea.ward_nos.join(', ')}</span>
                            )}
                            {bld?.pincode && <span>PIN: {bld.pincode}</span>}
                          </div>
                        </div>
                      </td>

                      {/* Electors */}
                      <td className="p-5 text-right font-black text-brand-dark whitespace-nowrap">
                        {station.electors ? station.electors.toLocaleString() : (
                          <span className="text-slate-300 font-normal">Pre-Election</span>
                        )}
                      </td>

                      {/* Votes Polled */}
                      <td className="p-5 text-right font-black text-brand-dark whitespace-nowrap">
                        {hasVotes ? station.totalVotes.toLocaleString() : (
                          <span className="text-slate-300 font-normal">Awaited</span>
                        )}
                      </td>

                      {/* Turnout % */}
                      <td className="p-5 text-right whitespace-nowrap">
                        {station.turnoutPercentage > 0 ? (
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-black text-brand-green text-sm">
                              {station.turnoutPercentage.toFixed(1)}%
                            </span>
                            <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-brand-green rounded-full"
                                style={{ width: `${Math.min(station.turnoutPercentage, 100)}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-300 font-normal">Awaited</span>
                        )}
                      </td>

                      {/* Leading Candidate & Party */}
                      <td className="p-5 min-w-[180px]">
                        {hasVotes && winnerCand ? (
                          <div className="flex items-center gap-2.5">
                            <PartyBadge
                              party={winnerCand.partyShort}
                              logoUrl={winnerCand.partyLogoUrl}
                              colorBg={winnerCand.partyColorBg}
                              colorText={winnerCand.partyColorText}
                              colorBorder={winnerCand.partyColorBorder}
                              showName={false}
                            />
                            <div className="space-y-0.5">
                              <p className="font-black text-brand-dark text-xs line-clamp-1">{winnerCand.name}</p>
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{winnerCand.party}</span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-300 font-normal">Form 20 Awaited</span>
                        )}
                      </td>

                      {/* Vote Share % */}
                      <td className="p-5 text-right font-black text-brand-dark whitespace-nowrap">
                        {hasVotes && winnerCand && winnerCand.voteShare > 0 ? (
                          `${winnerCand.voteShare.toFixed(1)}%`
                        ) : (
                          <span className="text-slate-300 font-normal">—</span>
                        )}
                      </td>

                      {/* Winning Margin */}
                      <td className="p-5 text-right whitespace-nowrap">
                        {hasVotes && station.marginVotes > 0 ? (
                          <span className="font-black text-brand-gold">
                            +{station.marginVotes.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">—</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="p-5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <Link
                            href={`${linkPrefix}/station-${station.pollingStationNo}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand-dark hover:bg-brand-gold text-white hover:text-brand-dark font-black rounded-lg text-[10px] uppercase tracking-wider transition-all"
                          >
                            <span>Details</span>
                            <ExternalLink size={10} />
                          </Link>
                          <button
                            type="button"
                            className={`p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-brand-dark transition-transform ${
                              isExpanded ? 'rotate-180 bg-slate-100 text-brand-dark' : ''
                            }`}
                          >
                            <ChevronDown size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Expandable Demarcation & Facility Drawer */}
                    {isExpanded && (
                      <tr className="bg-slate-50/80">
                        <td colSpan={9} className="p-6 md:p-8 space-y-6 border-b-2 border-brand-gold/30">
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
                            {/* Building Details */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                                <Building size={16} className="text-brand-gold" />
                                <h4 className="font-black text-brand-dark uppercase tracking-wider text-xs">
                                  ECI Polling Facility Details
                                </h4>
                              </div>
                              <p className="font-bold text-sm text-brand-dark">
                                {bld?.name || station.pollingStationName}
                              </p>
                              {bld?.wing_portion && (
                                <p className="text-slate-600 font-medium">Wing/Portion: {bld.wing_portion}</p>
                              )}
                              <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                                {bld?.facing && (
                                  <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                                    Facing: {bld.facing}
                                  </span>
                                )}
                                {bld?.category && (
                                  <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                                    Category: {bld.category}
                                  </span>
                                )}
                                {bld?.pincode && (
                                  <span className="px-2 py-0.5 bg-brand-gold/20 text-brand-dark rounded font-black">
                                    PIN: {bld.pincode}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Demarcated Areas Served */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                  <MapPin size={16} className="text-brand-green" />
                                  <h4 className="font-black text-brand-dark uppercase tracking-wider text-xs">
                                    Demarcated Areas Served ({areas.length})
                                  </h4>
                                </div>
                              </div>
                              <div className="max-h-48 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                                {areas.length > 0 ? (
                                  areas.map((area, aIdx) => (
                                    <div key={aIdx} className="p-2.5 bg-slate-50 rounded-xl text-xs space-y-0.5">
                                      <div className="font-bold text-brand-dark flex items-center justify-between">
                                        <span>{area.locality || area.local_body_name || `Area ${area.area_no}`}</span>
                                        {area.is_revenue_village && (
                                          <span className="text-[8px] bg-slate-200 text-slate-700 px-1 py-0.2 rounded font-black uppercase">
                                            RV
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-slate-500 font-medium">
                                        {area.raw_text || `${area.local_body_name || ''} ${area.locality || ''}`}
                                      </p>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-slate-400 italic">Official demarcations listed in the ECI handbook.</p>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Candidate Breakdown & Link Footer */}
                          <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-2">
                            <div className="flex items-center gap-4 flex-wrap text-xs font-bold text-slate-600">
                              <span>Valid Votes: <strong className="text-brand-dark">{hasVotes ? station.validVotes.toLocaleString() : '—'}</strong></span>
                              <span>NOTA: <strong className="text-rose-600">{hasVotes ? station.notaVotes.toLocaleString() : '—'}</strong></span>
                              <span>Total Electors: <strong className="text-brand-dark">{station.electors ? station.electors.toLocaleString() : 'Pre-Election'}</strong></span>
                            </div>
                            <Link
                              href={`${linkPrefix}/station-${station.pollingStationNo}`}
                              className="inline-flex items-center gap-2 px-6 py-2.5 bg-brand-dark hover:bg-brand-gold text-white hover:text-brand-dark font-black rounded-xl text-xs uppercase tracking-wider transition-all shadow-md"
                            >
                              <span>View Complete Station Intelligence Profile</span>
                              <ExternalLink size={14} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              {paginatedStations.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-16 text-center text-slate-400 font-bold">
                    No polling stations match your search and filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="p-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-bold text-slate-500 bg-slate-50/50">
            <div>
              Showing Page <span className="font-black text-brand-dark">{currentPage}</span> of{' '}
              <span className="font-black text-brand-dark">{totalPages}</span> ({filteredAndSortedStations.length} total stations)
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="First Page"
              >
                <ChevronsLeft size={16} />
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Previous Page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-4 py-1.5 rounded-lg bg-brand-dark text-white font-black text-xs">
                {currentPage}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Next Page"
              >
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Last Page"
              >
                <ChevronsRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
