"use client";

import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "./Icon";
import { scoreTone, toneClasses, type Tone } from "@/lib/format";

export { Icon, GoogleMark, Logo } from "./Icon";

/* ---------------------------------------------------------------- Badge -- */

export function Badge({
  tone = "neutral",
  children,
  dot = false,
  className = "",
}: {
  tone?: Tone;
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
}) {
  const t = toneClasses[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium leading-5 ${t.bg} ${t.text} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------- Spinner -- */

export function Spinner({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`spin ${className}`} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ----------------------------------------------------------- PageHeader -- */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2.5 uppercase tracking-[0.08em]">{eyebrow}</div>}
        <h1 className="font-display text-[34px] text-ink sm:text-[42px]">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </motion.div>
  );
}

/* ---------------------------------------------------------------- Field -- */

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  optional,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
  htmlFor?: string;
  optional?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-center justify-between text-[13px] font-medium text-ink">
        <span>{label}</span>
        {optional && <span className="text-[12px] font-normal text-ink-3">Optional</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[12.5px] text-danger">{error}</p>
      ) : hint ? (
        <p className="text-[12.5px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- Notice -- */

export function Notice({
  tone = "info",
  title,
  children,
  icon,
  action,
}: {
  tone?: Tone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  icon?: string;
  action?: React.ReactNode;
}) {
  const t = toneClasses[tone];
  const iconName = icon || (tone === "danger" ? "alert" : tone === "warning" ? "alert" : tone === "positive" ? "checkCircle" : "info");
  return (
    <div className={`flex gap-3 rounded-2xl px-4 py-3 ${t.bg}`} style={{ boxShadow: "var(--hairline)" }} role={tone === "danger" ? "alert" : undefined}>
      <Icon name={iconName} size={18} className={`mt-0.5 ${t.text}`} />
      <div className="min-w-0 flex-1 text-[13.5px] leading-relaxed text-ink-2">
        {title && <div className="font-medium text-ink">{title}</div>}
        {children}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

/* ----------------------------------------------------------- EmptyState -- */

export function EmptyState({
  icon = "sparkles",
  title,
  description,
  action,
}: {
  icon?: string;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
      className="relative flex flex-col items-center justify-center overflow-hidden rounded-[22px] border border-line bg-surface/60 px-6 py-16 text-center"
    >
      <div className="relative mb-5 flex h-14 w-14 items-center justify-center">
        <span className="absolute inset-0 rounded-2xl bg-accent-soft" />
        <span className="orbit absolute -inset-2 rounded-[22px] border border-dashed border-accent/25" />
        <Icon name={icon} size={22} className="relative text-accent-text" />
      </div>
      <h3 className="text-[16px] font-medium tracking-tight text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13.5px] leading-relaxed text-ink-2">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </motion.div>
  );
}

/* ------------------------------------------------------------ ScoreRing -- */

export function ScoreRing({
  score,
  size = 120,
  stroke = 10,
  tone = "positive",
  label,
}: {
  score: number;
  size?: number;
  stroke?: number;
  tone?: Tone;
  label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = tone === "positive" ? "var(--positive)" : tone === "warning" ? "var(--warning)" : tone === "danger" ? "var(--danger)" : "var(--accent)";
  const gid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? score : 0);
  useEffect(() => {
    if (reduce) return setShown(score);
    let raf = 0;
    const start = performance.now();
    const dur = 1300;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 4);
      setShown(score * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [score, reduce]);
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <div className="absolute inset-[12%] rounded-full opacity-40 blur-2xl" style={{ background: color }} />
      <svg width={size} height={size} className="relative -rotate-90">
        <defs>
          <linearGradient id={`ring-${gid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.55" />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#ring-${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: reduce ? c * (1 - pct) : c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 1.3, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="display-number text-ink" style={{ fontSize: size * 0.34 }}>
          {Math.round(shown)}
        </span>
        {label && <span className="mt-0.5 text-[11px] text-ink-3">{label}</span>}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Stat --- */

export function Stat({
  label,
  value,
  sub,
  tone,
  icon,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: Tone;
  icon?: string;
  hint?: string;
}) {
  return (
    <div className="card flex flex-col gap-1 p-4" title={hint}>
      <div className="flex items-center gap-1.5 text-[12.5px] text-ink-3">
        {icon && <Icon name={icon} size={14} />}
        {label}
      </div>
      <div className={`display-number text-[28px] ${tone ? toneClasses[tone].text : "text-ink"}`}>{value}</div>
      {sub && <div className="text-[12.5px] leading-snug text-ink-2">{sub}</div>}
    </div>
  );
}

/* --------------------------------------------------------------- Modal --- */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setTimeout(() => panelRef.current?.querySelector<HTMLElement>("input,textarea,select,button")?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  const width = size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : "max-w-xl";
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            className="absolute inset-0 bg-black/30 backdrop-blur-[6px]"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          />
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className={`material-strong relative flex max-h-[92vh] w-full ${width} flex-col overflow-hidden rounded-t-[24px] border border-line shadow-pop sm:rounded-[22px]`}
          >
            <div className="flex items-start justify-between gap-4 px-6 pb-3 pt-5">
              <div>
                <h2 className="text-[17px] font-semibold tracking-tight text-ink">{title}</h2>
                {description && <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{description}</p>}
              </div>
              <button onClick={onClose} className="-mr-2 -mt-1 flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 text-ink-3 transition-colors hover:text-ink" aria-label="Close">
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="overflow-y-auto px-6 pb-6 pt-2">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* --------------------------------------------------------------- Toasts -- */

type ToastItem = { id: number; message: string; tone: Tone };
const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((message: string, tone: Tone = "neutral") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3800);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="no-print pointer-events-none fixed bottom-6 left-1/2 z-[80] flex -translate-x-1/2 flex-col items-center gap-2">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 500, damping: 34 }}
              className="material-strong pointer-events-auto flex items-center gap-2.5 rounded-full border border-line px-4 py-2.5 text-[13.5px] font-medium text-ink shadow-pop"
              role="status"
            >
              {t.tone === "positive" && <Icon name="checkCircle" size={16} className="text-positive" />}
              {t.tone === "danger" && <Icon name="alert" size={16} className="text-danger" />}
              {t.tone !== "positive" && t.tone !== "danger" && <Icon name="info" size={16} className="text-accent" />}
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/* ----------------------------------------------------------------- Tabs -- */

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string; count?: number; icon?: string }[];
  size?: "sm" | "md";
}) {
  const group = useId();
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-full bg-surface-3/70 p-[3px]" role="tablist" style={{ boxShadow: "var(--hairline)" }}>
      {items.map((it) => {
        const active = value === it.value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-full font-medium transition-colors ${size === "sm" ? "px-3 py-1 text-[12.5px]" : "px-3.5 py-1.5 text-[13px]"} ${
              active ? "text-ink" : "text-ink-2 hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId={`tab-thumb-${group}`}
                className="absolute inset-0 rounded-full bg-surface"
                style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.04)" }}
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {it.icon && <Icon name={it.icon} size={14} />}
              {it.label}
              {typeof it.count === "number" && (
                <span className={`tabular rounded-full px-1.5 text-[11px] ${active ? "bg-surface-2 text-ink-2" : "text-ink-3"}`}>{it.count}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Avatar - */

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const palette = ["#0b6b5d", "#2a62c9", "#a8670c", "#7c3aed", "#b4321f", "#0e7490"];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  const bg = palette[Math.abs(h) % palette.length];
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const text = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || "?").slice(0, 2);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: bg, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {text.toUpperCase()}
    </span>
  );
}

/* ------------------------------------------------------------ ScoreChip - */

export function ScoreChip({ score, size = 36 }: { score: number; size?: number }) {
  const t = toneClasses[scoreTone(score)];
  return (
    <span
      className={`tabular flex shrink-0 items-center justify-center rounded-[10px] font-medium ${t.bg} ${t.text}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {score}
    </span>
  );
}
