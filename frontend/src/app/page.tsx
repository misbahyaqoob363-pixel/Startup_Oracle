"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError, getServerStatus, type ServerStatus } from "@/lib/api";
import { cacheReport, fetchReports, reportId } from "@/lib/reports";
import { relativeDate, scoreOf, verdictOf } from "@/lib/format";
import { Badge, Field, Icon, Notice, ScoreChip } from "@/components/ui";
import { AnimatePresence, motion } from "motion/react";
import { Reveal, Stagger, StaggerItem } from "@/components/motion";
import AnalysisLoader from "@/components/AnalysisLoader";
import type { IdeaAnalysisReport } from "@/types";

const INDUSTRIES = [
  { value: "", label: "Detect automatically" },
  { value: "Technology", label: "Technology & Software" },
  { value: "Food & Consumer Services", label: "Food & Consumer Services" },
  { value: "Fintech & Finance", label: "Fintech & Finance" },
  { value: "Health & Medical", label: "Health & Medical" },
  { value: "Education", label: "Education" },
  { value: "E-commerce & Retail", label: "E-commerce & Retail" },
  { value: "Agriculture", label: "Agriculture" },
  { value: "Logistics & Transport", label: "Logistics & Transport" },
  { value: "Manufacturing & Hardware", label: "Manufacturing & Hardware" },
  { value: "Media & Entertainment", label: "Media & Entertainment" },
  { value: "Real Estate", label: "Real Estate" },
  { value: "Energy & Cleantech", label: "Energy & Cleantech" },
];

const CITIES = ["Pakistan", "Karachi, Pakistan", "Lahore, Pakistan", "Islamabad, Pakistan", "Rawalpindi, Pakistan", "Faisalabad, Pakistan", "Multan, Pakistan", "Peshawar, Pakistan"];

const PKR_BUDGETS = [
  { value: "PKR 50,000 - 200,000", label: "PKR 50K – 2 lakh" },
  { value: "PKR 200,000 - 500,000", label: "PKR 2 – 5 lakh" },
  { value: "PKR 500,000 - 1,500,000", label: "PKR 5 – 15 lakh" },
  { value: "PKR 1,500,000 - 5,000,000", label: "PKR 15 – 50 lakh" },
  { value: "PKR 5,000,000+", label: "PKR 50 lakh +" },
];
const USD_BUDGETS = [
  { value: "$500 - $2,000", label: "$500 – $2,000" },
  { value: "$2,000 - $10,000", label: "$2,000 – $10,000" },
  { value: "$10,000 - $50,000", label: "$10,000 – $50,000" },
  { value: "$50,000+", label: "$50,000 +" },
];

const EXAMPLES = [
  {
    label: "Tiffin subscriptions",
    idea: "A monthly lunch subscription in Rawalpindi: vetted home cooks prepare fresh meals each morning and we deliver them to offices and university hostels for PKR 6,000 per month, instead of greasy takeaway or canteen food.",
    location: "Rawalpindi, Pakistan",
    budget: "PKR 200,000 - 500,000",
  },
  {
    label: "Freelancer invoicing",
    idea: "A WhatsApp-first invoicing and payment-reminder tool for freelance designers and small agencies in Lahore. It sends invoices, chases late payments automatically and accepts Raast transfers, for PKR 1,500 per month.",
    location: "Lahore, Pakistan",
    budget: "PKR 500,000 - 1,500,000",
  },
  {
    label: "Cold-storage marketplace",
    idea: "A booking marketplace that connects citrus and potato farmers around Sargodha with nearby cold-storage owners who have spare capacity. Farmers book space by the week; we take a 5% commission on each booking.",
    location: "Pakistan",
    budget: "PKR 1,500,000 - 5,000,000",
  },
  {
    label: "Clinic queue app",
    idea: "An appointment and live-queue app for private family clinics in Islamabad. Patients book a token and see their wait time on their phone; clinics pay PKR 4,000 per month and patients use it for free.",
    location: "Islamabad, Pakistan",
    budget: "PKR 200,000 - 500,000",
  },
];

const CHECKS = [
  { key: "who", label: "Who it's for", test: /\b(for|students?|shops?|owners?|businesses|farmers?|women|parents|doctors?|clinics?|offices?|families|customers?|merchants?|drivers?|freelancers?|agenc|schools?|restaurants?|retailers?|patients?|teachers?|sellers?)\b/i },
  { key: "money", label: "How it makes money", test: /(subscription|fee|commission|per (month|order|booking|user)|price|charge|sell|ads?\b|membership|pkr|rs\.?\s?\d|\$\s?\d|margin|plan|pay)/i },
  { key: "how", label: "How it works", test: /\b(deliver|connect|book|match|app|platform|service|marketplace|send|track|tool|portal|store|shop|website|whatsapp)\w*/i },
  { key: "edge", label: "Why it's better", test: /\b(instead|unlike|better|cheaper|faster|first|only|without|verified|trusted|automatic|easier|save)\w*/i },
];

const DELIVERABLES = [
  { icon: "target", title: "Feasibility report", text: "A traceable 0–100 score, verdict, risks and comparables.", href: "/reports", grad: "from-[#0a84ff] to-[#5e5ce6]" },
  { icon: "sliders", title: "Financial model", text: "Live assumptions, 24-month P&L and cash, scenarios.", href: "/reports", grad: "from-[#5e5ce6] to-[#bf5af2]" },
  { icon: "presentation", title: "Pitch deck", text: "13 investor-format slides. Present, PDF or PowerPoint.", href: "/reports", grad: "from-[#bf5af2] to-[#ff375f]" },
  { icon: "grid", title: "Business plan", text: "Lean canvas, one-pager and a 90-day launch kit.", href: "/reports", grad: "from-[#ff375f] to-[#ff9f0a]" },
  { icon: "flask", title: "Decision lab", text: "Monte Carlo what-ifs on price, spend and churn.", href: "/simulate", grad: "from-[#ff9f0a] to-[#ffd60a]" },
  { icon: "target", title: "Investor matching", text: "Ranks 18+ angels, VCs, funds and lenders against your numbers.", href: "/investor", grad: "from-[#30d158] to-[#0a84ff]" },
  { icon: "mic", title: "Pitch room", text: "Rehearse with an investor: verdict, questions and terms.", href: "/pitch", grad: "from-[#0a84ff] to-[#30d158]" },
  { icon: "users", title: "Team builder", text: "Your first four hires, payroll and equity split.", href: "/team", grad: "from-[#64d2ff] to-[#5e5ce6]" },
  { icon: "scale", title: "Compare ideas", text: "Up to three reports side by side, winner per measure.", href: "/compare", grad: "from-[#5e5ce6] to-[#64d2ff]" },
  { icon: "link", title: "Share & list", text: "Read-only links, and listing in investor deal flow at 75+.", href: "/reports", grad: "from-[#ff9f0a] to-[#ff375f]" },
];

export default function NewAnalysisPage() {
  const router = useRouter();
  const { user, role } = useAuth();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [idea, setIdea] = useState("");
  const [locationChoice, setLocationChoice] = useState("Pakistan");
  const [customLocation, setCustomLocation] = useState("");
  const [budgetChoice, setBudgetChoice] = useState("");
  const [customBudget, setCustomBudget] = useState("");
  const [industry, setIndustry] = useState("");
  const [targetMarket, setTargetMarket] = useState("");
  const [liveResearch, setLiveResearch] = useState(true);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<IdeaAnalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [recent, setRecent] = useState<IdeaAnalysisReport[] | null>(null);

  // Investors and talent land on their own home
  useEffect(() => {
    if (role === "investor") router.replace("/investor");
    else if (role === "team") router.replace("/team");
  }, [role, router]);

  // "Edit & re-run" from a report pre-fills the form
  useEffect(() => {
    try {
      const raw = localStorage.getItem("so_draft");
      if (!raw) return;
      localStorage.removeItem("so_draft");
      const d = JSON.parse(raw);
      if (d.idea) setIdea(String(d.idea));
      if (d.location) {
        if (CITIES.includes(d.location) || d.location === "United States") setLocationChoice(d.location);
        else {
          setLocationChoice("custom");
          setCustomLocation(d.location);
        }
      }
      if (d.budget_range) {
        const known = [...PKR_BUDGETS, ...USD_BUDGETS].some((b) => b.value === d.budget_range);
        setBudgetChoice(known ? d.budget_range : "custom");
        if (!known) setCustomBudget(d.budget_range);
      }
      if (d.industry && !d.industry_detected) setIndustry(d.industry);
      if (d.target_market) setTargetMarket(d.target_market);
    } catch {}
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    getServerStatus(ctrl.signal)
      .then(setStatus)
      .catch((e) => e?.name !== "AbortError" && setStatusError(true));
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (user?.email) fetchReports(user.email).then((r) => setRecent(r.slice(0, 5)));
  }, [user?.email]);

  const finishRun = useCallback(() => {
    if (result) router.push(`/analysis?id=${encodeURIComponent(reportId(result))}`);
  }, [result, router]);

  const location = locationChoice === "custom" ? customLocation.trim() || "Pakistan" : locationChoice;
  const isPakistan = /pak|karachi|lahore|islamabad|rawalpindi|faisalabad|multan|peshawar|quetta/i.test(location);
  const budget = budgetChoice === "custom" ? customBudget.trim() : budgetChoice;
  const length = idea.trim().length;
  const checks = useMemo(() => CHECKS.map((c) => ({ ...c, ok: c.test.test(idea) })), [idea]);
  const quality = checks.filter((c) => c.ok).length + (length >= 140 ? 1 : 0);
  const canSubmit = length >= 20 && length <= 2000 && !running;

  const applyExample = (ex: (typeof EXAMPLES)[number]) => {
    setIdea(ex.idea);
    setLocationChoice(CITIES.includes(ex.location) ? ex.location : "custom");
    if (!CITIES.includes(ex.location)) setCustomLocation(ex.location);
    setBudgetChoice(ex.budget);
    setError(null);
    textareaRef.current?.focus();
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) {
      if (length < 20) setError("Describe your idea in at least 20 characters so the analysis has something to work with.");
      return;
    }
    setError(null);
    setRunning(true);
    setResult(null);
    try {
      const report = await api<IdeaAnalysisReport>("/predict/analyze", {
        body: {
          idea: idea.trim(),
          location,
          budget_range: budget || undefined,
          industry: industry || undefined,
          target_market: targetMarket.trim() || undefined,
          use_live_research: liveResearch,
          user_email: user?.email,
        },
      });
      if (user?.email) cacheReport(user.email, report);
      // The loader plays its full sequence, then calls finishRun()
      setResult(report);
    } catch (err) {
      setRunning(false);
      setError(err instanceof ApiError ? err.message : "The analysis failed. Please try again.");
    }
  };

  if (running) {
    return (
      <AnalysisLoader
        idea={idea}
        location={location}
        budget={budget}
        industry={industry}
        liveResearch={liveResearch}
        done={!!result}
        onFinished={finishRun}
      />
    );
  }

  return (
    <main className="page relative py-10 lg:py-14">
      <div className="aurora pointer-events-none absolute -top-24 left-1/2 -z-10 h-[420px] w-[820px] -translate-x-1/2 rounded-full opacity-50 blur-3xl" aria-hidden="true" />
      <motion.div
        initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        className="mx-auto mb-10 max-w-3xl text-center"
      >
        <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-[12px] text-ink-2 backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-positive" /> Report · Model · Pitch deck · Business plan
        </div>
        <h1 className="font-display text-[40px] leading-[1.05] text-ink sm:text-[60px]">
          From idea to <span className="text-gradient">investor-ready.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">
          Describe your startup in plain words. Get a feasibility verdict you can trace, a live financial model, a
          13-slide pitch deck and a launch plan in one go.
        </p>
      </motion.div>

      {statusError && (
        <div className="mx-auto mb-5 max-w-3xl">
          <Notice tone="danger" title="The analysis server isn’t reachable">
            Start the backend (see the README) or check NEXT_PUBLIC_API_URL. You can still browse saved reports.
          </Notice>
        </div>
      )}

      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.1, ease: [0.2, 0.8, 0.2, 1] }}
        className="material-strong mx-auto max-w-3xl overflow-hidden rounded-[26px] border border-line shadow-pop"
      >
        <div className="p-5 sm:p-7">
          <label htmlFor="idea" className="sr-only">What are you building?</label>
          <textarea
            id="idea"
            ref={textareaRef}
            value={idea}
            onChange={(e) => setIdea(e.target.value.slice(0, 2000))}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
            }}
            rows={5}
            placeholder="What are you building? Who is it for, how does it work, how does it make money?"
            className="bare-input w-full resize-none bg-transparent text-[18px] font-light leading-relaxed text-ink outline-none placeholder:text-ink-3 sm:text-[20px]"
          />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            {checks.map((c) => (
              <span key={c.key} className={`flex items-center gap-1.5 text-[12.5px] transition-colors ${c.ok ? "text-positive" : "text-ink-3"}`}>
                <motion.span animate={{ scale: c.ok ? [1, 1.3, 1] : 1 }} transition={{ duration: 0.35 }}>
                  <Icon name={c.ok ? "checkCircle" : "dot"} size={14} />
                </motion.span>
                {c.label}
              </span>
            ))}
            <span className="ml-auto flex items-center gap-2">
              <span className="flex gap-0.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className={`h-1 w-4 rounded-full transition-colors duration-500 ${i < quality ? (quality >= 4 ? "bg-positive" : quality >= 2 ? "bg-warning" : "bg-danger") : "bg-surface-3"}`} />
                ))}
              </span>
              <span className={`tabular text-[12px] ${length > 1800 ? "text-warning" : "text-ink-3"}`}>{length}/2000</span>
            </span>
          </div>

          <AnimatePresence>
            {!idea && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] text-ink-3">Try:</span>
                  {EXAMPLES.map((ex) => (
                    <button
                      key={ex.label}
                      type="button"
                      onClick={() => applyExample(ex)}
                      className="rounded-full border border-line bg-surface/60 px-3 py-1 text-[12.5px] text-ink-2 transition-all hover:-translate-y-px hover:border-line-strong hover:text-ink"
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="grid gap-4 border-t border-line bg-ink/[0.02] p-5 sm:grid-cols-2 sm:p-7 xl:grid-cols-4">
          <Field label="Location" htmlFor="loc">
            <select id="loc" className="field" value={locationChoice} onChange={(e) => setLocationChoice(e.target.value)}>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c === "Pakistan" ? "Pakistan (nationwide)" : c.replace(", Pakistan", "")}
                </option>
              ))}
              <option value="United States">United States</option>
              <option value="custom">Somewhere else…</option>
            </select>
            {locationChoice === "custom" && (
              <input className="field mt-2" value={customLocation} onChange={(e) => setCustomLocation(e.target.value)} placeholder="City, country" maxLength={100} />
            )}
          </Field>
          <Field label="Starting budget" htmlFor="budget">
            <select id="budget" className="field" value={budgetChoice} onChange={(e) => setBudgetChoice(e.target.value)}>
              <option value="">Not sure yet</option>
              {(isPakistan ? PKR_BUDGETS : USD_BUDGETS).map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
              <option value="custom">Exact amount…</option>
            </select>
            {budgetChoice === "custom" && (
              <input className="field mt-2" value={customBudget} onChange={(e) => setCustomBudget(e.target.value)} placeholder={isPakistan ? "e.g. PKR 8 lakh" : "e.g. $15,000"} maxLength={60} />
            )}
          </Field>
          <Field label="Industry" htmlFor="industry">
            <select id="industry" className="field" value={industry} onChange={(e) => setIndustry(e.target.value)}>
              {INDUSTRIES.map((i) => (
                <option key={i.value} value={i.value}>
                  {i.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Target customers" htmlFor="customers" optional>
            <input id="customers" className="field" value={targetMarket} onChange={(e) => setTargetMarket(e.target.value)} placeholder="e.g. Office workers 22–40" maxLength={200} />
          </Field>
        </div>

        <div className="flex flex-col gap-3 border-t border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink-2">
            <input type="checkbox" checked={liveResearch} onChange={(e) => setLiveResearch(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Live web research
            {status?.capabilities && !status.capabilities.live_research && <span className="text-ink-3">(not configured)</span>}
          </label>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-0.5 text-[12px] text-ink-3 sm:flex"><span className="kbd">⌘</span><span className="kbd">↵</span></span>
            <motion.button whileTap={{ scale: 0.97 }} type="submit" className="btn btn-primary btn-lg" disabled={length < 20}>
              Generate company kit <Icon name="arrowRight" size={16} />
            </motion.button>
          </div>
        </div>
        {error && (
          <div className="px-5 pb-5 sm:px-7">
            <Notice tone="danger">{error}</Notice>
          </div>
        )}
      </motion.form>

      {status && status.capabilities && !status.capabilities.llm && (
        <p className="mx-auto mt-4 max-w-3xl text-center text-[12.5px] text-ink-3">
          Narrative runs on built-in sector playbooks (no AI key configured). Scores and financials are computed the same way.
        </p>
      )}

      <div className="mx-auto mt-14 max-w-6xl">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="font-display text-[24px] text-ink">Everything in your kit</h2>
          <span className="text-[12.5px] text-ink-3">{DELIVERABLES.length} tools, one description</span>
        </div>
        <Stagger className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" gap={0.05}>
          {DELIVERABLES.map((d) => (
            <StaggerItem key={d.title}>
              <Link href={d.href} className="card card-hover group block h-full p-4">
                <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-[12px] bg-gradient-to-br ${d.grad} text-white shadow-[0_8px_20px_-8px_rgba(10,132,255,0.6)] transition-transform group-hover:-translate-y-0.5 group-hover:rotate-[-4deg]`}>
                  <Icon name={d.icon} size={18} />
                </div>
                <div className="text-[14px] font-medium text-ink">{d.title}</div>
                <div className="mt-1 text-[12.5px] leading-relaxed text-ink-3">{d.text}</div>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>

      <Reveal as="section" className="mx-auto mt-16 max-w-6xl">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="font-display text-[24px] text-ink">Recent</h2>
          {recent && recent.length > 0 && (
            <Link href="/reports" className="text-[13px] font-medium text-accent-text hover:underline">
              View all
            </Link>
          )}
        </div>
        {recent === null ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-14" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong px-5 py-10 text-center text-[13.5px] text-ink-3">
            Your company kits will appear here after your first analysis.
          </div>
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            {recent.map((r) => {
              const s = scoreOf(r);
              const v = verdictOf(r);
              const href = `/analysis?id=${encodeURIComponent(reportId(r))}`;
              return (
                <div key={reportId(r)} className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-ink/[0.025]">
                  <ScoreChip score={s} />
                  <Link href={href} className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium text-ink">{r.name}</div>
                    <div className="truncate text-[12.5px] text-ink-3">
                      {r.detected_sector} · {r.target_location} · {relativeDate(r.created_at)}
                    </div>
                  </Link>
                  <Badge tone={v.tone} dot className="hidden sm:inline-flex">
                    {v.label}
                  </Badge>
                  <div className="hidden items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                    <Link href={`${href}&tab=model`} className="btn btn-ghost btn-sm" title="Financial model"><Icon name="sliders" size={15} /></Link>
                    <Link href={`${href}&tab=deck`} className="btn btn-ghost btn-sm" title="Pitch deck"><Icon name="presentation" size={15} /></Link>
                    <Link href={`${href}&tab=plan`} className="btn btn-ghost btn-sm" title="Business plan"><Icon name="grid" size={15} /></Link>
                  </div>
                  <Link href={href}><Icon name="chevronRight" size={16} className="text-ink-3" /></Link>
                </div>
              );
            })}
          </div>
        )}
      </Reveal>
    </main>
  );
}
