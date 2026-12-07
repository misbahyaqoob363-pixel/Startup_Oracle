// Pitch deck: a 13-slide investor deck generated deterministically from the report.
// Text on every slide is editable; edits are stored per report on this device.
import type { IdeaAnalysisReport, ProjectionMonth, ReportMetrics } from "@/types";
import { compactMoney, fullNumber } from "@/lib/format";
import { baseInputs, currencyOf, fxOf, yearTotals } from "@/lib/model";

export type SlideId =
  | "title"
  | "problem"
  | "solution"
  | "whynow"
  | "market"
  | "product"
  | "model"
  | "gtm"
  | "competition"
  | "financials"
  | "risks"
  | "team"
  | "ask";

export type DeckSlide = {
  id: SlideId;
  label: string;
  kicker: string;
  title: string;
  body: string;
  bullets: string[];
  notes: string;
  hidden?: boolean;
};

export type DeckStat = { label: string; value: string; sub?: string };

export type DeckData = {
  name: string;
  tagline: string;
  logo?: string;
  founder: string;
  city: string;
  date: string;
  sector: string;
  currency: "PKR" | "USD";
  market: { tam: string; sam: string; som: string; tamV: number; samV: number; somV: number; population: string; servPct: string; achPct: string };
  survival: string;
  modelStats: DeckStat[];
  gtmStats: DeckStat[];
  finStats: DeckStat[];
  projection: ProjectionMonth[];
  breakeven?: number | null;
  competitors: { name: string; gap: string; strength: string }[];
  usp: string;
  risks: { title: string; severity: string; mitigation: string }[];
  ask: { amount: string; value: number; uses: { label: string; pct: number }[] };
};

export type ThemeKey = "midnight" | "paper" | "aurora" | "sand";

export type DeckTheme = {
  label: string;
  dark: boolean;
  bg: string;
  bg2: string;
  fg: string;
  muted: string;
  accent: string;
  accent2: string;
  card: string;
  line: string;
};

export const DECK_THEMES: Record<ThemeKey, DeckTheme> = {
  midnight: { label: "Midnight", dark: true, bg: "#0a0c12", bg2: "#141a2b", fg: "#f5f5f7", muted: "#9a9aa6", accent: "#4f8cff", accent2: "#8b5cf6", card: "#161a26", line: "#262b3a" },
  paper: { label: "Paper", dark: false, bg: "#ffffff", bg2: "#f2f4f8", fg: "#1d1d1f", muted: "#6e6e73", accent: "#0071e3", accent2: "#5e5ce6", card: "#f5f5f7", line: "#e5e5ea" },
  aurora: { label: "Aurora", dark: true, bg: "#06110e", bg2: "#0d2a22", fg: "#effaf5", muted: "#93b5a9", accent: "#34d399", accent2: "#22d3ee", card: "#0f211b", line: "#1d3a31" },
  sand: { label: "Sand", dark: false, bg: "#f8f4ed", bg2: "#efe6d8", fg: "#2a241d", muted: "#7a6e60", accent: "#c2410c", accent2: "#a16207", card: "#f0e8db", line: "#e3d7c4" },
};

export type DeckOverrides = Partial<Record<SlideId, Partial<Pick<DeckSlide, "title" | "body" | "bullets" | "notes" | "hidden">>>>;
export type DeckState = { theme: ThemeKey; overrides: DeckOverrides };

/* -------------------------------------------------------------- helpers */

const clean = (t?: string | null) => (t || "").replace(/\s+/g, " ").trim();

function sentences(text?: string | null): string[] {
  return clean(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“"])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function headline(text: string | undefined, max = 80): string {
  const first = (sentences(text)[0] || clean(text)).replace(/…$/, "").trim();
  if (first.length <= max) return first.replace(/[.]$/, "");
  // Prefer ending at a natural clause break over a mid-sentence ellipsis
  const cut = first.slice(0, max);
  const clause = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf(" — "), cut.lastIndexOf(": "), cut.lastIndexOf("; "));
  if (clause >= 36) return cut.slice(0, clause);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "") + "…";
}

function rest(text?: string | null, max = 260): string {
  const s = sentences(text).slice(1).join(" ");
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ")) + "…";
}

function shorten(text: string | undefined, max: number): string {
  const t = clean(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.]$/, "") + "…";
}

/** Rounds to two significant figures so asks read like real raises (PKR 4.5M, not 4,483,120). */
function niceRound(v: number): number {
  if (v <= 0) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(v)) - 1);
  return Math.ceil(v / p) * p;
}

/* ------------------------------------------------------------- builder */

export function buildDeck(
  report: IdeaAnalysisReport,
  metrics: ReportMetrics,
  founderName: string
): { slides: DeckSlide[]; data: DeckData } {
  const m = metrics;
  const currency = currencyOf(report);
  const fx = fxOf(report);
  const money = (v?: number | null) => compactMoney(v ?? undefined, currency);
  const inputs = baseInputs({ ...report, metrics: m });
  const years = yearTotals(m);
  const proj = m.monthly_projection || [];
  const at = (month: number) => proj.find((p) => p.month === month);
  const city = (report.target_location || "").replace(/,\s*Pakistan$/i, "") || "Pakistan";
  const date = new Date(report.created_at || Date.now()).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const be = Number(m.breakeven_month_value) || null;
  const opBe = Number(m.operating_breakeven_month) || null;
  const gm = m.gross_margin_pct !== undefined ? `${m.gross_margin_pct}%` : "—";
  const price = inputs ? money(inputs.unit_price_usd * fx) : String(m.assumptions_used?.unit_price || "—");
  const fixedMonthly = inputs ? inputs.monthly_fixed_costs_usd * fx : 0;
  const gap = Number(m.funding_gap) || 0;
  const askValue = niceRound(gap > 0 ? gap * 1.25 + fixedMonthly * 6 : fixedMonthly * 12);
  const ask = money(askValue);
  const cust12 = at(12)?.customers ?? 0;
  const cust24 = at(24)?.customers ?? 0;
  const runRate12 = (at(12)?.revenue ?? 0) * 12;

  const alternatives = (report.competitors || []).filter((c) => /habit|alternative/i.test(c.verification_status || ""));
  const rivals = (report.competitors || []).filter((c) => !/habit|alternative/i.test(c.verification_status || ""));
  const compList = [...rivals, ...alternatives].slice(0, 4).map((c) => ({
    name: c.name,
    gap: shorten(c.weaknesses?.[0] || "Not built for this customer", 70),
    strength: shorten(c.strengths?.[0] || c.description, 70),
  }));

  const timingNotes = (m.market_timing_notes || []).map((n) => shorten(n.replace(/^(Macro |Regulatory )?(tailwind|headwind):\s*/i, ""), 120));
  const forFactors = (report.decision_verdict?.top_factors_for || m.top_factors_for || []).map((f) => shorten(f, 120));
  const risks = [...(report.risks || [])]
    .sort((a, b) => (/high|crit/i.test(a.severity) ? 0 : /med/i.test(a.severity) ? 1 : 2) - (/high|crit/i.test(b.severity) ? 0 : /med/i.test(b.severity) ? 1 : 2))
    .slice(0, 3)
    .map((r) => ({ title: shorten(r.title, 60), severity: r.severity, mitigation: shorten(r.mitigation, 150) }));

  const uses =
    gap > 0
      ? [
          { label: "Customer acquisition", pct: 35 },
          { label: "Product & operations", pct: 35 },
          { label: "Team", pct: 20 },
          { label: "Reserve", pct: 10 },
        ]
      : [
          { label: "Growth & marketing", pct: 45 },
          { label: "Team", pct: 25 },
          { label: "Product", pct: 20 },
          { label: "Reserve", pct: 10 },
        ];

  const data: DeckData = {
    name: report.name,
    tagline: report.tagline,
    logo: report.logo_url?.startsWith("data:image/svg+xml") ? report.logo_url : undefined,
    founder: founderName,
    city,
    date,
    sector: report.detected_sector,
    currency,
    market: {
      tam: money(m.tam),
      sam: money(m.sam),
      som: money(m.som),
      tamV: Number(m.tam) || 0,
      samV: Number(m.sam) || 0,
      somV: Number(m.som) || 0,
      population: inputs ? fullNumber(inputs.target_population) : "—",
      servPct: inputs ? `${+(inputs.serviceable_fraction * 100).toFixed(1)}%` : "—",
      achPct: inputs ? `${+(inputs.achievable_share * 100).toFixed(1)}%` : "—",
    },
    survival: String(m.survival_rate_p0 || report.dataset_grounding_summary?.peer_survival_rate || "—"),
    modelStats: [
      { label: "Price", value: price, sub: "per customer / month" },
      { label: "Gross margin", value: gm, sub: "after cost to serve" },
      { label: "Lifetime value", value: String(m.ltv_formatted || "—"), sub: "gross profit per customer" },
      { label: "Cost to acquire", value: String(m.cac_formatted || "—"), sub: "blended CAC" },
      { label: "LTV / CAC", value: m.ltv_cac_ratio ? `${m.ltv_cac_ratio}×` : "—", sub: "healthy is 3× or more" },
      { label: "CAC payback", value: m.payback_months ? `${m.payback_months} mo` : "—", sub: "to recover acquisition cost" },
    ],
    gtmStats: [
      { label: "Launch customers", value: inputs ? fullNumber(inputs.starting_customers) : "—" },
      { label: "Monthly growth", value: inputs ? `${+(inputs.monthly_growth_rate * 100).toFixed(1)}%` : "—" },
      { label: "Customers by month 12", value: fullNumber(cust12) },
    ],
    finStats: [
      { label: "Year-1 revenue", value: money(years.y1.revenue) },
      { label: "Year-2 revenue", value: money(years.y2.revenue) },
      { label: "Break-even", value: be ? `Month ${be}` : "36+ months" },
      { label: "Gross margin", value: gm },
    ],
    projection: proj,
    breakeven: opBe,
    competitors: compList,
    usp: shorten(report.usp?.statement, 160),
    risks,
    ask: { amount: ask, value: askValue, uses },
  };

  const problemBullets = [
    ...alternatives.slice(0, 2).map((c) => shorten(`${c.name}: ${c.weaknesses?.[0] || c.description}`, 110)),
    ...alternatives.slice(0, 2).flatMap((c) => (c.weaknesses || []).slice(1, 2).map((w) => shorten(`${c.name}: ${w}`, 110))),
    ...sentences(report.outline?.problem).slice(1).map((x) => shorten(x, 110)),
    ...rivals.slice(0, 2).map((c) => shorten(`${c.name} exists, but ${(c.weaknesses?.[0] || "doesn't serve this customer well").replace(/^\w/, (ch) => ch.toLowerCase())}`, 110)),
  ].slice(0, 3);

  const slides: DeckSlide[] = [
    {
      id: "title",
      label: "Title",
      kicker: "Investor presentation",
      title: report.name,
      body: report.tagline,
      bullets: [],
      notes: `Introduce yourself and ${report.name} in one sentence: ${clean(report.tagline)}. Say what you're raising up front (${ask}) so investors listen with the right frame.`,
    },
    {
      id: "problem",
      label: "Problem",
      kicker: "The problem",
      title: headline(report.outline?.problem),
      body: rest(report.outline?.problem, 220),
      bullets: problemBullets.length ? problemBullets : ["Add the top three pains your customers describe in their own words."],
      notes: "Tell one real customer story. Make the pain specific: who has it, how often, and what it costs them today.",
    },
    {
      id: "solution",
      label: "Solution",
      kicker: "The solution",
      title: headline(report.outline?.solution),
      body: shorten(report.usp?.statement || rest(report.outline?.solution), 220),
      bullets: (report.usp?.tags || []).slice(0, 4),
      notes: "Show, don't tell: walk through what the customer experiences from first contact to repeat use. End on the single thing that makes you different.",
    },
    {
      id: "whynow",
      label: "Why now",
      kicker: "Why now",
      title: /favor/i.test(String(m.market_timing || "")) ? "The timing is on our side" : `A clear opening in ${report.detected_sector.toLowerCase()}`,
      body: `${data.survival} of comparable startups in this sector are still operating.`,
      bullets: (timingNotes.length ? timingNotes : forFactors).slice(0, 3).concat(timingNotes.length || forFactors.length ? [] : ["Add the shift (technology, regulation or behaviour) that makes this possible now."]),
      notes: "Explain what changed recently that makes this the right moment, and why the opportunity didn't exist (or wasn't viable) five years ago.",
    },
    {
      id: "market",
      label: "Market",
      kicker: "Market opportunity",
      title: `${data.market.tam} market, ${data.market.som} within reach`,
      body: `Bottom-up: ${data.market.population} potential customers at ${price} a month.`,
      bullets: [
        `TAM: everyone who could buy at today's price (${data.market.tam} a year)`,
        `SAM: the ${data.market.servPct} we can serve with our channel and location (${data.market.sam})`,
        `SOM: a realistic ${data.market.achPct} share of that within the first years (${data.market.som})`,
      ],
      notes: "Investors trust bottom-up numbers. Walk through the math: number of customers × price × 12. Name the beachhead segment you'll win first.",
    },
    {
      id: "product",
      label: "How it works",
      kicker: "How it works",
      title: "Simple for customers, hard to copy",
      body: shorten(report.outline?.target_market, 160),
      bullets: (report.outline?.key_activities || []).slice(0, 4).map((a) => shorten(a, 80)),
      notes: "Show the product or a mock-up if you have one. Each step should map to a customer action, not an internal process.",
    },
    {
      id: "model",
      label: "Business model",
      kicker: "Business model",
      title: `${price} a month at ${gm} gross margin`,
      body: shorten(report.outline?.revenue_model, 200),
      bullets: [],
      notes: `Lead with unit economics: each customer is worth ${m.ltv_formatted || "—"} and costs ${m.cac_formatted || "—"} to acquire (${m.ltv_cac_ratio || "—"}×). Be ready to defend the churn and CAC assumptions.`,
    },
    {
      id: "gtm",
      label: "Go-to-market",
      kicker: "Go-to-market",
      title: "How we win the first customers",
      body: `Starting with ${shorten(report.outline?.target_market || "our core segment", 120).replace(/^\w/, (c) => c.toLowerCase())}`,
      bullets: (report.suggestions || []).slice(0, 4).map((s) => shorten(`${s.title}${s.timeline ? ` (${s.timeline})` : ""}`, 90)),
      notes: "Be concrete about channels and costs. Which channel brings the first 100 customers, what does each one cost, and how will you know it's working?",
    },
    {
      id: "competition",
      label: "Competition",
      kicker: "Competition",
      title: "Why customers will choose us",
      body: data.usp,
      bullets: [],
      notes: "Never say you have no competition. Acknowledge the alternatives honestly and explain the gap each leaves that you fill.",
    },
    {
      id: "financials",
      label: "Financials",
      kicker: "Financial projection",
      title: be ? `Cash break-even in month ${be}` : "A path to profitability",
      body: `Base case, 24 months. ${years.y1.hasData ? `${money(years.y1.revenue)} revenue in year one, ${money(years.y2.revenue)} in year two.` : ""}`.trim(),
      bullets: [],
      notes: "Show the shape, not every number. Explain the two or three assumptions that drive the model and what you'll do if they're wrong.",
    },
    {
      id: "risks",
      label: "Risks",
      kicker: "Risks & mitigations",
      title: "The risks we're managing",
      body: "Every plan has risks. Here's how we reduce ours.",
      bullets: [],
      notes: "Investors respect founders who know their weak spots. Say what would make the business fail and the cheapest test you'll run to rule it out.",
    },
    {
      id: "team",
      label: "Team",
      kicker: "Team",
      title: "The team",
      body: "Why we're the right people to build this.",
      bullets: [`${founderName} — Founder & CEO`, "Co-founder — operations (add name)", "Advisor — industry expert (add name)"],
      notes: "For each person: the one credential that proves they can execute this specific plan. Mention key hires the raise will fund.",
    },
    {
      id: "ask",
      label: "The ask",
      kicker: "The ask",
      title: `Raising ${ask}`,
      body: gap > 0 ? `Covers the ${money(gap)} funding gap with a 25% buffer plus six months of extra runway.` : "Twelve months of operating costs to accelerate growth beyond the bootstrapped plan.",
      bullets: [
        be ? `Month ${be}: cash break-even` : "Month 18: path to break-even proven",
        `Month 12: ${fullNumber(cust12)} customers, ${money(runRate12)} annual run-rate`,
        `Month 24: ${fullNumber(cust24)} customers`,
      ],
      notes: "State the amount, what it buys and the milestones it reaches. Close with a clear next step: a follow-up meeting or data-room access.",
    },
  ];

  return { slides, data };
}

export function applyOverrides(slides: DeckSlide[], overrides: DeckOverrides): DeckSlide[] {
  return slides.map((s) => ({ ...s, ...(overrides[s.id] || {}) }));
}

const key = (id: string) => `so_deck_${id}`;

export function loadDeck(id: string): DeckState {
  if (typeof window === "undefined") return { theme: "midnight", overrides: {} };
  try {
    const raw = localStorage.getItem(key(id));
    if (raw) return { theme: "midnight", overrides: {}, ...JSON.parse(raw) };
  } catch {}
  return { theme: "midnight", overrides: {} };
}

export function saveDeck(id: string, state: DeckState) {
  try {
    localStorage.setItem(key(id), JSON.stringify(state));
  } catch {}
}
