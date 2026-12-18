export interface DistrictResponse {
  id: string;
  name: string;
  slug?: string;
  total_constituencies?: number;
  image_url?: string;
  representatives?: DistrictRepresentative[];
}

export interface DistrictStatYear {
  year: number;
  total_electors: number;
  male?: number;
  female?: number;
  third_gender?: number;
}

export interface DistrictRepresentative {
  name: string;
  person_id: string;
}

export interface DistrictInChargeMinister {
  name: string;
  candidate_id: string;
}

export interface DistrictDetailResponse {
  id: string;
  name: string;
  description?: string;
  total_constituencies?: number;
  image_url?: string;
  stats: DistrictStatYear[];
  representatives?: DistrictRepresentative[];
  inChargeMinisters?: DistrictMLA[];
}

export interface DistrictMLA {
  name: string;
  age: number | null;
  slug: string;
  constituency: string;
  constituencyId: string;
  candidateId?: string;
  party: string;
  partyShort: string;
  partyColor?: string;
  partyColorText?: string;
  partyColorBorder?: string;
  partyLogoUrl?: string;
  assets: number | null;
  formattedAssets: string;
  image_url?: string | null;
  isFresher?: boolean;
  gender?: string;
  education?: string;
  margin?: number | null;
  votes?: number | null;
  is_resigned?: boolean;
  is_deceased?: boolean;
}

export interface DistrictInsights {
  averageAge: number | null;
  youngestMla: DistrictMLA | null;
  oldestMla: DistrictMLA | null;
  richestMla: DistrictMLA | null;
  highestMarginMla: DistrictMLA | null;
  highestVotesMla: DistrictMLA | null;
  dominantParty: {
    party: string | null;
    seats: number;
    totalSeats: number;
    tied?: boolean;
  } | null;
  genderSplit: {
    male: number;
    female: number;
    other: number;
    unknown: number;
  };
  educationSummary: {
    topCategory: string | null;
    count: number;
    breakdown: { label: string; count: number }[];
  } | null;
  fresherVsRepeat: {
    fresher: number;
    repeat: number;
    unknown: number;
  };
}


export interface DistrictInsightsResponse {
  insights: DistrictInsights;
  mlas: DistrictMLA[];
}

export interface ConstituencyResponse {
  id: string;
  name: string;
  slug?: string;
  district_id: string;
  type: string;
}

export interface PartyObj {
  id: string;
  name: string | null;
  short_name?: string | null;
  logo_url?: string | null;
  color_bg?: string | null;
  color_text?: string | null;
  color_border?: string | null;
}

export interface WinnerHistoryRecord {
  year: number;
  winner: string;
  profile_pic?: string | null;
  party: PartyObj;
  margin: number;
  person_id?: string;
  slug?: string;
  district_name?: string;
  district_id?: string;
  education?: string;
  profession?: string;
  total_assets?: number;
  criminal_cases?: number;
  total_contested?: number;
  total_wins?: number;
  win_rate?: number;
  age?: number;
  is_resigned?: boolean;
  is_deceased?: boolean;
}

export interface ConstituencyStatYear {
  year: number;
  total_electors: number;
  total_votes_polled: number;
  poll_percentage: number;
  male?: number;
  female?: number;
  third_gender?: number;
}

export interface ConstituencyWinnerHistoryResponse {
  constituency: string;
  district_name?: string;
  district_id?: string;
  history: WinnerHistoryRecord[];
  stats: ConstituencyStatYear[];
}

export interface PersonDetail {
  person_id: string;
  name: string;
  image_url?: string | null;
  education?: string;
  profession?: string;
  age?: number;
  gender?: string;
  social_profiles?: {
    email?: string;
    facebook?: string;
    twitter?: string;
    instagram?: string;
  };
  district_representatives?: {
    id: string;
    name: string;
  }[];
}

export interface ElectionHistoryRecord {
  year: number;
  constituency: string;
  party: string;
  party_logo_url?: string;
  party_color_bg?: string;
  party_color_text?: string;
  party_color_border?: string;
  winner: boolean;
  results_declared?: boolean;
  district_name?: string;
  margin?: number | null;
  margin_percent?: number | null;
  assets?: string | number;
  is_resigned?: boolean;
  is_deceased?: boolean;
}

export interface WinRate {
  total_contested: number;
  total_wins: number;
  win_rate: number;
}

export interface AssetGrowthRecord {
  year: number;
  assets: number;
  growth_percent: number | null;
}

export interface VoteTrendRecord {
  year: number;
  votes: number;
  vote_percent: number | null;
}

export interface IncomeGrowthRecord {
  year: number;
  income: number;
  growth_percent: number | null;
}

export interface CriminalCaseRecord {
  year: number;
  cases: number;
}

export interface MarginTrendRecord {
  year: number;
  margin: number;
  margin_percent: number | null;
}

export interface ElectionExpenseRecord {
  year: number;
  amount: number;
  growth_percent: number | null;
}

export interface MLAAnalytics {
  win_rate: WinRate;
  asset_growth: AssetGrowthRecord[];
  vote_trend: VoteTrendRecord[];
  margin_trend: MarginTrendRecord[];
  income_growth: IncomeGrowthRecord[];
  criminal_case_trend: CriminalCaseRecord[];
  election_expenses_trend: ElectionExpenseRecord[];
  itr_history?: Record<string, Record<string, number>> | null;
  gold_assets?: any | null;
  silver_assets?: any | null;
  vehicle_assets?: any | null;
  land_assets?: any | null;
  asset_breakup?: any | null;
}

export interface MLAProfileResponse {
  person: PersonDetail;
  history: ElectionHistoryRecord[];
  analytics: MLAAnalytics;
}

export interface MLAListItem {
  person_id: string;
  slug: string;
  name: string;
  constituency: string;
  constituency_id: string;
  party: string;
  party_logo_url?: string;
  party_color_bg?: string;
  party_color_text?: string;
  party_color_border?: string;
  period: string;
  image_url?: string;
  education?: string;
  is_resigned?: boolean;
  is_deceased?: boolean;
}

export interface MLAListResponse {
  mlas: MLAListItem[];
  total: number;
}

export interface MLAVehicleItem extends MLAListItem {
  district?: string;
  vehicle_assets?: any;
  asset_breakup?: any;
  current_position?: string;
}

export interface MLAVehicleResponse {
  mlas: MLAVehicleItem[];
  total: number;
}
export interface CandidateHistoryRecordShort {
  year: number;
  constituency: string;
  party: string;
  winner: boolean;
}

export interface CandidateHistoryResponse {
  person_id: string;
  history: CandidateHistoryRecordShort[];
}

export interface ElectionResponse {
  id: string;
  year: number;
  type: string;
  category: string;
}

export interface MinisterItem {
  candidate_id: string;
  person_id: string;
  name: string;
  designation: string;
  portfolios: string[];
  profile_pic: string;
  constituency?: string;
  constituency_id?: string;
  party?: string;
  party_logo_url?: string;
  party_color_bg?: string;
  party_color_text?: string;
  party_color_border?: string;
  representative_districts?: { name: string; slug: string }[];
}

export interface MinistryHistoryRecord {
  id: string;
  person_id: string;
  candidate_id: string;
  portfolio_names: string[];
  designation: string;
  chief_minister: string;
  government: string;
  start_date: string;
  end_date: string | null;
  duration: number | null;
  reason_for_end: string | null;
  is_additional_charge: boolean;
  cabinet_event: string;
  cabinet_id: string;
  notes: string | null;
  created_at?: number;
  updated_at?: number;
}

export interface PortfolioHistoryRecord {
  id: string;
  portfolio_name: string;
  minister_id: string;
  start_date: string;
  end_date: string | null;
  duration: number | null;
  previous_minister: string | null;
  next_minister: string | null;
  cabinet_event: string;
  event_type?: string | null;
  reason_for_change: string | null;
  government: string;
  cabinet?: string;
  chief_minister: string;
  created_at?: number;
  updated_at?: number;
}

export interface DepartmentHistoryRecord {
  id: string;
  department_name: string;
  minister_id: string;
  start_date: string;
  end_date: string | null;
  duration?: number | null;
  parent_department?: string | null;
  child_department?: string | null;
  change_type: string | null;
  event_type?: string | null;
  reason_for_change?: string | null;
  government: string;
  chief_minister: string;
  cabinet?: string;
  cabinet_event: string;
  notes?: string | null;
  created_at?: number;
  updated_at?: number;
}
export interface ExpenditureCategory {
  category_id: string;
  category_name: string;
  display_category_name: string;
  expenditure_group: string;
  amount_rs?: number;
  amount_lakh?: number;
  amount_crore?: number;
  ratio_of_total_pct?: number;
  ratio_of_general_propaganda_pct?: number;
  source_section: string;
  reported_or_calculated: 'REPORTED' | 'NOT_DISCLOSED';
}

export interface ExpenditureReport {
  PK: string;
  SK: string;
  entity_type: string;
  party_id: string;
  party_short: string;
  party_full: string;
  election_id: string;
  year: number;
  election_type: string;
  election_category: string;
  state_id: string;
  report_scope: string;
  reported_total_rs?: number;
  general_propaganda_rs?: number;
  candidate_expenditure_rs?: number;
  calculated_category_total_rs: number;
  reconciliation_difference_rs?: number;
  source_type: string;
  data_quality_note: string;
  categories?: ExpenditureCategory[];
}
