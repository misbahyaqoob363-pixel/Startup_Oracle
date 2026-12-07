"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { IdeaAnalysisReport, ReportMetrics } from "@/types";
import { ApiError } from "@/lib/api";
import { compactMoney, fullNumber, scoreTone, toneClasses } from "@/lib/format";
import {
  PRESETS,
  baseInputs,
  currencyOf,
  fxOf,
  loadModel,
  runModel,
  saveModel,
  yearTotals,
  type ModelInputs,
  type Scenario,
} from "@/lib/model";
import { AnimatedNumber } from "@/components/motion";
import { EmptyState, Icon, Modal, Notice, ScoreRing, Spinner, Tabs, useToast } from "@/components/ui";
import ProjectionChart from "@/components/report/ProjectionChart";

type Num = keyof Pick<
  ModelInputs,
  | "unit_price_usd"
  | "variable_cost_fraction"
  | "cac_usd"
  | "monthly_fixed_costs_usd"
  | "monthly_growth_rate"
  | "monthly_churn_rate"
  | "starting_customers"
  | "target_population"
  | "serviceable_fraction"
  | "achievable_share"
  | "budget_usd"
>;

type Kind = "money" | "pct" | "count";
type SliderDef = { key: Num; label: string; kind: Kind; group: string; hint: string; min: (b: number) => number; max: (b: number) => number };

const SLIDERS: SliderDef[] = [
  { key: "unit_price_usd", label: "Price / customer / month", kind: "money", group: "Revenue", hint: "What one customer pays you each month on average.", min: (b) => Math.max(0.25, b * 0.2), max: (b) => b * 4 },
  { key: "starting_customers", label: "Launch customers", kind: "count", group: "Revenue", hint: "Customers you start with in month one.", min: () => 1, max: (b) => Math.max(50, b * 5) },
  { key: "monthly_growth_rate", label: "Monthly growth", kind: "pct", group: "Revenue", hint: "New customers each month as a share of current customers.", min: () => 0, max: () => 0.4 },
  { key: "monthly_churn_rate", label: "Monthly churn", kind: "pct", group: "Retention", hint: "Share of customers who leave each month.", min: () => 0.01, max: () => 0.35 },
  { key: "variable_cost_fraction", label: "Variable cost", kind: "pct", group: "Costs", hint: "Cost to serve, as a share of revenue (ingredients, couriers, payment fees).", min: () => 0.1, max: () => 0.85 },
  { key: "cac_usd", label: "Cost to acquire (CAC)", kind: "money", group: "Costs", hint: "Marketing and sales spend per new customer.", min: (b) => Math.max(2, b * 0.2), max: (b) => b * 4 },
  { key: "monthly_fixed_costs_usd", label: "Fixed costs / month", kind: "money", group: "Costs", hint: "Salaries, rent, software and other costs that don’t scale with customers.", min: (b) => Math.max(50, b * 0.2), max: (b) => b * 4 },
  { key: "budget_usd", label: "Starting capital", kind: "money", group: "Capital", hint: "Cash in the bank on day one.", min: () => 0, max: (b) => Math.max(b * 5, 2000) },
  { key: "target_population", label: "Addressable people / businesses", kind: "count", group: "Market", hint: "Everyone in your area who could buy this.", min: (b) => Math.max(100, Math.round(b * 0.1)), max: (b) => b * 10 },
  { key: "serviceable_fraction", label: "Reachable share (SAM)", kind: "pct", group: "Market", hint: "The part you can serve with your channel and location.", min: () => 0.001, max: () => 1 },
  { key: "achievable_share", label: "Winnable share (SOM)", kind: "pct", group: "Market", hint: "The share of reachable customers you can realistically win.", min: () => 0.001, max: () => 0.5 },
];

const GROUPS = ["Revenue", "Retention", "Costs", "Capital", "Market"];

function niceStep(range: number, kind: Kind) {
  if (kind === "pct") return range > 0.5 ? 0.005 : 0.001;
  if (kind === "count") return Math.max(1, Math.pow(10, Math.floor(Math.log10(Math.max(range, 1))) - 2));
  return Math.pow(10, Math.floor(Math.log10(Math.max(range, 0.01))) - 2);
}

export default function FinancialModel({ report, id }: { report: IdeaAnalysisReport; id: string }) {
  const toast = useToast();
  const base = useMemo(() => baseInputs(report), [report]);
  const fx = fxOf(report);
  const currency = currencyOf(report);
  const idea = report.input?.idea || report.outline?.solution || "";

  const [inputs, setInputs] = useState<ModelInputs | null>(base);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [useInDeck, setUseInDeck] = useState(false);
  const [baseline, setBaseline] = useState<ReportMetrics | null>(null);
  const [result, setResult] = useState<ReportMetrics | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const hydrated = useRef(false);

  // Restore the founder's last edits
  useEffect(() => {
    if (!base) return;
    const saved = loadModel(id);
    if (saved) {
      setInputs({ ...base, ...saved.inputs });
      setScenarios(saved.scenarios || []);
      setUseInDeck(!!saved.useInDeck);
    } else setInputs(base);
    hydrated.current = true;
  }, [base, id]);

  // Baseline run with the report's own inputs, so every comparison is like for like
  useEffect(() => {
    if (!base) return;
    const ctrl = new AbortController();
    runModel(base, idea, ctrl.signal).then(setBaseline).catch(() => {});
    return () => ctrl.abort();
  }, [base, idea]);

  // Live recompute (debounced)
  useEffect(() => {
    if (!inputs) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setBusy(true);
      runModel(inputs, idea, ctrl.signal)
        .then((m) => {
          setResult(m);
          setError(null);
        })
        .catch((e) => {
          if (e?.name !== "AbortError") setError(e instanceof ApiError ? e.message : "Couldn’t recompute the model.");
        })
        .finally(() => setBusy(false));
    }, 140);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [inputs, idea]);

  // Persist
  useEffect(() => {
    if (!hydrated.current || !inputs) return;
    saveModel(id, { inputs, scenarios, useInDeck, metrics: result || undefined });
  }, [id, inputs, scenarios, useInDeck, result]);

  const set = (key: Num, value: number) => setInputs((cur) => (cur ? { ...cur, [key]: value } : cur));

  if (!base || !inputs) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16">
        <EmptyState icon="sliders" title="This report has no model inputs" description="It was created before the financial model existed. Re-run the idea to unlock the live model." />
      </div>
    );
  }

  const m = result || baseline;
  const changed = (Object.keys(base) as (keyof ModelInputs)[]).some((k) => typeof base[k] === "number" && Math.abs((inputs[k] as number) - (base[k] as number)) > 1e-9);
  const fmt = (k: Kind, v: number) => {
    if (k === "pct") return `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
    if (k === "count") return fullNumber(v);
    const d = v * fx;
    if (currency === "PKR") return `PKR ${fullNumber(d)}`;
    return d < 100 ? `$${d.toFixed(2)}` : `$${fullNumber(d)}`;
  };
  const money = (v?: number | null) => compactMoney(v ?? undefined, currency);

  const saveScenario = (name: string) => {
    const sc: Scenario = { id: Math.random().toString(36).slice(2, 9), name, inputs, created_at: new Date().toISOString() };
    setScenarios((s) => [sc, ...s].slice(0, 8));
    toast(`Saved “${name}”`, "positive");
  };

  const exportCsv = () => {
    const rows = m?.monthly_projection || [];
    const head = ["Month", "Customers", `Revenue (${currency})`, `Costs (${currency})`, `Net (${currency})`, `Cash (${currency})`];
    const body = rows.map((r) => [r.month, r.customers, r.revenue, r.costs, r.net, r.cash].join(","));
    const assumptions = SLIDERS.map((s) => `"${s.label}","${fmt(s.kind, inputs[s.key])}"`);
    const csv = [`"${report.name} — financial model"`, "", ...assumptions, "", head.join(","), ...body].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${report.name.replace(/[^\w]+/g, "-").toLowerCase()}-model.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const score = Math.round((Number(m?.feasibility_score) || 0) * 100);
  const baseScore = Math.round((Number(baseline?.feasibility_score) || 0) * 100);
  const years = m ? yearTotals(m) : null;
  const baseYears = baseline ? yearTotals(baseline) : null;

  const kpis: { label: string; value: number | null; format: (n: number) => string; base: number | null; better: "up" | "down"; icon: string }[] = [
    { label: "Break-even", value: Number(m?.breakeven_month_value) || null, format: (n) => `${Math.round(n)} mo`, base: Number(baseline?.breakeven_month_value) || null, better: "down", icon: "clock" },
    { label: "Year-1 revenue", value: years?.y1.revenue ?? null, format: (n) => money(n), base: baseYears?.y1.revenue ?? null, better: "up", icon: "trendingUp" },
    { label: "Year-2 revenue", value: years?.y2.revenue ?? null, format: (n) => money(n), base: baseYears?.y2.revenue ?? null, better: "up", icon: "trendingUp" },
    { label: "Funding gap", value: Number(m?.funding_gap ?? 0), format: (n) => (n <= 0 ? "None" : money(n)), base: Number(baseline?.funding_gap ?? 0), better: "down", icon: "wallet" },
    { label: "LTV / CAC", value: Number(m?.ltv_cac_ratio) || null, format: (n) => `${n.toFixed(1)}×`, base: Number(baseline?.ltv_cac_ratio) || null, better: "up", icon: "target" },
    { label: "Month-24 customers", value: years?.y2.endCustomers ?? null, format: (n) => fullNumber(n), base: baseYears?.y2.endCustomers ?? null, better: "up", icon: "users" },
  ];

  return (
    <div className="page pb-24 pt-8">
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 className="font-display text-[30px] text-ink">Financial model</h2>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-2">
            The same engine as your report. Drag any assumption and the score, cash curve and P&amp;L update instantly.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <Tabs<string>
            size="sm"
            value={PRESETS.find((p) => JSON.stringify(p.apply(base)) === JSON.stringify(inputs))?.key || "custom"}
            onChange={(k) => {
              const p = PRESETS.find((x) => x.key === k);
              if (p) setInputs(p.apply(base));
            }}
            items={[...PRESETS.map((p) => ({ value: p.key, label: p.label })), ...(changed && !PRESETS.some((p) => JSON.stringify(p.apply(base)) === JSON.stringify(inputs)) ? [{ value: "custom", label: "Custom" }] : [])]}
          />
          <button className="btn btn-secondary btn-sm" onClick={() => setSaveOpen(true)}>
            <Icon name="plus" size={14} /> Save scenario
          </button>
          <button className="btn btn-secondary btn-sm" onClick={exportCsv} title="Download the 24-month projection as CSV">
            <Icon name="download" size={14} /> CSV
          </button>
        </div>
      </div>

      {error && <div className="mb-4"><Notice tone="danger">{error}</Notice></div>}

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Assumptions */}
        <aside className="card self-start p-0 lg:sticky lg:top-6">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
              <Icon name="sliders" size={16} className="text-accent" /> Assumptions
              <AnimatePresence>{busy && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Spinner size={13} /></motion.span>}</AnimatePresence>
            </div>
            <button className="text-[12.5px] font-medium text-accent-text disabled:text-ink-3 disabled:opacity-60" disabled={!changed} onClick={() => setInputs(base)}>
              Reset all
            </button>
          </div>
          <div className="max-h-none space-y-6 px-5 py-5 lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto">
            {GROUPS.map((g) => (
              <div key={g}>
                <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3">{g}</div>
                <div className="space-y-4">
                  {SLIDERS.filter((s) => s.group === g).map((s) => {
                    const b = base[s.key];
                    const lo = s.min(b);
                    const hi = Math.max(s.max(b), lo + (s.kind === "pct" ? 0.01 : 1));
                    const v = inputs[s.key];
                    const step = niceStep(hi - lo, s.kind) / (s.kind === "money" ? fx : 1);
                    const fill = ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100;
                    const diff = Math.abs(v - b) > 1e-9;
                    return (
                      <div key={s.key} title={s.hint}>
                        <div className="mb-1 flex items-baseline justify-between gap-2">
                          <label htmlFor={`sl-${s.key}`} className="text-[13px] text-ink-2">{s.label}</label>
                          <span className="flex items-center gap-1.5">
                            {diff && (
                              <button onClick={() => set(s.key, b)} className="text-[11px] text-ink-3 hover:text-accent-text" title={`Reset to ${fmt(s.kind, b)}`}>
                                <Icon name="rotate" size={11} />
                              </button>
                            )}
                            <span className={`tabular text-[13px] font-medium ${diff ? "text-accent-text" : "text-ink"}`}>{fmt(s.kind, v)}</span>
                          </span>
                        </div>
                        <input
                          id={`sl-${s.key}`}
                          type="range"
                          className="slider"
                          min={lo}
                          max={hi}
                          step={step}
                          value={Math.min(hi, Math.max(lo, v))}
                          style={{ ["--fill" as string]: `${fill}%` }}
                          onChange={(e) => set(s.key, s.kind === "count" ? Math.round(Number(e.target.value)) : Number(e.target.value))}
                          aria-valuetext={fmt(s.kind, v)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <label className="flex cursor-pointer items-start gap-3 border-t border-line px-5 py-4">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={useInDeck} onChange={(e) => setUseInDeck(e.target.checked)} />
            <span>
              <span className="block text-[13px] font-medium text-ink">Use these numbers in the deck & plan</span>
              <span className="block text-[12px] text-ink-3">Otherwise they use the original report.</span>
            </span>
          </label>
        </aside>

        {/* Outputs */}
        <div className="min-w-0 space-y-5">
          <div className="grid gap-5 xl:grid-cols-[220px_minmax(0,1fr)]">
            <div className="card flex flex-col items-center justify-center p-5 text-center">
              <ScoreRing score={score} size={136} stroke={9} tone={scoreTone(score)} label="feasibility" />
              <Delta value={score} base={baseScore} better="up" format={(n) => `${n > 0 ? "+" : ""}${Math.round(n)} pts`} className="mt-3" />
              <div className="mt-2 text-[12px] text-ink-3">Original: {baseScore || "—"}</div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {kpis.map((k) => (
                <div key={k.label} className="card p-4">
                  <div className="flex items-center gap-1.5 text-[12px] text-ink-3">
                    <Icon name={k.icon} size={13} /> {k.label}
                  </div>
                  <div className="display-number tabular mt-2 truncate text-[24px] text-ink">
                    {k.value === null ? "—" : <AnimatedNumber value={k.value} format={k.format} duration={0.5} />}
                  </div>
                  {k.value !== null && k.base !== null && (
                    <Delta value={k.value} base={k.base} better={k.better} format={(n) => (k.label === "LTV / CAC" ? `${n > 0 ? "+" : ""}${n.toFixed(1)}×` : k.label === "Break-even" ? `${n > 0 ? "+" : ""}${Math.round(n)} mo` : k.label === "Month-24 customers" ? `${n > 0 ? "+" : ""}${fullNumber(n)}` : `${n > 0 ? "+" : "−"}${money(Math.abs(n))}`)} className="mt-1" />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5 sm:p-6">
            {m?.monthly_projection?.length ? (
              <ProjectionChart
                data={m.monthly_projection}
                currency={currency}
                breakevenMonth={m.operating_breakeven_month as number | null}
                baseline={changed ? baseline?.monthly_projection : null}
                height={300}
              />
            ) : (
              <div className="skeleton h-[340px]" />
            )}
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="card overflow-hidden">
              <div className="border-b border-line px-5 py-3.5 text-[13.5px] font-semibold text-ink">Profit &amp; loss summary</div>
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-ink-3">
                    <th className="px-5 py-2.5 text-left font-medium" />
                    <th className="px-5 py-2.5 text-right font-medium">Year 1</th>
                    <th className="px-5 py-2.5 text-right font-medium">Year 2</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {years &&
                    [
                      ["Revenue", years.y1.revenue, years.y2.revenue],
                      ["Total costs", -years.y1.costs, -years.y2.costs],
                      ["Net profit", years.y1.net, years.y2.net],
                      ["Cash at year end", years.y1.endCash, years.y2.endCash],
                    ].map(([label, a, b]) => (
                      <tr key={String(label)} className={`border-t border-line ${label === "Net profit" ? "font-medium" : ""}`}>
                        <td className="px-5 py-2.5 text-ink-2">{label}</td>
                        <td className={`px-5 py-2.5 text-right ${Number(a) < 0 ? "text-danger" : "text-ink"}`}>{money(Number(a))}</td>
                        <td className={`px-5 py-2.5 text-right ${Number(b) < 0 ? "text-danger" : "text-ink"}`}>{money(Number(b))}</td>
                      </tr>
                    ))}
                  {years && (
                    <tr className="border-t border-line">
                      <td className="px-5 py-2.5 text-ink-2">Customers at year end</td>
                      <td className="px-5 py-2.5 text-right text-ink">{fullNumber(years.y1.endCustomers)}</td>
                      <td className="px-5 py-2.5 text-right text-ink">{fullNumber(years.y2.endCustomers)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="card p-5">
              <div className="text-[13.5px] font-semibold text-ink">Unit economics</div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
                <Metric label="Lifetime value" value={String(m?.ltv_formatted || "—")} />
                <Metric label="Cost to acquire" value={String(m?.cac_formatted || "—")} />
                <Metric label="CAC payback" value={m?.payback_months ? `${m.payback_months} mo` : "—"} />
                <Metric label="Gross margin" value={m?.gross_margin_pct !== undefined ? `${m.gross_margin_pct}%` : "—"} />
                <Metric label="Market (SOM)" value={String(m?.som_formatted || "—")} />
                <Metric label="Runway" value={m?.runway_months ? `Month ${m.runway_months}` : "Never runs out"} />
              </dl>
              <GoalSeek inputs={inputs} idea={idea} fmt={(v) => fmt("money", v)} onApply={(price) => set("unit_price_usd", price)} />
            </div>
          </div>

          {/* Scenarios */}
          <div className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13.5px] font-semibold text-ink">Scenarios</div>
                <div className="text-[12.5px] text-ink-3">Save versions of your plan and compare them side by side.</div>
              </div>
              {scenarios.length > 0 && (
                <button className="btn btn-secondary btn-sm" onClick={() => setCompareOpen(true)}>
                  <Icon name="columns" size={14} /> Compare
                </button>
              )}
            </div>
            {scenarios.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-[13px] text-ink-3">
                Adjust the sliders, then “Save scenario” to keep a version.
              </p>
            ) : (
              <ul className="mt-4 flex flex-wrap gap-2">
                {scenarios.map((sc) => (
                  <li key={sc.id} className="group flex items-center gap-1 rounded-full border border-line bg-surface pl-3 pr-1 text-[13px]">
                    <button className="py-1.5 text-ink hover:text-accent-text" onClick={() => setInputs({ ...base, ...sc.inputs })}>{sc.name}</button>
                    <button className="rounded-full p-1 text-ink-3 hover:bg-surface-2 hover:text-danger" aria-label={`Delete ${sc.name}`} onClick={() => setScenarios((s) => s.filter((x) => x.id !== sc.id))}>
                      <Icon name="x" size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <SaveScenarioModal open={saveOpen} onClose={() => setSaveOpen(false)} onSave={saveScenario} suggested={`Scenario ${scenarios.length + 1}`} />
      <CompareModal open={compareOpen} onClose={() => setCompareOpen(false)} scenarios={scenarios} base={base} idea={idea} currency={currency} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11.5px] text-ink-3">{label}</dt>
      <dd className="tabular mt-0.5 text-[14.5px] font-medium text-ink">{value}</dd>
    </div>
  );
}

function Delta({ value, base, better, format, className = "" }: { value: number; base: number; better: "up" | "down"; format: (n: number) => string; className?: string }) {
  const diff = value - base;
  if (!Number.isFinite(diff) || Math.abs(diff) < 1e-6 || Math.abs(diff) / Math.max(Math.abs(base), 1) < 0.005) {
    return <div className={`text-[11.5px] text-ink-3 ${className}`}>No change</div>;
  }
  const good = better === "up" ? diff > 0 : diff < 0;
  return (
    <motion.div key={Math.round(diff * 100)} initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} className={`tabular inline-flex items-center gap-1 text-[11.5px] font-medium ${good ? toneClasses.positive.text : toneClasses.danger.text} ${className}`}>
      <Icon name={diff > 0 ? "trendingUp" : "trendingDown"} size={12} />
      {format(diff)}
    </motion.div>
  );
}

/** Finds the lowest price that reaches cash break-even within a target month (binary search over the real engine). */
function GoalSeek({ inputs, idea, fmt, onApply }: { inputs: ModelInputs; idea: string; fmt: (usd: number) => string; onApply: (usd: number) => void }) {
  const [target, setTarget] = useState(12);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<number | null | "none">(null);

  const seek = async () => {
    setBusy(true);
    setAnswer(null);
    try {
      let lo = Math.max(0.25, inputs.unit_price_usd * 0.2);
      let hi = Math.min(20000, inputs.unit_price_usd * 8);
      const ok = async (price: number) => {
        const r = await runModel({ ...inputs, unit_price_usd: price }, idea);
        return Number(r.breakeven_month_value) <= target && String(r.breakeven_months || "") !== "36+ months";
      };
      if (!(await ok(hi))) {
        setAnswer("none");
        return;
      }
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (await ok(mid)) hi = mid;
        else lo = mid;
      }
      setAnswer(hi);
    } catch {
      setAnswer("none");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 rounded-2xl bg-accent-soft/60 p-4">
      <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
        <Icon name="target" size={15} className="text-accent" /> Goal seek
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
        Price needed to break even by month
        <select className="field !h-8 !w-auto !py-0 !text-[13px]" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
          {[6, 9, 12, 18, 24].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <button className="btn btn-primary btn-sm" onClick={seek} disabled={busy}>
          {busy ? <Spinner size={13} /> : "Solve"}
        </button>
      </div>
      <AnimatePresence mode="wait">
        {answer !== null && (
          <motion.div key={String(answer)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 text-[13px]">
            {answer === "none" ? (
              <span className="text-ink-2">Price alone can’t get there. Reduce fixed costs or CAC, or add capital.</span>
            ) : (
              <span className="flex flex-wrap items-center gap-2 text-ink">
                Charge at least <span className="tabular font-semibold">{fmt(answer)}</span> / month
                <button className="text-[12.5px] font-medium text-accent-text hover:underline" onClick={() => onApply(Math.ceil(answer * 100) / 100)}>Apply</button>
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SaveScenarioModal({ open, onClose, onSave, suggested }: { open: boolean; onClose: () => void; onSave: (name: string) => void; suggested: string }) {
  const [name, setName] = useState(suggested);
  useEffect(() => {
    if (open) setName(suggested);
  }, [open, suggested]);
  const submit = () => {
    if (!name.trim()) return;
    onSave(name.trim().slice(0, 40));
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save scenario"
      description="Keep this set of assumptions to come back to or compare."
      size="sm"
      footer={<><button className="btn btn-secondary" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={submit}>Save</button></>}
    >
      <input autoFocus className="field" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="e.g. Raise price, cut ads" />
    </Modal>
  );
}

function CompareModal({ open, onClose, scenarios, base, idea, currency }: { open: boolean; onClose: () => void; scenarios: Scenario[]; base: ModelInputs; idea: string; currency: "PKR" | "USD" }) {
  const [rows, setRows] = useState<{ name: string; m: ReportMetrics }[] | null>(null);
  useEffect(() => {
    if (!open) return;
    setRows(null);
    const all = [{ name: "Original", inputs: base }, ...scenarios.map((s) => ({ name: s.name, inputs: { ...base, ...s.inputs } }))];
    Promise.all(all.map((s) => runModel(s.inputs, idea).then((m) => ({ name: s.name, m }))))
      .then(setRows)
      .catch(() => setRows([]));
  }, [open, scenarios, base, idea]);
  const money = (v: number) => compactMoney(v, currency);
  const lines: [string, (m: ReportMetrics) => string][] = [
    ["Feasibility", (m) => String(Math.round(Number(m.feasibility_score) * 100))],
    ["Break-even", (m) => String(m.breakeven_months || "—")],
    ["Year-1 revenue", (m) => money(yearTotals(m).y1.revenue)],
    ["Year-2 revenue", (m) => money(yearTotals(m).y2.revenue)],
    ["Funding gap", (m) => (Number(m.funding_gap) > 0 ? money(Number(m.funding_gap)) : "None")],
    ["LTV / CAC", (m) => `${m.ltv_cac_ratio}×`],
    ["Gross margin", (m) => `${m.gross_margin_pct}%`],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Compare scenarios" size="lg">
      {!rows ? (
        <div className="flex justify-center py-10"><Spinner /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr>
                <th className="py-2 pr-4 text-left font-medium text-ink-3" />
                {rows.map((r) => <th key={r.name} className="whitespace-nowrap px-3 py-2 text-right font-medium text-ink">{r.name}</th>)}
              </tr>
            </thead>
            <tbody className="tabular">
              {lines.map(([label, get]) => (
                <tr key={label} className="border-t border-line">
                  <td className="py-2.5 pr-4 text-ink-2">{label}</td>
                  {rows.map((r) => <td key={r.name} className="whitespace-nowrap px-3 py-2.5 text-right text-ink">{get(r.m)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
