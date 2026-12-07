"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon, Logo } from "@/components/ui";

type Stage = { key: string; title: string; icon: string; seconds: number; lines: string[] };

const SECTOR_HINTS: [RegExp, string][] = [
  [/clinic|health|doctor|patient|pharma|medical/i, "Health & medical"],
  [/pay|wallet|invoice|loan|lend|bank|fintech|raast/i, "Fintech"],
  [/food|meal|tiffin|lunch|restaurant|kitchen|grocery/i, "Food & consumer"],
  [/school|tutor|course|learn|student/i, "Education"],
  [/farm|crop|agri|cold.?storage|livestock/i, "Agriculture"],
  [/deliver|logistic|truck|freight|courier|ride/i, "Logistics"],
  [/shop|store|marketplace|e-?commerce|retail/i, "Commerce"],
  [/solar|energy|ev\b|battery/i, "Energy"],
];

function buildStages(idea: string, location: string, budget: string, industry: string, live: boolean): Stage[] {
  const sector = industry || SECTOR_HINTS.find(([rx]) => rx.test(idea))?.[1] || "detecting…";
  const city = location.split(",")[0] || "your market";
  const words = idea.trim().split(/\s+/).filter(Boolean).length;
  const stages: Stage[] = [
    {
      key: "read", title: "Reading your idea", icon: "lightbulb", seconds: 1.5,
      lines: [`Parsing ${words} words of description`, `Sector signal → ${sector}`, `Market → ${city}${budget ? ` · budget ${budget}` : ""}`],
    },
    {
      key: "search", title: "Searching the startup outcomes repository", icon: "database", seconds: 2.3,
      lines: ["Querying Pakistan & global startup datasets", "Vectorising the idea for similarity search", "Ranking comparable companies and their outcomes", "Reading why peers survived or shut down"],
    },
    {
      key: "research", title: "Researching the market", icon: "globe", seconds: 1.9,
      lines: [`Pulling recent sources for ${city}`, "Mapping competitors and alternatives", "Sizing the market: TAM → SAM → SOM"],
    },
    {
      key: "model", title: "Running the financial data models", icon: "sliders", seconds: 2.1,
      lines: ["Projecting 36 months of customers and cash", "Computing CAC, LTV, payback and margins", "Searching for the break-even month", "Measuring the funding gap against your budget"],
    },
    {
      key: "simulate", title: "Generating scenario simulations", icon: "flask", seconds: 1.9,
      lines: ["Conservative · base · optimistic scenarios", "Stress-testing price, churn and acquisition cost", "Running dealbreaker checks"],
    },
    {
      key: "write", title: "Scoring & assembling your company kit", icon: "sparkles", seconds: 1.7,
      lines: ["Weighing six feasibility factors into one score", "Writing the verdict, risks and next steps", "Laying out a 13-slide investor deck", "Drafting lean canvas and 90-day launch plan"],
    },
  ];
  return live ? stages : stages.filter((s) => s.key !== "research");
}

export default function AnalysisLoader({
  idea, location, budget, industry, liveResearch, done, onFinished,
}: {
  idea: string;
  location: string;
  budget: string;
  industry: string;
  liveResearch: boolean;
  /** The analysis has returned. */
  done: boolean;
  /** Called once the sequence has played through and the result is ready. */
  onFinished: () => void;
}) {
  const reduce = useReducedMotion();
  const stages = useMemo(() => buildStages(idea, location, budget, industry, liveResearch), [idea, location, budget, industry, liveResearch]);
  const total = stages.reduce((a, s) => a + s.seconds, 0);
  const [t, setT] = useState(0);
  const [finished, setFinished] = useState(false);
  const startRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    startRef.current = performance.now();
    let raf = 0;
    const tick = () => {
      setT((performance.now() - (startRef.current || 0)) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Which stage are we in? The last stage holds until the result is back.
  let acc = 0;
  let index = stages.length - 1;
  let within = 1;
  for (let i = 0; i < stages.length; i++) {
    if (t < acc + stages[i].seconds) {
      index = i;
      within = (t - acc) / stages[i].seconds;
      break;
    }
    acc += stages[i].seconds;
  }
  const sequenceDone = t >= total;
  const waiting = sequenceDone && !done;
  const progress = Math.min(sequenceDone ? (done ? 1 : 0.97) : (t / total) * 0.97, 1);

  useEffect(() => {
    if (sequenceDone && done && !finishedRef.current) {
      finishedRef.current = true;
      setFinished(true);
      const id = setTimeout(onFinished, 900);
      return () => clearTimeout(id);
    }
  }, [sequenceDone, done, onFinished]);

  // Log lines revealed so far
  const log: { stage: number; text: string }[] = [];
  stages.forEach((s, i) => {
    if (i < index || sequenceDone) s.lines.forEach((l) => log.push({ stage: i, text: l }));
    else if (i === index) {
      const n = Math.max(1, Math.ceil(within * s.lines.length));
      s.lines.slice(0, n).forEach((l) => log.push({ stage: i, text: l }));
    }
  });
  if (waiting) log.push({ stage: stages.length - 1, text: "Finalising… larger ideas take a little longer" });
  const visibleLog = log.slice(-7);

  const R = 150; // orbit radius of the stage nodes
  return (
    <main className="page relative flex min-h-[calc(100vh-60px)] flex-col items-center justify-center py-10 lg:min-h-screen">
      {/* progress */}
      <div className="fixed left-0 right-0 top-0 z-40 h-[3px] lg:left-[260px]">
        <motion.div
          className="gradient-pan h-full rounded-r-full bg-[linear-gradient(90deg,var(--accent),var(--accent-2),#ff5fa2,var(--accent))]"
          animate={{ width: `${progress * 100}%` }}
          transition={{ ease: "easeOut", duration: 0.3 }}
        />
      </div>

      <div className="grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Motion graphic */}
        <div className="relative mx-auto aspect-square w-full max-w-[440px]">
          <div className="aurora absolute inset-[12%] rounded-full opacity-70 blur-3xl" />
          {/* rings */}
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="absolute rounded-full border border-dashed border-accent/25"
              style={{ inset: `${14 + i * 11}%` }}
              animate={reduce ? undefined : { rotate: i % 2 ? -360 : 360 }}
              transition={{ duration: 30 + i * 12, repeat: Infinity, ease: "linear" }}
            />
          ))}
          {/* connection lines + nodes */}
          <svg viewBox="-220 -220 440 440" className="absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <linearGradient id="ld-line" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--accent)" />
                <stop offset="100%" stopColor="var(--accent-2)" />
              </linearGradient>
            </defs>
            {stages.map((s, i) => {
              const a = (i / stages.length) * Math.PI * 2 - Math.PI / 2;
              const x = Math.cos(a) * R;
              const y = Math.sin(a) * R;
              const state = i < index || sequenceDone ? "done" : i === index ? "active" : "todo";
              return (
                <g key={s.key}>
                  <motion.line
                    x1={0} y1={0} x2={x} y2={y}
                    stroke="url(#ld-line)" strokeWidth={state === "todo" ? 0.8 : 1.6} strokeOpacity={state === "todo" ? 0.18 : 0.8}
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: state === "todo" ? 0.25 : 1 }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  />
                  {state === "active" && !reduce && (
                    <motion.circle
                      r={3} fill="var(--accent)"
                      initial={{ cx: x, cy: y, opacity: 0 }}
                      animate={{ cx: [x, 0], cy: [y, 0], opacity: [0, 1, 0] }}
                      transition={{ duration: 1.1, repeat: Infinity, ease: "easeIn" }}
                    />
                  )}
                </g>
              );
            })}
          </svg>
          {stages.map((s, i) => {
            const a = (i / stages.length) * Math.PI * 2 - Math.PI / 2;
            const left = 50 + (Math.cos(a) * R * 100) / 440;
            const top = 50 + (Math.sin(a) * R * 100) / 440;
            const state = i < index || sequenceDone ? "done" : i === index ? "active" : "todo";
            return (
              <motion.div
                key={s.key}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${left}%`, top: `${top}%` }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: state === "active" ? 1.12 : 1 }}
                transition={{ delay: i * 0.06, type: "spring", stiffness: 300, damping: 20 }}
              >
                {state === "active" && !reduce && (
                  <motion.span
                    className="absolute inset-0 rounded-2xl bg-accent/40"
                    animate={{ scale: [1, 1.7], opacity: [0.6, 0] }}
                    transition={{ duration: 1.4, repeat: Infinity }}
                  />
                )}
                <span
                  className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border shadow-[var(--shadow-md)] transition-colors duration-500 ${
                    state === "done"
                      ? "border-transparent bg-gradient-to-br from-accent to-[var(--accent-2)] text-white"
                      : state === "active"
                        ? "material-strong border-accent text-accent"
                        : "material border-line text-ink-3"
                  }`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={state === "done" ? "c" : "i"} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}>
                      <Icon name={state === "done" ? "check" : s.icon} size={20} strokeWidth={state === "done" ? 2.6 : 1.8} />
                    </motion.span>
                  </AnimatePresence>
                </span>
              </motion.div>
            );
          })}
          {/* core */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <motion.div
              animate={finished ? { scale: [1, 1.25, 1] } : reduce ? undefined : { scale: [1, 1.05, 1] }}
              transition={finished ? { duration: 0.6 } : { duration: 2.4, repeat: Infinity }}
              className="relative drop-shadow-[0_12px_32px_rgba(60,90,255,0.45)]"
            >
              <Logo size={84} animated={!reduce} />
            </motion.div>
            <AnimatePresence>
              {finished && (
                <motion.span
                  initial={{ scale: 0.6, opacity: 0.8 }}
                  animate={{ scale: 3.2, opacity: 0 }}
                  transition={{ duration: 0.9, ease: "easeOut" }}
                  className="absolute inset-0 rounded-full border-2 border-accent"
                />
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Narrative */}
        <div className="min-w-0">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <div className="eyebrow mb-2 flex items-center gap-2">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
              {finished ? "Ready" : waiting ? "Finalising" : `Step ${index + 1} of ${stages.length}`}
              <span className="tabular ml-1 text-ink-3">· {t.toFixed(1)}s</span>
            </div>
            <AnimatePresence mode="wait">
              <motion.h1
                key={finished ? "done" : stages[index].key}
                initial={{ opacity: 0, y: 12, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
                transition={{ duration: 0.45 }}
                className="font-display text-[34px] leading-tight text-ink sm:text-[42px]"
              >
                {finished ? "Your company kit is ready." : stages[index].title}
              </motion.h1>
            </AnimatePresence>
          </motion.div>

          <ol className="mt-7 space-y-1.5">
            {stages.map((s, i) => {
              const state = i < index || sequenceDone ? "done" : i === index ? "active" : "todo";
              return (
                <motion.li
                  key={s.key}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: state === "todo" ? 0.45 : 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.05 }}
                  className="flex items-center gap-3 text-[14px]"
                >
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${state === "done" ? "bg-positive text-white" : state === "active" ? "border-2 border-accent" : "border border-line-strong"}`}>
                    {state === "done" ? <Icon name="check" size={11} strokeWidth={3} /> : state === "active" ? <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-accent" /> : null}
                  </span>
                  <span className={state === "active" ? "font-medium text-ink" : state === "done" ? "text-ink-2" : "text-ink-3"}>{s.title}</span>
                </motion.li>
              );
            })}
          </ol>

          {/* Live log */}
          <div className="material-strong mt-7 overflow-hidden rounded-2xl border border-line font-mono text-[12px] shadow-[var(--shadow-md)]">
            <div className="flex items-center gap-1.5 border-b border-line px-3.5 py-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
              <span className="ml-2 font-sans text-[11.5px] text-ink-3">oracle · analysis</span>
            </div>
            <ul className="h-[178px] space-y-1 overflow-hidden px-3.5 py-3">
              <AnimatePresence initial={false}>
                {visibleLog.map((l, i) => {
                  const latest = i === visibleLog.length - 1 && !finished;
                  return (
                    <motion.li
                      key={`${l.stage}-${l.text}`}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: latest ? 1 : 0.62, y: 0 }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-start gap-2 text-ink-2"
                    >
                      <span className={latest ? "text-accent" : "text-positive"}>{latest ? "›" : "✓"}</span>
                      <span className="min-w-0 flex-1 truncate">{l.text}</span>
                      {latest && <span className="h-3.5 w-1.5 animate-pulse bg-accent" />}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </div>

          <div className="mt-5 rounded-2xl border border-line px-4 py-3 text-[13px] leading-relaxed text-ink-2">
            “{idea.trim().slice(0, 140)}{idea.trim().length > 140 ? "…" : ""}”
            <div className="mt-1 text-ink-3">{location}{budget ? ` · ${budget}` : ""}</div>
          </div>
        </div>
      </div>
    </main>
  );
}
