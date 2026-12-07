import { NextResponse } from 'next/server';
import { fetchConstituencies } from '@/services/api';
import { generateXml, slugify } from '@/lib/sitemap-utils';
import { LATEST_ELECTION_YEAR } from '@/lib/constants/elections';

export const revalidate = 86400;

export async function GET() {
  const domain = process.env.NEXT_PUBLIC_BASE_URL || 'https://knowyourmla.info';
  const tnBaseUrl = `${domain}/tn`;
  const currentYear = LATEST_ELECTION_YEAR;

  try {
    const constituencies = await fetchConstituencies();
    const urls: { url: string; lastModified: Date; changeFrequency: string; priority: number }[] = [];

    // 1. Root Polling Stations Intelligence Directory
    urls.push({
      url: `${tnBaseUrl}/booths`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    });

    // 2. Constituency booth dashboards & legacy polling station routes
    await Promise.all(
      (constituencies || []).map(async (c: { slug?: string; name?: string; id?: string }) => {
        const slug = c.slug || (c.name ? slugify(c.name) : "");
        if (!slug) return;

        // Modern Booth Intelligence URL
        urls.push({
          url: `${tnBaseUrl}/booths/${slug}`,
          lastModified: new Date(),
          changeFrequency: 'weekly',
          priority: 0.8,
        });

        // Legacy election-specific polling stations table URL (preserved for backward compatibility)
        const legacyBaseUrl = `${tnBaseUrl}/constituency/${slug}/election/${currentYear}/polling-stations`;
        urls.push({
          url: legacyBaseUrl,
          lastModified: new Date(),
          changeFrequency: 'monthly',
          priority: 0.6,
        });
      })
    );

    const xml = generateXml(urls);
    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate',
      },
    });
  } catch (error) {
    console.error('Polling stations sitemap data fetch error:', error);
    return new NextResponse(generateXml([]), {
      headers: { 'Content-Type': 'application/xml' },
    });
  }
}
