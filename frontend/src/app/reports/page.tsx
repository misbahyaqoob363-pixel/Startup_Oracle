"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { deleteReport, fetchReports, getCachedReports, reportId } from "@/lib/reports";
import { compactMoney, relativeDate, scoreOf, tierOf, TIERS, verdictOf, type TierKey } from "@/lib/format";
import { Badge, EmptyState, Icon, Modal, PageHeader, ScoreChip, useToast } from "@/components/ui";
import { AnimatedNumber, Stagger, StaggerItem } from "@/components/motion";
import type { IdeaAnalysisReport } from "@/types";

type Sort = "newest" | "score" | "name";
const MAX_COMPARE = 3;

const usd = (r: IdeaAnalysisReport, v: number | undefined) => {
  if (typeof v !== "number") return undefined;
  return r.metrics?.currency === "PKR" ? v / Number(r.metrics?.fx_rate_pkr_per_usd || 277) : v;
};

export default function ReportsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const email = user?.email || "";
  const [reports, setReports] = useState<IdeaAnalysisReport[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [tier, setTier] = useState<TierKey | "all">("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<IdeaAnalysisReport | null>(null);

  useEffect(() => {
    if (!email) return;
    setReports(getCachedReports(email));
    fetchReports(email).then((list) => {
      setReports(list);
      setLoaded(true);
    });
    const onChange = () => setReports(getCachedReports(email));
    window.addEventListener("so-reports-changed", onChange);
    return () => window.removeEventListener("so-reports-changed", onChange);
  }, [email]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = reports.filter((r) =>
      (tier === "all" || tierOf(scoreOf(r)).key === tier) && (!q ||
      [r.name, r.tagline, r.detected_sector, r.target_location, r.input?.idea].some((f) => (f || "").toLowerCase().includes(q))),
    );
    if (sort === "score") return [...list].sort((a, b) => scoreOf(b) - scoreOf(a));
    if (sort === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [reports, query, sort, tier]);
  const tierCount = (k: TierKey) => reports.filter((r) => tierOf(scoreOf(r)).key === k).length;

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= MAX_COMPARE ? prev : [...prev, id]));

  const doDelete = async () => {
    if (!confirmDelete) return;
    const id = reportId(confirmDelete);
    setConfirmDelete(null);
    setSelected((prev) => prev.filter((x) => x !== id));
    await deleteReport(email, id);
    toast("Report deleted");
  };

  const compareList = selected.map((id) => reports.find((r) => reportId(r) === id)).filter(Boolean) as IdeaAnalysisReport[];
  const avg = reports.length ? Math.round(reports.reduce((s, r) => s + scoreOf(r), 0) / reports.length) : 0;
  const best = reports.reduce<IdeaAnalysisReport | null>((b, r) => (!b || scoreOf(r) > scoreOf(b) ? r : b), null);

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader
        eyebrow="Library"
        title="Your reports"
        description="Every idea you’ve analysed. Open one to dig in, or pick up to three to compare side by side."
        actions={
          <Link href="/" className="btn btn-primary">
            <Icon name="plus" size={16} /> New analysis
          </Link>
        }
      />

      {reports.length > 0 && (
        <Stagger className="mt-8 grid grid-cols-3 gap-3">
          <StaggerItem className="card p-5">
            <div className="text-[12.5px] text-ink-3">Ideas analysed</div>
            <div className="display-number tabular mt-1 text-[34px] text-ink"><AnimatedNumber value={reports.length} /></div>
          </StaggerItem>
          <StaggerItem className="card p-5">
            <div className="text-[12.5px] text-ink-3">Average score</div>
            <div className="display-number tabular mt-1 text-[34px] text-ink"><AnimatedNumber value={Number(avg) || 0} /></div>
          </StaggerItem>
          <StaggerItem className="card min-w-0 p-5">
            <div className="text-[12.5px] text-ink-3">Strongest idea</div>
            <div className="mt-1.5 truncate text-[18px] font-medium text-ink">{best?.name}</div>
            <div className="tabular text-[12.5px] text-ink-3">Score {best ? scoreOf(best) : "—"}</div>
          </StaggerItem>
        </Stagger>
      )}

      {reports.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="field !pl-9" placeholder="Search by name, sector, city or idea…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <select className="field sm:!w-44" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort reports">
            <option value="newest">Newest first</option>
            <option value="score">Highest score</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
      )}
      {reports.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="chip" aria-pressed={tier === "all"} onClick={() => setTier("all")}>All <span className="tabular text-ink-3">{reports.length}</span></button>
          {TIERS.map((t) => (
            <button key={t.key} type="button" className="chip" aria-pressed={tier === t.key} onClick={() => setTier(t.key)}>
              <span className={`h-2 w-2 rounded-full ${t.dot}`} /> {t.label} <span className="tabular text-ink-3">{tierCount(t.key)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-4">
        {!reports.length && loaded ? (
          <EmptyState
            icon="report"
            title="No reports yet"
            description="Describe a business idea and you’ll get a full feasibility report with financials, competitors, risks and a 90-day plan."
            action={<Link href="/" className="btn btn-primary">Analyse your first idea</Link>}
          />
        ) : !reports.length ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-[76px]" />)}</div>
        ) : !visible.length ? (
          <EmptyState icon="search" title="No matches" description={`Nothing matches “${query}”.`} />
        ) : (
          <div className="space-y-5">
          {TIERS.map((t) => ({ t, items: visible.filter((r) => tierOf(scoreOf(r)).key === t.key) })).filter((g) => g.items.length).map(({ t, items }) => (
          <section key={t.key}>
            <div className="mb-2 flex items-center gap-2 px-1 text-[12.5px] font-medium text-ink-2">
              <span className={`h-2 w-2 rounded-full ${t.dot}`} /> {t.label}
              <span className="text-ink-3">· {t.key === "strong" ? "75+, ready for investors" : t.key === "promising" ? "50–74, worth refining" : "below 50, rethink the model"}</span>
              <span className="tabular ml-auto text-ink-3">{items.length}</span>
            </div>
          <ul className="card divide-y divide-line overflow-hidden">
            {items.map((r) => {
              const id = reportId(r);
              const v = verdictOf(r);
              const checked = selected.includes(id);
              const disabled = !checked && selected.length >= MAX_COMPARE;
              return (
                <li key={id} className={`group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-surface-2/60 ${checked ? "bg-accent-soft/40" : ""}`}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggle(id)}
                    aria-label={`Select ${r.name} to compare`}
                    title={disabled ? `You can compare up to ${MAX_COMPARE} reports` : "Select to compare"}
                  />
                  <button onClick={() => router.push(`/analysis?id=${encodeURIComponent(id)}`)} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                    <ScoreChip score={scoreOf(r)} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14.5px] font-medium text-ink">{r.name}</span>
                        <Badge tone={v.tone} className="hidden sm:inline-flex">{v.label}</Badge>
                      </div>
                      <div className="mt-0.5 truncate text-[12.5px] text-ink-3">
                        {[r.detected_sector, r.target_location, r.metrics?.budget_formatted && `Budget ${r.metrics.budget_formatted}`, relativeDate(r.created_at)]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <div className="hidden text-right md:block">
                      <div className="tabular text-[13.5px] font-medium text-ink">{r.metrics?.revenue_12m_p50 || "—"}</div>
                      <div className="text-[11.5px] text-ink-3">Year-1 revenue</div>
                    </div>
                    <div className="hidden w-24 text-right md:block">
                      <div className="tabular text-[13.5px] font-medium text-ink">{r.metrics?.breakeven_months || "—"}</div>
                      <div className="text-[11.5px] text-ink-3">Break-even</div>
                    </div>
                  </button>
                  <div className="hidden items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 lg:flex">
                    {([["model", "sliders", "Financial model"], ["deck", "presentation", "Pitch deck"], ["plan", "grid", "Business plan"]] as const).map(([tab, icon, label]) => (
                      <Link key={tab} href={`/analysis?id=${encodeURIComponent(id)}&tab=${tab}`} className="btn btn-ghost btn-sm !px-2 text-ink-3 hover:text-ink" title={label} aria-label={`${label} for ${r.name}`}>
                        <Icon name={icon} size={16} />
                      </Link>
                    ))}
                  </div>
                  <button
                    onClick={() => setConfirmDelete(r)}
                    className="btn btn-ghost btn-sm !px-2 text-ink-3 opacity-0 hover:text-danger focus:opacity-100 group-hover:opacity-100"
                    aria-label={`Delete ${r.name}`}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
          </section>
          ))}
          </div>
        )}
      </div>

      {selected.length > 0 && (
        <div className="fade-up fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 lg:pl-[260px]">
          <div className="flex items-center gap-3 rounded-full border border-line bg-surface py-2 pl-5 pr-2 shadow-pop">
            <span className="text-[13.5px] text-ink-2">
              <b className="font-semibold text-ink">{selected.length}</b> selected {selected.length < 2 && "· pick one more to compare"}
            </span>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelected([])}>Clear</button>
            <button className="btn btn-primary btn-sm" disabled={selected.length < 2} onClick={() => setComparing(true)}>
              <Icon name="columns" size={15} /> Compare
            </button>
          </div>
        </div>
      )}

      <Modal open={comparing} onClose={() => setComparing(false)} title="Side-by-side comparison" description="Best value in each row is highlighted. Money is compared after converting to USD." size="lg">
        <CompareTable reports={compareList} />
      </Modal>

      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Delete this report?"
        description={confirmDelete ? `“${confirmDelete.name}” will be removed from your library and any share link will stop working. This can’t be undone.` : ""}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={doDelete}>Delete report</button>
          </>
        }
      >
        <p className="text-[13px] text-ink-2">Your action-plan progress and decision-lab runs for this idea will be lost too.</p>
      </Modal>
    </main>
  );
}

type Row = {
  label: string;
  value: (r: IdeaAnalysisReport) => React.ReactNode;
  rank?: (r: IdeaAnalysisReport) => number | undefined;
  higherIsBetter?: boolean;
};

const ROWS: Row[] = [
  { label: "Feasibility score", value: (r) => `${scoreOf(r)}/100`, rank: (r) => scoreOf(r), higherIsBetter: true },
  { label: "Verdict", value: (r) => { const v = verdictOf(r); return <Badge tone={v.tone}>{v.label}</Badge>; } },
  { label: "Sector", value: (r) => r.detected_sector || "—" },
  { label: "Location", value: (r) => r.target_location || "—" },
  { label: "Budget", value: (r) => r.metrics?.budget_formatted || "—" },
  { label: "Year-1 revenue", value: (r) => r.metrics?.revenue_12m_p50 || "—", rank: (r) => usd(r, r.metrics?.revenue_12m), higherIsBetter: true },
  { label: "Year-1 net profit", value: (r) => r.metrics?.net_profit_12m || "—", rank: (r) => usd(r, r.metrics?.net_profit_12m_value), higherIsBetter: true },
  { label: "Break-even", value: (r) => r.metrics?.breakeven_months || "—", rank: (r) => r.metrics?.breakeven_month_value, higherIsBetter: false },
  { label: "Runway", value: (r) => (r.metrics?.runway_months ? `${r.metrics.runway_months} months` : "Doesn’t run out"), rank: (r) => r.metrics?.runway_months ?? 999, higherIsBetter: true },
  { label: "Extra funding needed", value: (r) => r.metrics?.funding_gap_formatted || compactMoney(r.metrics?.funding_gap, r.metrics?.currency), rank: (r) => usd(r, r.metrics?.funding_gap), higherIsBetter: false },
  { label: "LTV : CAC", value: (r) => (r.metrics?.ltv_cac_ratio ? `${Number(r.metrics.ltv_cac_ratio).toFixed(1)}×` : "—"), rank: (r) => Number(r.metrics?.ltv_cac_ratio) || undefined, higherIsBetter: true },
  { label: "Gross margin", value: (r) => (typeof r.metrics?.gross_margin_pct === "number" ? `${Math.round(r.metrics.gross_margin_pct)}%` : "—"), rank: (r) => r.metrics?.gross_margin_pct, higherIsBetter: true },
  { label: "Biggest risk", value: (r) => r.risks?.[0]?.title || "—" },
];

function CompareTable({ reports }: { reports: IdeaAnalysisReport[] }) {
  return (
    <div className="-mx-5 -my-5 overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line">
            <th className="w-40 px-5 py-3" />
            {reports.map((r) => (
              <th key={reportId(r)} className="px-4 py-3 text-left align-bottom">
                <Link href={`/analysis?id=${encodeURIComponent(reportId(r))}`} className="text-[14px] font-semibold text-ink hover:underline">
                  {r.name}
                </Link>
                <div className="line-clamp-2 text-[12px] font-normal text-ink-3">{r.tagline}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => {
            let bestIdx = -1;
            if (row.rank) {
              const vals = reports.map((r) => row.rank!(r));
              const defined = vals.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
              if (defined.length >= 2 && new Set(defined).size > 1) {
                const target = row.higherIsBetter ? Math.max(...defined) : Math.min(...defined);
                bestIdx = vals.indexOf(target);
              }
            }
            return (
              <tr key={row.label} className="border-b border-line last:border-0">
                <td className="px-5 py-2.5 text-ink-3">{row.label}</td>
                {reports.map((r, i) => (
                  <td key={reportId(r)} className={`tabular px-4 py-2.5 ${i === bestIdx ? "font-semibold text-positive" : "text-ink"}`}>
                    <span className="inline-flex items-center gap-1">
                      {row.value(r)}
                      {i === bestIdx && <Icon name="check" size={13} />}
                    </span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
