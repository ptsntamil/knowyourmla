# KnowYourMLA Page Blueprints

This document defines the recommended structure and composition for the primary page types in the KnowYourMLA project. All new pages should follow these blueprints to maintain a consistent user experience and SEO performance.

## 1. District Page Blueprint
**Purpose:** Provide an overview of a district's political landscape.

### Required Structure:
1.  **Metadata:** `generateMetadata` using `buildMetadata`.
2.  **BreadcrumbSchema:** Standardized path (Home > TN > District Name).
3.  **ItemListSchema:** List of constituencies in the district.
4.  **CoverImage (Hero):** Title (`[Name] District`) and subtitle (constituent count).
5.  **SEOIntro:** `h1` and summary paragraph.
6.  **AnswerSnippet:** High-level FAQ snippet (MLA count, voter population).
7.  **Main Content:**
    - Left Column (2/3): `ConstituencyList`.
    - Right Column (1/3): `District Electorate` card (Progress bars for Male/Female/Others).
8.  **FAQSection:** 4-5 district-specific questions.

## 2. MLA Profile Page Blueprint
**Purpose:** Deliver a high-density, data-rich political biography.

### Required Structure:
1.  **Metadata:** Name, Title (MLA/Candidate), Constituency, and Party.
2.  **Schema:** `PersonSchema`.
3.  **BreadcrumbSchema:** Context-aware path (Home > TN > District > Constituency > Name).
4.  **MLAHeader:** High-density profile card with facts (Gold, Land, Vehicles, Criminal cases) and **CandidateSocialLinks**.
5.  **SEOIntro:** `h1` and intro summary.
6.  **AnswerSnippet:** Quick identification (Who is [Name]?).
7.  **Performance Metrics Section:**
    - `AssetChart`, `VoteTrendChart`, `MarginTrendChart`.
8.  **Historical Records:** `HistoryTable`.
9.  **Financial Details:** `IncomeDetailsTable`.
10. **Insights Aside:** Quick tips and internal links to constituency/party.
11. **FAQSection:** Profile-specific questions.

## 3. Party Dashboard Blueprint
**Purpose:** Aggregate party-wide candidate data and election performance.

### Required Structure:
1.  **Metadata:** Party Name, Short Name, and TN context.
2.  **PartyHero:** Party logo, name, and high-level summary cards.
3.  **ElectionFilter:** Sticky year/all-elections toggle.
4.  **SectionNav:** Sticky local navigation (Overview, Insights, Trends, Analytics, Candidates).
5.  **SEOIntro & AnswerSnippet:** Focused on party strength and candidate count.
6.  **Performance Overview:** `PartySummaryStats`.
7.  **Key Insights:** `PartyKeyInsights` (Crorepatis, Criminal records, Education).
8.  **Trends Section:** `PartyTimelineCharts` (Growth over time).
9.  **Demographic Tabs:** `PartyAnalyticsTabs` (Education, Gender, Asset breakdown).
10. **Candidate Roster:** `PartyElectionView`.
11. **FAQSection:** Party-specific questions.

## 4. Constituency Detail Blueprint
**Purpose:** Show historical data and electorate trends for a specific seat.

### Recommended Structure:
1.  **Metadata & Schema:** `BreadcrumbSchema`, `ItemListSchema` (for winner history).
2.  **CoverImage:** Seat name and district context.
3.  **SEOIntro:** `h1` and historical summary.
4.  **Main Content:**
    - `ConstituencyMap` (if available).
    - `HistoryTable` (Winner history over the years).
    - `ElectorateStats` (Gender-wise breakdown).
5.  **FAQSection:** Seat-specific questions.

## 5. Election Results Page Blueprint
**Purpose:** Provide analytics and seat-wise results for a specific election year.

### Required Structure:
1.  **Metadata:** `generateMetadata` (Year, Summary, Party results).
2.  **BreadcrumbSchema:** Context-aware path (Home > TN > Elections > [Year]).
3.  **CoverImage (Hero):** 
    - `title`: `${stateName} Election ${year}`
    - `subtitle`: `summarySentence` (fetched from service).
    - `children`: `ElectionHero` (rendering ONLY breadcrumbs).
4.  **Main Content:**
    - `ElectionSnapshotCards`: Row of cards with major outcomes.
    - `Charts Section`: `SeatsByPartyChart` and `VoteShareChart` in a 2-column grid.
    - `Results Table`: `ConstituencyResultsTable` (searchable/sortable).
5.  **FAQSection:** Election-specific questions.

## 6. General SEO Page Blueprint
**Purpose:** Use for any new indexable content pages.

### Template:
```tsx
export default async function GenericPage() {
  return (
    <div className="min-h-screen bg-page-bg">
      <BreadcrumbSchema items={...} />
      <CoverImage title="..." subtitle="..." >
         <Breadcrumbs />
      </CoverImage>
      <main className="max-w-7xl mx-auto px-4 py-16 space-y-16">
        <SEOIntro h1="..." intro="..." />
        <AnswerSnippet question="..." answer="..." />
        {/* Page specific sections */}
        <div className="pt-16 border-t border-slate-100">
           <FAQSection faqs={...} />
        </div>
      </main>
    </div>
  )
}
```

## 7. Hero & Header Standards (Critical)
To avoid vertical spacing breakage between the navbar, hero, and main content:

- **Use `CoverImage` props for text**: Always pass the primary page title to `title` and the summary to `subtitle`.
- **Reserve `children` for overlays**: Use the `children` slot *only* for secondary UI elements like breadcrumbs, stats pills, or tags.
- **NEVER duplicate titles**: Avoid rendering a separate `h1` or summary paragraph inside the `children` of `CoverImage` if they are already provided via props.
- **Padding consistency**: Use `main.max-w-7xl.mx-auto.px-4.py-20.space-y-32` for the main content area immediately following a hero to ensure balanced negative space. Responsive padding (`px-4 md:px-6`) should be consistent across all major pages.

## 8. Election Dashboard Blueprint (Live/2026)
**Purpose:** Provide real-time tracking, candidate comparisons, and party insights for an upcoming/live election.

### Required Structure:
1.  **Metadata:** `generateMetadata` focused on "Election 2026", "Candidate List", and "Live Updates".
2.  **BreadcrumbSchema:** (Home > TN > Elections > [Year] > Dashboard).
3.  **ElectionNavTabs:** Sticky horizontal navigation (Dashboard, Candidates, Parties, Insights).
4.  **Hero Section:** `title` and `subtitle` identifying the election cycle.
5.  **Main Content Grid:**
    - `SpecialFocusCandidates`: High-profile candidate tracking.
    - `InsightsPreview`: Card-based overview of criminal records, assets, etc.
    - `PartyPreview`: Party-wise candidate distribution.
    - `ConstituencyPreview`: Featured seats/districts.
6.  **Candidate Directory**: Filterable list with **numbered pagination** (50 items/page).
7.  **Antigravity Branding:** Mandatory footer block.

## 9. Polling Station Directory Blueprint (`/tn/booths`)
**Purpose:** Statewide directory and electoral footprint across all 74,893 designated booths and 234 ACs.

### Required Structure:
1.  **Metadata:** `generateMetadata` with canonical `https://knowyourmla.info/tn/booths`.
2.  **BreadcrumbSchema:** (Home > TN > Polling Stations).
3.  **Hero Header:** `TAMIL NADU POLLING STATION INTELLIGENCE` with gold glow and status pills.
4.  **Statewide KPI Strip:** Total ACs (234), Total Booths (74,893), Electors (~5.73 Cr), Votes Polled (~4.88 Cr), Turnout (85.17%), Form 20 Status.
5.  **Statewide Insights:** High turnout agrarian districts, infrastructure scale, and urban vs rural dynamics.
6.  **ConstituencyDirectoryTable:** Client-side searchable, filterable (District, Category), sortable directory linking to `/tn/booths/[slug]` and `/tn/constituency/[slug]`.
7.  **Data Integrity Standards:** Explaining ECI demarcations, Rule 56C Form 20 verification, and prohibition of aggregate inference.
8.  **FAQSection:** 5 statewide infrastructure FAQs with JSON-LD schema.

## 10. Constituency Booth Dashboard Blueprint (`/tn/booths/[constituency-slug]`)
**Purpose:** Granular booth roster, ECI demarcations, and voting analytics for a specific constituency.

### Required Structure:
1.  **Metadata:** Context-aware title, description, and canonical.
2.  **BreadcrumbSchema:** (Home > TN > Polling Stations > [Constituency Name]).
3.  **Hero Header:** AC Number, PC Name, and Category badge with back link.
4.  **KPI Cards:** Total Polling Stations, Total Electors (verified), Total Votes Polled (verified), Overall Turnout (verified).
5.  **Advisory Notice:** Explaining ECI demarcation rationalization and cross-election concordance limits.
6.  **PollingStationInsights:** Evidence-based insights (strongholds, turnout highlights).
7.  **ClientPollingView & PollingStationTable:** Searchable booth directory linking to individual booth pages (`station-[number]`).
8.  **PollingStationFAQ:** Constituency-specific FAQ section with JSON-LD schema.

## 11. Individual Polling Station Intelligence Blueprint (`/tn/booths/[constituency-slug]/[station-slug]`)
**Purpose:** Granular booth-level Form 20 EVM vote tallies, verified candidate names and party affiliations, ECI facility details, and statutory revenue demarcations.

### Required Structure:
1.  **Metadata:** `generateMetadata` with query-free canonical `https://knowyourmla.info/tn/booths/[slug]/station-[number]`, context-aware title, description, and OpenGraph tags.
2.  **Structured Data:** `BreadcrumbSchema` (Home > TN > Polling Stations > Constituency > Booth N), `WebPage` schema, and `Dataset` schema (Form 20 EVM result data).
3.  **Hero Header:** Prominent heading (`POLLING STATION N – [Building Name]`), AC number, PC name, category badge, postal PIN, and back link to `/tn/booths/[slug]`.
4.  **Horizontal Election Selector:** Year switcher (e.g. 2026, 2021, 2016, 2011) highlighting active election cycle with `?year=[year]`.
5.  **Statutory Demarcation Notice:** Periodic ECI booth rationalisation and concordance advisory box.
6.  **KPI Metrics Strip:** Total Votes Polled, Valid Votes, Voter Turnout (or `"Not available"` if electors missing; never `"Awaited"`), Winning Margin (votes & %), NOTA Votes.
7.  **Candidate Results Breakdown Table:**
    - Verified candidate full names (Priority: Candidate Master relationship → Election-specific mapping → `"Candidate name unavailable"` fallback; zero internal ID leaks).
    - Political party with badge and logo.
    - Votes received.
    - Vote share percentage `(Candidate Votes / Valid Votes) * 100` with visual progress bar.
    - Booth Winner badge (`bg-brand-green`) and Runner-up badge (`bg-amber-100`).
    - Candidate profile links to `/tn/mla/[personId]` when available.
    - Separate NOTA row.
    - **Prohibition:** No invalid contribution column.
8.  **Facility Details & Demarcations:**
    - Building category, location, postal pincode, facing, wing/portion, room designation.
    - Electoral areas served: revenue village badges, ward numbers, locality/streets, door ranges.
9.  **Data Sources & Calculation Methodology:** Transparent section detailing ECI Demarcation Handbooks, Rule 56C Form 20 Final Result Sheets, mathematical formulas, and rationalisation caveats.
10. **Strict Adjacent Navigation:** Previous Booth, All Booths in Constituency, and Next Booth links preserving election year context.
