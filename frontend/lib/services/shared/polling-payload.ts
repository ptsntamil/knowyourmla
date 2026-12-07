import type {
  ConstituencyPollingData,
  PollingStationAnalysis,
  PollingStationCandidateResult,
} from "../election-analytics.service";
import type {
  PollingAreaDetail,
  PollingStationBuilding,
  PollingStationFilters,
  PollingStationMaster,
} from "../../repositories/polling-station.repository";

/**
 * Deduplicated candidate metadata stored once per constituency/year.
 */
export interface CompactCandidateMeta {
  candidateId: string;
  name: string;
  party: string;
  partyShort: string;
  partyColorBg?: string;
  partyColorText?: string;
  partyColorBorder?: string;
  partyLogoUrl?: string;
  profilePic?: string | null;
}

/**
 * Compact per-station candidate vote tuple:
 * [candidateIndex, votes, voteShare, contributionPercent, isWinner (0|1)]
 */
export type CompactCandidateVoteTuple = [number, number, number, number, 0 | 1];

/**
 * Minimal area tuple required by PollingStationTable filtering and expanded view:
 * [locality, local_body_name, is_revenue_village (0|1), ward_nos, local_body_id, locality_id]
 */
export type CompactPollingAreaTuple = [
  string,
  string,
  0 | 1,
  string[],
  string,
  string,
];

/**
 * Minimal station detail fields required by PollingStationTable and detail views.
 */
export interface CompactStationDetail {
  ps_no: number;
  polling_station_no: string;
  station_type?: string;
  has_overseas_electors?: boolean;
  search_text?: string;
  building?: PollingStationBuilding;
  areas?: CompactPollingAreaTuple[];
  filters?: Pick<
    PollingStationFilters,
    "rv_ids" | "local_body_ids" | "ward_nos" | "ward_keys" | "locality_ids" | "pincodes"
  >;
}

/**
 * Slimmed polling station record without repeated candidate/party metadata.
 */
export interface CompactPollingStation {
  pollingStationNo: string;
  winnerCandidateId: string;
  winnerName: string;
  winnerVotes: number;
  winnerVoteShare: number;
  marginVotes: number;
  marginPercentage: number;
  boothType: PollingStationAnalysis["boothType"];
  turnoutPercentage: number;
  totalVotes: number;
  validVotes: number;
  notaVotes: number;
  notaPercentage: number;
  cr: CompactCandidateVoteTuple[];
  strongholdTag?: string;
  insights: string[];
  pollingStationName?: string;
  electors?: number;
  sd?: CompactStationDetail;
}

/**
 * Cache-safe, RSC-friendly representation of ConstituencyPollingData.
 * Keeps every constituency/year entry well under Next.js's 2 MB unstable_cache limit.
 */
export interface CompactConstituencyPollingData {
  constituencyId: string;
  constituencyName: string;
  districtName: string;
  year: number;
  totalPollingStations: number;
  avgTurnout: number;
  summary: ConstituencyPollingData["summary"];
  candidates: CompactCandidateMeta[];
  pollingStations: CompactPollingStation[];
  acSummary?: ConstituencyPollingData["acSummary"];
  lookups?: ConstituencyPollingData["lookups"];
  meta?: ConstituencyPollingData["meta"];
}

function slimArea(area: PollingAreaDetail): CompactPollingAreaTuple {
  return [
    area.locality || "",
    area.local_body_name || "",
    area.is_revenue_village ? 1 : 0,
    area.ward_nos || [],
    area.local_body_id || "",
    area.locality_id || "",
  ];
}

function slimBuilding(building: PollingStationBuilding | undefined): PollingStationBuilding | undefined {
  if (!building) return undefined;
  const out: PollingStationBuilding = {
    name: building.name,
    category: building.category,
  };
  if (building.wing_portion) out.wing_portion = building.wing_portion;
  if (building.facing) out.facing = building.facing;
  if (building.location) out.location = building.location;
  if (building.pincode) out.pincode = building.pincode;
  if (building.raw_text) out.raw_text = building.raw_text;
  return out;
}

export function slimStationDetail(detail?: PollingStationMaster): CompactStationDetail | undefined {
  if (!detail) return undefined;
  const out: CompactStationDetail = {
    ps_no: detail.ps_no,
    polling_station_no: detail.polling_station_no,
  };
  if (detail.station_type) out.station_type = detail.station_type;
  if (detail.has_overseas_electors) out.has_overseas_electors = true;
  if (detail.search_text) out.search_text = detail.search_text;

  const building = slimBuilding(detail.building);
  if (building) out.building = building;

  if (detail.areas && detail.areas.length > 0) {
    out.areas = detail.areas.map(slimArea);
  }

  if (detail.filters) {
    const f: CompactStationDetail["filters"] = {};
    if (detail.filters.rv_ids?.length) f.rv_ids = detail.filters.rv_ids;
    if (detail.filters.local_body_ids?.length) f.local_body_ids = detail.filters.local_body_ids;
    if (detail.filters.ward_nos?.length) f.ward_nos = detail.filters.ward_nos;
    if (detail.filters.ward_keys?.length) f.ward_keys = detail.filters.ward_keys;
    if (detail.filters.locality_ids?.length) f.locality_ids = detail.filters.locality_ids;
    if (detail.filters.pincodes?.length) f.pincodes = detail.filters.pincodes;
    if (Object.keys(f).length > 0) out.filters = f;
  }

  return out;
}

/**
 * Compresses full ConstituencyPollingData into CompactConstituencyPollingData.
 */
export function compactPollingData(data: ConstituencyPollingData): CompactConstituencyPollingData {
  const candidateIndexMap = new Map<string, number>();
  const candidates: CompactCandidateMeta[] = [];

  const getCandidateIdx = (r: PollingStationCandidateResult): number => {
    const existing = candidateIndexMap.get(r.candidateId);
    if (existing !== undefined) return existing;
    const idx = candidates.length;
    candidateIndexMap.set(r.candidateId, idx);
    const meta: CompactCandidateMeta = {
      candidateId: r.candidateId,
      name: r.name,
      party: r.party,
      partyShort: r.partyShort,
    };
    if (r.partyColorBg) meta.partyColorBg = r.partyColorBg;
    if (r.partyColorText) meta.partyColorText = r.partyColorText;
    if (r.partyColorBorder) meta.partyColorBorder = r.partyColorBorder;
    if (r.partyLogoUrl) meta.partyLogoUrl = r.partyLogoUrl;
    if (r.profilePic) meta.profilePic = r.profilePic;
    candidates.push(meta);
    return idx;
  };

  const pollingStations: CompactPollingStation[] = data.pollingStations.map((st) => {
    const compact: CompactPollingStation = {
      pollingStationNo: st.pollingStationNo,
      winnerCandidateId: st.winnerCandidateId,
      winnerName: st.winnerName,
      winnerVotes: st.winnerVotes,
      winnerVoteShare: st.winnerVoteShare,
      marginVotes: st.marginVotes,
      marginPercentage: st.marginPercentage,
      boothType: st.boothType,
      turnoutPercentage: st.turnoutPercentage,
      totalVotes: st.totalVotes,
      validVotes: st.validVotes,
      notaVotes: st.notaVotes,
      notaPercentage: st.notaPercentage,
      cr: st.candidateResults.map((r) => [
        getCandidateIdx(r),
        r.votes,
        r.voteShare,
        r.contributionPercent,
        r.isWinner ? 1 : 0,
      ]),
      insights: st.insights,
    };
    if (st.strongholdTag) compact.strongholdTag = st.strongholdTag;
    if (st.pollingStationName) compact.pollingStationName = st.pollingStationName;
    if (st.electors !== undefined) compact.electors = st.electors;
    const sd = slimStationDetail(st.stationDetail);
    if (sd) compact.sd = sd;
    return compact;
  });

  return {
    constituencyId: data.constituencyId,
    constituencyName: data.constituencyName,
    districtName: data.districtName,
    year: data.year,
    totalPollingStations: data.totalPollingStations,
    avgTurnout: data.avgTurnout,
    summary: data.summary,
    candidates,
    pollingStations,
    ...(data.acSummary ? { acSummary: data.acSummary } : {}),
    ...(data.lookups ? { lookups: data.lookups } : {}),
    ...(data.meta ? { meta: data.meta } : {}),
  };
}

/**
 * Expands CompactConstituencyPollingData back into ConstituencyPollingData
 * for components and APIs expecting the full shape.
 */
export function expandPollingData(compact: CompactConstituencyPollingData): ConstituencyPollingData {
  const pollingStations: PollingStationAnalysis[] = compact.pollingStations.map((st) => ({
    pollingStationNo: st.pollingStationNo,
    winnerCandidateId: st.winnerCandidateId,
    winnerName: st.winnerName,
    winnerVotes: st.winnerVotes,
    winnerVoteShare: st.winnerVoteShare,
    marginVotes: st.marginVotes,
    marginPercentage: st.marginPercentage,
    boothType: st.boothType,
    turnoutPercentage: st.turnoutPercentage,
    totalVotes: st.totalVotes,
    validVotes: st.validVotes,
    notaVotes: st.notaVotes,
    notaPercentage: st.notaPercentage,
    candidateResults: st.cr.map(([idx, votes, voteShare, contributionPercent, isWinner]) => {
      const c = compact.candidates[idx];
      return {
        candidateId: c?.candidateId || "N/A",
        name: c?.name || "Unknown",
        party: c?.party || "Independent",
        partyShort: c?.partyShort || "IND",
        votes,
        voteShare,
        contributionPercent,
        isWinner: isWinner === 1,
        partyColorBg: c?.partyColorBg,
        partyColorText: c?.partyColorText,
        partyColorBorder: c?.partyColorBorder,
        partyLogoUrl: c?.partyLogoUrl,
        profilePic: c?.profilePic,
      };
    }),
    strongholdTag: st.strongholdTag,
    insights: st.insights,
    pollingStationName: st.pollingStationName,
    electors: st.electors,
    stationDetail: st.sd
      ? ({
          ...st.sd,
          areas: st.sd.areas?.map(
            ([locality, local_body_name, isRv, ward_nos, local_body_id, locality_id]) => ({
              ...(locality ? { locality } : {}),
              ...(local_body_name ? { local_body_name } : {}),
              is_revenue_village: isRv === 1,
              ...(ward_nos.length > 0 ? { ward_nos } : {}),
              ...(local_body_id ? { local_body_id } : {}),
              ...(locality_id ? { locality_id } : {}),
            })
          ),
        } as unknown as PollingStationMaster)
      : undefined,
  }));

  return {
    constituencyId: compact.constituencyId,
    constituencyName: compact.constituencyName,
    districtName: compact.districtName,
    year: compact.year,
    totalPollingStations: compact.totalPollingStations,
    avgTurnout: compact.avgTurnout,
    summary: compact.summary,
    pollingStations,
    acSummary: compact.acSummary,
    lookups: compact.lookups,
    meta: compact.meta,
  };
}
