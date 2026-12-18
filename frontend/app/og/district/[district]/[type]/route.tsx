import { ImageResponse } from 'next/og';
import { fetchDistrictInsights } from '@/services/api';
import { 
  generateDistrictDominantPartyCard,
  generateDistrictRichestMLACard,
  generateDistrictYoungestMLACard,
  generateDistrictWomenStatsCard,
  generateDistrictProfileCard,
  OG_SIZE
} from '@/lib/seo/election-og-templates';

// export const runtime = 'edge';

export const revalidate = 86400;

const OG_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ district: string; type: string }> }
) {
  try {
    const { district, type } = await params;
    const districtId = `DISTRICT#${district.toLowerCase()}`;
    const districtName = district.charAt(0).toUpperCase() + district.slice(1).toLowerCase();

    const data = await fetchDistrictInsights(districtId);
    if (!data || !data.insights) {
      return new Response('District not found', {
        status: 404,
        headers: { 'Cache-Control': 'public, max-age=3600' },
      });
    }

    const { insights, mlas } = data;

    switch (type) {
      case 'dominant-party':
        if (insights.dominantParty && insights.dominantParty.party) {
          return new ImageResponse(
            generateDistrictDominantPartyCard(districtName, {
              party: insights.dominantParty.party,
              seats: insights.dominantParty.seats,
              totalSeats: insights.dominantParty.totalSeats
            }),
            { ...OG_SIZE, headers: OG_CACHE_HEADERS }
          );
        }
        // Fallback to profile if no dominant party data
        break;

      case 'richest-mla':
        if (insights.richestMla) {
          return new ImageResponse(
            generateDistrictRichestMLACard(districtName, {
              name: insights.richestMla.name,
              formattedAssets: insights.richestMla.formattedAssets,
              partyShort: insights.richestMla.partyShort,
              partyColor: insights.richestMla.partyColor
            }),
            { ...OG_SIZE, headers: OG_CACHE_HEADERS }
          );
        }
        break;

      case 'youngest-mla':
        if (insights.youngestMla && insights.youngestMla.age !== null) {
          return new ImageResponse(
            generateDistrictYoungestMLACard(districtName, {
              name: insights.youngestMla.name,
              age: insights.youngestMla.age,
              partyShort: insights.youngestMla.partyShort,
              partyColor: insights.youngestMla.partyColor
            }),
            { ...OG_SIZE, headers: OG_CACHE_HEADERS }
          );
        }
        break;

      case 'women':
        if (insights.genderSplit) {
          return new ImageResponse(
            generateDistrictWomenStatsCard(districtName, insights.genderSplit.female, mlas.length),
            { ...OG_SIZE, headers: OG_CACHE_HEADERS }
          );
        }
        break;
    }

    // Default / profile fallback
    const partyCounts: Record<string, { count: number; color?: string }> = {};
    mlas.forEach(mla => {
      if (!partyCounts[mla.partyShort]) {
        partyCounts[mla.partyShort] = { count: 0, color: mla.partyColor };
      }
      partyCounts[mla.partyShort].count++;
    });

    const topParties = Object.entries(partyCounts)
      .map(([party, data]) => ({ party, seats: data.count, color: data.color }))
      .sort((a, b) => b.seats - a.seats);

    return new ImageResponse(
      generateDistrictProfileCard(districtName, topParties),
      { ...OG_SIZE, headers: OG_CACHE_HEADERS }
    );

  } catch (error) {
    console.error('Error generating District OG image:', error);
    return new Response(`Failed to generate image`, {
      status: 500,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
