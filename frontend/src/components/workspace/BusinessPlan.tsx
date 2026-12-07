"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import type { IdeaAnalysisReport } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { displayName, getProfile } from "@/lib/profile";
import { compactMoney, fullNumber, scoreOf, scoreTone, toneClasses, verdictOf } from "@/lib/format";
import { currencyOf, effectiveMetrics } from "@/lib/model";
import {
  CANVAS_META,
  buildCanvas,
  experiments,
  interviewScript,
  kpiTargets,
  ninetyDayPlan,
  summaryFinancials,
  type CanvasKey,
} from "@/lib/plan";
import { Icon, Notice, Tabs, useToast } from "@/components/ui";
import { Stagger, StaggerItem } from "@/components/motion";

type View = "canvas" | "summary" | "launch";
type PlanDoc = { canvas: Partial<Record<CanvasKey, string>>; done: Record<string, boolean> };

const docKey = (id: string) => `so_plandoc_${id}`;

export default function BusinessPlan({ report, id }: { report: IdeaAnalysisReport; id: string }) {
  const [view, setView] = useState<View>("canvas");
  const [doc, setDoc] = useState<PlanDoc>({ canvas: {}, done: {} });
  const [ready, setReady] = useState(false);
  const [modelVersion, setModelVersion] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(docKey(id));
      if (raw) setDoc({ canvas: {}, done: {}, ...JSON.parse(raw) });
    } catch {}
    setReady(true);
    const onModel = () => setModelVersion((v) => v + 1);
    window.addEventListener("so-model-changed", onModel);
    return () => window.removeEventListener("so-model-changed", onModel);
  }, [id]);

  useEffect(() => {
    if (ready) localStorage.setItem(docKey(id), JSON.stringify(doc));
  }, [doc, id, ready]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { metrics, fromModel } = useMemo(() => effectiveMetrics(report, id), [report, id, modelVersion]);

  return (
    <div className="page pb-24 pt-8">
      <div className="no-print mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 className="font-display text-[30px] text-ink">Business plan</h2>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-2">
            The one-page tools founders actually use: a lean canvas, an executive summary to send, and a 90-day launch kit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs<View>
            size="sm"
            value={view}
            onChange={setView}
            items={[
              { value: "canvas", label: "Lean canvas", icon: "grid" },
              { value: "summary", label: "One-pager", icon: "file" },
              { value: "launch", label: "Launch kit", icon: "rocket" },
            ]}
          />
          <button className="btn btn-secondary btn-sm" onClick={() => window.print()} title="Print or save as PDF">
            <Icon name="print" size={14} /> Print
          </button>
        </div>
      </div>
      {fromModel && (
        <div className="no-print mb-4">
          <Notice tone="info" icon="sliders">Numbers come from your edited financial model.</Notice>
        </div>
      )}

      <motion.div key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}>
        {view === "canvas" && (
          <LeanCanvas
            report={report}
            metrics={metrics}
            overrides={doc.canvas}
            onEdit={(k, v) => setDoc((d) => ({ ...d, canvas: { ...d.canvas, [k]: v } }))}
            onReset={() => setDoc((d) => ({ ...d, canvas: {} }))}
          />
        )}
        {view === "summary" && <OnePager report={report} metrics={metrics} />}
        {view === "launch" && (
          <LaunchKit report={report} metrics={metrics} done={doc.done} onToggle={(k) => setDoc((d) => ({ ...d, done: { ...d.done, [k]: !d.done[k] } }))} />
        )}
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------- lean canvas */

const LAYOUT: { key: CanvasKey; area: string }[] = [
  { key: "problem", area: "lg:col-start-1 lg:row-start-1 lg:row-span-2" },
  { key: "solution", area: "lg:col-start-2 lg:row-start-1" },
  { key: "metrics", area: "lg:col-start-2 lg:row-start-2" },
  { key: "uvp", area: "lg:col-start-3 lg:row-start-1 lg:row-span-2" },
  { key: "advantage", area: "lg:col-start-4 lg:row-start-1" },
  { key: "channels", area: "lg:col-start-4 lg:row-start-2" },
  { key: "segments", area: "lg:col-start-5 lg:row-start-1 lg:row-span-2" },
];

function LeanCanvas({
  report,
  metrics,
  overrides,
  onEdit,
  onReset,
}: {
  report: IdeaAnalysisReport;
  metrics: ReturnType<typeof effectiveMetrics>["metrics"];
  overrides: Partial<Record<CanvasKey, string>>;
  onEdit: (k: CanvasKey, v: string) => void;
  onReset: () => void;
}) {
  const generated = useMemo(() => buildCanvas(report, metrics), [report, metrics]);
  const value = (k: CanvasKey) => overrides[k] ?? generated[k];
  const box = (k: CanvasKey, className = "") => (
    <CanvasBox key={k} k={k} value={value(k)} edited={overrides[k] !== undefined} onChange={(v) => onEdit(k, v)} className={className} highlight={k === "uvp"} />
  );
  return (
    <div>
      <div className="mb-3 hidden items-baseline justify-between print:flex">
        <h1 className="font-display text-[26px] text-ink">{report.name} — Lean canvas</h1>
        <span className="text-[12px] text-ink-3">{new Date().toLocaleDateString()}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:grid-rows-[minmax(190px,auto)_minmax(190px,auto)]">
        {LAYOUT.map((l) => box(l.key, l.area))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {box("costs")}
        {box("revenue")}
      </div>
      <div className="no-print mt-4 flex items-center justify-between text-[12.5px] text-ink-3">
        <span>Click any box to edit. Changes are saved on this device.</span>
        {Object.keys(overrides).length > 0 && (
          <button className="font-medium text-accent-text hover:underline" onClick={onReset}>Restore generated canvas</button>
        )}
      </div>
    </div>
  );
}

function CanvasBox({ k, value, edited, onChange, className, highlight }: { k: CanvasKey; value: string; edited: boolean; onChange: (v: string) => void; className?: string; highlight?: boolean }) {
  const meta = CANVAS_META[k];
  return (
    <div className={`card group flex flex-col p-4 ${highlight ? "bg-accent-soft/40 ring-1 ring-accent/25" : ""} ${className}`}>
      <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
        <Icon name={meta.icon} size={14} className="text-accent" />
        {meta.label}
        {edited && <span className="no-print ml-auto h-1.5 w-1.5 rounded-full bg-accent" title="Edited" />}
      </div>
      <div className="mt-0.5 text-[11.5px] text-ink-3">{meta.hint}</div>
      <div
        contentEditable
        suppressContentEditableWarning
        onBlur={(e) => {
          const v = (e.currentTarget.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
          if (v !== value) onChange(v);
        }}
        className="mt-3 flex-1 whitespace-pre-line rounded-lg text-[13px] leading-relaxed text-ink-2 outline-none transition-shadow focus:bg-surface focus:text-ink focus:shadow-[0_0_0_2px_var(--accent)]"
      >
        {value}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ one-pager */

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent-text">{title}</h3>
      <div className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

function OnePager({ report, metrics }: { report: IdeaAnalysisReport; metrics: ReturnType<typeof effectiveMetrics>["metrics"] }) {
  const { user } = useAuth();
  const email = user?.email || "";
  const profile = email ? getProfile(email) : {};
  const founder = profile.name || displayName(email);
  const fin = summaryFinancials(report, metrics);
  const score = scoreOf(report);
  const verdict = verdictOf(report);
  const currency = currencyOf(report);
  const proj = metrics.monthly_projection || [];
  const max = Math.max(...proj.map((p) => p.revenue), 1);
  const toast = useToast();

  const copyText = () => {
    const txt = [
      `${report.name} — ${report.tagline}`,
      "",
      report.plain_english_summary || "",
      "",
      `Problem: ${report.outline?.problem}`,
      `Solution: ${report.outline?.solution}`,
      `Market: ${fin.tam} total, ${fin.som} obtainable`,
      `Business model: ${report.outline?.revenue_model}`,
      `Financials: ${fin.y1} year-1 revenue, ${fin.y2} year-2, break-even ${fin.breakeven.toLowerCase()}`,
      `Contact: ${founder}${email ? `, ${email}` : ""}`,
    ].join("\n");
    navigator.clipboard?.writeText(txt).then(() => toast("Summary copied as text", "positive"));
  };

  return (
    <div>
      <div className="no-print mb-3 flex justify-end">
        <button className="btn btn-ghost btn-sm" onClick={copyText}><Icon name="copy" size={14} /> Copy as text</button>
      </div>
      <article className="card mx-auto max-w-[860px] p-8 shadow-card sm:p-12 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b border-line pb-6">
          <div className="flex items-start gap-4">
            {report.logo_url?.startsWith("data:image/svg+xml") && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={report.logo_url} alt="" className="h-12 w-12 rounded-[14px]" />
            )}
            <div>
              <h1 className="font-display text-[34px] leading-tight text-ink">{report.name}</h1>
              <p className="mt-0.5 text-[15px] text-ink-2">{report.tagline}</p>
              <p className="mt-1.5 text-[12px] text-ink-3">{report.detected_sector} · {report.target_location} · Executive summary</p>
            </div>
          </div>
          <div className={`shrink-0 rounded-2xl px-4 py-2.5 text-center ${toneClasses[scoreTone(score)].bg}`}>
            <div className={`display-number text-[30px] leading-none ${toneClasses[scoreTone(score)].text}`}>{score}</div>
            <div className={`mt-1 text-[11px] font-medium ${toneClasses[scoreTone(score)].text}`}>{verdict.label}</div>
          </div>
        </header>

        {report.plain_english_summary && <p className="mt-6 text-[15.5px] leading-relaxed text-ink">{report.plain_english_summary}</p>}

        <div className="mt-7 grid gap-7 sm:grid-cols-2">
          <Block title="The problem">{report.outline?.problem}</Block>
          <Block title="Our solution">{report.outline?.solution}</Block>
          <Block title="Customers">{report.outline?.target_market}</Block>
          <Block title="Business model">{report.outline?.revenue_model}</Block>
          <Block title="What makes us different">{report.usp?.statement}</Block>
          <Block title="Competition">
            {(report.competitors || []).slice(0, 3).map((c) => c.name).join(", ") || "—"}
          </Block>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Obtainable market", fin.som],
            ["Year-1 revenue", fin.y1],
            ["Year-2 revenue", fin.y2],
            ["Cash break-even", fin.breakeven],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-surface-2 px-4 py-3">
              <div className="text-[11.5px] text-ink-3">{k}</div>
              <div className="display-number tabular mt-1 text-[22px] text-ink">{v}</div>
            </div>
          ))}
        </div>

        {proj.length > 0 && (
          <div className="mt-5">
            <div className="flex h-16 items-end gap-[3px]">
              {proj.map((p) => (
                <div key={p.month} className="flex-1 rounded-t-[3px] bg-accent/70" style={{ height: `${Math.max(3, (p.revenue / max) * 100)}%` }} title={`Month ${p.month}: ${compactMoney(p.revenue, currency)}`} />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10.5px] text-ink-3"><span>Month 1</span><span>Monthly revenue, base case</span><span>Month 24</span></div>
          </div>
        )}

        <div className="mt-8 grid gap-7 sm:grid-cols-2">
          <Block title="Next milestones">
            <ul className="space-y-1">
              {(report.suggestions || []).slice(0, 3).map((s) => <li key={s.title}>• {s.title}</li>)}
            </ul>
          </Block>
          <Block title="Funding">
            {fin.gap === "None" ? "The base case reaches break-even within the current budget." : `The base case needs about ${fin.gap} beyond the current budget to reach break-even.`}
          </Block>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[12.5px] text-ink-3">
          <span><span className="font-medium text-ink">{founder}</span>{profile.company ? ` · ${profile.company}` : ""}{email ? ` · ${email}` : ""}</span>
          <span>Prepared with Startup Oracle · {new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
        </footer>
      </article>
    </div>
  );
}

/* ----------------------------------------------------------- launch kit */

function LaunchKit({
  report,
  metrics,
  done,
  onToggle,
}: {
  report: IdeaAnalysisReport;
  metrics: ReturnType<typeof effectiveMetrics>["metrics"];
  done: Record<string, boolean>;
  onToggle: (k: string) => void;
}) {
  const phases = useMemo(() => ninetyDayPlan(report, metrics), [report, metrics]);
  const targets = useMemo(() => kpiTargets(metrics), [metrics]);
  const script = useMemo(() => interviewScript(report), [report]);
  const tests = useMemo(() => experiments(report, metrics), [report, metrics]);
  const currency = currencyOf(report);
  const total = phases.reduce((n, p) => n + p.tasks.length, 0);
  const completed = phases.reduce((n, p, pi) => n + p.tasks.filter((_, ti) => done[`${pi}-${ti}`]).length, 0);

  return (
    <div className="space-y-10">
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-[24px] text-ink">90-day plan</h3>
            <p className="mt-1 text-[13px] text-ink-3">Validate before you build, then launch small and grow what works.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-surface-3">
              <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${(completed / Math.max(1, total)) * 100}%` }} />
            </div>
            <span className="tabular text-[12.5px] text-ink-3">{completed}/{total}</span>
          </div>
        </div>
        <Stagger className="grid gap-4 lg:grid-cols-3">
          {phases.map((p, pi) => (
            <StaggerItem key={p.title}>
              <div className="card h-full p-5">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent-text">{p.days}</span>
                  <span className="tabular text-[11.5px] text-ink-3">Phase {pi + 1}</span>
                </div>
                <div className="mt-1.5 text-[18px] font-medium text-ink">{p.title}</div>
                <div className="text-[12.5px] text-ink-3">{p.goal}</div>
                <ul className="mt-4 space-y-1">
                  {p.tasks.map((t, ti) => {
                    const k = `${pi}-${ti}`;
                    return (
                      <li key={k}>
                        <button onClick={() => onToggle(k)} className="flex w-full gap-2.5 rounded-lg px-1.5 py-1.5 text-left text-[13px] hover:bg-ink/[0.03]">
                          <span className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors ${done[k] ? "border-accent bg-accent text-on-accent" : "border-line-strong"}`}>
                            {done[k] && <Icon name="check" size={11} strokeWidth={3} />}
                          </span>
                          <span className={done[k] ? "text-ink-3 line-through" : "text-ink-2"}>{t}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="card overflow-hidden">
          <div className="border-b border-line px-5 py-3.5">
            <div className="text-[14px] font-semibold text-ink">KPI targets</div>
            <div className="text-[12.5px] text-ink-3">From the base-case model. Beat these and you’re ahead of plan.</div>
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-ink-3">
                <th className="px-5 py-2.5 text-left font-medium">Month</th>
                <th className="px-3 py-2.5 text-right font-medium">Customers</th>
                <th className="px-3 py-2.5 text-right font-medium">Revenue / mo</th>
                <th className="px-5 py-2.5 text-right font-medium">Cash</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {targets.map((t) => (
                <tr key={t.month} className="border-t border-line">
                  <td className="px-5 py-2.5 text-ink">Month {t.month}</td>
                  <td className="px-3 py-2.5 text-right text-ink">{fullNumber(t.customers)}</td>
                  <td className="px-3 py-2.5 text-right text-ink">{compactMoney(t.revenue, currency)}</td>
                  <td className={`px-5 py-2.5 text-right ${t.cash < 0 ? "text-danger" : "text-ink"}`}>{compactMoney(t.cash, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card p-5">
          <div className="text-[14px] font-semibold text-ink">Validation experiments</div>
          <div className="text-[12.5px] text-ink-3">Cheap tests for the three assumptions the model is most sensitive to.</div>
          <ol className="mt-4 space-y-4">
            {tests.map((x, i) => (
              <li key={i} className="flex gap-3">
                <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent-text">{i + 1}</span>
                <div className="min-w-0 text-[13px]">
                  <div className="font-medium text-ink">{x.assumption}</div>
                  <div className="mt-0.5 leading-relaxed text-ink-2">{x.test}</div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] text-ink-3">
                    <span className="flex items-center gap-1"><Icon name="target" size={12} />{x.success}</span>
                    <span className="flex items-center gap-1"><Icon name="clock" size={12} />{x.cost}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[14px] font-semibold text-ink">Customer interview script</div>
            <div className="text-[12.5px] text-ink-3">20 minutes. Ask about the past, not hypotheticals, and never pitch until the end.</div>
          </div>
        </div>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          {script.map((s) => (
            <div key={s.section}>
              <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent-text">{s.section}</div>
              <ul className="mt-2 space-y-2">
                {s.questions.map((q) => (
                  <li key={q} className="flex gap-2 text-[13.5px] leading-relaxed text-ink-2">
                    <Icon name="message" size={14} className="mt-1 shrink-0 text-ink-3" />
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
