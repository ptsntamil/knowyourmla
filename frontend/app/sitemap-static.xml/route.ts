import { NextResponse } from 'next/server';
import { generateXml } from '@/lib/sitemap-utils';

export const revalidate = 86400;

export async function GET() {
  const domain = process.env.NEXT_PUBLIC_BASE_URL || 'https://knowyourmla.info';
  const tnBaseUrl = `${domain}/tn`;

  const staticPages = [
    { url: domain, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
    { url: tnBaseUrl, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
    { url: `${tnBaseUrl}/mla/list`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${tnBaseUrl}/ministers`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${tnBaseUrl}/party/tvk/manifesto`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${domain}/parties`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.7 },
    { url: `${domain}/news`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${domain}/news/tamil-nadu-mlas-100-percent-attendance-2021-2026`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${domain}/news/tn-mlas-cars-vehicles-analysis-2026`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${domain}/news/tn-mlas-government-car-allotment-list-2026`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${tnBaseUrl}/vehicles`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${domain}/news/did-vijay-factor-increase-voter-turnout`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${tnBaseUrl}/analysis/tvk-vote-share-turnout-constituency-level`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${tnBaseUrl}/analysis/urban-rural-2026-comparison`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${tnBaseUrl}/analysis/voters-trend`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${tnBaseUrl}/election-analysis/constituency-wise-votes-polled-2021-vs-2026`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${tnBaseUrl}/about`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
    { url: `${tnBaseUrl}/elections/2026`, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
    { url: `${tnBaseUrl}/elections/2021`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${tnBaseUrl}/elections/2016`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${tnBaseUrl}/elections/2011`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${tnBaseUrl}/terms`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${tnBaseUrl}/privacy`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
  ];

  const xml = generateXml(staticPages);

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate',
    },
  });
}
