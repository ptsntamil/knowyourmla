import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { fetchMLAs } from '@/services/api';
import { generateXml } from '@/lib/sitemap-utils';
import { AVAILABLE_ELECTION_YEARS } from '@/lib/constants/elections';

export const revalidate = 86400;

const getCachedMlaSlugs = unstable_cache(
  async (): Promise<string[]> => {
    const years = AVAILABLE_ELECTION_YEARS.map(y => parseInt(y, 10));
    const results = await Promise.allSettled(years.map(year => fetchMLAs(year)));

    const slugSet = new Set<string>();
    results.forEach((res, index) => {
      if (res.status === 'fulfilled') {
        for (const mla of res.value?.mlas || []) {
          if (mla.slug && mla.person_id !== 'PERSON#nota') {
            slugSet.add(mla.slug);
          }
        }
      } else {
        console.error(`MLA sitemap data fetch error for ${years[index]}:`, res.reason);
      }
    });

    return Array.from(slugSet);
  },
  ['sitemap-mla-slugs'],
  { revalidate: 86400, tags: ['all-mla'] }
);

export async function GET() {
  const domain = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://knowyourmla.info';
  const tnBaseUrl = `${domain}/tn`;

  try {
    const slugs = await getCachedMlaSlugs();
    const now = new Date();
    const urls = slugs.map(slug => ({
      url: `${tnBaseUrl}/mla/${slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    const xml = generateXml(urls);
    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate',
      },
    });
  } catch (error) {
    console.error(`MLA sitemap data fetch error:`, error);
    return new NextResponse(generateXml([]), {
      headers: { 'Content-Type': 'application/xml' },
    });
  }
}
