// Shared option lists for profiles, the onboarding wizard and the investor/talent portals.

export const SECTORS = [
  "Technology", "Fintech & Finance", "Food & Consumer Services", "Healthcare & Wellness", "Education & EdTech",
  "Agriculture & AgriTech", "Logistics & Mobility", "E-commerce & Retail", "Real Estate & PropTech",
  "Energy & CleanTech", "Manufacturing", "Media & Entertainment",
];

export const FIRM_TYPES = [
  "Angel investor", "Angel syndicate", "Venture capital", "Corporate VC", "Accelerator", "Family office",
  "Pre-IPO / capital markets fund", "Revenue-based financing", "Venture debt", "Impact fund", "Grant programme",
];

export const TICKETS = ["Under $10k", "$10k – $50k", "$50k – $250k", "$250k – $1M", "$1M+"];

export const STAGES = ["Idea", "Pre-seed", "Seed", "Series A", "Growth"];

export const COMPANY_STAGES = ["Just an idea", "Building an MVP", "Launched, pre-revenue", "Earning revenue", "Scaling"];

export const EXPERIENCE = ["Student", "Junior", "Mid-level", "Senior", "Lead / Principal"];

export const AVAILABILITY = ["Full-time", "Part-time", "Weekends", "Advisory"];

export interface InvestorCategory {
  key: string;
  label: string;
  icon: string;
  blurb: string;
}

/** What an investor is looking to get into. Keys match backend/app/network.py CATEGORIES. */
export const INVESTOR_CATEGORIES: InvestorCategory[] = [
  { key: "apps", label: "Apps & SaaS", icon: "sparkles", blurb: "Consumer and B2B software, marketplaces" },
  { key: "fintech", label: "Fintech", icon: "wallet", blurb: "Payments, lending, savings, insurance" },
  { key: "capital_markets", label: "Capital markets", icon: "trending", blurb: "Pre-IPO, listings, growth equity" },
  { key: "consumer", label: "Consumer & commerce", icon: "bag", blurb: "Brands, retail, food, D2C" },
  { key: "real_assets", label: "Real estate & industry", icon: "building", blurb: "Property, manufacturing, logistics" },
  { key: "impact", label: "Impact, health & agri", icon: "heart", blurb: "Health, education, agriculture" },
  { key: "climate", label: "Climate & energy", icon: "leaf", blurb: "Solar, efficiency, clean transport" },
  { key: "credit", label: "Debt & non-dilutive", icon: "layers", blurb: "Revenue-based finance, venture debt, grants" },
  { key: "generalist", label: "Generalist", icon: "compass", blurb: "Anything with a great founder" },
];

export const categoryOf = (key?: string) => INVESTOR_CATEGORIES.find((c) => c.key === key) || INVESTOR_CATEGORIES[INVESTOR_CATEGORIES.length - 1];

/** Skill suggestions for talent profiles. */
export const SKILL_SUGGESTIONS = [
  "React", "Next.js", "Node.js", "Python", "Flutter", "Kotlin", "UI/UX", "Figma", "Product management",
  "Digital marketing", "SEO", "Content", "Sales", "Operations", "Supply chain", "Finance", "Data analysis", "Customer support",
];
