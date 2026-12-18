"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { 
  Search, 
  Filter, 
  X, 
  ChevronRight, 
  ChevronLeft,
  ArrowUpDown, 
  Building2, 
  CheckCircle2, 
  Clock,
  RotateCcw
} from "lucide-react";
import { 
  ConstituencyPollingDirectoryItem, 
  DistrictPollingSummary 
} from "@/lib/services/polling-station.service";
import { formatIndianNumberCompact } from "@/lib/utils/formatIndianNumberCompact";

interface ConstituencyDirectoryTableProps {
  constituencies: ConstituencyPollingDirectoryItem[];
  districts: DistrictPollingSummary[];
}

type SortField = "ac_no" | "name" | "stations" | "electors" | "turnout";
type SortOrder = "asc" | "desc";

export default function ConstituencyDirectoryTable({
  constituencies,
  districts,
}: ConstituencyDirectoryTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortField, setSortField] = useState<SortField>("ac_no");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder(field === "ac_no" || field === "name" ? "asc" : "desc");
    }
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedDistrict("all");
    setSelectedCategory("all");
    setSortField("ac_no");
    setSortOrder("asc");
    setCurrentPage(1);
  };

  const isFiltered = searchQuery !== "" || selectedDistrict !== "all" || selectedCategory !== "all";

  // Filtered and sorted constituencies
  const filteredConstituencies = useMemo(() => {
    return constituencies.filter((item) => {
      // Search filter: query matches name, AC number, or district
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesAc = item.ac_no.toString() === q || `ac ${item.ac_no}`.includes(q);
        const matchesDistrict = item.district_name.toLowerCase().includes(q);
        if (!matchesName && !matchesAc && !matchesDistrict) {
          return false;
        }
      }

      // District filter
      if (selectedDistrict !== "all") {
        if (item.district_slug !== selectedDistrict) {
          return false;
        }
      }

      // Category filter
      if (selectedCategory !== "all") {
        if (item.category !== selectedCategory) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case "ac_no":
          comparison = a.ac_no - b.ac_no;
          break;
        case "name":
          comparison = a.name.localeCompare(b.name);
          break;
        case "stations":
          comparison = a.total_stations - b.total_stations;
          break;
        case "electors":
          comparison = (a.electors || 0) - (b.electors || 0);
          break;
        case "turnout":
          comparison = (a.turnout_percentage || 0) - (b.turnout_percentage || 0);
          break;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });
  }, [constituencies, searchQuery, selectedDistrict, selectedCategory, sortField, sortOrder]);

  // Pagination calculation
  const totalItems = filteredConstituencies.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedItems = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredConstituencies.slice(startIndex, startIndex + pageSize);
  }, [filteredConstituencies, currentPage, pageSize]);

  return (
    <div className="space-y-6">
      {/* Search and Filters Bar */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* Search Input */}
          <div className="md:col-span-5 relative group">
            <Search 
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-gold transition-colors" 
              size={18} 
            />
            <input
              type="text"
              placeholder="Search by constituency name or AC number (e.g. Oddanchatram, 128)..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-12 pr-10 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:ring-4 focus:ring-brand-gold/10 focus:border-brand-gold outline-none transition-all text-sm font-medium text-brand-dark placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200/60 rounded-full transition-colors"
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* District Dropdown */}
          <div className="md:col-span-4 relative group">
            <Filter 
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-gold transition-colors" 
              size={18} 
            />
            <select
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-12 pr-10 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:ring-4 focus:ring-brand-gold/10 focus:border-brand-gold outline-none transition-all appearance-none cursor-pointer text-xs font-bold text-brand-dark uppercase tracking-wider"
            >
              <option value="all">All Districts (38 Districts)</option>
              {districts.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name} ({d.total_constituencies} ACs)
                </option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <ChevronRight size={14} className="rotate-90" />
            </div>
          </div>

          {/* Category Filter */}
          <div className="md:col-span-3 flex items-center gap-2">
            <div className="grid grid-cols-4 bg-slate-100 p-1 rounded-2xl w-full border border-slate-200">
              {(["all", "GEN", "SC", "ST"] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setCurrentPage(1);
                  }}
                  className={`py-2 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all ${
                    selectedCategory === cat
                      ? "bg-white text-brand-dark shadow-sm"
                      : "text-slate-500 hover:text-brand-dark"
                  }`}
                >
                  {cat === "all" ? "All" : cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Status & Active Filter Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-bold text-slate-500 uppercase tracking-widest text-[10px]">
              Showing <span className="text-brand-dark font-black">{totalItems}</span> of {constituencies.length} Constituencies
            </span>
            {isFiltered && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand-gold/10 text-brand-dark hover:bg-brand-gold/20 font-black rounded-lg text-[10px] uppercase tracking-wider transition-colors"
              >
                <RotateCcw size={12} />
                Reset Filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-4">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Rows per page:
            </label>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-brand-dark outline-none focus:border-brand-gold"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={234}>All (234)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-black uppercase tracking-[0.15em] text-slate-500 select-none">
                <th 
                  onClick={() => handleSort("ac_no")}
                  className="py-4 px-6 cursor-pointer hover:text-brand-dark transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>AC No.</span>
                    <ArrowUpDown size={12} className={sortField === "ac_no" ? "text-brand-gold" : "text-slate-300"} />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort("name")}
                  className="py-4 px-6 cursor-pointer hover:text-brand-dark transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Assembly Constituency</span>
                    <ArrowUpDown size={12} className={sortField === "name" ? "text-brand-gold" : "text-slate-300"} />
                  </div>
                </th>
                <th className="py-4 px-6">
                  District
                </th>
                <th 
                  onClick={() => handleSort("stations")}
                  className="py-4 px-6 text-right cursor-pointer hover:text-brand-dark transition-colors"
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Polling Stations</span>
                    <ArrowUpDown size={12} className={sortField === "stations" ? "text-brand-gold" : "text-slate-300"} />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort("electors")}
                  className="py-4 px-6 text-right cursor-pointer hover:text-brand-dark transition-colors"
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Electors</span>
                    <ArrowUpDown size={12} className={sortField === "electors" ? "text-brand-gold" : "text-slate-300"} />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort("turnout")}
                  className="py-4 px-6 text-right cursor-pointer hover:text-brand-dark transition-colors"
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Turnout %</span>
                    <ArrowUpDown size={12} className={sortField === "turnout" ? "text-brand-gold" : "text-slate-300"} />
                  </div>
                </th>
                <th className="py-4 px-6 text-center">
                  Form 20 Status
                </th>
                <th className="py-4 px-6 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedItems.length > 0 ? (
                paginatedItems.map((c) => (
                  <tr 
                    key={c.ac_no}
                    className="hover:bg-slate-50/80 transition-colors group"
                  >
                    {/* AC Number & Category */}
                    <td className="py-4 px-6 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-xs text-brand-dark bg-slate-100 px-2.5 py-1 rounded-lg">
                          #{c.ac_no}
                        </span>
                        <span className={`px-2 py-0.5 text-[9px] font-black rounded-md uppercase tracking-wider ${
                          c.category === "SC" ? "bg-amber-100 text-amber-800" :
                          c.category === "ST" ? "bg-emerald-100 text-emerald-800" :
                          "bg-slate-100 text-slate-600"
                        }`}>
                          {c.category}
                        </span>
                      </div>
                    </td>

                    {/* Constituency Name */}
                    <td className="py-4 px-6 whitespace-nowrap">
                      <div className="flex flex-col">
                        <Link 
                          href={`/tn/booths/${c.slug}`}
                          className="font-black text-sm text-brand-dark group-hover:text-brand-gold transition-colors uppercase tracking-tight"
                        >
                          {c.name}
                        </Link>
                        <Link 
                          href={`/tn/constituency/${c.slug}`}
                          className="text-[10px] font-bold text-slate-400 hover:text-slate-600 transition-colors tracking-wider uppercase inline-flex items-center gap-1 mt-0.5"
                        >
                          View Constituency Profile →
                        </Link>
                      </div>
                    </td>

                    {/* District */}
                    <td className="py-4 px-6 whitespace-nowrap">
                      <Link 
                        href={`/tn/districts/${c.district_slug}`}
                        className="text-xs font-bold text-slate-600 hover:text-brand-dark transition-colors inline-flex items-center gap-1.5"
                      >
                        <Building2 size={13} className="text-slate-400" />
                        {c.district_name}
                      </Link>
                    </td>

                    {/* Total Polling Stations */}
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-black text-xs text-brand-dark bg-slate-50 px-3 py-1 rounded-xl border border-slate-200">
                        {c.total_stations} <span className="text-[10px] text-slate-400 font-bold uppercase">booths</span>
                      </span>
                    </td>

                    {/* Electors */}
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <div className="flex flex-col items-end">
                        <span className="font-black text-xs text-brand-dark">
                          {c.electors ? c.electors.toLocaleString("en-IN") : "—"}
                        </span>
                        {c.electors && (
                          <span className="text-[10px] text-slate-400 font-medium">
                            {formatIndianNumberCompact(c.electors)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Turnout % */}
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      {c.turnout_percentage ? (
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-black text-xs text-brand-dark">
                            {c.turnout_percentage.toFixed(2)}%
                          </span>
                          <div className="w-20 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${
                                c.turnout_percentage >= 85 ? "bg-emerald-500" :
                                c.turnout_percentage >= 75 ? "bg-brand-gold" : "bg-amber-500"
                              }`}
                              style={{ width: `${Math.min(100, c.turnout_percentage)}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 font-bold">—</span>
                      )}
                    </td>

                    {/* Form 20 Status */}
                    <td className="py-4 px-6 text-center whitespace-nowrap">
                      {c.has_results ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                          <CheckCircle2 size={11} />
                          Form 20 Available
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200/80">
                          <Clock size={11} />
                          Master Demarcation
                        </span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <Link
                        href={`/tn/booths/${c.slug}`}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-brand-dark text-white rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-brand-gold hover:text-brand-dark transition-all shadow-sm"
                      >
                        <span>View Booths</span>
                        <ChevronRight size={12} />
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-16 text-center">
                    <div className="max-w-md mx-auto space-y-4">
                      <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
                        <Search size={24} />
                      </div>
                      <h4 className="text-base font-black text-brand-dark uppercase tracking-tight">
                        No Constituencies Found
                      </h4>
                      <p className="text-xs text-slate-500">
                        No assembly constituencies match your current search query &quot;{searchQuery}&quot; and selected filters.
                      </p>
                      <button
                        onClick={resetFilters}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-brand-dark text-white rounded-xl text-xs font-black uppercase tracking-wider hover:bg-brand-gold hover:text-brand-dark transition-all"
                      >
                        <RotateCcw size={14} />
                        Clear All Filters
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-200/80 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
              Page {currentPage} of {totalPages} ({totalItems} total records)
            </span>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors flex items-center gap-1"
                aria-label="Previous page"
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>

              {/* Show compact page pills */}
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNumber = currentPage;
                if (totalPages <= 5) {
                  pageNumber = i + 1;
                } else if (currentPage <= 3) {
                  pageNumber = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNumber = totalPages - 4 + i;
                } else {
                  pageNumber = currentPage - 2 + i;
                }

                return (
                  <button
                    key={pageNumber}
                    onClick={() => setCurrentPage(pageNumber)}
                    className={`w-8 h-8 rounded-xl text-xs font-black transition-all ${
                      currentPage === pageNumber
                        ? "bg-brand-dark text-white shadow-sm"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {pageNumber}
                  </button>
                );
              })}

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors flex items-center gap-1"
                aria-label="Next page"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
