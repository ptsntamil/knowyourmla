import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import ArticleHeader from '@/components/news/ArticleHeader';
import SocialShare from '@/components/news/SocialShare';
import { ChevronRight, Car, Info, FileText, ShieldAlert, ListChecks, Users, AlertTriangle } from 'lucide-react';
import { getCanonicalUrl } from '@/lib/seo/canonical';
import { fetchMLAVehicles } from '@/services/api';
import { LATEST_ELECTION_YEAR } from '@/lib/constants/elections';
import { extractVehicles } from '@/components/vehicles/VehicleUtils';
import { getAcNoFromSlug } from '@/lib/utils/constituency-ac-map';
import { MLAVehicleItem } from '@/types/models';
import {
  ALLOTMENT_GO,
  VEHICLE_ALLOTMENT_2026,
  VEHICLE_USAGE_GUIDELINES,
  VehicleAllotmentEntry,
} from '@/lib/data/mla-vehicle-allotment-2026';

export const revalidate = 86400;

const SLUG = 'tn-mlas-government-car-allotment-list-2026';
const TITLE = 'Govt Car for MLAs: Full List of 123 Tamil Nadu MLAs Who Opted In, and the Cars They Already Declared';
const DESCRIPTION =
  'Tamil Nadu Assembly Secretariat order No. 153 lists 123 MLAs who opted for a government Mahindra Scorpio. See every MLA, party and constituency, the vehicles each declared in their 2026 election affidavit, the CPI withdrawal, and the official usage rules.';
const PUBLISHED_ISO = '2026-12-18T00:00:00+05:30';

const PARTY_LABEL: Record<string, string> = {
  TVK: 'TVK',
  AIADMK: 'AIADMK',
  INC: 'INC',
  PMK: 'PMK',
  IUML: 'IUML',
  CPI: 'CPI',
  VCK: 'VCK',
  AMMK: 'AMMK',
};

// DB constituency slugs whose spelling differs from the keys in TN_SLUG_TO_AC_NO.
const DB_SLUG_AC_ALIASES: Record<string, number> = {
  madhuravoyal: 7,
  madhavaram: 9,
  sholinganallur: 27,
  sholinghur: 39,
  tirupattur: 50,
  thally: 56,
  palacode: 57,
  mettupalayam: 111,
  vedharanyam: 165,
  gandarvakottai: 178,
  tiruppathur: 185,
};

function resolveAcNo(constituencyId: string): number | null {
  const slug = constituencyId.replace(/^CONSTITUENCY#/i, '').toLowerCase().trim();
  return DB_SLUG_AC_ALIASES[slug] ?? getAcNoFromSlug(slug);
}

interface DeclaredVehicle {
  name?: string;
  raw_text?: string;
  category: string;
}

interface ResolvedRow {
  entry: VehicleAllotmentEntry;
  serialLabel: string;
  partyLabel: string;
  mla?: MLAVehicleItem;
  constituencyName: string;
  carCount: number;
  totalVehicles: number;
  carModels: string[];
  hasAffidavitData: boolean;
}

export async function generateMetadata(): Promise<Metadata> {
  const canonicalUrl = getCanonicalUrl(`/news/${SLUG}`);
  return {
    title: TITLE,
    description: DESCRIPTION,
    keywords: [
      'TN MLA car list',
      'Tamil Nadu MLA government car',
      'MLA Scorpio Tamil Nadu',
      'Assembly Secretariat order 153',
      'MLA vehicle allotment 2026',
      'MLA car guidelines Tamil Nadu',
      'CPI MLA car declined',
    ],
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      type: 'article',
      url: canonicalUrl,
      siteName: 'KnowYourMLA',
      locale: 'en_IN',
      publishedTime: PUBLISHED_ISO,
      modifiedTime: PUBLISHED_ISO,
      section: 'Political Intelligence',
      tags: ['Tamil Nadu MLAs', 'Government Cars', 'Mahindra Scorpio', 'Election Affidavits'],
    },
    twitter: {
      card: 'summary_large_image',
      title: TITLE,
      description: DESCRIPTION,
      creator: '@KnowYourMLA',
    },
  };
}

export default async function MlaCarAllotmentNewsPage() {
  const publishDate = 'December 18, 2026';
  const readingTime = '7 min';
  const articleUrl = `/news/${SLUG}`;
  const shareUrl = `${process.env.NEXT_PUBLIC_BASE_URL || 'https://knowyourmla.info'}${articleUrl}`;

  const vehicleData = await fetchMLAVehicles(parseInt(LATEST_ELECTION_YEAR));

  // Index current MLAs by AC number. Later records (bye-elections) override earlier ones.
  const byAcNo = new Map<number, MLAVehicleItem>();
  for (const mla of vehicleData.mlas) {
    const acNo = resolveAcNo(mla.constituency_id);
    if (acNo) byAcNo.set(acNo, mla);
  }

  const resolveRow = (entry: VehicleAllotmentEntry, serialLabel: string): ResolvedRow => {
    const mla = byAcNo.get(entry.acNo);
    const vehicles: DeclaredVehicle[] = mla ? (extractVehicles(mla) as DeclaredVehicle[]) : [];
    const cars = vehicles.filter((v) => v.category === '4-Wheeler');
    return {
      entry,
      serialLabel,
      partyLabel: PARTY_LABEL[entry.party] || entry.party,
      mla,
      constituencyName: mla?.constituency || `AC ${entry.acNo}`,
      carCount: cars.length,
      totalVehicles: vehicles.length,
      carModels: cars.map((v) => String(v.name || v.raw_text || '').trim()).filter(Boolean),
      hasAffidavitData: Boolean(mla?.vehicle_assets),
    };
  };

  const rows: ResolvedRow[] = VEHICLE_ALLOTMENT_2026.map((entry) => resolveRow(entry, String(entry.serial)));

  const listedCount = rows.length;
  const optedIn = rows.filter((r) => r.entry.status === 'expressed-interest');
  const withData = optedIn.filter((r) => r.hasAffidavitData);
  const alreadyOwnCar = withData.filter((r) => r.carCount > 0).length;
  const noCarDeclared = withData.filter((r) => r.carCount === 0).length;
  const multiCar = withData.filter((r) => r.carCount > 1).length;

  const partyCounts = Object.entries(
    rows.reduce<Record<string, number>>((acc, r) => {
      acc[r.entry.party] = (acc[r.entry.party] || 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  const topCarOwners = [...withData].sort((a, b) => b.carCount - a.carCount).slice(0, 5);
  const noCarRows = withData.filter((r) => r.carCount === 0);
  const cpiRows = rows.filter((r) => r.entry.status === 'declined-after-listing');

  const districts: { name: string; heading: string; rows: ResolvedRow[] }[] = [];
  for (const r of rows) {
    const last = districts[districts.length - 1];
    if (last && last.name === r.entry.district) last.rows.push(r);
    else districts.push({ name: r.entry.district, heading: `${r.entry.district} district`, rows: [r] });
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: TITLE,
    datePublished: PUBLISHED_ISO,
    dateModified: PUBLISHED_ISO,
    author: [{ '@type': 'Organization', name: 'KnowYourMLA', url: 'https://knowyourmla.info' }],
    publisher: {
      '@type': 'Organization',
      name: 'KnowYourMLA',
      logo: { '@type': 'ImageObject', url: 'https://knowyourmla.info/logo.png' },
    },
    description: DESCRIPTION,
    mainEntityOfPage: { '@type': 'WebPage', '@id': shareUrl },
  };

  const linkCls =
    'font-bold text-brand-dark dark:text-brand-light-gold hover:text-brand-gold underline decoration-slate-200 dark:decoration-slate-700 underline-offset-4';

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 transition-colors">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ArticleHeader title={TITLE} publishDate={publishDate} readingTime={readingTime} shareUrl={shareUrl} />

      <main className="max-w-5xl mx-auto px-4 py-12 md:py-20">
        <div className="space-y-16">
          <section className="space-y-6 text-slate-700 dark:text-slate-300 text-lg leading-relaxed">
            {/* Key facts */}
            <div className="bg-brand-gold/10 dark:bg-brand-gold/5 border border-brand-gold/30 dark:border-brand-gold/20 rounded-2xl p-6">
              <div className="flex items-start gap-4">
                <FileText className="w-6 h-6 text-brand-gold flex-shrink-0 mt-1" />
                <div className="space-y-2">
                  <h3 className="text-lg font-black m-0 text-brand-dark dark:text-white">The Government Order at a Glance</h3>
                  <ul className="m-0 pl-5 list-disc text-base space-y-1">
                    <li><strong>Order:</strong> Legislative Assembly Secretariat Order (Ms.) No. {ALLOTMENT_GO.orderNo}, dated {ALLOTMENT_GO.orderDate}</li>
                    <li><strong>Vehicles:</strong> {ALLOTMENT_GO.totalVehicles} × {ALLOTMENT_GO.vehicleModel}</li>
                    <li><strong>Cost sanctioned:</strong> {ALLOTMENT_GO.sanctionedTotal} ({ALLOTMENT_GO.sanctionedTotalShort}), about {ALLOTMENT_GO.perVehicleCost} per vehicle including registration, at the {ALLOTMENT_GO.procurement}</li>
                    <li><strong>Legal basis:</strong> {ALLOTMENT_GO.legalBasis}</li>
                    <li><strong>Handover:</strong> Chief Minister C. Joseph Vijay gave keys to the first {ALLOTMENT_GO.firstPhaseCount} MLAs at the Secretariat on {ALLOTMENT_GO.distributionDate}</li>
                    <li><strong>Allowances:</strong> ₹75,000 a month for driver, fuel and upkeep, plus ₹25,000 for an office assistant (announced 19 August 2026)</li>
                  </ul>
                </div>
              </div>
            </div>

            <p>
              The idea began in the Assembly in August 2026, when Kattumannarkoil VCK MLA L.E. Jothimani asked for official transport for legislators.
              Chief Minister Vijay then announced cars for all 234 MLAs. Only MLAs who opted in are covered: the Chief Minister, ministers, Speaker,
              Deputy Speaker and Government Whip already have official vehicles, and several parties declined.
            </p>
            <p>
              The annexure to the Assembly Secretariat order lists the <strong>{ALLOTMENT_GO.totalVehicles} MLAs who expressed interest</strong>. Below, we match
              each name with the vehicles that MLA declared in their 2026 election affidavit, using the same data that powers our{' '}
              <Link href="/tn/vehicles" className="text-brand-gold font-bold hover:underline">MLA Vehicles Dashboard</Link>.
            </p>

            {/* Stats */}
            <ul className="grid grid-cols-2 md:grid-cols-4 gap-4 not-prose my-8">
              {[
                { v: ALLOTMENT_GO.totalVehicles, l: 'MLAs in the GO' },
                { v: alreadyOwnCar, l: 'Already declared a car', gold: true },
                { v: noCarDeclared, l: 'Declared no car' },
                { v: multiCar, l: 'Declared 2+ cars' },
              ].map((s) => (
                <li key={s.l} className="bg-slate-50 dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                  <div className={`text-4xl font-black mb-2 ${s.gold ? 'text-brand-gold' : 'text-brand-dark dark:text-white'}`}>{s.v}</div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">{s.l}</div>
                </li>
              ))}
            </ul>
            <p className="text-sm text-slate-500 dark:text-slate-400 -mt-4">
              Affidavit figures cover the {withData.length} MLAs on the list with affidavit data, excluding the {cpiRows.length} CPI MLAs who declined. They count cars, SUVs and jeeps owned by the MLA, spouse and dependents.
            </p>

            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-10">
              <Users className="w-6 h-6 text-brand-gold" />
              Party-wise Breakdown
            </h2>
            <div className="flex flex-wrap gap-3 not-prose">
              {partyCounts.map(([party, count]) => (
                <span key={party} className="px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-black uppercase tracking-wider">
                  {PARTY_LABEL[party] || party}: <span className="text-brand-gold">{count}</span>
                </span>
              ))}
            </div>
            <p className="text-base">
              All {listedCount} entries in the GO annexure are counted, including the {cpiRows.length} CPI MLAs who later said they had declined.
              The ruling TVK accounts for most of the list. Opposition AIADMK general secretary Edappadi K. Palaniswami declined a car for himself but left
              the choice to his MLAs. Allies and smaller parties appear too, among them VCK’s L.E. Jothimani, whose request in the Assembly started the scheme.
            </p>

            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-10">
              <ShieldAlert className="w-6 h-6 text-brand-gold" />
              Who Said No
            </h2>
            <ul className="list-disc pl-6 space-y-2 text-base">
              <li><strong>DMK (59 MLAs):</strong> Leader of the Opposition Udhayanidhi Stalin wrote to the Assembly Secretariat declining on behalf of all 59, citing the government’s own statements about state debt, and asked that cars go only to MLAs whose affidavits show they need one.</li>
              <li><strong>CPI and CPI(M):</strong> Both Left parties, which support the TVK government from outside, refused the cars as a matter of party policy.</li>
              <li><strong>PMK:</strong> Two of the party’s four MLAs opted out.</li>
              <li><strong>Edappadi K. Palaniswami (AIADMK):</strong> Declined personally.</li>
            </ul>

            {/* CPI withdrawal */}
            {cpiRows.length > 0 && (
              <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800">
                <div className="flex items-start gap-4">
                  <AlertTriangle className="w-6 h-6 text-brand-gold flex-shrink-0 mt-1" />
                  <div className="text-base space-y-2">
                    <h3 className="text-lg font-black m-0 text-brand-dark dark:text-white">The CPI MLAs on the List</h3>
                    <p className="m-0">
                      The GO lists both CPI MLAs:{' '}
                      {cpiRows.map((r, i) => (
                        <React.Fragment key={r.entry.serial}>
                          {i > 0 && ' and '}
                          {r.mla ? <Link href={`/tn/mla/${r.mla.slug}`} className={linkCls}>{r.mla.name}</Link> : `the ${r.constituencyName} MLA`}
                          {` (${r.constituencyName}, serial ${r.entry.serial})`}
                        </React.Fragment>
                      ))}.
                      After the list was reported on 17 December, CPI state secretary M. Veerapandian said neither MLA had accepted a car and that reports
                      saying they had were false. He said legislature party leader T. Ramachandran had already written to the Assembly Secretariat declining
                      the vehicles, and that any CPI name still on the beneficiary list must be an administrative error.
                    </p>
                    <p className="m-0 text-slate-500 dark:text-slate-400">
                      We have marked both entries as <em>declined</em> in the table below. We have not found an official notice saying where these cars will go.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2 mt-10">
              <Car className="w-6 h-6 text-brand-gold" />
              What the Affidavits Show
            </h2>
            <p>
              The government says the scheme is mainly for first-time MLAs and those without the means to travel across their constituencies. The affidavits
              tell a mixed story: <strong>{alreadyOwnCar}</strong> of the opted-in MLAs on this list declared at least one car, and{' '}
              <strong>{noCarDeclared}</strong> declared none.
            </p>
            {topCarOwners.length > 0 && (
              <p>
                The largest declared car holdings on the list belong to{' '}
                {topCarOwners.map((r, i) => (
                  <React.Fragment key={r.entry.serial}>
                    {i > 0 && (i === topCarOwners.length - 1 ? ' and ' : ', ')}
                    {r.mla ? <Link href={`/tn/mla/${r.mla.slug}`} className={linkCls}>{r.mla.name}</Link> : `the ${r.constituencyName} MLA`}
                    {` (${r.constituencyName}, ${r.carCount} cars)`}
                  </React.Fragment>
                ))}.
              </p>
            )}
            {noCarRows.length > 0 && (
              <p className="text-base">
                MLAs on the list who declared no car:{' '}
                {noCarRows.map((r, i) => (
                  <React.Fragment key={r.entry.serial}>
                    {i > 0 && ', '}
                    {r.mla ? <Link href={`/tn/mla/${r.mla.slug}`} className={linkCls}>{r.mla.name}</Link> : `the ${r.constituencyName} MLA`}
                  </React.Fragment>
                ))}.
              </p>
            )}
            <p className="text-base">
              For our full analysis of every MLA’s cars, two-wheelers and commercial vehicles, read{' '}
              <Link href="/news/tn-mlas-cars-vehicles-analysis-2026" className="text-brand-gold font-bold hover:underline">Tamil Nadu MLAs and Their Cars: An Analysis of Election Affidavits</Link>.
            </p>
          </section>

          {/* Full list */}
          <section className="space-y-6">
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2">
              <ListChecks className="w-6 h-6 text-brand-gold" />
              Full List: MLAs Who Expressed Interest
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-400">
              Listed in the order of the GO annexure. Vehicle counts come from the MLA’s 2026
              election affidavit (self, spouse and dependents).
            </p>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-sm">
                <thead className="bg-brand-dark text-white">
                  <tr>
                    <th className="px-3 py-3 text-left font-black uppercase tracking-wider text-xs">#</th>
                    <th className="px-3 py-3 text-left font-black uppercase tracking-wider text-xs">MLA</th>
                    <th className="px-3 py-3 text-left font-black uppercase tracking-wider text-xs">Party</th>
                    <th className="px-3 py-3 text-left font-black uppercase tracking-wider text-xs">Constituency</th>
                    <th className="px-3 py-3 text-center font-black uppercase tracking-wider text-xs">Cars declared</th>
                    <th className="px-3 py-3 text-center font-black uppercase tracking-wider text-xs">All vehicles</th>
                    <th className="px-3 py-3 text-left font-black uppercase tracking-wider text-xs">Declared cars</th>
                  </tr>
                </thead>
                <tbody>
                  {districts.map((group) => (
                    <React.Fragment key={group.name + group.rows[0].entry.serial}>
                      <tr className="bg-brand-gold/10 dark:bg-slate-900">
                        <td colSpan={7} className="px-3 py-2 font-black uppercase tracking-widest text-xs text-brand-dark dark:text-brand-light-gold">
                          {group.heading}
                        </td>
                      </tr>
                      {group.rows.map((r) => {
                        const declined = r.entry.status === 'declined-after-listing';
                        return (
                          <tr key={r.entry.serial} className={`border-t border-slate-100 dark:border-slate-800 align-top ${declined ? 'opacity-70' : ''}`}>
                            <td className="px-3 py-3 font-bold text-slate-500">{r.serialLabel}</td>
                            <td className="px-3 py-3">
                              {r.mla ? (
                                <Link href={`/tn/mla/${r.mla.slug}`} className="font-bold text-brand-dark dark:text-white hover:text-brand-gold">{r.mla.name}</Link>
                              ) : (
                                <span className="font-bold">—</span>
                              )}
                              {declined && <div className="text-[11px] font-black uppercase tracking-wider text-brand-gold mt-1">Declined (see note)</div>}
                              {r.entry.note && !declined && <div className="text-[11px] text-slate-400 mt-1">{r.entry.note}</div>}
                            </td>
                            <td className="px-3 py-3 font-bold">{r.partyLabel}</td>
                            <td className="px-3 py-3">
                              {r.mla ? (
                                <Link href={`/tn/constituency/${r.mla.constituency_id.replace(/^CONSTITUENCY#/, '')}`} className="hover:text-brand-gold">{r.constituencyName}</Link>
                              ) : r.constituencyName}
                              <span className="text-xs text-slate-400"> ({r.entry.acNo})</span>
                            </td>
                            <td className="px-3 py-3 text-center font-black text-brand-dark dark:text-white">{r.hasAffidavitData ? r.carCount : '—'}</td>
                            <td className="px-3 py-3 text-center">{r.hasAffidavitData ? r.totalVehicles : '—'}</td>
                            <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                              {r.carModels.length > 0 ? r.carModels.slice(0, 4).join(', ') + (r.carModels.length > 4 ? ` +${r.carModels.length - 4} more` : '') : r.hasAffidavitData ? 'None' : 'Affidavit data not available'}
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Guidelines */}
          <section className="space-y-6">
            <h2 className="text-2xl font-black text-brand-dark dark:text-white flex items-center gap-2">
              <Info className="w-6 h-6 text-brand-gold" />
              Government Guidelines for Using the Car
            </h2>
            <p className="text-base">
              Paragraph 5 of the order sets out how the vehicles must be used, maintained, returned and retired. All MLAs and District Collectors are asked to follow these guidelines without any change.
            </p>
            <ol className="grid md:grid-cols-2 gap-4 not-prose">
              {VEHICLE_USAGE_GUIDELINES.map((g, i) => (
                <li key={g.clause} className="bg-slate-50 dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-black uppercase tracking-wider text-brand-gold mb-1">Rule {i + 1}</div>
                  <div className="font-black text-brand-dark dark:text-white mb-1">{g.title}</div>
                  <p className="text-sm m-0 text-slate-600 dark:text-slate-300 leading-relaxed">{g.detail}</p>
                </li>
              ))}
            </ol>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              The order also books the expenditure under account head {ALLOTMENT_GO.accountHead} as a “New Service”. It will be paid as an advance from the
              Contingency Fund and placed before the Assembly for approval in the next supplementary demand. Separately, revised Travelling Allowance Rules
              notified in October 2026 cap the purchase cost of an MLA’s vehicle at ₹15 lakh (₹26 lakh for ministers and senior office-bearers).
            </p>
          </section>

          {/* About the source */}
          <section className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-300 space-y-2">
            <h3 className="text-base font-black m-0 text-brand-dark dark:text-white">About this data</h3>
            <p className="m-0">The list and guidelines are transcribed from the Tamil text of Assembly Secretariat Order No. {ALLOTMENT_GO.orderNo} ({ALLOTMENT_GO.orderDate}), signed by the Deputy Secretary, Legislative Assembly Secretariat, Chennai (order pages 2–4 and annexure pages 6–13). Media reports put the contract at ₹15.86 crore; we use the {ALLOTMENT_GO.sanctionedTotalShort} sanctioned in the order. Corrections made while transcribing:</p>
            <ul className="m-0 pl-5 list-disc space-y-1">
              <li>Serial no. 102 (Manamadurai) is printed with constituency number 157, which belongs to Bhuvanagiri (serial no. 93). Manamadurai is AC 187, which we used.</li>
              <li>Serials 75–79 appear under a misprinted heading; their constituencies are in Coimbatore district.</li>
            </ul>
            <p className="m-0">Inclusion in the list means the MLA expressed interest. It does not confirm that the MLA has received a car.</p>
          </section>

          <section className="bg-brand-gold/5 dark:bg-slate-900/60 rounded-[40px] p-8 md:p-12 border border-brand-gold/10 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <Link href="/tn/vehicles" className="block text-sm font-black text-brand-dark dark:text-white hover:text-brand-gold transition-colors uppercase tracking-widest py-2 border-b-2 border-brand-gold w-fit">Explore The Data</Link>
              <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed italic">
                See what every MLA drives on the <Link href="/tn/vehicles" className="font-bold text-brand-gold hover:text-brand-dark dark:hover:text-white underline underline-offset-2">interactive vehicles dashboard</Link>, or read our{' '}
                <Link href="/news/tn-mlas-cars-vehicles-analysis-2026" className="font-bold text-brand-gold hover:text-brand-dark dark:hover:text-white underline underline-offset-2">affidavit analysis of MLAs’ cars</Link>.
              </p>
            </div>
            <div className="flex flex-col justify-end items-end gap-4">
              <SocialShare url={shareUrl} title={TITLE} />
            </div>
          </section>

          <section className="mt-8 pt-12 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center gap-4">
            <h3 className="text-2xl font-black text-brand-dark dark:text-white uppercase tracking-tight mb-2">Dig deeper</h3>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link href="/tn/vehicles" className="group bg-brand-dark dark:bg-slate-900 border border-transparent dark:border-slate-700 text-white px-8 py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-sm flex items-center gap-4 hover:bg-black dark:hover:bg-slate-800 transition-all shadow-xl hover:shadow-brand-gold/20">
                MLA Vehicles Dashboard
                <ChevronRight className="group-hover:translate-x-2 transition-transform text-brand-gold" />
              </Link>
              <Link href="/news/tn-mlas-cars-vehicles-analysis-2026" className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-brand-dark dark:text-white px-8 py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-sm flex items-center gap-4 hover:border-brand-gold transition-all">
                MLA Cars Analysis
                <ChevronRight className="group-hover:translate-x-2 transition-transform text-brand-gold" />
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
