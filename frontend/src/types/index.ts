// frontend/src/types/index.ts

export type ProvenanceType = "verified" | "unverified" | "synthetic";

export interface Competitor {
  name: string;
  description: string;
  strengths: string[];
  weaknesses: string[];
  verification_status: "Verified" | "Unverified" | "Unverified - Name Collision" | "Indirect Alternative" | "Do-Nothing Habit";
  source_tag: string;
  source_url?: string | null;
  dataset_match?: boolean;
}

export interface Suggestion {
  title: string;
  description: string;
  estimated_cost: string;
  timeline: string;
  priority: "P1" | "P2" | "P3";
  source_tag?: string;
  source_url?: string | null;
  retrieval_date?: string | null;
}

export interface Risk {
  title: string;
  severity: "High" | "Medium" | "Low";
  mitigation: string;
  risk_origin: string;
  source_tag?: string;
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
  rag_narrative: string;
  similarity: number;
  match_badge: string;
  provenance: ProvenanceType;
}

export interface DatasetGroundingSummary {
  total_rows_scanned: number;
  same_industry_peers: number;
  verified_peers_count: number;
  unverified_peers_count: number;
  peer_survival_rate: string;
  confidence_level: string;
  has_limited_evidence: boolean;
  unverified_notice?: string | null;
}

export interface ResearchSource {
  title: string;
  url: string;
}

export interface IdeaAnalysisReport {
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
  metrics: Record<string, any>;
  suggestions: Suggestion[];
  risks: Risk[];
  sources?: ResearchSource[];
  retrieval_date?: string | null;
  live_research_status?: string | null;
  retrieved_precedents: Precedent[];
  dataset_grounding_summary: DatasetGroundingSummary;
  consistency_passed: boolean;
}