"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { fetchReports, reportId } from "@/lib/reports";
import { scoreOf, toList } from "@/lib/format";
import { categoryOf } from "@/lib/taxonomy";
import { Avatar, Badge, EmptyState, Icon, Notice, PageHeader, Spinner } from "@/components/ui";
import { CategoryBadge, CategoryChips, FitRing, SimulatedBadge, VERDICT_TONE, categoryCounts, fitColor } from "@/components/investors";
import { RaisePicker, formatUsd, useRaise } from "@/components/raise";
import type { IdeaAnalysisReport, InvestorProfile, PitchEvaluation } from "@/types";

const usd = formatUsd;

const BEATS = [
  { icon: "file", text: "Reading your one-pager and deck" },
  { icon: "chart", text: "Stress-testing the unit economics" },
  { icon: "target", text: "Comparing against their thesis and cheque" },
  { icon: "shield", text: "Weighing the risks and red flags" },
  { icon: "message", text: "Writing their reply" },
];

const TIPS = [
  "Lead with the number, then the reason. Keep it under 30 seconds.",
  "Name the risk before they do, then the test that will retire it.",
  "Use one customer story, not three statistics.",
  "Tie the answer back to their thesis.",
  "If you don’t know, say how and when you’ll find out.",
];

function PitchRoom() {
  const params = useSearchParams();
  const { user } = useAuth();
  const email = user?.email || "";
  const [reports, setReports] = useState<IdeaAnalysisReport[] | null>(null);
  const [investors, setInvestors] = useState<InvestorProfile[]>([]);
  const [reportKey, setReportKey] = useState("");
  const [investorId, setInvestorId] = useState(params.get("investor") || "");
  const [category, setCategory] = useState("all");
  const [q, setQ] = useState("");
  const [phase, setPhase] = useState<"setup" | "pitching" | "result">("setup");
  const [beat, setBeat] = useState(0);
  const [result, setResult] = useState<PitchEvaluation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const pending = useRef<PitchEvaluation | null>(null);

  useEffect(() => {
    if (email) fetchReports(email).then((rs) => {
      setReports(rs);
      setReportKey((k) => k || (rs[0] ? reportId(rs[0]) : ""));
    });
    api<{ investors: InvestorProfile[] }>("/portal/investor/feed").then((f) => {
      const list = f.investors || [];
      setInvestors(list);
      setInvestorId((id) => id || list.find((i) => i.synthetic)?.id || list[0]?.id || "");
    }).catch(() => setInvestors([]));
  }, [email]);

  const report = reports?.find((r) => reportId(r) === reportKey) || null;
  const [ask, setAsk] = useRaise(reportKey);
  const investor = investors.find((i) => i.id === investorId) || null;
  const visible = useMemo(
    () => investors.filter((i) => (category === "all" || categoryOf(i.category).key === category) && (!q.trim() || `${i.business_name} ${i.investor_name} ${i.firm_type}`.toLowerCase().includes(q.toLowerCase()))),
    [investors, category, q],
  );

  // Timed beats while the evaluation runs, so the result lands after the "meeting".
  useEffect(() => {
    if (phase !== "pitching") return;
    if (beat < BEATS.length - 1) {
      const t = setTimeout(() => setBeat((b) => b + 1), 850);
      return () => clearTimeout(t);
    }
    const t = setInterval(() => {
      if (pending.current) {
        setResult(pending.current);
        setPhase("result");
        clearInterval(t);
      }
    }, 300);
    return () => clearInterval(t);
  }, [phase, beat]);

  const start = async () => {
    if (!report || !investor) return;
    setError(null);
    setAnswers({});
    pending.current = null;
    setBeat(0);
    setPhase("pitching");
    window.scrollTo({ top: 0, behavior: "smooth" });
    try {
      pending.current = await api<PitchEvaluation>("/portal/investor/evaluate", { body: { report, investor_id: investor.id, ask_usd: ask } });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The evaluation failed. Try again.");
      setPhase("setup");
    }
  };

  if (reports && !reports.length) {
    return (
      <main className="page py-8 lg:py-10">
        <PageHeader eyebrow="Raise" title="Pitch room" />
        <div className="mt-8"><EmptyState icon="mic" title="Analyse an idea first" description="The pitch room uses your report’s numbers: the investor reads it, asks questions and offers indicative terms." action={<Link href="/" className="btn btn-primary"><Icon name="sparkles" size={15} /> New analysis</Link>} /></div>
      </main>
    );
  }

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader
        eyebrow="Raise"
        title={<>Pitch <span className="text-gradient">room</span></>}
        description="Rehearse with any investor in the network. See whether they’d take the meeting, the questions they’d ask, and the terms they’d offer, before you contact anyone real."
        actions={phase === "result" ? <button className="btn btn-secondary" onClick={() => setPhase("setup")}><Icon name="refresh" size={15} /> New pitch</button> : undefined}
      />
      {error && <div className="mt-5"><Notice tone="danger">{error}</Notice></div>}

      <AnimatePresence mode="wait">
        {phase === "setup" && (
          <motion.div key="setup" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
            <div className="space-y-4">
              <div className="card space-y-5 p-5">
                <div>
                  <div className="mb-2 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">1 · Your pitch</div>
                  {!reports ? <div className="skeleton h-11" /> : (
                    <select className="field" value={reportKey} onChange={(e) => setReportKey(e.target.value)} aria-label="Report">
                      {reports.map((r) => <option key={reportId(r)} value={reportId(r)}>{r.name} · score {scoreOf(r)}</option>)}
                    </select>
                  )}
                  {report && <p className="mt-2 line-clamp-2 text-[12.5px] text-ink-3">{report.tagline}</p>}
                </div>
                <div>
                  <div className="mb-2 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">2 · Your raise</div>
                  <RaisePicker value={ask} onChange={setAsk} />
                </div>
                <div>
                  <div className="mb-2 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">3 · Your investor</div>
                  {investor ? (
                    <div className="flex items-center gap-3 rounded-2xl border border-accent bg-accent-soft/50 p-3">
                      <Avatar name={investor.business_name} size={40} />
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-medium text-ink">{investor.business_name}</div>
                        <div className="truncate text-[12px] text-ink-3">{investor.investor_name} · {investor.ticket_size}</div>
                      </div>
                    </div>
                  ) : <div className="text-[13px] text-ink-3">Pick one on the right.</div>}
                </div>
                <button className="btn btn-primary btn-lg w-full" disabled={!report || !investor} onClick={start}>
                  <Icon name="play" size={16} /> Start the pitch
                </button>
              </div>
              <p className="px-1 text-[12px] leading-relaxed text-ink-3">Evaluations are deterministic: the same report and investor always give the same result, so you can change your numbers and see what moves.</p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                  <input className="field !pl-9" placeholder="Search investors…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
              </div>
              <CategoryChips value={category} onChange={setCategory} counts={categoryCounts(investors)} />
              <div role="radiogroup" aria-label="Investor" className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {visible.map((i) => {
                  const on = i.id === investorId;
                  return (
                    <button key={i.id} type="button" role="radio" aria-checked={on} onClick={() => setInvestorId(i.id)}
                      className={`card flex items-start gap-3 p-4 text-left ${on ? "card-featured ring-2 ring-accent" : ""}`}>
                      <Avatar name={i.business_name} size={40} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5"><span className="truncate text-[14px] font-medium text-ink">{i.business_name}</span>{i.synthetic && <SimulatedBadge />}</div>
                        <div className="truncate text-[12px] text-ink-3">{i.firm_type} · {i.ticket_size}</div>
                        <div className="mt-1.5"><CategoryBadge category={i.category} label={i.category_label} /></div>
                      </div>
                      {on && <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-white"><Icon name="check" size={12} /></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {phase === "pitching" && investor && (
          <motion.div key="pitching" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="mt-10 flex flex-col items-center">
            <div className="relative flex h-44 w-44 items-center justify-center">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="absolute inset-0 rounded-full border border-accent/40" initial={{ scale: 0.55, opacity: 0.9 }} animate={{ scale: 1.25, opacity: 0 }} transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7 }} />
              ))}
              <span className="absolute inset-6 rounded-full bg-gradient-to-br from-accent to-[var(--accent-2)] opacity-25 blur-2xl" />
              <div className="relative rounded-full ring-4 ring-[var(--surface)]"><Avatar name={investor.business_name} size={96} /></div>
            </div>
            <div className="mt-6 text-center">
              <div className="text-[13px] text-ink-3">Pitching to</div>
              <div className="font-display text-[30px] text-ink">{investor.investor_name}</div>
              <div className="text-[13.5px] text-ink-2">{investor.business_name}</div>
            </div>
            <ul className="mt-8 w-full max-w-md space-y-2">
              {BEATS.map((b, i) => (
                <motion.li key={b.text} initial={{ opacity: 0, x: -8 }} animate={{ opacity: i <= beat ? 1 : 0.35, x: 0 }} transition={{ delay: i * 0.05 }}
                  className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-[13.5px] ${i === beat ? "card text-ink" : "text-ink-2"}`}>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${i < beat ? "bg-gradient-to-br from-accent to-[var(--accent-2)] text-white" : "bg-surface-2 text-ink-3"}`}>
                    {i < beat ? <Icon name="check" size={13} /> : i === beat ? <Spinner size={13} /> : <Icon name={b.icon} size={13} />}
                  </span>
                  {b.text}
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}

        {phase === "result" && result && (
          <motion.div key="result" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-6 space-y-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              {/* Verdict + reply */}
              <div className="card card-featured p-6 sm:p-7">
                <div className="flex flex-wrap items-center gap-5">
                  <FitRing fit={result.fit} size={104} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium uppercase tracking-[0.08em] text-ink-3">Investor fit</div>
                    <div className="font-display mt-1 text-[32px] leading-tight text-ink">{result.verdict_label}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={VERDICT_TONE[result.verdict]} dot>{result.verdict === "meeting" ? "They’d take the meeting" : result.verdict === "conditional" ? "Maybe, with conditions" : "They’d pass for now"}</Badge>
                      <CategoryBadge category={result.investor.category} label={result.investor.category_label} />
                      {result.simulated && <SimulatedBadge />}
                    </div>
                  </div>
                </div>
                <div className="mt-6 flex gap-3">
                  <Avatar name={result.investor.business_name} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] text-ink-3">{result.investor.investor_name} · {result.investor.business_name}</div>
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-1 rounded-2xl rounded-tl-md bg-surface-2 px-4 py-3.5">
                      <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink">{result.reply}</p>
                    </motion.div>
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Link href="/investor" className="btn btn-primary"><Icon name="send" size={15} /> Request a real intro</Link>
                  <button className="btn btn-secondary" onClick={() => setPhase("setup")}><Icon name="users" size={15} /> Try another investor</button>
                </div>
              </div>

              {/* Breakdown */}
              <div className="card p-6">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-[15px] font-medium text-ink">How they scored you</h2>
                  <span className="text-[12px] text-ink-3">Raise modelled: {usd(result.ask_usd)}</span>
                </div>
                <ul className="mt-5 space-y-4">
                  {result.breakdown.map((b, i) => (
                    <li key={b.key}>
                      <div className="flex items-baseline justify-between text-[13px]">
                        <span className="text-ink">{b.label} <span className="text-ink-3">· weight {Math.round(b.weight * 100)}%</span></span>
                        <span className="tabular font-medium text-ink">{b.score}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
                        <motion.div className="h-full rounded-full" style={{ background: fitColor(b.score) }} initial={{ width: 0 }} animate={{ width: `${b.score}%` }} transition={{ delay: 0.15 + i * 0.08, duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 grid grid-cols-1 gap-4 border-t border-line pt-5 sm:grid-cols-2">
                  <div>
                    <div className="mb-2 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">What landed</div>
                    <ul className="space-y-1.5">{result.strengths.map((s) => <li key={s} className="flex gap-2 text-[13px] text-ink-2"><Icon name="check" size={14} className="mt-0.5 shrink-0 text-positive" />{s}</li>)}</ul>
                  </div>
                  <div>
                    <div className="mb-2 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">What worried them</div>
                    {result.concerns.length ? <ul className="space-y-1.5">{result.concerns.map((s) => <li key={s} className="flex gap-2 text-[13px] text-ink-2"><Icon name="alert" size={14} className="mt-0.5 shrink-0 text-warning" />{s}</li>)}</ul> : <p className="text-[13px] text-ink-3">Nothing major.</p>}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              {/* Q&A */}
              <div className="card p-6">
                <h2 className="text-[15px] font-medium text-ink">Questions they’ll ask</h2>
                <p className="mt-0.5 text-[13px] text-ink-3">Draft an answer to each. Saved only on this page.</p>
                <ol className="mt-5 space-y-3">
                  {result.questions.map((qq, i) => (
                    <motion.li key={qq} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07 }} className="rounded-2xl border border-line p-4">
                      <div className="flex gap-3">
                        <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-medium text-accent-text">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-medium text-ink">{qq}</div>
                          <textarea className="field mt-2.5 min-h-[64px] text-[13.5px]" placeholder="Your answer…" value={answers[i] || ""} onChange={(e) => setAnswers((a) => ({ ...a, [i]: e.target.value }))} />
                          <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-ink-3">
                            <span className="inline-flex items-center gap-1"><Icon name="lightbulb" size={11} /> {TIPS[i % TIPS.length]}</span>
                            {answers[i] && <span className="tabular">{answers[i].trim().split(/\s+/).length} words</span>}
                          </div>
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </ol>
              </div>

              {/* Terms + investor */}
              <div className="space-y-6">
                <div className="card p-6">
                  <h2 className="text-[15px] font-medium text-ink">Indicative terms</h2>
                  {result.terms ? (
                    <>
                      <div className="mt-3 text-[12px] font-medium uppercase tracking-[0.06em] text-accent-text">{result.terms.type}</div>
                      <div className="display-number mt-1 text-[40px] leading-none text-ink">{result.terms.amount}</div>
                      <p className="mt-2 text-[13.5px] text-ink-2">{result.terms.summary}</p>
                      {typeof result.terms.equity_pct === "number" && (
                        <div className="mt-5">
                          <div className="flex h-3 overflow-hidden rounded-full">
                            <motion.span className="bg-gradient-to-r from-accent to-[var(--accent-2)]" initial={{ width: 0 }} animate={{ width: `${result.terms.equity_pct}%` }} transition={{ duration: 1, delay: 0.2 }} />
                            <span className="flex-1 bg-surface-3" />
                          </div>
                          <div className="mt-2 flex justify-between text-[12px] text-ink-3">
                            <span>Investor {result.terms.equity_pct}%</span><span>You keep {(100 - result.terms.equity_pct).toFixed(1)}%</span>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
                            <div className="rounded-xl bg-surface-2 px-3 py-2"><div className="text-ink-3">Pre-money</div><div className="font-medium text-ink">{result.terms.pre_money}</div></div>
                            <div className="rounded-xl bg-surface-2 px-3 py-2"><div className="text-ink-3">Post-money</div><div className="font-medium text-ink">{result.terms.post_money}</div></div>
                          </div>
                        </div>
                      )}
                      {result.terms.note && <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-[12.5px] text-ink-2">{result.terms.note}</p>}
                    </>
                  ) : (
                    <p className="mt-2 text-[13.5px] text-ink-2">No terms yet: they’d pass at this stage. Fix the weakest score on the left and pitch again.</p>
                  )}
                </div>
                <div className="card p-6">
                  <div className="flex items-center gap-3">
                    <Avatar name={result.investor.business_name} size={40} />
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-medium text-ink">{result.investor.business_name}</div>
                      <div className="truncate text-[12px] text-ink-3">{result.investor.firm_type} · {result.investor.location}</div>
                    </div>
                  </div>
                  {result.investor.thesis && <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{result.investor.thesis}</p>}
                  {!!toList(result.investor.loves).length && (
                    <div className="mt-3 flex flex-wrap gap-1.5">{toList(result.investor.loves).map((l) => <Badge key={l} tone="positive">{l}</Badge>)}</div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

export default function PitchPage() {
  return (
    <Suspense fallback={null}>
      <PitchRoom />
    </Suspense>
  );
}
