"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { useAuth } from "@/context/AuthContext";
import { fetchReports, reportId } from "@/lib/reports";
import { compactMoney, scoreOf, tierOf, verdictOf } from "@/lib/format";
import { Badge, EmptyState, Icon, PageHeader, ScoreRing } from "@/components/ui";
import type { IdeaAnalysisReport } from "@/types";

const COLORS = ["#0a84ff", "#bf5af2", "#30d158"];

type Row = {
  label: string;
  hint?: string;
  value: (r: IdeaAnalysisReport) => number | null;
  format: (n: number, r: IdeaAnalysisReport) => string;
  better: "high" | "low";
};

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const cur = (r: IdeaAnalysisReport) => (r.metrics?.currency === "USD" ? "USD" : "PKR");

const ROWS: Row[] = [
  { label: "Feasibility score", value: (r) => scoreOf(r), format: (n) => `${n}/100`, better: "high" },
  { label: "Break-even", hint: "month the business stops losing money", value: (r) => num(r.metrics?.breakeven_month_value ?? r.metrics?.operating_breakeven_month), format: (n) => `Month ${Math.round(n)}`, better: "low" },
  { label: "LTV / CAC", hint: "lifetime value per acquisition cost", value: (r) => num(r.metrics?.ltv_cac_ratio), format: (n) => `${n.toFixed(1)}×`, better: "high" },
  { label: "Gross margin", value: (r) => num(r.metrics?.gross_margin_pct), format: (n) => `${Math.round(n)}%`, better: "high" },
  { label: "Payback", hint: "months to earn back CAC", value: (r) => num(r.metrics?.payback_months), format: (n) => `${n.toFixed(1)} mo`, better: "low" },
  { label: "Revenue, first 12 months", value: (r) => num(r.metrics?.revenue_12m), format: (n, r) => compactMoney(n, cur(r)), better: "high" },
  { label: "Obtainable market (SOM)", value: (r) => num(r.metrics?.som), format: (n, r) => compactMoney(n, cur(r)), better: "high" },
  { label: "Funding gap", hint: "cash needed beyond your budget", value: (r) => num(r.metrics?.funding_gap), format: (n, r) => (n > 0 ? compactMoney(n, cur(r)) : "None"), better: "low" },
  { label: "High-severity risks", value: (r) => (r.risks || []).filter((x) => /high|critical/i.test(x.severity)).length, format: (n) => `${n}`, better: "low" },
];

function CashChart({ reports }: { reports: IdeaAnalysisReport[] }) {
  const series = reports.map((r) => (r.metrics?.monthly_projection || []).map((m) => m.cash));
  const all = series.flat();
  if (!all.length) return null;
  const min = Math.min(0, ...all);
  const max = Math.max(...all, 1);
  const len = Math.max(...series.map((s) => s.length));
  const W = 600, H = 200;
  const x = (i: number) => (i / Math.max(1, len - 1)) * W;
  const y = (v: number) => H - ((v - min) / (max - min || 1)) * H;
  return (
    <svg viewBox={`0 0 ${W} ${H + 4}`} className="h-[220px] w-full overflow-visible" preserveAspectRatio="none">
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--line-strong)" strokeDasharray="4 4" />
      {series.map((s, si) => (
        <motion.path
          key={si}
          d={s.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
          fill="none" stroke={COLORS[si]} strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: si * 0.15, ease: [0.2, 0.8, 0.2, 1] }}
        />
      ))}
    </svg>
  );
}

export default function ComparePage() {
  const { user } = useAuth();
  const email = user?.email || "";
  const [reports, setReports] = useState<IdeaAnalysisReport[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (email) fetchReports(email).then((rs) => {
      setReports(rs);
      setPicked((p) => (p.length ? p : rs.slice(0, Math.min(3, rs.length)).map(reportId)));
    });
  }, [email]);

  const chosen = useMemo(() => picked.map((id) => reports?.find((r) => reportId(r) === id)).filter(Boolean) as IdeaAnalysisReport[], [picked, reports]);

  const winners = useMemo(() => {
    return ROWS.map((row) => {
      const vals = chosen.map((r) => row.value(r));
      const valid = vals.filter((v): v is number => v !== null);
      if (valid.length < 2) return -1;
      const best = row.better === "high" ? Math.max(...valid) : Math.min(...valid);
      const idx = vals.findIndex((v) => v === best);
      return vals.filter((v) => v === best).length > 1 ? -1 : idx;
    });
  }, [chosen]);

  const wins = chosen.map((_, i) => winners.filter((w) => w === i).length);
  const leader = wins.length ? wins.indexOf(Math.max(...wins)) : -1;

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? [...p.slice(1), id] : [...p, id]));

  if (reports && reports.length < 2) {
    return (
      <main className="page py-8 lg:py-10">
        <PageHeader eyebrow="Decide" title="Compare ideas" />
        <div className="mt-8"><EmptyState icon="scale" title="You need at least two reports" description="Analyse another idea, or a variation of this one, then compare them side by side." action={<Link href="/" className="btn btn-primary"><Icon name="sparkles" size={15} /> New analysis</Link>} /></div>
      </main>
    );
  }

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader
        eyebrow="Decide"
        title={<>Compare <span className="text-gradient">ideas</span></>}
        description="Put up to three reports side by side. The best value on each measure is highlighted, so the stronger bet is obvious."
      />

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
        {!reports ? [0, 1, 2].map((i) => <div key={i} className="skeleton h-9 w-40 rounded-full" />) : reports.map((r) => {
          const id = reportId(r);
          const idx = picked.indexOf(id);
          return (
            <button key={id} type="button" className="chip shrink-0" aria-pressed={idx >= 0} onClick={() => toggle(id)}>
              <span className="h-2 w-2 rounded-full" style={{ background: idx >= 0 ? COLORS[idx] : "var(--line-strong)" }} />
              {r.name} <span className="tabular text-ink-3">{scoreOf(r)}</span>
            </button>
          );
        })}
      </div>

      {chosen.length >= 2 && (
        <>
          <div className="mt-6 grid gap-4" style={{ gridTemplateColumns: `repeat(${chosen.length}, minmax(0, 1fr))` }}>
            {chosen.map((r, i) => {
              const v = verdictOf(r);
              const tier = tierOf(scoreOf(r));
              return (
                <motion.div key={reportId(r)} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
                  className={`card relative overflow-hidden p-5 ${i === leader && wins[i] > 0 ? "card-featured" : ""}`}>
                  <span className="absolute inset-x-0 top-0 h-1" style={{ background: COLORS[i] }} />
                  {i === leader && wins[i] > 0 && (
                    <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-accent to-[var(--accent-2)] px-2.5 py-1 text-[11.5px] font-medium text-white"><Icon name="award" size={12} /> Stronger bet</span>
                  )}
                  <div className="flex items-center gap-4">
                    <ScoreRing score={scoreOf(r)} size={84} stroke={8} tone={v.tone} />
                    <div className="min-w-0">
                      <Link href={`/analysis?id=${reportId(r)}`} className="block truncate text-[17px] font-medium tracking-tight text-ink hover:underline">{r.name}</Link>
                      <div className="truncate text-[12.5px] text-ink-3">{r.detected_sector} · {r.target_location}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge tone={v.tone} dot>{v.headline}</Badge><Badge>{tier.label}</Badge></div>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-[13px] text-ink-2">{r.tagline}</p>
                  <div className="mt-3 text-[12px] text-ink-3">Leads on <span className="font-medium text-ink">{wins[i]}</span> of {ROWS.length} measures</div>
                </motion.div>
              );
            })}
          </div>

          <div className="card mt-6 overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left">
                  <th className="px-5 py-3 font-medium text-ink-3">Measure</th>
                  {chosen.map((r, i) => (
                    <th key={reportId(r)} className="px-5 py-3 font-medium text-ink"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: COLORS[i] }} />{r.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row, ri) => (
                  <tr key={row.label} className="border-b border-line last:border-0">
                    <td className="px-5 py-3">
                      <div className="text-ink">{row.label}</div>
                      {row.hint && <div className="text-[11.5px] text-ink-3">{row.hint}</div>}
                    </td>
                    {chosen.map((r, i) => {
                      const v = row.value(r);
                      const win = winners[ri] === i;
                      return (
                        <td key={reportId(r)} className="px-5 py-3">
                          <span className={`tabular inline-flex items-center gap-1.5 rounded-lg px-2 py-1 ${win ? "bg-positive-soft font-medium text-positive" : "text-ink-2"}`}>
                            {win && <Icon name="star" size={12} />}{v === null ? "—" : row.format(v, r)}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td className="px-5 py-3 text-ink">Verdict</td>
                  {chosen.map((r) => <td key={reportId(r)} className="px-5 py-3 text-[12.5px] text-ink-2">{r.decision_verdict?.verdict_reason || verdictOf(r).headline}</td>)}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card mt-6 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-medium text-ink">Cash position over time</h2>
              <div className="flex flex-wrap gap-3 text-[12px] text-ink-3">
                {chosen.map((r, i) => <span key={reportId(r)} className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-full" style={{ background: COLORS[i] }} />{r.name}</span>)}
                <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-line-strong" />Zero</span>
              </div>
            </div>
            <div className="mt-4"><CashChart reports={chosen} /></div>
            <p className="mt-2 text-[12px] text-ink-3">Each line is that report’s projected cash balance, month by month, in its own currency. Lines that dip lower need more funding.</p>
          </div>
        </>
      )}
      {reports && reports.length >= 2 && chosen.length < 2 && (
        <div className="mt-8"><EmptyState icon="scale" title="Pick at least two reports" description="Tap the reports above to add them to the comparison." /></div>
      )}
    </main>
  );
}
