// Interactive financial model: inputs, presets and local persistence.
import { api } from "@/lib/api";
import type { IdeaAnalysisReport, ReportMetrics } from "@/types";

export type ModelInputs = {
  unit_price_usd: number;
  variable_cost_fraction: number;
  cac_usd: number;
  monthly_fixed_costs_usd: number;
  monthly_growth_rate: number;
  monthly_churn_rate: number;
  starting_customers: number;
  target_population: number;
  serviceable_fraction: number;
  achievable_share: number;
  budget_usd: number;
  industry: string;
  industry_success_rate: number;
  is_pakistan: boolean;
};

export type Scenario = { id: string; name: string; inputs: ModelInputs; created_at: string };

export type ModelState = {
  inputs: ModelInputs;
  scenarios: Scenario[];
  /** When true the pitch deck and business plan use this model's numbers instead of the original report's. */
  useInDeck: boolean;
  metrics?: ReportMetrics;
};

const num = (v: unknown): number | undefined => {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string") return undefined;
  const neg = /^\s*[-−]/.test(v) || /[-−]\s*(PKR|\$)/.test(v);
  const n = parseFloat(v.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? (neg ? -n : n) : undefined;
};

export function fxOf(report: IdeaAnalysisReport): number {
  const m = report.metrics || {};
  return m.currency === "PKR" ? Number(m.fx_rate_pkr_per_usd) || 280 : 1;
}

export function currencyOf(report: IdeaAnalysisReport): "PKR" | "USD" {
  const m = report.metrics || {};
  return (m.currency as "PKR" | "USD") || (/PKR/.test(String(m.revenue_12m_p50 || "")) ? "PKR" : "USD");
}

/** The inputs that produced the report. Newer reports store them raw; older ones are rebuilt from the formatted assumptions. */
export function baseInputs(report: IdeaAnalysisReport): ModelInputs | null {
  const m = report.metrics || {};
  const stored = m.model_inputs as Partial<ModelInputs> | undefined;
  if (stored && typeof stored.unit_price_usd === "number") {
    return {
      ...(stored as ModelInputs),
      industry: stored.industry || report.detected_sector || "",
      is_pakistan: stored.is_pakistan ?? currencyOf(report) === "PKR",
    };
  }
  const a = m.assumptions_used;
  if (!a) return null;
  const fx = fxOf(report);
  const price = num(a.unit_price);
  if (!price) return null;
  return {
    unit_price_usd: price / fx,
    variable_cost_fraction: (num(a.variable_cost_pct) ?? 40) / 100,
    cac_usd: (num(a.cac) ?? price) / fx,
    monthly_fixed_costs_usd: (num(a.monthly_fixed_costs) ?? 500 * fx) / fx,
    monthly_growth_rate: (num(a.monthly_growth_pct) ?? 10) / 100,
    monthly_churn_rate: (num(a.monthly_churn_pct) ?? 6) / 100,
    starting_customers: Math.max(1, Math.round(num(a.starting_customers) ?? 20)),
    target_population: Math.max(100, Math.round(num(a.target_population) ?? 100000)),
    serviceable_fraction: Math.max(0.001, (num(a.serviceable_pct) ?? 5) / 100),
    achievable_share: Math.max(0.001, (num(a.achievable_pct) ?? 5) / 100),
    budget_usd: (num(m.budget_formatted) ?? 0) / fx,
    industry: report.detected_sector || "",
    industry_success_rate: (num(m.survival_rate_p0) ?? 50) / 100,
    is_pakistan: currencyOf(report) === "PKR",
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const PRESETS: { key: string; label: string; description: string; apply: (b: ModelInputs) => ModelInputs }[] = [
  {
    key: "conservative",
    label: "Conservative",
    description: "Slower growth, higher churn and pricier customers",
    apply: (b) => ({
      ...b,
      monthly_growth_rate: clamp(b.monthly_growth_rate * 0.65, 0, 1),
      monthly_churn_rate: clamp(b.monthly_churn_rate * 1.35, 0.01, 0.35),
      cac_usd: b.cac_usd * 1.3,
    }),
  },
  { key: "base", label: "Base case", description: "The assumptions behind the report", apply: (b) => ({ ...b }) },
  {
    key: "optimistic",
    label: "Optimistic",
    description: "Faster growth, better retention, cheaper acquisition",
    apply: (b) => ({
      ...b,
      monthly_growth_rate: clamp(b.monthly_growth_rate * 1.35, 0, 0.6),
      monthly_churn_rate: clamp(b.monthly_churn_rate * 0.75, 0.01, 0.35),
      cac_usd: Math.max(2, b.cac_usd * 0.8),
    }),
  },
];

export async function runModel(inputs: ModelInputs, idea: string, signal?: AbortSignal): Promise<ReportMetrics> {
  return api<ReportMetrics>("/predict/model", { body: { ...inputs, idea: idea.slice(0, 2500) }, signal });
}

const key = (id: string) => `so_model_${id}`;

export function loadModel(id: string): ModelState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as ModelState) : null;
  } catch {
    return null;
  }
}

export function saveModel(id: string, state: ModelState) {
  try {
    localStorage.setItem(key(id), JSON.stringify(state));
    window.dispatchEvent(new CustomEvent("so-model-changed", { detail: id }));
  } catch {}
}

/** Metrics the deck and plan should use: the founder's edited model when they chose to, else the report. */
export function effectiveMetrics(report: IdeaAnalysisReport, id: string): { metrics: ReportMetrics; fromModel: boolean } {
  const saved = loadModel(id);
  if (saved?.useInDeck && saved.metrics) return { metrics: { ...report.metrics, ...saved.metrics }, fromModel: true };
  return { metrics: report.metrics || {}, fromModel: false };
}

/** Year totals from the 24-month projection. */
export function yearTotals(metrics: ReportMetrics) {
  const p = metrics.monthly_projection || [];
  const year = (from: number, to: number) => {
    const rows = p.filter((r) => r.month >= from && r.month <= to);
    const last = rows[rows.length - 1];
    return {
      revenue: rows.reduce((s, r) => s + r.revenue, 0),
      costs: rows.reduce((s, r) => s + r.costs, 0),
      net: rows.reduce((s, r) => s + r.net, 0),
      endCash: last?.cash ?? 0,
      endCustomers: last?.customers ?? 0,
      hasData: rows.length > 0,
    };
  };
  return { y1: year(1, 12), y2: year(13, 24) };
}
