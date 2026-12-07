"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { fetchReports, getCachedReport, getLatestReportId, reportId } from "@/lib/reports";
import { compactMoney, scoreOf } from "@/lib/format";
import { Badge, EmptyState, Icon, Notice, PageHeader, Spinner } from "@/components/ui";
import type { IdeaAnalysisReport } from "@/types";

interface Percentiles {
  p10_worst: number;
  median: number;
  p90_best: number;
}
interface Comparison {
  metric_name: string;
  baseline: Percentiles;
  after: Percentiles;
  unit: string;
  direction: "up" | "down" | "neutral";
  delta_summary: string;
}
interface DecisionResult {
  session_step: number;
  decision_text: string;
  impact_label: "Positive" | "Neutral" | "Negative";
  explanation: string;
  metric_comparisons: Comparison[];
  milestone_summary_5?: string | null;
  warning?: string | null;
}
interface SimState {
  prob: number; // 0-1
  rev: number; // USD
  be: number; // months
  inv: number; // 0-100
}
interface SavedSim {
  sessionId: string;
  baseline: SimState;
  current: SimState;
  history: DecisionResult[];
}

const MAX_STEPS = 10;
const SUGGESTIONS = [
  "Raise prices by 15%",
  "Cut the marketing budget in half",
  "Hire a full-time salesperson",
  "Expand to a second city",
  "Offer an annual plan with 2 months free",
  "Partner with a local distributor",
];

function baselineFrom(report: IdeaAnalysisReport): SimState {
  const m = report.metrics || {};
  const fx = m.currency === "PKR" ? Number(m.fx_rate_pkr_per_usd || 277) : 1;
  let rev = typeof m.revenue_12m === "number" ? m.revenue_12m / fx : NaN;
  if (!Number.isFinite(rev)) {
    const raw = String(m.revenue_12m_p50 || "");
    const n = parseFloat(raw.replace(/[^0-9.]/g, ""));
    rev = Number.isFinite(n) ? (/PKR/i.test(raw) ? n / 277 : n) : 15000;
  }
  const be = Number(m.breakeven_month_value) || parseFloat(String(m.breakeven_months || "16")) || 16;
  const inv = parseFloat(String(m.launch_readiness || "")) || Math.round(scoreOf(report) * 0.9) || 35;
  const prob = Math.min(0.95, Math.max(0.05, scoreOf(report) / 100));
  return { prob, rev: Math.max(1000, rev), be, inv };
}

function SimulateInner() {
  const params = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const email = user?.email || "";
  const [reports, setReports] = useState<IdeaAnalysisReport[]>([]);
  const [report, setReport] = useState<IdeaAnalysisReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [sim, setSim] = useState<SavedSim | null>(null);
  const [decision, setDecision] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestedId = params.get("id");

  useEffect(() => {
    if (!email) return;
    fetchReports(email).then((list) => {
      setReports(list);
      const id = requestedId || getLatestReportId(email);
      const found = (id && (getCachedReport(email, id) || list.find((r) => reportId(r) === id))) || list[0] || null;
      setReport(found);
      setLoading(false);
    });
  }, [email, requestedId]);

  const storageKey = report ? `so_sim_${reportId(report)}` : null;

  useEffect(() => {
    if (!report || !storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setSim(JSON.parse(saved));
        return;
      }
    } catch {}
    const base = baselineFrom(report);
    setSim({ sessionId: `${reportId(report)}-${Date.now().toString(36)}`, baseline: base, current: base, history: [] });
  }, [report, storageKey]);

  const persist = (next: SavedSim) => {
    setSim(next);
    if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const currency = (report?.metrics?.currency as "PKR" | "USD") || "PKR";
  const fx = currency === "PKR" ? Number(report?.metrics?.fx_rate_pkr_per_usd || 277) : 1;
  const money = (usd: number) => compactMoney(usd * fx, currency);

  const run = async (text?: string) => {
    const t = (text ?? decision).trim();
    if (!sim || t.length < 3 || busy) return;
    if (sim.history.length >= MAX_STEPS) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<DecisionResult>("/simulate/execute", {
        body: {
          analysis_id: sim.sessionId,
          decision_text: t,
          // Used only if the server has no session yet (e.g. after a restart): continue from the current state
          baseline_probability: Math.min(0.95, Math.max(0.05, sim.current.prob)),
          baseline_revenue_mid: sim.current.rev,
          baseline_breakeven_months: sim.current.be,
          baseline_investability: sim.current.inv,
        },
      });
      // Apply each metric's median shift (after − before) so sampling noise in the "before" run never shows up as a change.
      const shift = (name: string) => {
        const c = res.metric_comparisons.find((m) => m.metric_name === name);
        return c ? c.after.median - c.baseline.median : 0;
      };
      const current: SimState = {
        prob: Math.min(0.95, Math.max(0.05, sim.current.prob + shift("Success Probability") / 100)),
        rev: Math.max(0, sim.current.rev + shift("12-Month Revenue")),
        be: Math.max(1, sim.current.be + shift("Break-Even Time")),
        inv: Math.min(100, Math.max(0, sim.current.inv + shift("Investability Score"))),
      };
      persist({ ...sim, current, history: [...sim.history, res] });
      setDecision("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The simulation failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!sim || !report) return;
    api("/simulate/reset", { body: { analysis_id: sim.sessionId } }).catch(() => {});
    const base = baselineFrom(report);
    persist({ sessionId: `${reportId(report)}-${Date.now().toString(36)}`, baseline: base, current: base, history: [] });
  };

  const trajectory = useMemo(() => {
    if (!sim) return [];
    const pts = [{ step: 0, prob: Math.round(sim.baseline.prob * 1000) / 10, label: "Start" }];
    sim.history.forEach((h, i) => {
      const c = h.metric_comparisons.find((m) => m.metric_name === "Success Probability");
      const prev = pts[pts.length - 1].prob;
      const next = c ? prev + (c.after.median - c.baseline.median) : prev;
      pts.push({ step: i + 1, prob: Math.round(Math.min(95, Math.max(5, next)) * 10) / 10, label: h.decision_text });
    });
    return pts;
  }, [sim]);

  if (loading) {
    return (
      <main className="page space-y-4 py-10">
        <div className="skeleton h-10 w-1/3" />
        <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}</div>
        <div className="skeleton h-72" />
      </main>
    );
  }

  if (!report || !sim) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-20">
        <EmptyState
          icon="flask"
          title="Analyse an idea first"
          description="The decision lab starts from one of your reports and shows how each move changes your odds, revenue and break-even."
          action={<Link href="/" className="btn btn-primary">New analysis</Link>}
        />
      </main>
    );
  }

  const stepsLeft = MAX_STEPS - sim.history.length;
  const b = sim.baseline;
  const c = sim.current;

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader
        eyebrow="Decision lab"
        title="What happens if you…"
        description="Describe a business decision in plain words. Each one runs 1,000 scenarios on top of the previous decisions, so you can stack moves and compare the outcome ranges."
        actions={
          <>
            <select
              className="field !w-auto max-w-[240px]"
              value={reportId(report)}
              onChange={(e) => router.push(`/simulate?id=${encodeURIComponent(e.target.value)}`)}
              aria-label="Report to simulate"
            >
              {reports.map((r) => (
                <option key={reportId(r)} value={reportId(r)}>
                  {r.name} ({scoreOf(r)})
                </option>
              ))}
            </select>
            <button className="btn btn-secondary" onClick={reset} disabled={!sim.history.length}>
              <Icon name="rotate" size={15} /> Reset
            </button>
          </>
        }
      />

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StateCard label="Success probability" value={`${(c.prob * 100).toFixed(1)}%`} delta={(c.prob - b.prob) * 100} unit="pts" />
        <StateCard label="12-month revenue" value={money(c.rev)} delta={((c.rev - b.rev) / b.rev) * 100} unit="%" />
        <StateCard label="Break-even" value={`${c.be.toFixed(1)} mo`} delta={c.be - b.be} unit="mo" invert />
        <StateCard label="Investability" value={`${c.inv.toFixed(0)}/100`} delta={c.inv - b.inv} unit="pts" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <div className="card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <label htmlFor="decision" className="text-[14px] font-semibold text-ink">Your next decision</label>
              <span className="tabular text-[12.5px] text-ink-3">{stepsLeft} of {MAX_STEPS} left</span>
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                id="decision"
                className="field"
                value={decision}
                onChange={(e) => setDecision(e.target.value.slice(0, 500))}
                onKeyDown={(e) => e.key === "Enter" && run()}
                placeholder="e.g. Raise the subscription price by 20% but add free weekend delivery"
                disabled={busy || stepsLeft === 0}
              />
              <button className="btn btn-primary" onClick={() => run()} disabled={busy || decision.trim().length < 3 || stepsLeft === 0}>
                {busy ? <Spinner size={15} /> : <Icon name="zap" size={15} />} Simulate
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => run(s)}
                  disabled={busy || stepsLeft === 0}
                  className="rounded-full border border-line px-3 py-1 text-[12.5px] text-ink-2 transition-colors hover:border-line-strong hover:text-ink disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
            {stepsLeft === 0 && <div className="mt-4"><Notice tone="warning">You’ve used all 10 decisions for this run. Reset to start again from the report baseline.</Notice></div>}
            {error && <div className="mt-4"><Notice tone="danger">{error}</Notice></div>}
          </div>

          {sim.history.length === 0 ? (
            <EmptyState
              icon="flask"
              title="No decisions yet"
              description={`Starting point: ${(b.prob * 100).toFixed(0)}% success probability, ${money(b.rev)} first-year revenue and break-even around month ${b.be.toFixed(0)}, taken from your “${report.name}” report.`}
            />
          ) : (
            <ol className="space-y-4">
              {[...sim.history].reverse().map((h, idx) => (
                <DecisionCard key={`${h.session_step}-${idx}`} result={h} step={sim.history.length - idx} money={money} />
              ))}
            </ol>
          )}
        </div>

        <aside className="grid gap-5 md:grid-cols-2 xl:block xl:space-y-5">
          <div className="card p-5">
            <h2 className="text-[14px] font-semibold text-ink">Success probability path</h2>
            <p className="mt-0.5 text-[12.5px] text-ink-3">Median outcome after each decision</p>
            <div className="mt-4 h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trajectory} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="step" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: "var(--text-3)", fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--text-3)", fontSize: 11 }} />
                  <Tooltip
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div className="max-w-[220px] rounded-lg border border-line bg-surface px-3 py-2 text-[12px] shadow-pop">
                          <div className="font-medium text-ink">{String(payload[0].payload.label)}</div>
                          <div className="tabular text-ink-2">{payload[0].payload.prob}% success</div>
                        </div>
                      ) : null
                    }
                  />
                  <Line type="monotone" dataKey="prob" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3, fill: "var(--chart-1)" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5 text-[13px] leading-relaxed text-ink-2">
            <h2 className="text-[14px] font-semibold text-ink">How to read results</h2>
            <ul className="mt-2.5 space-y-2">
              <li>Each bar spans the <b className="font-medium text-ink">10th to 90th percentile</b> of 1,000 scenarios; the tick marks the median.</li>
              <li>Grey is before the decision, coloured is after.</li>
              <li>Decisions stack: each one starts from the result of the last.</li>
            </ul>
            <Link href={`/analysis?id=${encodeURIComponent(reportId(report))}`} className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-accent-text hover:underline">
              Back to report <Icon name="arrowRight" size={13} />
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}

function StateCard({ label, value, delta, unit, invert }: { label: string; value: string; delta: number; unit: string; invert?: boolean }) {
  const meaningful = Math.abs(delta) >= 0.05;
  const good = invert ? delta < 0 : delta > 0;
  return (
    <div className="card p-4">
      <div className="text-[12.5px] text-ink-3">{label}</div>
      <div className="tabular mt-1 text-[22px] font-semibold tracking-tight text-ink">{value}</div>
      <div className={`tabular mt-0.5 flex items-center gap-1 text-[12.5px] ${!meaningful ? "text-ink-3" : good ? "text-positive" : "text-danger"}`}>
        {meaningful && <Icon name={delta > 0 ? "trendingUp" : "trendingDown"} size={13} />}
        {meaningful ? `${delta > 0 ? "+" : ""}${delta.toFixed(1)} ${unit} vs start` : "No change yet"}
      </div>
    </div>
  );
}

function DecisionCard({ result, step, money }: { result: DecisionResult; step: number; money: (usd: number) => string }) {
  const tone = result.impact_label === "Positive" ? "positive" : result.impact_label === "Negative" ? "danger" : "neutral";
  return (
    <li className="card fade-up overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <div className="eyebrow">Decision {step}</div>
          <div className="mt-1 text-[15px] font-semibold text-ink">{result.decision_text}</div>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{result.explanation}</p>
        </div>
        <Badge tone={tone} dot>{result.impact_label}</Badge>
      </div>
      <div className="grid gap-x-8 gap-y-4 px-5 py-4 sm:grid-cols-2">
        {result.metric_comparisons.map((c) => (
          <RangeRow key={c.metric_name} c={c} money={money} />
        ))}
      </div>
      {(result.warning || result.milestone_summary_5) && (
        <div className="space-y-2 px-5 pb-4">
          {result.warning && <Notice tone="warning">{result.warning}</Notice>}
          {result.milestone_summary_5 && <Notice tone="info" title="Five-decision checkpoint">{result.milestone_summary_5}</Notice>}
        </div>
      )}
    </li>
  );
}

function RangeRow({ c, money }: { c: Comparison; money: (usd: number) => string }) {
  const fmt = (v: number) => (c.unit === "USD" ? money(v) : c.unit === "months" ? `${v.toFixed(1)} mo` : `${v.toFixed(1)}%`);
  const lo = Math.min(c.baseline.p10_worst, c.after.p10_worst);
  const hi = Math.max(c.baseline.p90_best, c.after.p90_best);
  const span = hi - lo || 1;
  const pos = (v: number) => `${((v - lo) / span) * 100}%`;
  const width = (a: number, b: number) => `${Math.max(1.5, ((b - a) / span) * 100)}%`;
  const deltaTone = c.direction === "up" ? "text-positive" : c.direction === "down" ? "text-danger" : "text-ink-3";
  const deltaText = c.unit === "USD" ? `${c.after.median - c.baseline.median >= 0 ? "+" : "−"}${money(Math.abs(c.after.median - c.baseline.median)).replace("−", "")}` : c.delta_summary;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
        <span className="font-medium text-ink">{c.metric_name}</span>
        <span className={`tabular ${deltaTone}`}>{deltaText}</span>
      </div>
      <div className="relative mt-2 h-5">
        <div className="absolute top-1 h-1.5 rounded-full bg-surface-3" style={{ left: pos(c.baseline.p10_worst), width: width(c.baseline.p10_worst, c.baseline.p90_best) }} />
        <div className="absolute top-1 h-[3px] w-[2px] -translate-x-1/2 bg-ink-3" style={{ left: pos(c.baseline.median) }} />
        <div
          className={`absolute top-3 h-1.5 rounded-full ${c.direction === "down" ? "bg-danger" : c.direction === "up" ? "bg-positive" : "bg-accent"}`}
          style={{ left: pos(c.after.p10_worst), width: width(c.after.p10_worst, c.after.p90_best), opacity: 0.8 }}
        />
        <div className="absolute top-2.5 h-2.5 w-[2px] -translate-x-1/2 bg-ink" style={{ left: pos(c.after.median) }} />
      </div>
      <div className="tabular flex justify-between text-[11.5px] text-ink-3">
        <span>{fmt(c.after.p10_worst)}</span>
        <span className="font-medium text-ink-2">{fmt(c.after.median)}</span>
        <span>{fmt(c.after.p90_best)}</span>
      </div>
    </div>
  );
}

export default function SimulatePage() {
  return (
    <Suspense fallback={null}>
      <SimulateInner />
    </Suspense>
  );
}
