import { NextResponse } from 'next/server';
import { AVAILABLE_ELECTION_YEARS, LATEST_ELECTION_YEAR } from '@/lib/constants/elections';
import { ELECTION_YEAR_CURRENT } from '@/lib/elections/preElectionDashboard/dashboard.constants';
import { generateXml, SitemapUrlEntry } from '@/lib/sitemap-utils';
import { fetchParties } from '@/services/api';

export const revalidate = 86400;

export async function GET() {
  const domain = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://knowyourmla.info';
  const now = new Date();

  const electionPages: SitemapUrlEntry[] = [
    // Main Elections Landing (Future-proofing)
    { url: `${domain}/tn/elections`, lastModified: now, priority: 0.9, changeFrequency: 'monthly' },
  ];

  // Add legacy standard pages
  AVAILABLE_ELECTION_YEARS.forEach(year => {
    electionPages.push({ url: `${domain}/tn/elections/${year}`, lastModified: now, priority: 0.8, changeFrequency: 'yearly' });
    electionPages.push({ url: `${domain}/tn/elections/${year}/insights`, lastModified: now, priority: 0.7, changeFrequency: 'yearly' });
  });

  // Adding active upcoming election pages
  const upcomingYear = ELECTION_YEAR_CURRENT;
  electionPages.push({ url: `${domain}/tn/elections/${upcomingYear}/dashboard`, lastModified: now, priority: 1.0, changeFrequency: 'hourly' });
  electionPages.push({ url: `${domain}/tn/elections/${upcomingYear}/candidates`, lastModified: now, priority: 1.0, changeFrequency: 'hourly' });
  electionPages.push({ url: `${domain}/tn/elections/${upcomingYear}/constituencies`, lastModified: now, priority: 0.9, changeFrequency: 'daily' });
  electionPages.push({ url: `${domain}/tn/elections/${upcomingYear}/parties`, lastModified: now, priority: 0.9, changeFrequency: 'daily' });
  electionPages.push({ url: `${domain}/tn/elections/${upcomingYear}/insights`, lastModified: now, priority: 0.9, changeFrequency: 'daily' });

  // Adding latest completed election Pages
  const currentYear = LATEST_ELECTION_YEAR;
  electionPages.push({ url: `${domain}/tn/elections/${currentYear}/dashboard`, lastModified: now, priority: 0.9, changeFrequency: 'yearly' });
  electionPages.push({ url: `${domain}/tn/elections/${currentYear}/candidates`, lastModified: now, priority: 0.9, changeFrequency: 'yearly' });
  electionPages.push({ url: `${domain}/tn/elections/${currentYear}/constituencies`, lastModified: now, priority: 0.9, changeFrequency: 'yearly' });
  electionPages.push({ url: `${domain}/tn/elections/${currentYear}/parties`, lastModified: now, priority: 0.8, changeFrequency: 'yearly' });
  electionPages.push({ url: `${domain}/tn/elections/${currentYear}/insights`, lastModified: now, priority: 0.8, changeFrequency: 'yearly' });

  // Adding 2026 Party Filter Pages
  try {
    const parties = await fetchParties();
    if (parties && parties.length > 0) {
      parties.forEach((p: { short_name?: string; PK?: string }) => {
        const partyShort = p.short_name || p.PK?.replace('PARTY#', '');
        if (partyShort) {
          electionPages.push({
            url: `${domain}/tn/elections/${upcomingYear}/dashboard?party=${encodeURIComponent(partyShort)}`,
            lastModified: now,
            priority: 0.6,
            changeFrequency: 'hourly'
          });
        }
      });
    }
  } catch (error) {
    console.error('Error fetching parties for elections sitemap:', error);
  }

  const sitemap = generateXml(electionPages);

  return new NextResponse(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate',
    },
  });
}
