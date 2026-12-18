import { DistrictRepository } from "../repositories/district.repository";
import { ConstituencyRepository } from "../repositories/constituency.repository";
import { PersonRepository } from "../repositories/person.repository";
import { MLARepository } from "../repositories/mla.repository";
import { PartyRepository } from "../repositories/party.repository";
import { DistrictMLA, DistrictInsights } from "@/types/models";
import { formatAssets, buildInsights, calculateAge, getDistributionData } from "../utils/insights";
import { normalizeEducation, normalizeTotalAssets } from "../utils/profile-normalizers";
import { normalizeCandidateProfilePic } from "../utils/profile-pic.utils";
import { unstable_cache } from "next/cache";
import { getCachedPartyInfoMap } from "./shared/party-cache";

export interface StateOverviewResponse {
  totalConstituencies: number;
  totalMLAs: number;
  totalDistricts: number;
  partySpread: number;
  insights: DistrictInsights;
  mlas: DistrictMLA[];
  districts: any[];
  districtCountMap: Record<string, number>;
  distributions: {
    party: { label: string; value: number }[];
    education: { label: string; value: number }[];
    gender: { label: string; value: number }[];
    age: { label: string; value: number }[];
  };
}


export class StateService {
  private districtRepo: DistrictRepository;
  private constituencyRepo: ConstituencyRepository;
  private personRepo: PersonRepository;
  private mlaRepo: MLARepository;
  private partyRepo: PartyRepository;

  constructor(
    districtRepo?: DistrictRepository,
    constituencyRepo?: ConstituencyRepository,
    personRepo?: PersonRepository,
    mlaRepo?: MLARepository,
    partyRepo?: PartyRepository
  ) {
    this.districtRepo = districtRepo || new DistrictRepository();
    this.constituencyRepo = constituencyRepo || new ConstituencyRepository();
    this.personRepo = personRepo || new PersonRepository();
    this.mlaRepo = mlaRepo || new MLARepository();
    this.partyRepo = partyRepo || new PartyRepository();
  }


  async getStateOverview(): Promise<StateOverviewResponse> {
    return unstable_cache(
      async (): Promise<StateOverviewResponse> => {
        const [districts, constituencies, winners] = await Promise.all([
          this.districtRepo.getAllDistricts(),
          this.constituencyRepo.getAllConstituencies(),
          this.mlaRepo.getWinnersByYearRange(2021, 202699) // 2021 fallback + 2026 general + 2026 bye-elections (year codes like 202610)
        ]);

        const { LATEST_ELECTION_YEAR, PREVIOUS_ELECTION_YEAR } = await import("../constants/elections");
        
        // Filter latest winners including bye-elections (e.g. 202610 overrides 2026 per constituency).
        // Fallback to previous election year if latest (2026) hasn't happened or has no data yet.
        // A term covers its general election year (e.g. 2026) and its bye-election codes (2026xx, e.g. 202610).
        const inTerm = (y: number, base: number) => y === base || (y >= base * 100 && y <= base * 100 + 99);
        const latestYearNum = parseInt(LATEST_ELECTION_YEAR);
        let termWinners = winners.filter((w: any) => inTerm(parseInt(w.year), latestYearNum));
        if (!termWinners || termWinners.length === 0) {
          const prevYearNum = parseInt(PREVIOUS_ELECTION_YEAR);
          termWinners = winners.filter((w: any) => inTerm(parseInt(w.year), prevYearNum));
        }

        // Sort ascending so later bye-elections overwrite general elections for the same constituency
        termWinners.sort((a: any, b: any) => parseInt(a.year || "0") - parseInt(b.year || "0"));
        const latestByConstituency = Object.values(
          termWinners.reduce((acc: Record<string, any>, w: any) => {
            if (w.constituency_id) acc[w.constituency_id] = w;
            return acc;
          }, {})
        );

        // Exclude resigned or deceased MLAs from the current active roster
        const currentWinners = latestByConstituency.filter((w: any) => w.is_resigned !== true && w.is_deceased !== true);


        // Fetch person details
        const personIds = Array.from(new Set(currentWinners.map((w: any) => w.person_id).filter(Boolean)));
        const persons = await this.personRepo.getPersonsByIds(personIds as string[]);
        const personMap = persons.reduce((acc: any, p: any) => {
          acc[p.PK] = p;
          return acc;
        }, {});

        const partyCache = await getCachedPartyInfoMap();

        const mlaList: DistrictMLA[] = currentWinners.map((w: any) => {
          const person = personMap[w.person_id] || {};
          const constituency = constituencies.find((c: any) => c.PK === w.constituency_id);

          const birthYear = person.birth_year || person.birthyear;
          const age = calculateAge(birthYear) || (person.age ? parseInt(person.age) : null);
          const gender = (person.sex || person.gender || "").toLowerCase();
          const assets = normalizeTotalAssets(w.total_assets);
          const margin = normalizeTotalAssets(w.winning_margin || w.margin);
          const votes = normalizeTotalAssets(w.total_votes);

          const pId = w.party_id?.toUpperCase();
          const partyInfo = (pId && partyCache[pId]) || { logo: null, short_name: null, color_bg: null, color_text: null, color_border: null };
          const partyShort = partyInfo.short_name || w.party_id?.replace("PARTY#", "") || "IND";

          return {
            name: person.name || w.candidate_name || "Unknown",
            age,
            slug: w.person_id
              ? String(w.person_id).replace(/^PERSON#/, "")
              : (person.name || w.candidate_name || "Unknown").toLowerCase().replace(/[^a-z0-9]/g, "-"),
            constituency: constituency?.name || w.constituency_id?.replace("CONSTITUENCY#", ""),
            constituencyId: w.constituency_id,
            party: partyShort,
            partyShort: partyShort,
            partyColor: partyInfo.color_bg,
            partyColorText: partyInfo.color_text,
            partyColorBorder: partyInfo.color_border,
            partyLogoUrl: partyInfo.logo,
            assets,
            formattedAssets: formatAssets(assets),
            margin,
            votes,
            image_url: normalizeCandidateProfilePic(person.image_url || w.profile_pic) || undefined,
            isFresher: (w.total_wins !== undefined && w.total_wins !== null) ? Number(w.total_wins) === 1 : undefined,
            gender: gender || "unknown",
            education: normalizeEducation(person.education || w.education)
          };

        });

        const insights = buildInsights(mlaList as any);
        const partySpread = new Set(mlaList.map(m => m.party)).size;

        // Calculate constituency count map
        const districtCountMap: Record<string, number> = {};
        constituencies.forEach((c: any) => {
          if (c.district_id) {
            districtCountMap[c.district_id] = (districtCountMap[c.district_id] || 0) + 1;
          }
        });

        return {
          totalConstituencies: constituencies.length,
          totalMLAs: mlaList.length,
          totalDistricts: districts.length,
          partySpread,
          insights,
          mlas: mlaList,
          districts: districts.map((d: any) => ({
            id: d.PK,
            name: d.name,
            slug: d.PK.replace("DISTRICT#", "").toLowerCase(),
            total_constituencies: districtCountMap[d.PK] || d.total_constituencies || 0,
            image_url: d.image_url
          })),
          districtCountMap,
          distributions: {
            party: getDistributionData(mlaList, 'party'),
            education: getDistributionData(mlaList, 'education'),
            gender: getDistributionData(mlaList, 'gender'),
            age: getDistributionData(mlaList, 'age')
          }
        };
      },
      ["state-overview"],
      { revalidate: 86400, tags: ["state-summary"] }
    )();
  }
}
