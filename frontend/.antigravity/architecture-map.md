# KnowYourMLA Architecture Map

This map provides a high-level overview of the KnowYourMLA project structure, making it easy for developers and AI to understand the relationship between different layers of the application.

## 1. App Route Map
- `/tn` → **State Home:** Overview of districts and entry point to TN analytics.
- `/tn/districts/[slug]` → **District Detail:** List of constituencies and district-level electorate stats.
- `/tn/mla/list` → **MLA Search:** Statewide searchable and filterable list of all MLAs.
- `/tn/mla/[slug]` → **MLA Profile:** Deep dive into a specific candidate's history, assets, and performance.
- `/tn/constituency/[slug]` → **Constituency Detail:** Historical winner data, electorate trends, and Polling Station Intelligence summary.
- `/tn/booths` → **Statewide Polling Station Directory:** Searchable directory and electoral footprint across all 74,893 booths and 234 ACs.
- `/tn/booths/[constituency-slug]` → **Constituency Booth Dashboard:** Granular booth-level roster, ECI demarcations, and voting analytics.
- `/tn/booths/[constituency-slug]/[station-slug]` → **Polling Station Deep Dive:** Specific booth demarcation, facilities, voter share bars, and adjacent booth navigation.
- `/parties` → **Parties Index:** List of all political parties with filter options.
- `/parties/[slug]` → **Party Dashboard:** Comprehensive analytics, candidate roster, and election performance for a party.

## 2. Page Type Taxonomy
- **List Pages:** `/tn`, `/tn/mla/list`, `/parties`, `/tn/booths`. Focus on navigation, filtering, and high-level summaries.
- **Detail Pages:** `/tn/mla/[slug]`, `/tn/constituency/[slug]`, `/tn/districts/[slug]`, `/tn/booths/[constituency-slug]/[station-slug]`. Focus on specific entity data and deep insights.
- **Analytics Dashboards:** `/parties/[slug]`, `/tn/booths/[constituency-slug]`. Data-heavy pages with multiple charts, tables, and filtered views.

## 3. Component Responsibility Map
- **UI Primitives (`/components/ui`):** Functional, style-only components (`Badge`, `PartyBadge`, `SectionHeader`).
- **SEO Layer (`/components/seo`):** Components that inject metadata, schema, or SEO-optimized content blocks (`BreadcrumbSchema`, `FAQSection`).
- **Feature Components (`/components/`):** Business-logic heavy components tied to specific entities (MLA, Party, Polling Stations).
  - Polling Station Components: `ConstituencyPollingStationSection.tsx`, `ConstituencyDirectoryTable.tsx`, `PollingStationTable.tsx`, `CandidateComparisonSelector.tsx`, `WinnerFilterCards.tsx`.
- **Layout Layer (`/components/layout`):** Navigation, footer, and structural wrappers.

## 4. Data Layer Architecture
- **Consumer:** Next.js Page (Server Component).
- **Service Layer:** `services/api.ts` (Aggregates and fetches data), `lib/services/polling-station.service.ts` (Dedicated polling station service).
- **Repositories (`/lib/repositories/`):** DynamoDB data access (`polling-station.repository.ts`, `polling-result.repository.ts`).
- **Types:** Defined in `types/models.ts` and `types/api.ts`.

## 5. SEO & Metadata Layer
- **Logic:** `lib/seo/metadata.ts` (Builds Metadata objects).
- **Paths:** `lib/seo/breadcrumbs.ts` (Standardizes navigation paths).
- **Schemas:** `lib/seo/jsonld.ts` (Generates JSON-LD for Search Engines).

## 6. Reusable UI Patterns
- **Cards:** `DistrictCard`, `PartyCard`, `CandidateMiniCard`.
- **Tables:** `HistoryTable`, `IncomeDetailsTable`.
- **Charts:** `AssetChart`, `VoteTrendChart`, `MarginTrendChart` (from `AnalyticsCharts.tsx`).
- **Widgets:** `MetricWidgets.tsx` (Attendance, Questions), `ElectionExpensesWidget`.
- **Layouts:** `CoverImage` (Hero), `SectionNav` (Sticky local navigation).
- **Fallbacks & Requests:** `PollingStationFallback`, `PollingRequestModal` (booth-level data availability fallback and request modal).

## 7. Caching & ISR Strategy
- **Persistent Data Layer:** All expensive DynamoDB aggregations and queries in `lib/services/` (e.g. `getPollingStationResults`, `getMLAProfile`, `getPartyAnalytics`) are wrapped in `unstable_cache` with a 24h (`86400`) TTL and granular cache tags.
- **Page-Level ISR:** All public detail and listing routes export `revalidate = 86400` to enable edge CDN caching on Vercel and eliminate repeated serverless CPU execution.
- **Dynamic Preview / OG Images:** Social-preview image generation (`opengraph-image.tsx` and `/og/...` route handlers) export `revalidate = 86400` so that Satori/Resvg WASM rendering runs once and caches at the edge.
