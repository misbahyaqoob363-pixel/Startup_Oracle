"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import type { DeckData, DeckSlide, DeckTheme } from "@/lib/deck";
import { compactMoney } from "@/lib/format";

export const SLIDE_W = 1280;
export const SLIDE_H = 720;

type Ctx = { animate: boolean; editable: boolean; theme: DeckTheme };
const SlideCtx = createContext<Ctx>({ animate: false, editable: false, theme: {} as DeckTheme });

/** Staggered entrance for slide elements while presenting. */
function A({ i = 0, children, style, className }: { i?: number; children: React.ReactNode; style?: React.CSSProperties; className?: string }) {
  const { animate } = useContext(SlideCtx);
  if (!animate) return <div style={style} className={className}>{children}</div>;
  return (
    <motion.div
      style={style}
      className={className}
      initial={{ opacity: 0, y: 26, filter: "blur(8px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.7, delay: 0.12 + i * 0.09, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Inline-editable text. Enter commits single-line fields; edits are saved on blur. */
function E({
  value,
  onChange,
  style,
  multiline,
  placeholder,
}: {
  value: string;
  onChange?: (v: string) => void;
  style?: React.CSSProperties;
  multiline?: boolean;
  placeholder?: string;
}) {
  const { editable, theme } = useContext(SlideCtx);
  if (!editable || !onChange) return <div style={style}>{value}</div>;
  return (
    <div
      contentEditable
      suppressContentEditableWarning
      spellCheck
      data-placeholder={placeholder}
      onBlur={(e) => {
        const v = (e.currentTarget.textContent || "").trim();
        if (v !== value) onChange(v);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !multiline) {
          e.preventDefault();
          (e.currentTarget as HTMLElement).blur();
        }
        if (e.key === "Escape") (e.currentTarget as HTMLElement).blur();
        e.stopPropagation();
      }}
      className="deck-editable"
      style={{ ...style, ["--ring" as string]: theme.accent }}
    >
      {value}
    </div>
  );
}

export type EditFn = (field: "title" | "body" | "bullets", value: string | string[]) => void;

export function SlideCanvas({
  slide,
  data,
  theme,
  index,
  total,
  editable = false,
  animate = false,
  onEdit,
}: {
  slide: DeckSlide;
  data: DeckData;
  theme: DeckTheme;
  index: number;
  total: number;
  editable?: boolean;
  animate?: boolean;
  onEdit?: EditFn;
}) {
  const t = theme;
  const editBullet = (i: number) => (v: string) => {
    const next = [...slide.bullets];
    if (v) next[i] = v;
    else next.splice(i, 1);
    onEdit?.("bullets", next);
  };
  const kicker = (
    <A i={0}>
      <div style={{ fontSize: 15, fontWeight: 500, letterSpacing: "0.14em", textTransform: "uppercase", color: t.accent }}>{slide.kicker}</div>
    </A>
  );
  const title = (base = 54, max = 900) => {
    // Long headlines step down so they never overflow the slide
    const len = slide.title.length * (900 / max);
    const size = len > 110 ? base * 0.7 : len > 80 ? base * 0.8 : len > 60 ? base * 0.9 : base;
    return (
    <A i={1}>
      <E
        value={slide.title}
        onChange={onEdit ? (v) => onEdit("title", v) : undefined}
        style={{ fontSize: size, fontWeight: 300, letterSpacing: "-0.035em", lineHeight: 1.08, color: t.fg, marginTop: 18, maxWidth: max }}
      />
    </A>
    );
  };
  const body = (size = 21, max = 820, i = 2) =>
    slide.body || editable ? (
      <A i={i}>
        <E
          value={slide.body}
          multiline
          placeholder="Add a supporting line"
          onChange={onEdit ? (v) => onEdit("body", v) : undefined}
          style={{ fontSize: size, fontWeight: 300, lineHeight: 1.5, color: t.muted, marginTop: 20, maxWidth: max }}
        />
      </A>
    ) : null;

  return (
    <SlideCtx.Provider value={{ animate, editable, theme }}>
      <div
        className="deck-slide"
        style={{
          width: SLIDE_W,
          height: SLIDE_H,
          position: "relative",
          overflow: "hidden",
          background: t.bg,
          color: t.fg,
          fontFamily: "var(--font-geist), ui-sans-serif, system-ui, sans-serif",
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      >
        {/* Ambient glow */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(900px 520px at ${slide.id === "title" || slide.id === "ask" ? "78% 18%" : "100% 0%"}, ${t.accent}${t.dark ? "2e" : "1a"}, transparent 60%), radial-gradient(700px 500px at 0% 100%, ${t.accent2}${t.dark ? "22" : "12"}, transparent 60%)`,
          }}
        />
        <div style={{ position: "absolute", inset: 0, padding: "64px 80px 72px" }}>
          {slide.id === "title" && <TitleSlide slide={slide} data={data} onEdit={onEdit} />}
          {slide.id === "problem" && (
            <TwoCol
              left={<>{kicker}{title(50, 520)}{body(19, 500)}</>}
              right={<NumberedList items={slide.bullets} onEdit={editBullet} startAt={3} />}
            />
          )}
          {slide.id === "solution" && (
            <>
              {kicker}
              {title(56, 1000)}
              {body(22, 900)}
              <A i={3} style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 44 }}>
                {slide.bullets.map((b, i) => (
                  <div key={i} style={{ padding: "14px 24px", borderRadius: 999, background: t.card, border: `1px solid ${t.line}`, fontSize: 19, color: t.fg, display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: t.accent }} />
                    <E value={b} onChange={onEdit ? editBullet(i) : undefined} />
                  </div>
                ))}
              </A>
            </>
          )}
          {slide.id === "whynow" && (
            <TwoCol
              ratio="0.9fr 1.1fr"
              left={
                <>
                  {kicker}
                  {title(50, 520)}
                  <A i={2} style={{ marginTop: 44 }}>
                    <div style={{ fontSize: 120, fontWeight: 200, letterSpacing: "-0.05em", lineHeight: 1, color: t.accent }}>{data.survival}</div>
                    <E value={slide.body} multiline onChange={onEdit ? (v) => onEdit("body", v) : undefined} style={{ fontSize: 18, color: t.muted, marginTop: 12, maxWidth: 420, lineHeight: 1.5 }} />
                  </A>
                </>
              }
              right={<NumberedList items={slide.bullets} onEdit={editBullet} startAt={3} icon="arrow" />}
            />
          )}
          {slide.id === "market" && (
            <TwoCol
              ratio="1fr 1fr"
              left={
                <>
                  {kicker}
                  {title(46, 540)}
                  {body(18, 520)}
                  <A i={3} style={{ marginTop: 32, display: "grid", gap: 14 }}>
                    {slide.bullets.map((b, i) => (
                      <div key={i} style={{ display: "flex", gap: 14, alignItems: "baseline", fontSize: 17, color: t.muted, lineHeight: 1.45 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 99, flexShrink: 0, background: [t.line, t.accent2, t.accent][i] || t.accent, transform: "translateY(-1px)" }} />
                        <E value={b} onChange={onEdit ? editBullet(i) : undefined} />
                      </div>
                    ))}
                  </A>
                </>
              }
              right={<MarketCircles data={data} />}
            />
          )}
          {slide.id === "product" && (
            <>
              {kicker}
              {title(52)}
              {body(20, 900)}
              <Steps items={slide.bullets} onEdit={editBullet} />
            </>
          )}
          {slide.id === "model" && (
            <>
              {kicker}
              {title(52)}
              {body(19, 980)}
              <StatGrid stats={data.modelStats} cols={3} />
            </>
          )}
          {slide.id === "gtm" && (
            <TwoCol
              ratio="1fr 1.15fr"
              left={
                <>
                  {kicker}
                  {title(48, 520)}
                  {body(18, 500)}
                  <StatGrid stats={data.gtmStats} cols={1} compact />
                </>
              }
              right={<Timeline items={slide.bullets} onEdit={editBullet} />}
            />
          )}
          {slide.id === "competition" && (
            <>
              {kicker}
              {title(50)}
              <CompetitionGrid data={data} body={slide.body} onBody={onEdit ? (v) => onEdit("body", v) : undefined} />
            </>
          )}
          {slide.id === "financials" && (
            <>
              {kicker}
              {title(50)}
              {body(18, 1000)}
              <div style={{ display: "grid", gridTemplateColumns: "1.55fr 1fr", gap: 40, marginTop: 26, alignItems: "start" }}>
                <A i={3}>
                  <FinChart data={data} />
                </A>
                <StatGrid stats={data.finStats} cols={2} compact startAt={4} />
              </div>
            </>
          )}
          {slide.id === "risks" && (
            <>
              {kicker}
              {title(50)}
              {body(19, 900)}
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, data.risks.length)}, 1fr)`, gap: 20, marginTop: 40 }}>
                {data.risks.map((r, i) => (
                  <A key={i} i={3 + i}>
                    <div style={{ height: 300, padding: 28, borderRadius: 22, background: t.card, border: `1px solid ${t.line}`, display: "flex", flexDirection: "column" }}>
                      <div style={{ fontSize: 13, letterSpacing: "0.1em", textTransform: "uppercase", color: /high|crit/i.test(r.severity) ? "#ff6b5f" : /med/i.test(r.severity) ? "#f5a524" : t.muted }}>{r.severity} risk</div>
                      <div style={{ fontSize: 23, fontWeight: 500, marginTop: 12, lineHeight: 1.25, color: t.fg }}>{r.title}</div>
                      <div style={{ fontSize: 16, lineHeight: 1.5, color: t.muted, marginTop: "auto" }}>
                        <span style={{ color: t.accent }}>Mitigation · </span>
                        {r.mitigation}
                      </div>
                    </div>
                  </A>
                ))}
              </div>
            </>
          )}
          {slide.id === "team" && (
            <>
              {kicker}
              {title(52)}
              {body(20, 900)}
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, slide.bullets.length))}, 1fr)`, gap: 24, marginTop: 56 }}>
                {slide.bullets.map((b, i) => {
                  const [name, role] = b.split(/\s+[—–-]\s+/);
                  const initials = (name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
                  return (
                    <A key={i} i={3 + i}>
                      <div style={{ padding: 28, borderRadius: 22, background: t.card, border: `1px solid ${t.line}` }}>
                        <div style={{ width: 72, height: 72, borderRadius: 99, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 500 }}>{initials}</div>
                        <E value={b} onChange={onEdit ? editBullet(i) : undefined} style={{ fontSize: 20, fontWeight: 500, marginTop: 20, color: t.fg, lineHeight: 1.3 }} />
                        {!editable && role && <div style={{ display: "none" }}>{role}</div>}
                      </div>
                    </A>
                  );
                })}
              </div>
            </>
          )}
          {slide.id === "ask" && <AskSlide slide={slide} data={data} onEdit={onEdit} editBullet={editBullet} />}
        </div>

        {slide.id !== "title" && (
          <div style={{ position: "absolute", left: 80, right: 80, bottom: 30, display: "flex", justifyContent: "space-between", fontSize: 13, color: t.muted, letterSpacing: "0.02em" }}>
            <span>{data.name}</span>
            <span style={{ fontVariantNumeric: "tabular-nums" }}>
              {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
          </div>
        )}
      </div>
    </SlideCtx.Provider>
  );
}

/* -------------------------------------------------------------- layouts */

function TwoCol({ left, right, ratio = "1fr 1fr" }: { left: React.ReactNode; right: React.ReactNode; ratio?: string }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: ratio, gap: 64, height: "100%", alignItems: "center" }}>
      <div>{left}</div>
      <div>{right}</div>
    </div>
  );
}

function NumberedList({ items, onEdit, startAt = 2, icon = "number" }: { items: string[]; onEdit: (i: number) => (v: string) => void; startAt?: number; icon?: "number" | "arrow" }) {
  const { theme: t, editable } = useContext(SlideCtx);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {items.map((b, i) => (
        <A key={i} i={startAt + i}>
          <div style={{ display: "flex", gap: 20, alignItems: "flex-start", padding: "24px 28px", borderRadius: 22, background: t.card, border: `1px solid ${t.line}` }}>
            <div style={{ width: 38, height: 38, borderRadius: 12, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: `${t.accent}22`, color: t.accent, fontSize: 17, fontWeight: 500 }}>
              {icon === "arrow" ? "↗" : i + 1}
            </div>
            <E value={b} onChange={editable ? onEdit(i) : undefined} multiline style={{ fontSize: 20, lineHeight: 1.45, color: t.fg, fontWeight: 400, paddingTop: 5 }} />
          </div>
        </A>
      ))}
    </div>
  );
}

function Steps({ items, onEdit }: { items: string[]; onEdit: (i: number) => (v: string) => void }) {
  const { theme: t, editable } = useContext(SlideCtx);
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, items.length)}, 1fr)`, gap: 22, marginTop: 56, position: "relative" }}>
      <div style={{ position: "absolute", top: 27, left: 28, right: 28, height: 1, background: `linear-gradient(to right, ${t.accent}, ${t.accent2})`, opacity: 0.5 }} />
      {items.map((b, i) => (
        <A key={i} i={3 + i}>
          <div style={{ position: "relative" }}>
            <div style={{ width: 56, height: 56, borderRadius: 99, background: t.bg, border: `1.5px solid ${t.accent}`, color: t.accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 21, fontWeight: 400 }}>{i + 1}</div>
            <E value={b} onChange={editable ? onEdit(i) : undefined} multiline style={{ fontSize: 20, lineHeight: 1.4, color: t.fg, marginTop: 22, paddingRight: 12 }} />
          </div>
        </A>
      ))}
    </div>
  );
}

function Timeline({ items, onEdit }: { items: string[]; onEdit: (i: number) => (v: string) => void }) {
  const { theme: t, editable } = useContext(SlideCtx);
  return (
    <div style={{ position: "relative", paddingLeft: 36 }}>
      <div style={{ position: "absolute", left: 9, top: 12, bottom: 12, width: 1.5, background: `linear-gradient(${t.accent}, ${t.accent2}55)` }} />
      {items.map((b, i) => (
        <A key={i} i={3 + i} style={{ position: "relative", padding: "16px 0" }}>
          <span style={{ position: "absolute", left: -33, top: 23, width: 14, height: 14, borderRadius: 99, background: t.bg, border: `2px solid ${t.accent}` }} />
          <div style={{ fontSize: 13, letterSpacing: "0.1em", textTransform: "uppercase", color: t.muted }}>Step {i + 1}</div>
          <E value={b} onChange={editable ? onEdit(i) : undefined} multiline style={{ fontSize: 21, lineHeight: 1.4, color: t.fg, marginTop: 4 }} />
        </A>
      ))}
    </div>
  );
}

function StatGrid({ stats, cols, compact, startAt = 3 }: { stats: { label: string; value: string; sub?: string }[]; cols: number; compact?: boolean; startAt?: number }) {
  const { theme: t } = useContext(SlideCtx);
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: compact ? 12 : 20, marginTop: compact ? (cols > 1 ? 0 : 28) : 48 }}>
      {stats.map((s, i) => (
        <A key={s.label} i={startAt + i}>
          <div style={{ padding: compact ? "16px 22px" : "26px 28px", borderRadius: 20, background: t.card, border: `1px solid ${t.line}` }}>
            <div style={{ fontSize: 14, color: t.muted }}>{s.label}</div>
            <div style={{ fontSize: compact ? 34 : 48, fontWeight: 200, letterSpacing: "-0.04em", color: t.fg, marginTop: 4, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.value}</div>
            {s.sub && !compact && <div style={{ fontSize: 14, color: t.muted, marginTop: 2 }}>{s.sub}</div>}
          </div>
        </A>
      ))}
    </div>
  );
}

function MarketCircles({ data }: { data: DeckData }) {
  const { theme: t } = useContext(SlideCtx);
  const rows = [
    { k: "TAM", v: data.market.tam, size: 470, color: t.line, fill: `${t.fg}08` },
    { k: "SAM", v: data.market.sam, size: 320, color: t.accent2, fill: `${t.accent2}1f` },
    { k: "SOM", v: data.market.som, size: 180, color: t.accent, fill: `${t.accent}38` },
  ];
  return (
    <A i={2}>
      <div style={{ position: "relative", width: 470, height: 470, margin: "0 auto" }}>
        {rows.map((r, i) => (
          <div
            key={r.k}
            style={{
              position: "absolute",
              width: r.size,
              height: r.size,
              left: (470 - r.size) / 2,
              bottom: 0,
              borderRadius: 999,
              border: `1.5px solid ${r.color}`,
              background: r.fill,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              paddingTop: i === 2 ? 52 : 26,
            }}
          >
            <div style={{ fontSize: 13, letterSpacing: "0.14em", color: i === 0 ? t.muted : r.color }}>{r.k}</div>
            <div style={{ fontSize: i === 2 ? 34 : 28, fontWeight: 200, letterSpacing: "-0.03em", color: t.fg, marginTop: 2 }}>{r.v}</div>
          </div>
        ))}
      </div>
    </A>
  );
}

function CompetitionGrid({ data, body, onBody }: { data: DeckData; body: string; onBody?: (v: string) => void }) {
  const { theme: t } = useContext(SlideCtx);
  const list = data.competitors.slice(0, 3);
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${list.length + 1}, 1fr)`, gap: 18, marginTop: 44 }}>
      {list.map((c, i) => (
        <A key={c.name} i={2 + i}>
          <div style={{ height: 360, padding: 26, borderRadius: 22, background: t.card, border: `1px solid ${t.line}`, display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, fontWeight: 500, color: t.fg }}>{c.name}</div>
            <div style={{ fontSize: 13, letterSpacing: "0.1em", textTransform: "uppercase", color: t.muted, marginTop: 22 }}>Good at</div>
            <div style={{ fontSize: 16, lineHeight: 1.45, color: t.fg, marginTop: 6, opacity: 0.85 }}>{c.strength}</div>
            <div style={{ fontSize: 13, letterSpacing: "0.1em", textTransform: "uppercase", color: t.muted, marginTop: "auto" }}>Leaves a gap</div>
            <div style={{ fontSize: 16, lineHeight: 1.45, color: t.muted, marginTop: 6 }}>{c.gap}</div>
          </div>
        </A>
      ))}
      <A i={2 + list.length}>
        <div style={{ height: 360, padding: 26, borderRadius: 22, background: `linear-gradient(160deg, ${t.accent}, ${t.accent2})`, color: "#fff", display: "flex", flexDirection: "column", boxShadow: `0 24px 60px -20px ${t.accent}88` }}>
          <div style={{ fontSize: 22, fontWeight: 600 }}>{data.name}</div>
          <div style={{ fontSize: 13, letterSpacing: "0.1em", textTransform: "uppercase", opacity: 0.8, marginTop: 22 }}>Our edge</div>
          <E value={body} multiline onChange={onBody} style={{ fontSize: 18, lineHeight: 1.45, marginTop: 6 }} />
        </div>
      </A>
    </div>
  );
}

function FinChart({ data }: { data: DeckData }) {
  const { theme: t } = useContext(SlideCtx);
  const p = data.projection;
  const W = 660;
  const H = 236;
  if (!p.length) return <div style={{ height: H, borderRadius: 20, border: `1px dashed ${t.line}` }} />;
  const max = Math.max(...p.map((r) => Math.max(r.revenue, r.costs)), 1);
  const bw = W / p.length;
  const y = (v: number) => H - (v / max) * (H - 24);
  const costPath = p.map((r, i) => `${i ? "L" : "M"}${i * bw + bw / 2},${y(r.costs)}`).join(" ");
  return (
    <div>
      <svg width={W} height={H + 28} viewBox={`0 0 ${W} ${H + 28}`}>
        <defs>
          <linearGradient id="deckbar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={t.accent} />
            <stop offset="100%" stopColor={t.accent} stopOpacity="0.35" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} stroke={t.line} strokeWidth={1} />
        ))}
        {p.map((r, i) => (
          <rect key={r.month} x={i * bw + bw * 0.18} y={y(r.revenue)} width={bw * 0.64} height={Math.max(1, H - y(r.revenue))} rx={3} fill="url(#deckbar)" />
        ))}
        <path d={costPath} fill="none" stroke={t.fg} strokeOpacity={0.7} strokeWidth={2} strokeDasharray="6 5" />
        {data.breakeven && data.breakeven <= p.length && (
          <g>
            <line x1={(data.breakeven - 1) * bw + bw / 2} x2={(data.breakeven - 1) * bw + bw / 2} y1={8} y2={H} stroke={t.accent2} strokeWidth={1.5} strokeDasharray="3 4" />
            <text x={(data.breakeven - 1) * bw + bw / 2 + 8} y={22} fill={t.accent2} fontSize={13}>Profitable</text>
          </g>
        )}
        {[1, 6, 12, 18, 24].filter((mo) => mo <= p.length).map((mo) => (
          <text key={mo} x={(mo - 1) * bw + bw / 2} y={H + 22} fill={t.muted} fontSize={12} textAnchor="middle">M{mo}</text>
        ))}
      </svg>
      <div style={{ display: "flex", gap: 22, fontSize: 13, color: t.muted, marginTop: 6 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: t.accent }} /> Monthly revenue</span>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 16, borderTop: `2px dashed ${t.fg}`, opacity: 0.7 }} /> Monthly costs</span>
        <span>Peak {compactMoney(max, data.currency)}</span>
      </div>
    </div>
  );
}

function TitleSlide({ slide, data, onEdit }: { slide: DeckSlide; data: DeckData; onEdit?: EditFn }) {
  const { theme: t } = useContext(SlideCtx);
  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <A i={0} style={{ display: "flex", alignItems: "center", gap: 14 }}>
        {data.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.logo} alt="" style={{ width: 52, height: 52, borderRadius: 14 }} />
        ) : (
          <div style={{ width: 52, height: 52, borderRadius: 14, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} />
        )}
        <div style={{ fontSize: 15, letterSpacing: "0.14em", textTransform: "uppercase", color: t.muted }}>{slide.kicker}</div>
      </A>
      <div style={{ marginTop: "auto", marginBottom: "auto" }}>
        <A i={1}>
          <E value={slide.title} onChange={onEdit ? (v) => onEdit("title", v) : undefined} style={{ fontSize: 120, fontWeight: 200, letterSpacing: "-0.055em", lineHeight: 1, color: t.fg }} />
        </A>
        <A i={2}>
          <E value={slide.body} multiline onChange={onEdit ? (v) => onEdit("body", v) : undefined} style={{ fontSize: 30, fontWeight: 300, lineHeight: 1.35, color: t.muted, marginTop: 28, maxWidth: 900 }} />
        </A>
      </div>
      <A i={3} style={{ display: "flex", gap: 40, fontSize: 16, color: t.muted, borderTop: `1px solid ${t.line}`, paddingTop: 22 }}>
        <span><span style={{ color: t.fg }}>{data.founder}</span> · Founder</span>
        <span>{data.city}</span>
        <span>{data.sector}</span>
        <span style={{ marginLeft: "auto" }}>{data.date}</span>
      </A>
    </div>
  );
}

function AskSlide({ slide, data, onEdit, editBullet }: { slide: DeckSlide; data: DeckData; onEdit?: EditFn; editBullet: (i: number) => (v: string) => void }) {
  const { theme: t, editable } = useContext(SlideCtx);
  const colors = [t.accent, t.accent2, `${t.accent}99`, t.line];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 64, height: "100%", alignItems: "center" }}>
      <div>
        <A i={0}>
          <div style={{ fontSize: 15, fontWeight: 500, letterSpacing: "0.14em", textTransform: "uppercase", color: t.accent }}>{slide.kicker}</div>
        </A>
        <A i={1}>
          <E value={slide.title} onChange={onEdit ? (v) => onEdit("title", v) : undefined} style={{ fontSize: 84, fontWeight: 200, letterSpacing: "-0.05em", lineHeight: 1.02, marginTop: 18, color: t.fg }} />
        </A>
        <A i={2}>
          <E value={slide.body} multiline onChange={onEdit ? (v) => onEdit("body", v) : undefined} style={{ fontSize: 20, fontWeight: 300, lineHeight: 1.5, color: t.muted, marginTop: 20, maxWidth: 560 }} />
        </A>
        <A i={3} style={{ marginTop: 40 }}>
          <div style={{ display: "flex", height: 14, borderRadius: 99, overflow: "hidden", gap: 3 }}>
            {data.ask.uses.map((u, i) => <div key={u.label} style={{ width: `${u.pct}%`, background: colors[i] }} />)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 24px", marginTop: 18 }}>
            {data.ask.uses.map((u, i) => (
              <div key={u.label} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, color: t.muted }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: colors[i] }} />
                <span style={{ color: t.fg, fontVariantNumeric: "tabular-nums" }}>{u.pct}%</span> {u.label}
              </div>
            ))}
          </div>
        </A>
      </div>
      <div>
        <A i={3}>
          <div style={{ fontSize: 13, letterSpacing: "0.12em", textTransform: "uppercase", color: t.muted, marginBottom: 14 }}>Milestones this unlocks</div>
        </A>
        {slide.bullets.map((b, i) => (
          <A key={i} i={4 + i}>
            <div style={{ padding: "22px 26px", borderRadius: 20, background: t.card, border: `1px solid ${t.line}`, marginBottom: 14, display: "flex", gap: 16, alignItems: "center" }}>
              <span style={{ width: 10, height: 10, borderRadius: 99, background: t.accent, flexShrink: 0, boxShadow: `0 0 16px ${t.accent}` }} />
              <E value={b} onChange={editable ? editBullet(i) : undefined} style={{ fontSize: 20, color: t.fg, lineHeight: 1.35 }} />
            </div>
          </A>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- scaling */

/** Renders a 1280×720 slide scaled to the container's width (or to fit a box). */
export function ScaledSlide({ children, fit }: { children: React.ReactNode; fit?: { width: number; height: number } }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (fit || !ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, [fit]);
  const scale = fit ? Math.min(fit.width / SLIDE_W, fit.height / SLIDE_H) : w / SLIDE_W;
  return (
    <div ref={ref} style={{ width: fit ? SLIDE_W * scale : "100%", height: SLIDE_H * scale, position: "relative", overflow: "hidden" }}>
      {scale > 0 && <div style={{ width: SLIDE_W, height: SLIDE_H, transform: `scale(${scale})`, transformOrigin: "top left", position: "absolute", top: 0, left: 0 }}>{children}</div>}
    </div>
  );
}
