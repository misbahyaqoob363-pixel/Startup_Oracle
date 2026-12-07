// Report library: backend is the source of truth, localStorage keeps a fast offline cache.
import { api } from "@/lib/api";
import type { IdeaAnalysisReport } from "@/types";

const MAX_CACHED = 40;

const cacheKey = (email: string) => `so_reports_${email.toLowerCase()}`;
const latestKey = (email: string) => `so_latest_${email.toLowerCase()}`;

export function reportId(report: IdeaAnalysisReport): string {
  if (report.analysis_id) return report.analysis_id;
  const base = `${report.name}-${report.created_at || ""}-${report.target_location || ""}`;
  let h = 0;
  for (let i = 0; i < base.length; i++) h = (h * 31 + base.charCodeAt(i)) | 0;
  return `local-${Math.abs(h).toString(36)}`;
}

function readCache(email: string): IdeaAnalysisReport[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(cacheKey(email));
    const list = raw ? (JSON.parse(raw) as IdeaAnalysisReport[]) : [];
    if (list.length) return list;
    // One-time migration from the previous storage keys
    const legacy: IdeaAnalysisReport[] = [];
    const legacyList = localStorage.getItem(`oracle_saved_reports_${email.toLowerCase()}`);
    if (legacyList) legacy.push(...(JSON.parse(legacyList) as IdeaAnalysisReport[]));
    const legacyOne = localStorage.getItem(`oracle_report_${email.toLowerCase()}`);
    if (legacyOne) legacy.push(JSON.parse(legacyOne) as IdeaAnalysisReport);
    return legacy.filter((r) => r && r.name && r.metrics);
  } catch {
    return [];
  }
}

function writeCache(email: string, list: IdeaAnalysisReport[]) {
  try {
    localStorage.setItem(cacheKey(email), JSON.stringify(list.slice(0, MAX_CACHED)));
  } catch {
    // Storage full: drop the oldest half and retry once
    try {
      localStorage.setItem(cacheKey(email), JSON.stringify(list.slice(0, Math.floor(MAX_CACHED / 2))));
    } catch {}
  }
}

function sortNewest(list: IdeaAnalysisReport[]) {
  return [...list].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

export function getCachedReports(email: string): IdeaAnalysisReport[] {
  return sortNewest(readCache(email));
}

export function getCachedReport(email: string, id: string): IdeaAnalysisReport | null {
  return readCache(email).find((r) => reportId(r) === id) || null;
}

export function cacheReport(email: string, report: IdeaAnalysisReport) {
  const id = reportId(report);
  const list = readCache(email).filter((r) => reportId(r) !== id);
  writeCache(email, sortNewest([report, ...list]));
  localStorage.setItem(latestKey(email), id);
  window.dispatchEvent(new Event("so-reports-changed"));
}

export function getLatestReportId(email: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(latestKey(email)) || getCachedReports(email)[0]?.analysis_id || null;
}

export function setLatestReportId(email: string, id: string) {
  localStorage.setItem(latestKey(email), id);
}

export async function fetchReports(email: string): Promise<IdeaAnalysisReport[]> {
  const cached = readCache(email);
  try {
    const res = await api<{ reports: IdeaAnalysisReport[] }>(`/predict/user-reports?email=${encodeURIComponent(email)}`);
    const merged = new Map<string, IdeaAnalysisReport>();
    for (const r of cached) merged.set(reportId(r), r);
    for (const r of res.reports || []) merged.set(reportId(r), r);
    const list = sortNewest([...merged.values()]);
    writeCache(email, list);
    return list;
  } catch {
    return sortNewest(cached);
  }
}

export async function deleteReport(email: string, id: string) {
  writeCache(email, readCache(email).filter((r) => reportId(r) !== id));
  if (localStorage.getItem(latestKey(email)) === id) localStorage.removeItem(latestKey(email));
  window.dispatchEvent(new Event("so-reports-changed"));
  try {
    await api("/predict/delete-report", { body: { email, analysis_id: id } });
  } catch {
    // Already removed locally; the server copy may not exist for legacy reports.
  }
}
