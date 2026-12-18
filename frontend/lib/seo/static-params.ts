import { AVAILABLE_ELECTION_YEARS, LATEST_ELECTION_YEAR } from "@/lib/constants/elections";
import { TN_SLUG_TO_AC_NO } from "@/lib/utils/constituency-ac-map";

/**
 * 7-day ISR safety-net revalidation window for rarely changing election data.
 */
export const ISR_REVALIDATE_SECONDS = 604800;

/**
 * Canonical cache tags used across services and the /api/revalidate endpoint.
 */
export const CACHE_TAGS = {
  allMla: "all-mla",
  allConstituencies: "all-constituencies",
  elections: "elections",
  parties: "parties",
  districts: "districts",
  pollingResults: "polling-results",
  sitemaps: "sitemaps",
  preElectionDashboard: "pre-election-dashboard",
  mla: (slug: string) => `mla:${slug.toLowerCase()}`,
  constituency: (slug: string) => `constituency:${slug.toLowerCase()}`,
  election: (year: string | number) => `election:${year}`,
  party: (slug: string) => `party:${slug.toLowerCase()}`,
} as const;

/**
 * Returns all 234 Tamil Nadu assembly constituency slugs from the static AC map.
 */
export function getConstituencyStaticParams(): Array<{ slug: string }> {
  return Object.keys(TN_SLUG_TO_AC_NO).map((slug) => ({ slug }));
}

/**
 * Returns all supported election year params.
 */
export function getElectionYearStaticParams(): Array<{ year: string }> {
  return AVAILABLE_ELECTION_YEARS.map((year) => ({ year }));
}

/**
 * Pre-builds the current election year across all 234 constituencies;
 * historical years (2011, 2016, 2021, 202610) are rendered on first visit via ISR.
 */
export function getConstituencyCurrentYearStaticParams(): Array<{ slug: string; year: string }> {
  const year = LATEST_ELECTION_YEAR;
  return Object.keys(TN_SLUG_TO_AC_NO).map((slug) => ({ slug, year }));
}

/**
 * Pre-builds current-term MLA profile pages; historical/other candidate slugs
 * are rendered on first visit and cached via ISR (dynamicParams = true).
 * Falls back to [] if DynamoDB is unreachable during offline builds.
 */
export async function getCurrentMLAStaticParams(): Promise<Array<{ slug: string }>> {
  try {
    const { MLAService } = await import("@/lib/services/mla.service");
    const service = new MLAService();
    const res = await service.getCurrentMLAs(parseInt(LATEST_ELECTION_YEAR, 10));
    const slugs = new Set<string>();
    for (const mla of res.mlas || []) {
      if (mla.slug) slugs.add(mla.slug);
    }
    return Array.from(slugs).map((slug) => ({ slug }));
  } catch (error) {
    console.warn("[static-params] Skipping MLA static params (DB unavailable):", error);
    return [];
  }
}

/**
 * Pre-builds party detail pages; falls back to [] if DynamoDB is unreachable.
 */
export async function getPartyStaticParams(): Promise<Array<{ slug: string }>> {
  try {
    const { PartyService } = await import("@/lib/services/party.service");
    const service = new PartyService();
    const parties = await service.getAllParties();
    return (parties || [])
      .map((p: { slug?: string; PK?: string }) => p.slug || p.PK?.replace("PARTY#", "").toLowerCase())
      .filter((slug: string | undefined): slug is string => Boolean(slug))
      .map((slug: string) => ({ slug }));
  } catch (error) {
    console.warn("[static-params] Skipping party static params (DB unavailable):", error);
    return [];
  }
}

/**
 * Pre-builds district detail pages; falls back to [] if DynamoDB is unreachable.
 */
export async function getDistrictStaticParams(): Promise<Array<{ slug: string }>> {
  try {
    const { DistrictService } = await import("@/lib/services/district.service");
    const service = new DistrictService();
    const districts = await service.getAllDistricts();
    return (districts || [])
      .map((d) => d.slug || d.name?.toLowerCase().replace(/\s+/g, "-"))
      .filter((slug): slug is string => Boolean(slug))
      .map((slug) => ({ slug }));
  } catch (error) {
    console.warn("[static-params] Skipping district static params (DB unavailable):", error);
    return [];
  }
}
