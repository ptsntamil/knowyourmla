import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import ArticleHeader from '@/components/news/ArticleHeader';
import SocialShare from '@/components/news/SocialShare';
import { ChevronRight, Car, Info, PieChart, ShieldAlert, Trophy, Zap, Truck, Users } from 'lucide-react';
import { getCanonicalUrl } from '@/lib/seo/canonical';
import { fetchMLAVehicles } from '@/services/api';
import { LATEST_ELECTION_YEAR } from '@/lib/constants/elections';
import { extractVehicles } from '@/components/vehicles/VehicleUtils';
import { MLAVehicleItem } from '@/types/models';

export const revalidate = 86400;

interface ExtractedVehicle {
  name?: string;
  raw_text?: string;
  value?: number | string;
  ownerType: string;
  category: '2-Wheeler' | '4-Wheeler' | 'Heavy/Commercial' | 'Others';
}

interface AnalyzedMLA {
  mla: MLAVehicleItem;
  vehicles: ExtractedVehicle[];
  carCount: number;
  twoWheelerCount: number;
  heavyCount: number;
}

function formatInrCompact(value: number | string | undefined): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return `₹${num.toLocaleString('en-IN')}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const title = 'Tamil Nadu MLAs and Their Cars: An Analysis of Election Affidavits';
  const description = 'Discover how many cars and vehicles Tamil Nadu MLAs own — from Leemarose Martin’s Tesla Model Y and C. Joseph Vijay’s Lexus to MLAs with 100+ commercial vehicles, plus details of the TN government ₹75,000 car allowance scheme.';
  const slug = 'tn-mlas-cars-vehicles-analysis-2026';
  const path = `/news/${slug}`;
  const canonicalUrl = getCanonicalUrl(path);

  return {
    title,
    description,
    keywords: [
      'Tamil Nadu MLAs Cars',
      'TN MLA Vehicles',
      'TN Govt Car Scheme',
      'Leemarose Martin Tesla',
      'Nivedha M Murugan Vehicles',
      'C Joseph Vijay Lexus',
      'Udhayanidhi Stalin Car',
      'V Senthilbalaji Car',
      'TN MLA Allowance',
      'MLA Assets Tamil Nadu',
      'Election Affidavits Vehicle Data'
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      type: 'article',
      url: canonicalUrl,
      siteName: 'KnowYourMLA',
      locale: 'en_IN',
      publishedTime: '2026-12-17T00:00:00+05:30',
      modifiedTime: '2026-12-17T00:00:00+05:30',
      authors: ['https://knowyourmla.in'],
      section: 'Political Intelligence',
      tags: ['Tamil Nadu MLAs', 'Cars & Vehicles', 'Tesla', 'Election Affidavits', 'MLA Assets'],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      creator: '@KnowYourMLA',
    },
  };
}

export default async function MlaCarsNewsPage() {
  const publishDate = 'December 17, 2026';
  const readingTime = '6 min';
  const articleUrl = '/news/tn-mlas-cars-vehicles-analysis-2026';
  const title = 'Tamil Nadu MLAs and Their Cars: An Analysis of Election Affidavits';

  const currentYear = parseInt(LATEST_ELECTION_YEAR);
  const vehicleData = await fetchMLAVehicles(currentYear);

  // Deduplicate by person_id so an MLA winning multiple seats isn't counted twice
  const uniqueMap = new Map<string, MLAVehicleItem>();
  for (const item of vehicleData.mlas) {
    if (!uniqueMap.has(item.person_id)) {
      uniqueMap.set(item.person_id, item);
    }
  }
  const uniqueMlas = Array.from(uniqueMap.values());

  const analyzed: AnalyzedMLA[] = uniqueMlas.map((mla) => {
    const vehicles = extractVehicles(mla) as ExtractedVehicle[];
    return {
      mla,
      vehicles,
      carCount: vehicles.filter((v) => v.category === '4-Wheeler').length,
      twoWheelerCount: vehicles.filter((v) => v.category === '2-Wheeler').length,
      heavyCount: vehicles.filter((v) => v.category === 'Heavy/Commercial').length,
    };
  });

  const zeroCarsCount = analyzed.filter((a) => a.carCount === 0).length;

  // Party-wise: how many MLAs of each party declared zero cars
  const zeroCarsByParty = Object.values(
    analyzed.reduce<Record<string, { party: string; total: number; zero: number }>>((acc, a) => {
      const party = a.mla.party || 'Others';
      if (!acc[party]) acc[party] = { party, total: 0, zero: 0 };
      acc[party].total += 1;
      if (a.carCount === 0) acc[party].zero += 1;
      return acc;
    }, {})
  )
    .filter((p) => p.zero > 0)
    .sort((a, b) => b.zero - a.zero || b.total - a.total);
  const partiesWithAllCars = new Set(analyzed.map((a) => a.mla.party || 'Others')).size - zeroCarsByParty.length;
  const oneCarCount = analyzed.filter((a) => a.carCount === 1).length;
  const multiCarsCount = analyzed.filter((a) => a.carCount > 1).length;
  const atLeastOneCarCount = oneCarCount + multiCarsCount;

  const topByTotalVehicles = [...analyzed]
    .sort((a, b) => b.vehicles.length - a.vehicles.length)
    .slice(0, 6);

  const topByCars = [...analyzed]
    .sort((a, b) => b.carCount - a.carCount)
    .slice(0, 5);

  const evOwners = analyzed
    .map((entry) => {
      const evs = entry.vehicles.filter((v) => {
        const label = (v.name || v.raw_text || '').toLowerCase();
        return /\b(tesla|ola electric|ev|byd|ioniq|ev6|zs ev|nexon ev)\b/.test(label);
      });
      return { mla: entry.mla, evs };
    })
    .filter((item) => item.evs.length > 0);

  const heavyFleetCount = analyzed.filter((a) => a.heavyCount > 0).length;

  const findMlaByName = (query: string) =>
    analyzed.find((a) => a.mla.name.toLowerCase().includes(query.toLowerCase()))?.mla;

  const udhayanidhi = findMlaByName('udhayanidhi');
  const senthilbalaji = findMlaByName('senthilbalaji');
  const ramkumar = findMlaByName('v.k.ramkumar') || findMlaByName('ramkumar');
  const rajasekar = findMlaByName('rajasekar');
  const jayasudha = findMlaByName('jayasudha');
  const meyyanathan = findMlaByName('meyyanathan');
  const thamimun = findMlaByName('thamimun');
  const panneerselvam = findMlaByName('o.panneerselvam');
  const josephVijay = findMlaByName('joseph vijay');
  const ganeshkumar = findMlaByName('ganeshkumar');
  const murughan = findMlaByName('murughan');
  const kamatchi = findMlaByName('kamatchi');
  const leemarose = findMlaByName('leemarose');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: title,
    datePublished: '2026-12-17T00:00:00+05:30',
    dateModified: '2026-12-17T00:00:00+05:30',
    author: [
      {
        '@type': 'Organization',
        name: 'KnowYourMLA',
        url: 'https://knowyourmla.in',
      },
    ],
    publisher: {
      '@type': 'Organization',
      name: 'KnowYourMLA',
      logo: {
        '@type': 'ImageObject',
        url: 'https://knowyourmla.in/logo.png',
      },
    },
    description:
      'Discover how many cars and vehicles Tamil Nadu MLAs own, who owns a Tesla Model Y and luxury SUVs, and the details of the TN government scheme providing cars and allowances.',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://knowyourmla.in${articleUrl}`,
    },
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 transition-colors">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ArticleHeader
        title={title}
        publishDate={publishDate}
        readingTime={readingTime}
        shareUrl={`${process.env.NEXT_PUBLIC_BASE_URL || 'https://knowyourmla.info'}${articleUrl}`}
      />

      <main className="max-w-4xl mx-auto px-4 py-12 md:py-20">
        <div className="space-y-16">
          <section className="space-y-6 text-slate-700 dark:text-slate-300 text-lg leading-relaxed max-w-none">
            <div className="bg-brand-gold/10 dark:bg-brand-gold/5 border border-brand-gold/30 dark:border-brand-gold/20 rounded-2xl p-6 mb-8 text-brand-dark dark:text-white">
              <div className="flex items-start gap-4">
                <ShieldAlert className="w-6 h-6 text-brand-gold flex-shrink-0 mt-1" />
                <div>
                  <h3 className="text-lg font-black mt-0 mb-2 text-brand-dark dark:text-white">New Government Scheme Context</h3>
                  <p className="m-0 leading-relaxed text-slate-700 dark:text-slate-300">
                    The Tamil Nadu Government recently announced a new scheme providing dedicated vehicles to all serving MLAs. Additionally, MLAs will receive a monthly allowance of <strong className="text-slate-900 dark:text-white font-bold">₹75,000</strong> (covering the driver&apos;s salary and vehicle maintenance) along with <strong className="text-slate-900 dark:text-white font-bold">₹25,000</strong> for an assistant.
                  </p>
                </div>
              </div>
            </div>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              In light of the state government&apos;s new initiative to provide cars and allowances to MLAs, we analyzed the personal vehicle holdings of all {uniqueMlas.length} elected representatives. The data below is strictly based on the assets declared by the MLAs (including their spouse and dependents) in their official election affidavits.
            </p>

            {/* Section 1: Car Count */}
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-10">
              <PieChart className="w-6 h-6 text-brand-gold" />
              The Car Count: How Many Do They Own?
            </h2>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              First, our analysis focused exclusively on <strong className="text-slate-900 dark:text-white font-bold">four-wheelers (Cars, SUVs, Jeeps)</strong>. Out of the {uniqueMlas.length} unique MLAs in the Tamil Nadu assembly:
            </p>

            <ul className="grid sm:grid-cols-3 gap-4 not-prose my-8">
              <li className="bg-slate-50 dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                <div className="text-4xl font-black text-slate-400 dark:text-slate-500 mb-2">{zeroCarsCount}</div>
                <div className="text-sm font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Zero Cars</div>
              </li>
              <li className="bg-slate-50 dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                <div className="text-4xl font-black text-brand-gold mb-2">{oneCarCount}</div>
                <div className="text-sm font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Exactly 1 Car</div>
              </li>
              <li className="bg-slate-50 dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                <div className="text-4xl font-black text-brand-dark dark:text-white mb-2">{multiCarsCount}</div>
                <div className="text-sm font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">More Than 1 Car</div>
              </li>
            </ul>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              While {zeroCarsCount} MLAs officially declared zero cars in their affidavits, the majority ({atLeastOneCarCount} MLAs) own at least one four-wheeler, with {multiCarsCount} MLAs declaring multiple cars in their household.
            </p>

            <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 mt-8 mb-8">
              <div className="flex items-start gap-4">
                <Info className="w-6 h-6 text-blue-500 flex-shrink-0 mt-1" />
                <p className="text-sm m-0 leading-relaxed text-slate-600 dark:text-slate-300">
                  <strong className="text-slate-900 dark:text-white font-bold">Note:</strong> The counts above focus <em className="italic">only on cars and SUVs</em>. Many MLAs own other types of vehicles such as two-wheelers, tractors, and heavy commercial vehicles. You can explore the complete, detailed breakdown of all vehicle types on our <Link href="/tn/vehicles" className="text-brand-gold font-bold hover:underline">Dedicated MLA Vehicles Dashboard</Link>.
                </p>
              </div>
            </div>

            {/* Section 1b: Zero cars by party */}
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-12">
              <Users className="w-6 h-6 text-brand-gold" />
              MLAs With Zero Cars: Party-wise
            </h2>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              Of the {zeroCarsCount} MLAs who declared no car in their affidavits, here is how they split across parties. The share shows what
              portion of each party&apos;s MLAs declared no car.
            </p>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 not-prose my-6">
              <table className="w-full text-sm">
                <thead className="bg-brand-dark text-white">
                  <tr>
                    <th className="px-4 py-3 text-left font-black uppercase tracking-wider text-xs">Party</th>
                    <th className="px-4 py-3 text-center font-black uppercase tracking-wider text-xs">MLAs with zero cars</th>
                    <th className="px-4 py-3 text-center font-black uppercase tracking-wider text-xs">Total MLAs</th>
                    <th className="px-4 py-3 text-center font-black uppercase tracking-wider text-xs">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {zeroCarsByParty.map((p) => (
                    <tr key={p.party} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-4 py-3 font-bold text-brand-dark dark:text-white">{p.party}</td>
                      <td className="px-4 py-3 text-center font-black text-brand-gold">{p.zero}</td>
                      <td className="px-4 py-3 text-center">{p.total}</td>
                      <td className="px-4 py-3 text-center">{Math.round((p.zero / p.total) * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {partiesWithAllCars > 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Parties not listed ({partiesWithAllCars}) have no MLA with zero declared cars. Counts cover cars, SUVs and jeeps owned by the MLA,
                spouse and dependents.
              </p>
            )}

            {/* Section 2: Highest Number of Vehicles */}
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-12">
              <Trophy className="w-6 h-6 text-brand-gold" />
              MLAs with the Highest Number of Vehicles
            </h2>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              When we expand the lens to <strong className="text-slate-900 dark:text-white font-bold">all declared vehicles</strong> (including cars, buses, lorries, tractors, and two-wheelers), a few MLAs stand out with massive fleets — often tied to family transport, logistics, or agricultural businesses:
            </p>

            <div className="grid sm:grid-cols-2 gap-4 not-prose my-6">
              {topByTotalVehicles.map((entry, idx) => (
                <Link
                  key={entry.mla.person_id}
                  href={`/tn/mla/${entry.mla.slug}`}
                  className="group bg-slate-50 dark:bg-slate-900 hover:bg-brand-gold/5 dark:hover:bg-slate-800/80 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 transition-all flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-brand-gold mb-1">
                      #{idx + 1} • {entry.mla.constituency} ({entry.mla.party})
                    </div>
                    <div className="text-lg font-black text-brand-dark dark:text-white group-hover:text-brand-gold transition-colors">
                      {entry.mla.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {entry.carCount} Cars • {entry.heavyCount} Heavy/Commercial • {entry.twoWheelerCount} 2-Wheelers
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-3xl font-black text-brand-dark dark:text-white">{entry.vehicles.length}</div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Vehicles</div>
                  </div>
                </Link>
              ))}
            </div>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              Looking strictly at <strong className="text-slate-900 dark:text-white font-bold">passenger cars</strong>,{' '}
              {leemarose ? (
                <Link href={`/tn/mla/${leemarose.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold underline underline-offset-4">
                  {leemarose.name}
                </Link>
              ) : (
                'Leemarose Martin'
              )}{' '}
              leads the state&apos;s car count with <strong className="text-slate-900 dark:text-white font-bold">{topByCars[0]?.carCount ?? 23} four-wheelers</strong> (out of 34 total vehicles), followed closely by{' '}
              {topByCars.slice(1, 3).map((item, idx) => (
                <React.Fragment key={item.mla.person_id}>
                  {idx > 0 && ' and '}
                  <Link href={`/tn/mla/${item.mla.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold underline underline-offset-4">
                    {item.mla.name}
                  </Link>
                  {` (${item.carCount} cars)`}
                </React.Fragment>
              ))}.
            </p>

            {/* Section 3: Electric Vehicles & Tesla */}
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-12">
              <Zap className="w-6 h-6 text-brand-gold" />
              Electric Vehicles &amp; The Lone Tesla Spotlight
            </h2>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              While petrol and diesel SUVs dominate Tamil Nadu&apos;s political convoys, a small handful of MLAs have declared electric vehicles — headlined by the assembly&apos;s only declared <strong className="text-slate-900 dark:text-white font-bold">Tesla</strong>:
            </p>

            <ul className="list-disc pl-6 space-y-3 text-slate-700 dark:text-slate-300">
              {evOwners.map(({ mla, evs }) => (
                <li key={mla.person_id}>
                  <Link
                    href={`/tn/mla/${mla.slug}`}
                    className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4"
                  >
                    {mla.name}
                  </Link>{' '}
                  ({mla.constituency}) declared{' '}
                  {evs
                    .map((ev) => {
                      const val = formatInrCompact(ev.value);
                      return `${ev.name || ev.raw_text}${val ? ` (${val})` : ''}`;
                    })
                    .join(', ')}.
                </li>
              ))}
            </ul>

            {/* Section 4: Ultra-Luxury & Premium Segment */}
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-12">
              <Car className="w-6 h-6 text-brand-gold" />
              Ultra-Luxury Imports &amp; The Premium SUV Segment
            </h2>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              A deeper dive into the specific models reveals both ultra-luxury imported badges and a widespread preference for reliable full-size SUVs like the Toyota Innova and Fortuner for constituency travel:
            </p>

            <ul className="list-disc pl-6 space-y-3 text-slate-700 dark:text-slate-300">
              {josephVijay && (
                <li>
                  <Link href={`/tn/mla/${josephVijay.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                    {josephVijay.name}
                  </Link> declared a <strong className="text-slate-900 dark:text-white">Toyota Lexus 350</strong> valued at over ₹3.01 Crore alongside a fleet of six four-wheelers.
                </li>
              )}
              {ganeshkumar && (
                <li>
                  <Link href={`/tn/mla/${ganeshkumar.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                    {ganeshkumar.name}
                  </Link> ({ganeshkumar.constituency}) declared a <strong className="text-slate-900 dark:text-white">Land Rover Range Rover Sport</strong> (~₹83.33 Lakh).
                </li>
              )}
              {(murughan || kamatchi) && (
                <li>
                  European luxury marques also feature prominently:{' '}
                  {murughan && (
                    <>
                      <Link href={`/tn/mla/${murughan.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                        {murughan.name}
                      </Link> declared a <strong className="text-slate-900 dark:text-white">Volvo</strong> (~₹78.65 Lakh)
                    </>
                  )}
                  {murughan && kamatchi && ', while '}
                  {kamatchi && (
                    <>
                      <Link href={`/tn/mla/${kamatchi.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                        {kamatchi.name}
                      </Link> declared a <strong className="text-slate-900 dark:text-white">Land Rover Freelander</strong> (~₹43.06 Lakh)
                    </>
                  )}.
                </li>
              )}
              <li>
                German luxury sedans and SUVs appear in the affidavits of{' '}
                {ramkumar ? (
                  <Link href={`/tn/mla/${ramkumar.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                    {ramkumar.name}
                  </Link>
                ) : 'V.K. Ramkumar'} (Mercedes-Benz GLC),{' '}
                {rajasekar ? (
                  <Link href={`/tn/mla/${rajasekar.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                    {rajasekar.name}
                  </Link>
                ) : 'E. Rajasekar'} (Audi A7), and{' '}
                {jayasudha ? (
                  <Link href={`/tn/mla/${jayasudha.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                    {jayasudha.name}
                  </Link>
                ) : 'L. Jayasudha'} (Audi).
              </li>
              <li>
                The Toyota Innova and Fortuner remain the undisputed staples of Tamil Nadu politics, declared by leaders including{' '}
                {udhayanidhi && (
                  <Link href={`/tn/mla/${udhayanidhi.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                    {udhayanidhi.name}
                  </Link>
                )}
                {senthilbalaji && (
                  <>
                    {', '}
                    <Link href={`/tn/mla/${senthilbalaji.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                      {senthilbalaji.name}
                    </Link>
                  </>
                )}
                {meyyanathan && (
                  <>
                    {', '}
                    <Link href={`/tn/mla/${meyyanathan.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                      {meyyanathan.name}
                    </Link>
                  </>
                )}
                {thamimun && (
                  <>
                    {', '}
                    <Link href={`/tn/mla/${thamimun.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                      {thamimun.name}
                    </Link>
                  </>
                )}
                {panneerselvam && (
                  <>
                    {', and '}
                    <Link href={`/tn/mla/${panneerselvam.slug}`} className="font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold dark:hover:text-white transition-colors underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4">
                      {panneerselvam.name}
                    </Link>
                  </>
                )}.
              </li>
            </ul>

            {/* Section 5: Heavy & Commercial Fleets */}
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-12">
              <Truck className="w-6 h-6 text-brand-gold" />
              Heavy Machinery, Tractors &amp; Commercial Fleets
            </h2>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              Beyond personal cars, <strong className="text-slate-900 dark:text-white font-bold">{heavyFleetCount} MLAs</strong> declared heavy commercial or agricultural vehicles such as Mini Buses, Ashok Leyland Lorries, JCB excavators, and Tractors. You can filter and sort every MLA&apos;s complete fleet — down to individual registration numbers and declared values — on our <Link href="/tn/vehicles" className="text-brand-gold font-bold hover:underline">Interactive Vehicles Dashboard</Link>.
            </p>

            <h2 className="text-2xl font-black text-brand-dark dark:text-white mt-10">Conclusion</h2>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              While the new government scheme ensures that every MLA has access to official transport and the resources to maintain it (₹1 Lakh total monthly allowance), the personal asset declarations show a vast disparity. {zeroCarsCount} MLAs officially declare zero cars, while others maintain extensive personal and commercial fleets ranging from Tractors and Mini Buses to a Tesla Model Y and ₹3 Crore+ luxury imports.
            </p>
          </section>

          <section className="bg-brand-gold/5 dark:bg-slate-900/60 rounded-[40px] p-8 md:p-12 border border-brand-gold/10 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-8 relative z-[0]">
            <div className="space-y-4">
              <Link href="/tn/vehicles" className="block text-sm font-black text-brand-dark dark:text-white hover:text-brand-gold transition-colors uppercase tracking-widest py-2 border-b-2 border-brand-gold w-fit cursor-pointer relative z-[9999] pointer-events-auto">Explore The Data</Link>
              <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed italic">
                Curious about what your local MLA drives? Check out our complete, <Link href="/tn/vehicles" className="font-bold text-brand-gold hover:text-brand-dark dark:hover:text-white transition-colors underline underline-offset-2">interactive dashboard</Link> showing cars, bikes, tractors, and more.
              </p>
            </div>
            <div className="flex flex-col justify-end items-end gap-4">
              <SocialShare url={`${process.env.NEXT_PUBLIC_BASE_URL || 'https://knowyourmla.info'}${articleUrl}`} title={title} />
            </div>
          </section>

          {/* Final CTA */}
          <section className="mt-8 pt-12 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center">
            <h3 className="text-2xl font-black text-brand-dark dark:text-white uppercase tracking-tight mb-6">Want to view the dashboard?</h3>
            <Link
              href="/tn/vehicles"
              className="group bg-brand-dark dark:bg-slate-900 border border-transparent dark:border-slate-700 text-white px-10 py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-sm flex items-center gap-4 hover:bg-black dark:hover:bg-slate-800 transition-all shadow-xl hover:shadow-brand-gold/20"
            >
              View MLA Vehicles Dashboard
              <ChevronRight className="group-hover:translate-x-2 transition-transform text-brand-gold" />
            </Link>
          </section>
        </div>
      </main>
    </div>
  );
}
