import { NextResponse } from 'next/server';
import { fetchConstituencies, fetchMLAs } from '@/services/api';
import { generateXml, slugify } from '@/lib/sitemap-utils';
import { AVAILABLE_ELECTION_YEARS } from '@/lib/constants/elections';

export const revalidate = 86400;

export async function GET() {
  const domain = process.env.NEXT_PUBLIC_BASE_URL || 'https://knowyourmla.info';
  const tnBaseUrl = `${domain}/tn`;

  try {
    const [constituencies, bye202610] = await Promise.all([
      fetchConstituencies(),
      fetchMLAs(202610).catch(() => ({ mlas: [] })),
    ]);
    const bye202610ConstituencyIds = new Set(
      (bye202610?.mlas || [])
        .filter((m: any) => m.person_id)
        .map((m: any) => m.constituency_id)
    );
    const urls: { url: string; lastModified: Date; changeFrequency: string; priority: number }[] = [];

    (constituencies || []).forEach((c: any) => {
      const slug = c.slug || slugify(c.name);
      if (!slug) return;

      const profileUrl = `${tnBaseUrl}/constituency/${slug}`;

      // Main profile page
      urls.push({
        url: profileUrl,
        lastModified: new Date(),
        changeFrequency: 'weekly',
        priority: 0.7,
      });

      // Election result pages for each year (exclude empty 202610 bye-election seats)
      AVAILABLE_ELECTION_YEARS.forEach(year => {
        if (year === '202610' && !bye202610ConstituencyIds.has(c.id || c.PK)) {
          return;
        }
        urls.push({
          url: `${profileUrl}/election/${year}`,
          lastModified: new Date(),
          changeFrequency: 'monthly',
          priority: 0.6,
        });
      });
    });

    const xml = generateXml(urls);
    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate',
      },
    });
  } catch (error) {
    console.error('Constituency sitemap data fetch error:', error);
    return new NextResponse(generateXml([]), {
      headers: { 'Content-Type': 'application/xml' },
    });
  }
}
