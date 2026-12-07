import type { IdeaAnalysisReport } from "@/types";

export function scoreOf(report: Pick<IdeaAnalysisReport, "feasibility_score" | "metrics"> | null | undefined): number {
  const raw = report?.feasibility_score ?? (report?.metrics?.feasibility_score as number | undefined) ?? 0;
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n <= 1 ? n * 100 : n));
}

export type Tone = "positive" | "warning" | "danger" | "neutral" | "info";

export function scoreTone(score: number): Tone {
  if (score >= 65) return "positive";
  if (score >= 45) return "warning";
  return "danger";
}

export function verdictOf(report: IdeaAnalysisReport): { label: string; tone: Tone; headline: string } {
  const v = report.decision_verdict?.verdict;
  const score = scoreOf(report);
  const label = v || (score >= 65 ? "Proceed" : score >= 45 ? "Proceed with changes" : "Rethink");
  if (label === "Proceed") return { label, tone: "positive", headline: "Worth pursuing" };
  if (label === "Proceed with changes") return { label, tone: "warning", headline: "Promising, with changes" };
  return { label, tone: "danger", headline: "Rethink before investing" };
}

export const toneClasses: Record<Tone, { text: string; bg: string; dot: string; border: string }> = {
  positive: { text: "text-positive", bg: "bg-positive-soft", dot: "bg-positive", border: "border-positive/30" },
  warning: { text: "text-warning", bg: "bg-warning-soft", dot: "bg-warning", border: "border-warning/30" },
  danger: { text: "text-danger", bg: "bg-danger-soft", dot: "bg-danger", border: "border-danger/30" },
  info: { text: "text-info", bg: "bg-info-soft", dot: "bg-info", border: "border-info/30" },
  neutral: { text: "text-ink-2", bg: "bg-surface-2", dot: "bg-ink-3", border: "border-line" },
};

export function severityTone(severity: string): Tone {
  const s = (severity || "").toLowerCase();
  if (s.startsWith("high") || s.startsWith("crit")) return "danger";
  if (s.startsWith("med")) return "warning";
  return "neutral";
}

export function compactMoney(value: number | undefined | null, currency: "PKR" | "USD" = "PKR"): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: abs >= 1e9 ? 2 : 1,
  }).format(abs);
  return currency === "PKR" ? `${sign}PKR ${formatted}` : `${sign}$${formatted}`;
}

export function fullNumber(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function relativeDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.round(hr / 24);
  if (day < 7) return `${day} day${day === 1 ? "" : "s"} ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function initials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function toList(value: string[] | string | undefined | null): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value)
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

export function isSafeUrl(url?: string | null): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Report quality tiers used to group ideas: strong (75+), promising (50–74), needs work (<50). */
export const TIERS = [
  { key: "strong", label: "Strong", min: 75, dot: "bg-positive", tone: "positive" as Tone },
  { key: "promising", label: "Promising", min: 50, dot: "bg-warning", tone: "warning" as Tone },
  { key: "rethink", label: "Needs work", min: 0, dot: "bg-danger", tone: "danger" as Tone },
] as const;
export type TierKey = (typeof TIERS)[number]["key"];
export function tierOf(score: number) {
  return TIERS.find((t) => score >= t.min) || TIERS[2];
}
