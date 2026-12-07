// frontend/src/types/index.ts

export type ProvenanceType = "verified" | "unverified" | "synthetic";

export interface Competitor {
  name: string;
  description: string;
  strengths: string[];
  weaknesses: string[];
  verification_status: string;
  source_tag: string;
  source_url?: string | null;
  dataset_match?: boolean;
}

export interface Suggestion {
  title: string;
  description: string;
  estimated_cost: string;
  timeline: string;
  priority: string;
  source_url?: string | null;
  retrieval_date?: string | null;
}

export interface Risk {
  title: string;
  severity: string;
  mitigation: string;
  risk_origin: string;
  source_url?: string | null;
  retrieval_date?: string | null;
}

export interface DealbreakerCheck {
  check_name: string;
  passed: boolean;
  diagnostic_message: string;
}

export interface DecisionVerdict {
  verdict: "Proceed" | "Proceed with changes" | "Rethink";
  verdict_reason: string;
  top_factors_for: string[];
  top_factors_against: string[];
  dealbreaker_checks: DealbreakerCheck[];
}

export interface Outline {
  problem: string;
  solution: string;
  target_market: string;
  revenue_model: string;
  key_activities: string[];
}

export interface USP {
  statement: string;
  tags: string[];
}

export interface Precedent {
  name: string;
  category: string;
  status: string;
  city?: string;
  reason?: string;
  rag_narrative: string;
  similarity: number;
  match_badge: string;
  provenance: ProvenanceType | string;
}

export interface DatasetGroundingSummary {
  total_rows_scanned?: number;
  same_industry_peers?: number;
  verified_peers_count?: number;
  unverified_peers_count?: number;
  peer_survival_rate?: string;
  confidence_level?: string;
  has_limited_evidence?: boolean;
  unverified_notice?: string | null;
}

export interface ResearchSource {
  title: string;
  url: string;
}

export interface ScoreFactor {
  key: string;
  label: string;
  weight: number;
  score: number;
  detail: string;
}

export interface ProjectionMonth {
  month: number;
  customers: number;
  revenue: number;
  costs: number;
  net: number;
  cash: number;
}

export interface ReportMetrics {
  feasibility_score?: number;
  score_breakdown?: ScoreFactor[];
  survival_rate_p0?: string;
  ltv_cac_ratio?: number | string;
  ltv_formatted?: string;
  cac_formatted?: string;
  payback_months?: number | null;
  gross_margin_pct?: number;
  breakeven_months?: string;
  breakeven_month_value?: number;
  operating_breakeven_month?: number | null;
  runway_months?: number | null;
  funding_gap?: number;
  funding_gap_formatted?: string;
  launch_readiness?: string;
  asset_weight?: string;
  market_timing?: string;
  market_timing_notes?: string[];
  working_capital_drag?: string | null;
  usd_currency_burn_risk?: string | null;
  currency?: "PKR" | "USD";
  fx_rate_pkr_per_usd?: number;
  budget_formatted?: string;
  revenue_12m?: number;
  revenue_12m_p50?: string;
  net_profit_12m?: string;
  net_profit_12m_value?: number;
  tam?: number;
  sam?: number;
  som?: number;
  tam_formatted?: string;
  sam_formatted?: string;
  som_formatted?: string;
  monthly_projection?: ProjectionMonth[];
  assumptions_used?: Record<string, string | number>;
  dealbreakers?: Record<string, boolean>;
  top_factors_for?: string[];
  top_factors_against?: string[];
  [key: string]: unknown;
}

export interface ReportInput {
  idea: string;
  industry: string;
  industry_detected?: boolean;
  budget_range: string;
  budget_assumed?: boolean;
  location: string;
  target_market: string;
}

export interface IdeaAnalysisReport {
  analysis_id?: string;
  created_at?: string;
  synthesis_mode?: "llm" | "offline";
  name: string;
  tagline: string;
  logo_url: string;
  detected_sector: string;
  target_location: string;
  feasibility_score?: number;
  plain_english_summary?: string;
  decision_verdict?: DecisionVerdict;
  usp: USP;
  outline: Outline;
  competitors: Competitor[];
  metrics: ReportMetrics;
  suggestions: Suggestion[];
  risks: Risk[];
  sources?: ResearchSource[];
  retrieval_date?: string | null;
  live_research_status?: string | null;
  retrieved_precedents: Precedent[];
  dataset_grounding_summary: DatasetGroundingSummary;
  consistency_passed: boolean;
  input?: ReportInput;
}

export interface InvestorProfile {
  id: string;
  business_name: string;
  investor_name: string;
  firm_type?: string;
  ticket_size?: string;
  focus_sectors?: string[] | string;
  location?: string;
  team?: string[] | string;
  thesis?: string;
  website?: string;
  email?: string;
  /** True when the server withheld contact details (shared once the investor accepts an intro). */
  contact_hidden?: boolean;
  created_at?: string;
  /** Simulated network member (sample data, replies are generated). */
  synthetic?: boolean;
  category?: string;
  category_label?: string;
  stage?: string[];
  ticket_min_usd?: number;
  ticket_max_usd?: number;
  portfolio?: string[];
  loves?: string[];
  red_flags?: string[];
  response_days?: number;
  dilutive?: boolean;
}

export interface FitBreakdown {
  key: string;
  label: string;
  score: number;
  weight: number;
}

export interface IndicativeTerms {
  type: string;
  amount_usd: number;
  amount: string;
  summary: string;
  equity_pct?: number;
  pre_money?: string;
  post_money?: string;
  note?: string;
}

export interface InvestorMatch {
  investor_id: string;
  fit: number;
  verdict: "meeting" | "conditional" | "pass";
  verdict_label: string;
  strengths: string[];
  concerns: string[];
  terms: IndicativeTerms | null;
  investor: InvestorProfile;
}

export interface PitchEvaluation extends Omit<InvestorMatch, "investor"> {
  breakdown: FitBreakdown[];
  questions: string[];
  ask_usd: number;
  reply: string;
  simulated: boolean;
  investor: InvestorProfile;
}

export interface IntroRequest {
  id: string;
  investor_id?: string | null;
  investor_email?: string | null;
  /** Investor contact is withheld until they accept. */
  contact_hidden?: boolean;
  founder_name: string;
  founder_email: string;
  startup_name: string;
  message: string;
  preferred_slot?: string;
  report_share_id?: string | null;
  status: "pending" | "accepted" | "declined";
  created_at?: string;
  simulated?: boolean;
  fit?: number;
  reply?: string;
  replied_at?: string;
}

export interface DealListing {
  id: string;
  analysis_id?: string;
  name: string;
  title?: string;
  tagline?: string;
  summary: string;
  founder_name?: string;
  founder_email?: string;
  industry: string;
  city: string;
  success_probability?: number;
  probability?: number;
  investability_score?: number;
  budget_required?: string;
  created_at?: string;
  synthetic?: boolean;
}

export interface TalentProfile {
  id: string;
  name: string;
  primary_skills: string[];
  compatibility_score: number | null;
  portfolio_url?: string;
  created_at?: string;
  is_recommended_match?: boolean;
  matched_skills?: string[];
  synthetic?: boolean;
  role?: string;
  years?: number;
  monthly_rate_pkr?: number;
  equity?: string;
  details: {
    headline?: string;
    location?: string;
    experience_level?: string;
    availability?: string;
    email?: string;
    bio?: string;
  };
}
