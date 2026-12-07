// Business plan artefacts derived from the report: lean canvas, executive summary and launch kit.
import type { IdeaAnalysisReport, ReportMetrics } from "@/types";
import { compactMoney, fullNumber } from "@/lib/format";
import { baseInputs, currencyOf, fxOf, yearTotals } from "@/lib/model";

export type CanvasKey =
  | "problem"
  | "segments"
  | "uvp"
  | "solution"
  | "channels"
  | "revenue"
  | "costs"
  | "metrics"
  | "advantage";

export const CANVAS_META: Record<CanvasKey, { label: string; hint: string; icon: string }> = {
  problem: { label: "Problem", hint: "Top three problems, plus how customers solve them today", icon: "alert" },
  segments: { label: "Customer segments", hint: "Who has the problem, and who will buy first", icon: "users" },
  uvp: { label: "Unique value proposition", hint: "Why you're different and worth paying attention to", icon: "star" },
  solution: { label: "Solution", hint: "The three features that solve the problems", icon: "lightbulb" },
  channels: { label: "Channels", hint: "Your path to customers", icon: "send" },
  revenue: { label: "Revenue streams", hint: "How you make money and what a customer is worth", icon: "wallet" },
  costs: { label: "Cost structure", hint: "Acquisition, fixed and variable costs", icon: "layers" },
  metrics: { label: "Key metrics", hint: "The numbers that tell you it's working", icon: "target" },
  advantage: { label: "Unfair advantage", hint: "Something that can't easily be copied or bought", icon: "shield" },
};

const clean = (t?: string | null) => (t || "").replace(/\s+/g, " ").trim().replace(/…$/, "");
const sentences = (t?: string | null) =>
  clean(t)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);

export function buildCanvas(report: IdeaAnalysisReport, m: ReportMetrics): Record<CanvasKey, string> {
  const currency = currencyOf(report);
  const fx = fxOf(report);
  const money = (v?: number | null) => compactMoney(v ?? undefined, currency);
  const inputs = baseInputs({ ...report, metrics: m });
  const proj = m.monthly_projection || [];
  const alternatives = (report.competitors || []).map((c) => c.name).slice(0, 3);
  const cust12 = proj.find((p) => p.month === 12)?.customers;
  const lines = (arr: (string | undefined | false)[]) => arr.filter(Boolean).join("\n");

  return {
    problem: lines([
      ...sentences(report.outline?.problem).slice(0, 3),
      alternatives.length ? `Today: ${alternatives.join(", ")}` : undefined,
    ]),
    segments: lines([clean(report.outline?.target_market), `Early adopters: first customers in ${report.target_location}`]),
    uvp: lines([clean(report.usp?.statement), report.tagline ? `In short: ${clean(report.tagline)}` : undefined]),
    solution: lines((report.outline?.key_activities || []).slice(0, 3).map(clean)),
    channels: lines((report.suggestions || []).slice(0, 3).map((s) => clean(s.title))),
    revenue: lines([
      clean(report.outline?.revenue_model),
      inputs ? `Price: ${money(inputs.unit_price_usd * fx)} / customer / month` : undefined,
      m.ltv_formatted ? `Lifetime value: ${m.ltv_formatted}` : undefined,
      m.gross_margin_pct !== undefined ? `Gross margin: ${m.gross_margin_pct}%` : undefined,
    ]),
    costs: lines([
      m.cac_formatted ? `Customer acquisition: ${m.cac_formatted} each` : undefined,
      inputs ? `Fixed costs: ${money(inputs.monthly_fixed_costs_usd * fx)} / month` : undefined,
      inputs ? `Cost to serve: ${Math.round(inputs.variable_cost_fraction * 100)}% of revenue` : undefined,
      m.budget_formatted ? `Starting capital: ${m.budget_formatted}` : undefined,
    ]),
    metrics: lines([
      cust12 ? `${fullNumber(cust12)} active customers by month 12` : undefined,
      inputs ? `Monthly churn under ${+(inputs.monthly_churn_rate * 100).toFixed(1)}%` : undefined,
      m.ltv_cac_ratio ? `LTV/CAC at or above ${Math.max(3, Number(m.ltv_cac_ratio)).toFixed(1)}×` : undefined,
      m.breakeven_month_value ? `Cash break-even by month ${m.breakeven_month_value}` : undefined,
    ]),
    advantage: lines([
      ...(report.usp?.tags || []).slice(0, 3).map(clean),
      "Be honest here: what will still be hard to copy in two years?",
    ]),
  };
}

export type Milestone = { month: number; customers: number; revenue: number; net: number; cash: number };

export function kpiTargets(m: ReportMetrics): Milestone[] {
  const proj = m.monthly_projection || [];
  return [3, 6, 12, 24]
    .map((mo) => proj.find((p) => p.month === mo))
    .filter(Boolean)
    .map((p) => ({ month: p!.month, customers: p!.customers, revenue: p!.revenue, net: p!.net, cash: p!.cash }));
}

export type Phase = { title: string; days: string; goal: string; tasks: string[] };

export function ninetyDayPlan(report: IdeaAnalysisReport, m: ReportMetrics): Phase[] {
  const currency = currencyOf(report);
  const fx = fxOf(report);
  const inputs = baseInputs({ ...report, metrics: m });
  const price = inputs ? compactMoney(inputs.unit_price_usd * fx, currency) : "your target price";
  const launch = inputs?.starting_customers ?? 20;
  const proj = m.monthly_projection || [];
  const cust3 = proj.find((p) => p.month === 3)?.customers ?? launch * 2;
  const sugg = (report.suggestions || []).map((s) => clean(s.title));
  const audience = clean(report.outline?.target_market).split(/[,.;]/)[0] || "target customers";
  return [
    {
      title: "Validate",
      days: "Days 1–30",
      goal: "Prove people have the problem and will pay",
      tasks: [
        `Interview 20 ${audience.toLowerCase()} using the script below`,
        `Collect 10 pre-orders or deposits at ${price}/month`,
        ...sugg.slice(0, 2),
        "Write down the three assumptions that would kill the idea if wrong",
      ],
    },
    {
      title: "Launch",
      days: "Days 31–60",
      goal: `Serve your first ${fullNumber(launch)} paying customers`,
      tasks: [
        `Onboard the first ${fullNumber(launch)} paying customers by hand`,
        ...sugg.slice(2, 4),
        "Track cost per acquired customer for every channel you try",
        "Call every customer who leaves and ask why",
      ],
    },
    {
      title: "Grow",
      days: "Days 61–90",
      goal: `Reach about ${fullNumber(cust3)} active customers`,
      tasks: [
        "Double down on the one channel with the lowest cost per customer",
        inputs ? `Keep monthly churn under ${+(inputs.monthly_churn_rate * 100).toFixed(1)}%` : "Measure monthly churn",
        "Publish your first monthly investor-style update (even if only to mentors)",
        "Re-run this analysis with your real numbers and refresh the pitch deck",
      ],
    },
  ];
}

export function interviewScript(report: IdeaAnalysisReport): { section: string; questions: string[] }[] {
  const audience = clean(report.outline?.target_market).split(/[,.;]/)[0] || "customers like you";
  const problem = sentences(report.outline?.problem)[0]?.replace(/\.$/, "").toLowerCase() || "this problem";
  const alts = (report.competitors || []).map((c) => c.name).slice(0, 2);
  return [
    {
      section: "Warm-up (2 min)",
      questions: [
        "Tell me a bit about your day-to-day: what does a normal week look like?",
        `How long have you been ${/business|shop|clinic|agency|farm/i.test(audience) ? "running things" : "dealing with this"}?`,
      ],
    },
    {
      section: "The problem (10 min)",
      questions: [
        "Tell me about the last time this came up. What happened?",
        `People have told us ${problem}. Does that match your experience?`,
        "What's the hardest part about it? Why is that hard?",
        "How often does it happen, and what does it cost you in time or money?",
      ],
    },
    {
      section: "Current solutions (5 min)",
      questions: [
        alts.length ? `How do you handle it today? Have you tried ${alts.join(" or ")}?` : "How do you handle it today?",
        "What do you like and dislike about that?",
        "Have you paid for anything to solve this? How much?",
      ],
    },
    {
      section: "Close (3 min)",
      questions: [
        "If you could wave a magic wand, what would the ideal solution look like?",
        "Can I show you an early version in a couple of weeks?",
        "Who else should I talk to about this?",
      ],
    },
  ];
}

export type Experiment = { assumption: string; test: string; success: string; cost: string };

export function experiments(report: IdeaAnalysisReport, m: ReportMetrics): Experiment[] {
  const currency = currencyOf(report);
  const fx = fxOf(report);
  const money = (usd: number) => compactMoney(usd * fx, currency);
  const inputs = baseInputs({ ...report, metrics: m });
  if (!inputs) return [];
  return [
    {
      assumption: `Customers will pay ${money(inputs.unit_price_usd)} a month`,
      test: "Smoke test: a one-page offer (website or WhatsApp catalogue) that takes deposits before the product is ready.",
      success: `At least 10% of people who see the price leave a deposit`,
      cost: `${money(Math.max(20, inputs.cac_usd * 3))} · 1 week`,
    },
    {
      assumption: `A customer can be acquired for about ${money(inputs.cac_usd)}`,
      test: "Run the same small campaign on two channels (e.g. Instagram ads vs. community WhatsApp groups) and track sign-ups per channel.",
      success: `Cost per paying customer at or below ${money(inputs.cac_usd)} on at least one channel`,
      cost: `${money(inputs.cac_usd * 15)} · 2 weeks`,
    },
    {
      assumption: `Fewer than ${+(inputs.monthly_churn_rate * 100).toFixed(1)}% of customers leave each month`,
      test: "A four-week paid pilot with your first customers. Measure who renews and interview everyone who doesn't.",
      success: `${Math.round((1 - inputs.monthly_churn_rate) * 100)}% or more renew after the first month`,
      cost: `Pilot margin · 4 weeks`,
    },
  ];
}

export function summaryFinancials(report: IdeaAnalysisReport, m: ReportMetrics) {
  const currency = currencyOf(report);
  const y = yearTotals(m);
  const money = (v?: number | null) => compactMoney(v ?? undefined, currency);
  return {
    y1: money(y.y1.revenue),
    y2: money(y.y2.revenue),
    net1: money(y.y1.net),
    breakeven: m.breakeven_month_value ? `Month ${m.breakeven_month_value}` : "36+ months",
    gap: Number(m.funding_gap) > 0 ? money(Number(m.funding_gap)) : "None",
    som: String(m.som_formatted || money(Number(m.som))),
    tam: String(m.tam_formatted || money(Number(m.tam))),
  };
}
