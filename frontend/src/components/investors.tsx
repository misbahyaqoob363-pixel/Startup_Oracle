"use client";

// Shared pieces for the investor network: category filters, investor cards, fit badges and the profile sheet.
import React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Avatar, Badge, Icon, Modal } from "@/components/ui";
import { toList } from "@/lib/format";
import { INVESTOR_CATEGORIES, categoryOf } from "@/lib/taxonomy";
import type { InvestorMatch, InvestorProfile } from "@/types";

export const VERDICT_TONE = { meeting: "positive", conditional: "warning", pass: "neutral" } as const;

export function fitColor(fit: number) {
  return fit >= 75 ? "var(--positive)" : fit >= 55 ? "var(--warning)" : "var(--ink-3)";
}

/** Compact animated fit ring. */
export function FitRing({ fit, size = 48 }: { fit: number; size?: number }) {
  const stroke = Math.max(3, size / 12);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={fitColor(fit)} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - fit / 100) }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </svg>
      <span className="tabular absolute text-ink" style={{ fontSize: size * 0.32, fontWeight: 500 }}>{fit}</span>
    </span>
  );
}

export function CategoryBadge({ category, label }: { category?: string; label?: string }) {
  const c = categoryOf(category);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11.5px] font-medium text-accent-text">
      <Icon name={c.icon} size={11} /> {label || c.label}
    </span>
  );
}

export function SimulatedBadge() {
  return (
    <span title="A simulated member of the network. Replies and evaluations are generated from their profile." className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2 py-0.5 text-[11px] text-ink-3">
      <Icon name="sparkles" size={10} /> Simulated
    </span>
  );
}

/** Horizontal chips for filtering by what investors are looking to get into. */
export function CategoryChips({ value, onChange, counts }: { value: string; onChange: (v: string) => void; counts: Record<string, number> }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      <button type="button" className="chip shrink-0" aria-pressed={value === "all"} onClick={() => onChange("all")}>
        <Icon name="grid" size={12} /> All <span className="tabular text-ink-3">{total}</span>
      </button>
      {INVESTOR_CATEGORIES.filter((c) => counts[c.key]).map((c) => (
        <button key={c.key} type="button" className="chip shrink-0" aria-pressed={value === c.key} onClick={() => onChange(c.key)}>
          <Icon name={c.icon} size={12} /> {c.label} <span className="tabular text-ink-3">{counts[c.key]}</span>
        </button>
      ))}
    </div>
  );
}

export function categoryCounts(list: InvestorProfile[]) {
  const counts: Record<string, number> = {};
  list.forEach((i) => {
    const k = categoryOf(i.category).key;
    counts[k] = (counts[k] || 0) + 1;
  });
  return counts;
}

/** Investor card used in the directory and the match list. */
export function InvestorCard({
  inv, match, requested, onOpen, onIntro, index = 0,
}: {
  inv: InvestorProfile;
  match?: InvestorMatch;
  requested?: boolean;
  onOpen: () => void;
  onIntro: () => void;
  index?: number;
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.035, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
      className="card group flex cursor-pointer flex-col p-5"
      onClick={onOpen}
    >
      <div className="flex items-start gap-3.5">
        {match ? <FitRing fit={match.fit} size={50} /> : <Avatar name={inv.business_name || inv.investor_name} size={46} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-[15.5px] font-medium tracking-tight text-ink">{inv.business_name}</h3>
            {inv.synthetic && <SimulatedBadge />}
          </div>
          <p className="truncate text-[12.5px] text-ink-3">{inv.investor_name} · {inv.firm_type} · {inv.location}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <CategoryBadge category={inv.category} label={inv.category_label} />
            {match && <Badge tone={VERDICT_TONE[match.verdict]} dot>{match.verdict_label}</Badge>}
          </div>
        </div>
        <Icon name="chevronRight" size={16} className="mt-1 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" />
      </div>
      {match ? (
        <ul className="mt-3 space-y-1 text-[12.5px] leading-snug">
          {match.strengths.slice(0, 2).map((s) => <li key={s} className="flex gap-1.5 text-ink-2"><Icon name="check" size={13} className="mt-0.5 shrink-0 text-positive" />{s}</li>)}
          {match.concerns.slice(0, 1).map((s) => <li key={s} className="flex gap-1.5 text-ink-2"><Icon name="alert" size={13} className="mt-0.5 shrink-0 text-warning" />{s}</li>)}
        </ul>
      ) : (
        inv.thesis && <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-ink-2">{inv.thesis}</p>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3.5 mt-4">
        <div className="min-w-0 text-[12px] text-ink-3">
          Cheque <span className="font-medium text-ink">{inv.ticket_size || "—"}</span>
          {toList(inv.stage).length > 0 && <> · {toList(inv.stage).slice(0, 2).join(", ")}</>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Link href={`/pitch?investor=${inv.id}`} className="btn btn-ghost btn-sm" title="Practice your pitch with this investor"><Icon name="mic" size={14} /> Pitch</Link>
          {requested ? (
            <Badge tone="info" dot>Requested</Badge>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={onIntro}><Icon name="send" size={13} /> Intro</button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

function ListBlock({ title, icon, items, tone }: { title: string; icon: string; items?: string[]; tone: string }) {
  if (!items?.length) return null;
  return (
    <div>
      <div className="mb-1.5 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">{title}</div>
      <ul className="space-y-1">
        {items.map((x) => <li key={x} className="flex gap-2 text-[13px] text-ink-2"><Icon name={icon} size={14} className={`mt-0.5 shrink-0 ${tone}`} />{x}</li>)}
      </ul>
    </div>
  );
}

/** Full investor profile sheet. */
/** Investor contact: shown once they accept an intro, otherwise a short note on how to unlock it. */
export function ContactNote({ email, compact = false }: { email?: string | null; compact?: boolean }) {
  if (email)
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-positive/30 bg-positive/[0.07] px-3.5 py-2.5 text-[13px]">
        <Icon name="check" size={15} className="text-positive" />
        <span className="font-medium text-ink">Contact unlocked</span>
        <span className="truncate text-ink-2">{email}</span>
        <a href={`mailto:${email}`} className="btn btn-secondary btn-sm ml-auto"><Icon name="mail" size={14} /> Email</a>
      </div>
    );
  return (
    <div className={`flex items-center gap-2 text-ink-3 ${compact ? "text-[12px]" : "rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[12.5px]"}`}>
      <Icon name="shield" size={14} />
      Contact details are shared once they accept your intro.
    </div>
  );
}

export function InvestorSheet({
  inv, match, requested, onClose, onIntro,
}: {
  inv: InvestorProfile | null;
  match?: InvestorMatch;
  requested?: boolean;
  onClose: () => void;
  onIntro: () => void;
}) {
  return (
    <Modal
      open={!!inv}
      onClose={onClose}
      title={inv?.business_name || ""}
      description={inv ? `${inv.investor_name} · ${inv.firm_type} · ${inv.location}` : ""}
      size="lg"
      footer={inv && (
        <>
          <Link href={`/pitch?investor=${inv.id}`} className="btn btn-secondary"><Icon name="mic" size={15} /> Practice pitch</Link>
          {requested ? <Badge tone="info" dot>Intro requested</Badge> : <button className="btn btn-primary" onClick={onIntro}><Icon name="send" size={15} /> Request intro</button>}
        </>
      )}
    >
      {inv && (
        <div className="space-y-5">
          <ContactNote email={inv.email} />
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge category={inv.category} label={inv.category_label} />
            {inv.synthetic && <SimulatedBadge />}
            {inv.dilutive === false && <Badge tone="info">Non-dilutive</Badge>}
            {match && <Badge tone={VERDICT_TONE[match.verdict]} dot>{match.verdict_label} · fit {match.fit}</Badge>}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Cheque", inv.ticket_size || "—"],
              ["Stages", toList(inv.stage).join(", ") || "Any"],
              ["Replies in", inv.response_days ? `~${inv.response_days} days` : "—"],
              ["Based in", inv.location || "—"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-surface-2 px-3 py-2.5">
                <div className="text-[11.5px] text-ink-3">{k}</div>
                <div className="mt-0.5 truncate text-[13.5px] font-medium text-ink">{v}</div>
              </div>
            ))}
          </div>
          {inv.thesis && (
            <div>
              <div className="mb-1.5 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">Thesis</div>
              <p className="text-[14px] leading-relaxed text-ink">{inv.thesis}</p>
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <ListBlock title="They love" icon="heart" items={inv.loves} tone="text-positive" />
            <ListBlock title="Red flags" icon="alert" items={inv.red_flags} tone="text-danger" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {toList(inv.focus_sectors).map((s) => <Badge key={s}>{s}</Badge>)}
          </div>
          {!!toList(inv.portfolio).length && (
            <div>
              <div className="mb-1.5 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">Portfolio</div>
              <div className="flex flex-wrap gap-2">
                {toList(inv.portfolio).map((p) => (
                  <span key={p} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12.5px] text-ink-2"><Avatar name={p} size={18} />{p}</span>
                ))}
              </div>
            </div>
          )}
          {match?.terms && (
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-ink-3">Indicative terms for your report</div>
              <div className="mt-1 text-[15px] font-medium text-ink">{match.terms.type}: {match.terms.summary}</div>
              {match.terms.note && <p className="mt-1 text-[12.5px] text-ink-3">{match.terms.note}</p>}
            </div>
          )}
          {inv.synthetic && <p className="text-[12px] text-ink-3">This is a simulated investor built from a realistic profile. Intro requests get an instant generated reply, so you can rehearse before contacting real investors.</p>}
        </div>
      )}
    </Modal>
  );
}
