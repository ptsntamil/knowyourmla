import { ImageResponse } from 'next/og';
import { fetchPartyDetails } from '@/services/api';
import { 
  generatePartyStatsCard,
  generatePartyAssetsCard,
  generatePartyCriminalCard,
  generatePartyYoungestCard,
  generatePartyGenderCard,
  OG_SIZE
} from '@/lib/seo/election-og-templates';

// export const runtime = 'edge';

export const revalidate = 86400;

const OG_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; year: string; type: string }> }
) {
  try {
    const { slug, year, type } = await params;
    const trimmedSlug = slug?.trim();
    if (!trimmedSlug) {
      return new Response('Party not found', {
        status: 404,
        headers: { 'Cache-Control': 'public, max-age=3600' },
      });
    }
    
    // Normalize year: if 'all', it will be undefined in fetchPartyDetails
    const yearParam = year === 'all' ? undefined : year;
    
    const data = await fetchPartyDetails(trimmedSlug, yearParam);
    if (!data || !data.party) {
      return new Response('Party not found', {
        status: 404,
        headers: { 'Cache-Control': 'public, max-age=3600' },
      });
    }

    const { party, analytics } = data;
    const partyName = party.short_name || party.name;

    let jsx;
    switch (type) {
      case 'stats':
        jsx = generatePartyStatsCard(partyName, {
          totalContested: analytics.stats.totalContested,
          totalWins: analytics.stats.totalWins,
          winRate: analytics.stats.winRate
        });
        break;

      case 'assets':
        jsx = generatePartyAssetsCard(partyName, {
          crorepatiCount: analytics.assets.crorepatiCount,
          crorepatiPercentage: analytics.assets.crorepatiPercentage,
          highestName: analytics.assets.highestName || "N/A",
          highestValue: analytics.assets.highest ? `Rs. ${(analytics.assets.highest / 10000000).toFixed(1)} Cr` : "N/A"
        });
        break;

      case 'criminal':
        jsx = generatePartyCriminalCard(partyName, {
          total: analytics.criminal.total,
          percentage: analytics.criminal.percentage
        });
        break;

      case 'youngest':
        jsx = analytics.age.youngest
          ? generatePartyYoungestCard(partyName, {
              name: analytics.age.youngestName,
              age: analytics.age.youngest
            })
          : generatePartyStatsCard(partyName, {
              totalContested: analytics.stats.totalContested,
              totalWins: analytics.stats.totalWins,
              winRate: analytics.stats.winRate
            });
        break;

      case 'gender':
        jsx = generatePartyGenderCard(partyName, {
          female: analytics.gender.female,
          femalePercentage: analytics.gender.femalePercentage
        });
        break;

      default:
        jsx = generatePartyStatsCard(partyName, {
          totalContested: analytics.stats.totalContested,
          totalWins: analytics.stats.totalWins,
          winRate: analytics.stats.winRate
        });
        break;
    }

    return new ImageResponse(jsx, { ...OG_SIZE, headers: OG_CACHE_HEADERS });

  } catch (error) {
    console.error('Error generating Party OG image:', error);
    return new Response(`Failed to generate image`, {
      status: 500,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
