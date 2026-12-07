"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { IdeaAnalysisReport, Risk } from "@/types";
import {
  compactMoney,
  hostOf,
  isSafeUrl,
  relativeDate,
  scoreOf,
  scoreTone,
  severityTone,
  toneClasses,
  verdictOf,
} from "@/lib/format";
import { Badge, Icon, Notice, ScoreRing } from "@/components/ui";
import { motion } from "motion/react";
import ProjectionChart from "./ProjectionChart";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "score", label: "Score" },
  { id: "financials", label: "Financials" },
  { id: "market", label: "Market" },
  { id: "model", label: "Business model" },
  { id: "competition", label: "Competition" },
  { id: "risks", label: "Risks" },
  { id: "plan", label: "Action plan" },
  { id: "evidence", label: "Evidence" },
];

export default function ReportView({
  report,
  actions,
  readOnly = false,
  planKey,
  embedded = false,
  onOpenModel,
}: {
  report: IdeaAnalysisReport;
  actions?: React.ReactNode;
  readOnly?: boolean;
  planKey?: string;
  /** Inside the idea workspace: the workspace supplies the header, this renders a sticky section bar. */
  embedded?: boolean;
  onOpenModel?: () => void;
}) {
  const m = report.metrics || {};
  const score = scoreOf(report);
  const verdict = verdictOf(report);
  const currency = (m.currency as "PKR" | "USD") || (/PKR/.test(String(m.revenue_12m_p50 || "")) ? "PKR" : "USD");
  const active = useActiveSection();

  const sectionNav = (
    <nav className="no-print -mx-1 flex gap-1 overflow-x-auto" aria-label="Report sections">
      {SECTIONS.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          className={`relative whitespace-nowrap px-2.5 pb-2.5 pt-2 text-[13px] font-medium transition-colors ${active === s.id ? "text-ink" : "text-ink-3 hover:text-ink"}`}
        >
          {s.label}
          {active === s.id && (
            <motion.span layoutId={`section-underline-${embedded ? "w" : "p"}`} className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
          )}
        </a>
      ))}
    </nav>
  );

  return (
    <div className="pb-24">
      {embedded && (
        <div className="hidden px-1 pb-6 print:block">
          <h1 className="font-display text-[30px] text-ink">{report.name}</h1>
          <p className="text-[14px] text-ink-2">{report.tagline}</p>
          <p className="mt-1 text-[12px] text-ink-3">{report.detected_sector} · {report.target_location}{report.created_at ? ` · ${new Date(report.created_at).toLocaleDateString()}` : ""}</p>
        </div>
      )}
      {embedded && (
        <div className="material no-print sticky top-[57px] z-20 border-b border-line lg:top-0">
          <div className="page">{sectionNav}</div>
        </div>
      )}
      {/* Header */}
      {!embedded && (
      <header className="border-b border-line bg-surface/60">
        <div className="page pb-0 pt-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              {report.logo_url?.startsWith("data:image/svg+xml") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={report.logo_url} alt="" className="h-14 w-14 shrink-0 rounded-2xl" />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-[18px] font-semibold text-on-accent">
                  {report.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-display text-[30px] leading-tight text-ink sm:text-[38px]">{report.name}</h1>
                <p className="mt-0.5 text-[15px] text-ink-2">{report.tagline}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-ink-3">
                  <span className="flex items-center gap-1"><Icon name="layers" size={13} />{report.detected_sector}</span>
                  <span className="flex items-center gap-1"><Icon name="pin" size={13} />{report.target_location}</span>
                  {report.input?.budget_range && (
                    <span className="flex items-center gap-1"><Icon name="wallet" size={13} />{report.input.budget_range}</span>
                  )}
                  {report.created_at && (
                    <span className="flex items-center gap-1"><Icon name="clock" size={13} />{relativeDate(report.created_at)}</span>
                  )}
                </div>
              </div>
            </div>
            {actions && <div className="no-print flex shrink-0 flex-wrap gap-2">{actions}</div>}
          </div>

          <div className="mt-5">{sectionNav}</div>
        </div>
      </header>
      )}

      <div className="page space-y-14 pt-8">
        {/* ---------------------------------------------------------- Overview */}
        <section id="overview" className="scroll-mt-28 space-y-5">
          <div className="card grid gap-6 p-6 shadow-card md:grid-cols-[auto_minmax(0,1fr)] md:p-7">
            <div className="flex items-center gap-5 md:flex-col md:items-start">
              <ScoreRing score={score} tone={scoreTone(score)} size={128} label="of 100" />
              <div>
                <div className="eyebrow">Verdict</div>
                <div className={`mt-1 text-[17px] font-semibold ${toneClasses[verdict.tone].text}`}>{verdict.label}</div>
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[32px]">{verdict.headline}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{report.plain_english_summary}</p>
              {report.decision_verdict?.verdict_reason && (
                <p className="mt-3 text-[13.5px] text-ink-3">{report.decision_verdict.verdict_reason}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
            <Kpi label="Break-even" value={String(m.breakeven_months || "—").replace(" months", " mo")} icon="clock"
              tone={m.breakeven_month_value ? (m.breakeven_month_value <= 12 ? "positive" : m.breakeven_month_value <= 18 ? "warning" : "danger") : undefined} />
            <Kpi label="Year-1 revenue" value={compactMoney(m.revenue_12m ?? parseMoney(m.revenue_12m_p50), currency)} icon="trendingUp" />
            <Kpi label="Year-1 net" value={compactMoney(m.net_profit_12m_value ?? parseMoney(m.net_profit_12m), currency)} icon="wallet"
              tone={(m.net_profit_12m_value ?? parseMoney(m.net_profit_12m) ?? 0) >= 0 ? "positive" : "danger"} />
            <Kpi label="LTV / CAC" value={m.ltv_cac_ratio ? `${m.ltv_cac_ratio}×` : "—"} icon="target"
              tone={Number(m.ltv_cac_ratio) >= 3 ? "positive" : Number(m.ltv_cac_ratio) >= 2 ? "warning" : "danger"} />
            <Kpi label="Funding gap" value={m.funding_gap ? compactMoney(m.funding_gap, currency) : m.funding_gap === 0 ? "None" : "—"} icon="alert"
              tone={m.funding_gap ? "danger" : m.funding_gap === 0 ? "positive" : undefined} />
            <Kpi label="Peer survival" value={m.survival_rate_p0 || report.dataset_grounding_summary?.peer_survival_rate || "—"} icon="database" />
          </div>

          <div className="space-y-2.5">
            {report.synthesis_mode === "offline" && (
              <Notice tone="neutral" icon="info" title="Narrative built from sector playbooks">
                No AI model was available for this run, so the name, business model, risks and next steps come from built-in playbooks for {report.detected_sector}.
                The score, financial model and dataset evidence are computed exactly as usual.
              </Notice>
            )}
            {report.input?.budget_assumed && (
              <Notice tone="warning" title="Budget was assumed">
                You didn’t give a starting budget, so the model assumed {String(m.budget_formatted || "a typical bootstrap budget")}. Re-run with your real budget for an accurate funding gap.
              </Notice>
            )}
            {report.dataset_grounding_summary?.has_limited_evidence && (
              <Notice tone="warning" title="Limited comparable data">
                {report.dataset_grounding_summary.unverified_notice || "Few verified comparable startups exist for this sector, so the survival baseline is conservative."}
              </Notice>
            )}
          </div>
        </section>

        {/* ------------------------------------------------------------- Score */}
        <section id="score" className="scroll-mt-28">
          <SectionTitle title="Why this score" description="The feasibility score is a weighted blend of five measurable factors. Nothing is random: the same inputs always give the same score." />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="card p-5 sm:p-6">
              {m.score_breakdown?.length ? (
                <ul className="space-y-5">
                  {m.score_breakdown.map((f) => (
                    <li key={f.key}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[14px] font-medium text-ink">{f.label}</span>
                        <span className="tabular text-[12.5px] text-ink-3">
                          <span className={`text-[14px] font-semibold ${toneClasses[scoreTone(f.score)].text}`}>{f.score}</span>
                          <span> / 100 · weight {Math.round(f.weight * 100)}%</span>
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3">
                        <motion.div
                          className={`h-full rounded-full ${toneClasses[scoreTone(f.score)].dot}`}
                          initial={{ width: 0 }}
                          whileInView={{ width: `${f.score}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
                        />
                      </div>
                      <p className="mt-1.5 text-[13px] text-ink-2">{f.detail}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13.5px] text-ink-3">This report was created before score breakdowns were available. Re-run the analysis to see them.</p>
              )}
              {typeof m.risk_multiplier === "number" && m.risk_multiplier !== 1 && (
                <p className="mt-5 border-t border-line pt-4 text-[12.5px] text-ink-3">
                  Sector risk adjustment: the blended score is divided by {m.risk_multiplier} for {report.detected_sector.toLowerCase()} ventures
                  {m.risk_multiplier > 1 ? " (riskier than average)." : " (lower risk than average)."}
                </p>
              )}
            </div>

            <div className="space-y-5">
              <FactorList title="Working in your favour" items={report.decision_verdict?.top_factors_for || m.top_factors_for || []} tone="positive" icon="trendingUp" />
              <FactorList title="Working against you" items={report.decision_verdict?.top_factors_against || m.top_factors_against || []} tone="danger" icon="trendingDown" />
            </div>
          </div>

          {report.decision_verdict?.dealbreaker_checks?.length ? (
            <div className="card mt-5 p-5 sm:p-6">
              <h3 className="text-[14px] font-semibold text-ink">Dealbreaker checks</h3>
              <p className="mt-0.5 text-[13px] text-ink-3">Failing any of these turns the verdict to “Rethink”, regardless of score.</p>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {report.decision_verdict.dealbreaker_checks.map((c) => (
                  <li key={c.check_name} className="flex gap-3 rounded-xl border border-line px-3.5 py-3">
                    <Icon name={c.passed ? "checkCircle" : "xCircle"} size={18} className={c.passed ? "text-positive" : "text-danger"} />
                    <div>
                      <div className="text-[13.5px] font-medium text-ink">{c.check_name}</div>
                      <div className="text-[12.5px] text-ink-3">{c.diagnostic_message}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {/* -------------------------------------------------------- Financials */}
        <section id="financials" className="scroll-mt-28">
          <SectionTitle title="Financial projection" description="A month-by-month model of customers, revenue, costs and cash, starting from your budget. Hover the chart for details." />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="card p-5 sm:p-6">
              {m.monthly_projection?.length ? (
                <>
                  <ProjectionChart data={m.monthly_projection} currency={currency} breakevenMonth={m.operating_breakeven_month} />
                  {m.operating_breakeven_month && m.breakeven_month_value && m.breakeven_month_value > m.operating_breakeven_month && (
                    <p className="mt-3 text-[12.5px] text-ink-3">
                      Monthly profit turns positive in month {m.operating_breakeven_month}; the {m.breakeven_month_value}-month break-even adds the time it takes for customer payments to actually arrive.
                    </p>
                  )}
                </>
              ) : (
                <p className="py-16 text-center text-[13.5px] text-ink-3">Monthly projections are available on reports created with the latest model. Re-run this idea to see them.</p>
              )}
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-5 sm:grid-cols-4">
                <Mini label="Customer lifetime value" value={m.ltv_formatted || "—"} />
                <Mini label="Cost to acquire" value={m.cac_formatted || "—"} />
                <Mini label="CAC payback" value={m.payback_months ? `${m.payback_months} mo` : "—"} />
                <Mini label="Gross margin" value={m.gross_margin_pct !== undefined ? `${m.gross_margin_pct}%` : "—"} />
              </div>
            </div>
            <div className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-ink">Model assumptions</h3>
                {onOpenModel && (
                  <button onClick={onOpenModel} className="no-print flex items-center gap-1 text-[12.5px] font-medium text-accent-text hover:underline">
                    Edit <Icon name="arrowRight" size={13} />
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-[12.5px] text-ink-3">{onOpenModel ? "Open the financial model to change any assumption and see the effect live." : "Change these by refining your idea description and re-running."}</p>
              {m.assumptions_used ? (
                <dl className="mt-4 space-y-2.5 text-[13px]">
                  {[
                    ["Price per customer / month", m.assumptions_used.unit_price],
                    ["Variable cost", `${m.assumptions_used.variable_cost_pct}% of revenue`],
                    ["Acquisition cost (CAC)", m.assumptions_used.cac],
                    ["Fixed costs / month", m.assumptions_used.monthly_fixed_costs],
                    ["Monthly growth", `${m.assumptions_used.monthly_growth_pct}%`],
                    ["Monthly churn", `${m.assumptions_used.monthly_churn_pct}%`],
                    ["Starting customers", m.assumptions_used.starting_customers],
                    ["Starting budget", m.budget_formatted],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex justify-between gap-3 border-b border-line/70 pb-2.5 last:border-0">
                      <dt className="text-ink-2">{k}</dt>
                      <dd className="tabular text-right font-medium text-ink">{String(v ?? "—")}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-4 text-[13px] text-ink-3">Not recorded for this report.</p>
              )}
            </div>
          </div>
          {(m.working_capital_drag || m.usd_currency_burn_risk || (m.runway_months && m.funding_gap)) && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {m.runway_months && m.funding_gap ? (
                <Notice tone="danger" title={`Cash runs out around month ${m.runway_months}`}>
                  Without extra funding the base case goes below zero; the deepest point needs about {m.funding_gap_formatted} more than your budget.
                </Notice>
              ) : null}
              {m.working_capital_drag && <Notice tone="warning" title="Collection lag">{m.working_capital_drag}</Notice>}
              {m.usd_currency_burn_risk && <Notice tone="warning" title="Currency exposure">{m.usd_currency_burn_risk}</Notice>}
            </div>
          )}
        </section>

        {/* ------------------------------------------------------------ Market */}
        <section id="market" className="scroll-mt-28">
          <SectionTitle title="Market size" description="Total, serviceable and realistically obtainable annual revenue in your target area." />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="card p-5 sm:p-6">
              <MarketFunnel
                rows={[
                  { label: "Total addressable (TAM)", value: m.tam, formatted: m.tam_formatted, note: "Everyone who could use this, at your price" },
                  { label: "Serviceable (SAM)", value: m.sam, formatted: m.sam_formatted, note: "The part you can reach with your model and location" },
                  { label: "Obtainable (SOM)", value: m.som, formatted: m.som_formatted, note: "A realistic share within the first years" },
                ]}
                currency={currency}
              />
            </div>
            <div className="card p-5 sm:p-6">
              <h3 className="text-[14px] font-semibold text-ink">Timing & model</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {m.market_timing && <Badge tone={/favor/i.test(m.market_timing) ? "positive" : /challeng/i.test(m.market_timing) ? "danger" : "neutral"} dot>{m.market_timing}</Badge>}
                {m.asset_weight && <Badge tone="neutral">{m.asset_weight}</Badge>}
              </div>
              {m.market_timing_notes?.length ? (
                <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-ink-2">
                  {m.market_timing_notes.map((n) => (
                    <li key={n} className="flex gap-2">
                      <Icon name={/tailwind/i.test(n) ? "trendingUp" : "trendingDown"} size={15} className={`mt-0.5 ${/tailwind/i.test(n) ? "text-positive" : "text-warning"}`} />
                      {n}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-[13px] text-ink-3">No strong regulatory or macro-economic tailwind or headwind detected for this idea.</p>
              )}
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------- Business model */}
        <section id="model" className="scroll-mt-28">
          <SectionTitle title="Business model" />
          <div className="grid gap-4 md:grid-cols-2">
            <ModelCard icon="alert" title="Problem" body={report.outline?.problem} />
            <ModelCard icon="lightbulb" title="Solution" body={report.outline?.solution} />
            <ModelCard icon="users" title="Target customers" body={report.outline?.target_market} />
            <ModelCard icon="wallet" title="Revenue model" body={report.outline?.revenue_model} />
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="card p-5">
              <div className="eyebrow">What makes it different</div>
              <p className="mt-2 text-[15px] leading-relaxed text-ink">{report.usp?.statement}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(report.usp?.tags || []).map((t) => (
                  <Badge key={t} tone="info">{t}</Badge>
                ))}
              </div>
            </div>
            <div className="card p-5">
              <div className="eyebrow">Key activities</div>
              <ul className="mt-2.5 space-y-2 text-[13.5px] text-ink-2">
                {(report.outline?.key_activities || []).map((a) => (
                  <li key={a} className="flex gap-2">
                    <Icon name="check" size={15} className="mt-0.5 text-accent" />
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------- Competition */}
        <section id="competition" className="scroll-mt-28">
          <SectionTitle title="Competition & alternatives" description="Comparable companies from the dataset or verified web research, plus what customers do today instead." />
          <div className="card overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_150px] gap-4 border-b border-line bg-surface-2/60 px-5 py-2.5 text-[12px] font-medium text-ink-3 md:grid">
              <span>Company</span>
              <span>What they do</span>
              <span>Source</span>
            </div>
            <ul className="divide-y divide-line">
              {(report.competitors || []).map((c) => (
                <li key={c.name} className="grid gap-2 px-5 py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_150px] md:gap-4">
                  <div>
                    <div className="text-[14px] font-medium text-ink">{c.name}</div>
                    <div className="mt-1"><CompetitorBadge status={c.verification_status} /></div>
                  </div>
                  <div className="text-[13.5px] leading-relaxed text-ink-2">
                    {c.description}
                    {(c.strengths?.length > 0 || c.weaknesses?.length > 0) && (
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
                        {c.strengths?.slice(0, 2).map((s) => <span key={s} className="text-positive">+ {s}</span>)}
                        {c.weaknesses?.slice(0, 2).map((w) => <span key={w} className="text-danger">− {w}</span>)}
                      </div>
                    )}
                  </div>
                  <div className="text-[12.5px] text-ink-3">
                    {isSafeUrl(c.source_url) ? (
                      <a href={c.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent-text hover:underline">
                        {hostOf(c.source_url)} <Icon name="external" size={12} />
                      </a>
                    ) : (
                      c.source_tag
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* -------------------------------------------------------------- Risks */}
        <section id="risks" className="scroll-mt-28">
          <SectionTitle title="Key risks" description="Ordered by severity, each with a practical way to reduce it." />
          <div className="grid gap-3 md:grid-cols-2">
            {sortRisks(report.risks || []).map((r, i) => {
              const t = severityTone(r.severity);
              return (
                <div key={`${r.title}-${i}`} className="card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[14.5px] font-semibold text-ink">{r.title}</h3>
                    <Badge tone={t} dot>{r.severity}</Badge>
                  </div>
                  <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-2">
                    <span className="font-medium text-ink">Mitigation: </span>
                    {r.mitigation}
                  </p>
                  <div className="mt-3 text-[12px] text-ink-3">
                    {isSafeUrl(r.source_url) ? (
                      <a href={r.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-ink">
                        Source: {hostOf(r.source_url)} <Icon name="external" size={11} />
                      </a>
                    ) : (
                      r.risk_origin
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* --------------------------------------------------------------- Plan */}
        <section id="plan" className="scroll-mt-28">
          <SectionTitle title="Your next 30 days" description={readOnly ? "Concrete, low-cost steps to test the riskiest assumptions first." : "Concrete, low-cost steps to test the riskiest assumptions first. Tick them off as you go; progress is saved on this device."} />
          <ActionPlan report={report} readOnly={readOnly} storageKey={planKey} />
        </section>

        {/* ----------------------------------------------------------- Evidence */}
        <section id="evidence" className="scroll-mt-28">
          <SectionTitle title="Evidence & method" />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="card p-5 sm:p-6">
              <h3 className="text-[14px] font-semibold text-ink">Comparable startups</h3>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <Mini label="Same-sector peers" value={String(report.dataset_grounding_summary?.same_industry_peers ?? "—")} />
                <Mini label="Documented companies" value={String(report.dataset_grounding_summary?.verified_peers_count ?? "—")} />
                <Mini label="Still operating" value={report.dataset_grounding_summary?.peer_survival_rate || "—"} />
              </div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">
                Documented companies are real, publicly known startups. Other records in the dataset are modelled examples that
                widen the sample for the survival baseline; they are labelled “Illustrative” and never shown as competitors.
              </p>
              <ul className="mt-5 divide-y divide-line">
                {(report.retrieved_precedents || []).map((p) => (
                  <li key={p.name} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[13.5px] font-medium text-ink">{p.name}</span>
                        <Badge tone={p.provenance === "verified" ? "info" : "neutral"}>{p.provenance === "verified" ? "Documented" : "Illustrative"}</Badge>
                      </span>
                      <Badge tone={/active|operating/i.test(p.status) ? "positive" : /closed|failed/i.test(p.status) ? "danger" : "neutral"} dot>
                        {p.status}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-3">
                      {p.city ? `${p.city} · ` : ""}{(p.reason && !p.reason.startsWith("Startup:") ? p.reason : p.rag_narrative.split("Context:")[1]?.trim()) || p.rag_narrative}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-5">
              <div className="card p-5 sm:p-6">
                <h3 className="text-[14px] font-semibold text-ink">Web sources</h3>
                {report.sources?.length ? (
                  <ul className="mt-3 space-y-2">
                    {report.sources.filter((s) => isSafeUrl(s.url)).map((s) => (
                      <li key={s.url}>
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-2 text-[13px]">
                          <Icon name="globe" size={14} className="mt-0.5 text-ink-3" />
                          <span className="min-w-0">
                            <span className="block truncate text-ink group-hover:underline">{s.title}</span>
                            <span className="text-ink-3">{hostOf(s.url)}</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[13px] text-ink-3">
                    {report.live_research_status ? `Live research: ${report.live_research_status}.` : "No live web research was used."} All numbers come from the dataset and the financial model.
                  </p>
                )}
              </div>
              <div className="card p-5 sm:p-6">
                <h3 className="text-[14px] font-semibold text-ink">How this report is made</h3>
                <ol className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink-2">
                  <li><span className="font-medium text-ink">1.</span> Your idea is matched against a dataset of Pakistani startups (documented companies plus modelled examples) to find peers and a survival baseline.</li>
                  <li><span className="font-medium text-ink">2.</span> {report.synthesis_mode === "offline" ? "Sector playbooks" : "An AI model"} proposes the business model, risks and unit-economics assumptions.</li>
                  <li><span className="font-medium text-ink">3.</span> A deterministic cash-flow model computes revenue, costs, break-even and the funding gap.</li>
                  <li><span className="font-medium text-ink">4.</span> The score blends five factors with fixed weights; web content can never change the numbers.</li>
                </ol>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- pieces */

function useActiveSection() {
  const [active, setActive] = useState("overview");
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -65% 0px" }
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);
  return active;
}

function parseMoney(s?: string): number | undefined {
  if (!s) return undefined;
  const neg = /-|−/.test(s);
  const n = parseFloat(String(s).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? (neg ? -n : n) : undefined;
}

function sortRisks(risks: Risk[]) {
  const rank = (s: string) => (/high|crit/i.test(s) ? 0 : /med/i.test(s) ? 1 : 2);
  return [...risks].sort((a, b) => rank(a.severity) - rank(b.severity));
}

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <motion.div
      className="mb-5"
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <h2 className="font-display text-[26px] text-ink sm:text-[28px]">{title}</h2>
      {description && <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-ink-3">{description}</p>}
    </motion.div>
  );
}

function Kpi({ label, value, icon, tone }: { label: string; value: string; icon: string; tone?: "positive" | "warning" | "danger" }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-1.5 text-[12px] text-ink-3">
        <Icon name={icon} size={13} />
        {label}
      </div>
      <div className={`display-number tabular mt-2 truncate text-[24px] ${tone ? toneClasses[tone].text : "text-ink"}`}>{value}</div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11.5px] text-ink-3">{label}</div>
      <div className="tabular mt-0.5 text-[16px] font-medium text-ink">{value}</div>
    </div>
  );
}

function FactorList({ title, items, tone, icon }: { title: string; items: string[]; tone: "positive" | "danger"; icon: string }) {
  return (
    <div className="card p-5">
      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
        <Icon name={icon} size={16} className={toneClasses[tone].text} />
        {title}
      </h3>
      {items.length ? (
        <ul className="mt-3 space-y-2.5">
          {items.map((it) => (
            <li key={it} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-2">
              <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${toneClasses[tone].dot}`} />
              {it}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-ink-3">Nothing significant.</p>
      )}
    </div>
  );
}

function ModelCard({ icon, title, body }: { icon: string; title: string; body?: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink-3">
        <Icon name={icon} size={15} />
        {title}
      </div>
      <p className="mt-2 text-[14px] leading-relaxed text-ink">{body || "—"}</p>
    </div>
  );
}

function CompetitorBadge({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  if (s.includes("habit")) return <Badge tone="neutral">Current alternative</Badge>;
  if (s === "verified") return <Badge tone="positive" dot>Verified</Badge>;
  if (s.includes("active") || s.includes("operating")) return <Badge tone="positive" dot>Operating</Badge>;
  if (s.includes("closed") || s.includes("failed")) return <Badge tone="danger" dot>Closed</Badge>;
  if (s.includes("acquired")) return <Badge tone="info" dot>Acquired</Badge>;
  if (s.includes("indirect")) return <Badge tone="info">Indirect</Badge>;
  return <Badge tone="warning">Unverified</Badge>;
}

function MarketFunnel({
  rows,
  currency,
}: {
  rows: { label: string; value?: number; formatted?: string; note: string }[];
  currency: "PKR" | "USD";
}) {
  const max = Math.max(...rows.map((r) => r.value || 0), 1);
  return (
    <ul className="space-y-5">
      {rows.map((r, i) => {
        // log scale so SOM stays visible next to TAM
        const pct = r.value ? Math.max(6, (Math.log10(r.value + 1) / Math.log10(max + 1)) * 100) : 0;
        return (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[13.5px] font-medium text-ink">{r.label}</span>
              <span className="tabular text-[15px] font-semibold text-ink" title={r.formatted}>
                {r.value !== undefined ? compactMoney(r.value, currency) : r.formatted || "—"}
                <span className="text-[12px] font-normal text-ink-3"> / yr</span>
              </span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-3">
              <motion.div
                className="h-full rounded-full"
                style={{ background: `var(--chart-${i === 2 ? 1 : i === 1 ? 2 : 3})`, opacity: 0.85 }}
                initial={{ width: 0 }}
                whileInView={{ width: `${pct}%` }}
                viewport={{ once: true }}
                transition={{ duration: 1.1, delay: i * 0.12, ease: [0.2, 0.8, 0.2, 1] }}
              />
            </div>
            <p className="mt-1.5 text-[12.5px] text-ink-3">{r.note}</p>
          </li>
        );
      })}
    </ul>
  );
}

function ActionPlan({ report, readOnly, storageKey }: { report: IdeaAnalysisReport; readOnly: boolean; storageKey?: string }) {
  const key = storageKey ? `so_plan_${storageKey}` : null;
  const [done, setDone] = useState<Record<number, boolean>>({});
  useEffect(() => {
    if (!key) return;
    try {
      setDone(JSON.parse(localStorage.getItem(key) || "{}"));
    } catch {}
  }, [key]);
  const toggle = (i: number) => {
    if (readOnly) return;
    const next = { ...done, [i]: !done[i] };
    setDone(next);
    if (key) localStorage.setItem(key, JSON.stringify(next));
  };
  const steps = useMemo(() => report.suggestions || [], [report.suggestions]);
  const completed = useMemo(() => steps.filter((_, i) => done[i]).length, [steps, done]);

  return (
    <div className="card overflow-hidden">
      {!readOnly && steps.length > 0 && (
        <div className="flex items-center gap-3 border-b border-line px-5 py-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(completed / steps.length) * 100}%` }} />
          </div>
          <span className="tabular text-[12.5px] text-ink-3">{completed}/{steps.length} done</span>
        </div>
      )}
      <ol className="divide-y divide-line">
        {steps.map((s, i) => (
          <li key={`${s.title}-${i}`} className="flex gap-4 px-5 py-4">
            <button
              onClick={() => toggle(i)}
              disabled={readOnly}
              aria-label={done[i] ? `Mark "${s.title}" as not done` : `Mark "${s.title}" as done`}
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold transition-colors ${
                done[i] ? "border-accent bg-accent text-on-accent" : "border-line-strong text-ink-3 hover:border-accent"
              } ${readOnly ? "cursor-default" : "cursor-pointer"}`}
            >
              {done[i] ? <Icon name="check" size={13} strokeWidth={3} /> : i + 1}
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-[14.5px] font-semibold ${done[i] ? "text-ink-3 line-through" : "text-ink"}`}>{s.title}</h3>
                {s.priority && <Badge tone={s.priority === "P1" ? "danger" : s.priority === "P2" ? "warning" : "neutral"}>{s.priority}</Badge>}
              </div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{s.description}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-3">
                <span className="flex items-center gap-1"><Icon name="wallet" size={13} />{s.estimated_cost}</span>
                <span className="flex items-center gap-1"><Icon name="clock" size={13} />{s.timeline}</span>
                {isSafeUrl(s.source_url) && (
                  <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-ink">
                    <Icon name="external" size={12} />{hostOf(s.source_url)}
                  </a>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
