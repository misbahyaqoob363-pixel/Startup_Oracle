"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import type { IdeaAnalysisReport } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { displayName, getProfile } from "@/lib/profile";
import { effectiveMetrics } from "@/lib/model";
import { DECK_THEMES, applyOverrides, buildDeck, loadDeck, saveDeck, type DeckSlide, type DeckState, type SlideId, type ThemeKey } from "@/lib/deck";
import { Icon, Modal, Notice, Spinner, useToast } from "@/components/ui";
import { SLIDE_H, SLIDE_W, ScaledSlide, SlideCanvas } from "./deck/Slide";

export default function PitchDeck({ report, id }: { report: IdeaAnalysisReport; id: string }) {
  const toast = useToast();
  const { user } = useAuth();
  const email = user?.email || "";
  const [state, setState] = useState<DeckState>({ theme: "midnight", overrides: {} });
  const [ready, setReady] = useState(false);
  const [current, setCurrent] = useState(0);
  const [presenting, setPresenting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [modelVersion, setModelVersion] = useState(0);

  useEffect(() => {
    setState(loadDeck(id));
    setReady(true);
    const onModel = () => setModelVersion((v) => v + 1);
    window.addEventListener("so-model-changed", onModel);
    return () => window.removeEventListener("so-model-changed", onModel);
  }, [id]);

  useEffect(() => {
    if (ready) saveDeck(id, state);
  }, [id, state, ready]);

  const founder = useMemo(() => {
    const p = email ? getProfile(email) : {};
    return p.name || displayName(email) || "Founder";
  }, [email]);

  const { metrics, fromModel } = useMemo(
    () => effectiveMetrics(report, id),
    // modelVersion re-reads the founder's saved model when it changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [report, id, modelVersion]
  );
  const built = useMemo(() => buildDeck(report, metrics, founder), [report, metrics, founder]);
  const slides = useMemo(() => applyOverrides(built.slides, state.overrides), [built.slides, state.overrides]);
  const visible = useMemo(() => slides.filter((s) => !s.hidden), [slides]);
  const theme = DECK_THEMES[state.theme];
  const slide = slides[Math.min(current, slides.length - 1)];
  const visibleIndex = (sid: SlideId) => visible.findIndex((s) => s.id === sid);

  const edit = useCallback(
    (sid: SlideId, patch: Partial<DeckSlide>) =>
      setState((s) => ({ ...s, overrides: { ...s.overrides, [sid]: { ...(s.overrides[sid] || {}), ...patch } } })),
    []
  );

  // Arrow keys move between slides when not typing
  useEffect(() => {
    if (presenting) return;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(el.tagName))) return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        setCurrent((c) => Math.min(slides.length - 1, c + 1));
      }
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrent((c) => Math.max(0, c - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presenting, slides.length]);

  const fileBase = report.name.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "pitch-deck";

  const exportPdf = () => {
    setPrinting(true);
    document.documentElement.classList.add("printing-deck");
    const style = document.createElement("style");
    style.id = "deck-page-size";
    style.textContent = `@page { size: ${SLIDE_W}px ${SLIDE_H}px; margin: 0; }`;
    document.head.appendChild(style);
    const done = () => {
      document.documentElement.classList.remove("printing-deck");
      style.remove();
      setPrinting(false);
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    // Let the print copy render (fonts, logo) before opening the dialog
    setTimeout(() => {
      window.print();
      setTimeout(() => document.documentElement.classList.contains("printing-deck") && done(), 1500);
    }, 400);
  };

  const exportPowerPoint = async () => {
    setExporting(true);
    try {
      const { exportPptx } = await import("@/lib/pptx");
      await exportPptx(slides, built.data, theme, `${fileBase}-pitch-deck.pptx`);
      toast("PowerPoint downloaded", "positive");
    } catch {
      toast("Couldn’t build the PowerPoint file", "danger");
    } finally {
      setExporting(false);
    }
  };

  if (!ready || !slide) return <div className="page py-10"><div className="skeleton aspect-video" /></div>;

  return (
    <div className="page pb-24 pt-8">
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 className="font-display text-[30px] text-ink">Pitch deck</h2>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-2">
            {visible.length} slides in the classic investor order, written from your report. Click any text on a slide to edit it.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-surface-3/70 p-1" role="radiogroup" aria-label="Deck theme" style={{ boxShadow: "var(--hairline)" }}>
            {(Object.keys(DECK_THEMES) as ThemeKey[]).map((k) => {
              const th = DECK_THEMES[k];
              const active = state.theme === k;
              return (
                <button
                  key={k}
                  role="radio"
                  aria-checked={active}
                  aria-label={th.label}
                  title={th.label}
                  onClick={() => setState((s) => ({ ...s, theme: k }))}
                  className={`relative h-7 w-7 rounded-full transition-transform hover:scale-110 ${active ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
                  style={{ background: `linear-gradient(135deg, ${th.bg} 0 50%, ${th.accent} 50% 100%)`, boxShadow: "inset 0 0 0 1px rgba(127,127,127,0.25)" }}
                />
              );
            })}
          </div>
          <button className="btn btn-secondary btn-sm" onClick={exportPdf} disabled={printing}>
            {printing ? <Spinner size={13} /> : <Icon name="file" size={14} />} PDF
          </button>
          <button className="btn btn-secondary btn-sm" onClick={exportPowerPoint} disabled={exporting}>
            {exporting ? <Spinner size={13} /> : <Icon name="download" size={14} />} PowerPoint
          </button>
          <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary btn-sm" onClick={() => { setPresenting(true); }}>
            <Icon name="play" size={13} /> Present
          </motion.button>
        </div>
      </div>

      {fromModel && (
        <div className="mb-4">
          <Notice tone="info" icon="sliders">Numbers come from your edited financial model. Turn this off in the Model tab to use the original report.</Notice>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[188px_minmax(0,1fr)]">
        {/* Filmstrip */}
        <ol className="no-print -mx-1 flex gap-3 overflow-x-auto px-1 pb-2 lg:mx-0 lg:max-h-[calc(100vh-120px)] lg:flex-col lg:overflow-y-auto lg:overflow-x-visible lg:px-0 lg:pb-0 lg:pr-1">
          {slides.map((s, i) => {
            const active = i === current;
            return (
              <li key={s.id} className="w-[168px] shrink-0 lg:w-auto">
                <button onClick={() => setCurrent(i)} className="group block w-full text-left" aria-current={active ? "true" : undefined}>
                  <div className="mb-1 flex items-center justify-between px-0.5 text-[11.5px]">
                    <span className={active ? "font-medium text-ink" : "text-ink-3"}>
                      <span className="tabular mr-1.5">{String(i + 1).padStart(2, "0")}</span>
                      {s.label}
                    </span>
                    {s.hidden && <Icon name="eyeOff" size={12} className="text-ink-3" />}
                  </div>
                  <div className={`overflow-hidden rounded-[10px] transition-all ${active ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--bg)]" : "ring-1 ring-line group-hover:ring-line-strong"} ${s.hidden ? "opacity-40" : ""}`}>
                    <ScaledSlide>
                      <SlideCanvas slide={s} data={built.data} theme={theme} index={Math.max(0, visibleIndex(s.id))} total={visible.length} />
                    </ScaledSlide>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>

        {/* Stage */}
        <div className="min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={slide.id + state.theme}
              initial={{ opacity: 0, scale: 0.985, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.99 }}
              transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
              className="overflow-hidden rounded-[18px] shadow-pop ring-1 ring-line"
            >
              <ScaledSlide>
                <SlideCanvas
                  slide={slide}
                  data={built.data}
                  theme={theme}
                  index={Math.max(0, visibleIndex(slide.id))}
                  total={visible.length}
                  editable
                  onEdit={(field, value) => edit(slide.id, { [field]: value } as Partial<DeckSlide>)}
                />
              </ScaledSlide>
            </motion.div>
          </AnimatePresence>

          <div className="no-print mt-4 flex flex-wrap items-center gap-2">
            <button className="btn btn-secondary btn-sm !px-2.5" onClick={() => setCurrent((c) => Math.max(0, c - 1))} disabled={current === 0} aria-label="Previous slide">
              <Icon name="chevronLeft" size={16} />
            </button>
            <span className="tabular min-w-[64px] text-center text-[13px] text-ink-2">
              {current + 1} / {slides.length}
            </span>
            <button className="btn btn-secondary btn-sm !px-2.5" onClick={() => setCurrent((c) => Math.min(slides.length - 1, c + 1))} disabled={current === slides.length - 1} aria-label="Next slide">
              <Icon name="chevronRight" size={16} />
            </button>
            <div className="ml-auto flex items-center gap-2">
              {state.overrides[slide.id] && Object.keys(state.overrides[slide.id] || {}).some((k) => k !== "hidden") && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setState((s) => {
                    const { [slide.id]: cur, ...others } = s.overrides;
                    return { ...s, overrides: cur?.hidden ? { ...others, [slide.id]: { hidden: true } } : others };
                  })}
                >
                  <Icon name="rotate" size={14} /> Restore slide text
                </button>
              )}
              <button className="btn btn-ghost btn-sm" onClick={() => edit(slide.id, { hidden: !slide.hidden })}>
                <Icon name={slide.hidden ? "eye" : "eyeOff"} size={14} /> {slide.hidden ? "Show in deck" : "Hide from deck"}
              </button>
              {Object.keys(state.overrides).length > 0 && (
                <button className="btn btn-ghost btn-sm text-ink-3" onClick={() => setResetOpen(true)}>Reset all</button>
              )}
            </div>
          </div>

          <div className="no-print card mt-4 p-4">
            <label htmlFor="deck-notes" className="flex items-center gap-2 text-[12.5px] font-medium text-ink-2">
              <Icon name="message" size={14} /> Speaker notes
            </label>
            <textarea
              id="deck-notes"
              key={slide.id}
              defaultValue={slide.notes}
              onBlur={(e) => e.target.value !== slide.notes && edit(slide.id, { notes: e.target.value })}
              rows={3}
              className="bare-input mt-2 w-full resize-y bg-transparent text-[14px] leading-relaxed text-ink outline-none placeholder:text-ink-3"
              placeholder="What you’ll say on this slide"
            />
          </div>
        </div>
      </div>

      <Presenter open={presenting} onClose={() => setPresenting(false)} slides={visible} data={built.data} theme={theme} startAt={Math.max(0, visibleIndex(slide.id))} />

      {printing &&
        createPortal(
          <div className="deck-print-root">
            {visible.map((s, i) => (
              <div key={s.id} className="deck-print-page">
                <SlideCanvas slide={s} data={built.data} theme={theme} index={i} total={visible.length} />
              </div>
            ))}
          </div>,
          document.body
        )}

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset all slide edits?"
        description="Restores every slide’s text and notes to what was generated from the report, and shows hidden slides."
        size="sm"
        footer={<><button className="btn btn-secondary" onClick={() => setResetOpen(false)}>Cancel</button><button className="btn btn-danger" onClick={() => { setState((s) => ({ ...s, overrides: {} })); setResetOpen(false); }}>Reset</button></>}
      >
        <p className="text-[13px] text-ink-2">Your theme choice is kept.</p>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------- presenter */

function Presenter({
  open,
  onClose,
  slides,
  data,
  theme,
  startAt,
}: {
  open: boolean;
  onClose: () => void;
  slides: DeckSlide[];
  data: ReturnType<typeof buildDeck>["data"];
  theme: (typeof DECK_THEMES)[ThemeKey];
  startAt: number;
}) {
  const [i, setI] = useState(startAt);
  const [dir, setDir] = useState(1);
  const [chrome, setChrome] = useState(true);
  const [notes, setNotes] = useState(false);
  const [box, setBox] = useState({ width: 1280, height: 720 });
  const ref = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const go = useCallback(
    (n: number) => {
      setI((cur) => {
        const next = Math.max(0, Math.min(slides.length - 1, n));
        setDir(next >= cur ? 1 : -1);
        return next;
      });
    },
    [slides.length]
  );

  const close = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setI(startAt);
    const measure = () => setBox({ width: window.innerWidth, height: window.innerHeight - (notes ? 150 : 0) });
    measure();
    window.addEventListener("resize", measure);
    ref.current?.requestFullscreen?.().catch(() => {});
    return () => window.removeEventListener("resize", measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) setBox({ width: window.innerWidth, height: window.innerHeight - (notes ? 150 : 0) });
  }, [notes, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        setI((cur) => { setDir(1); return Math.min(slides.length - 1, cur + 1); });
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        setI((cur) => { setDir(-1); return Math.max(0, cur - 1); });
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(slides.length - 1);
      else if (e.key.toLowerCase() === "n") setNotes((v) => !v);
      else if (e.key === "Escape") close();
    };
    const onFs = () => {
      if (!document.fullscreenElement) onClose();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, slides.length, go, close]);

  const poke = () => {
    setChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 2200);
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          className="fixed inset-0 z-[100] flex flex-col bg-black"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onMouseMove={poke}
          style={{ cursor: chrome ? "default" : "none" }}
        >
          <div className="absolute inset-x-0 top-0 z-10 h-[3px] bg-white/10">
            <motion.div className="h-full bg-white/70" animate={{ width: `${((i + 1) / slides.length) * 100}%` }} transition={{ type: "spring", stiffness: 200, damping: 30 }} />
          </div>
          <div
            className="relative flex flex-1 items-center justify-center overflow-hidden"
            onClick={(e) => {
              const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
              go(e.clientX - r.left > r.width / 3 ? i + 1 : i - 1);
            }}
          >
            <AnimatePresence initial={false} custom={dir} mode="popLayout">
              <motion.div
                key={i}
                custom={dir}
                variants={{
                  enter: (d: number) => ({ opacity: 0, x: d * 80, scale: 0.98 }),
                  center: { opacity: 1, x: 0, scale: 1 },
                  exit: (d: number) => ({ opacity: 0, x: d * -80, scale: 0.98 }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
                className="absolute"
              >
                <ScaledSlide fit={box}>
                  <SlideCanvas slide={slides[i]} data={data} theme={theme} index={i} total={slides.length} animate />
                </ScaledSlide>
              </motion.div>
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {notes && (
              <motion.div initial={{ height: 0 }} animate={{ height: 150 }} exit={{ height: 0 }} className="overflow-hidden border-t border-white/10 bg-[#111]">
                <div className="mx-auto max-w-4xl px-8 py-5 text-[17px] leading-relaxed text-white/80">{slides[i]?.notes || "No notes for this slide."}</div>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {chrome && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-black/60 p-1.5 text-white backdrop-blur-xl"
                style={{ bottom: notes ? 174 : 24 }}
                onClick={(e) => e.stopPropagation()}
              >
                <button className="rounded-full p-2 hover:bg-white/10" onClick={() => go(i - 1)} aria-label="Previous"><Icon name="chevronLeft" size={18} /></button>
                <span className="tabular px-2 text-[13px] text-white/80">{i + 1} / {slides.length}</span>
                <button className="rounded-full p-2 hover:bg-white/10" onClick={() => go(i + 1)} aria-label="Next"><Icon name="chevronRight" size={18} /></button>
                <span className="mx-1 h-5 w-px bg-white/15" />
                <button className={`rounded-full px-3 py-1.5 text-[12.5px] hover:bg-white/10 ${notes ? "bg-white/15" : ""}`} onClick={() => setNotes((v) => !v)}>Notes</button>
                <button className="rounded-full p-2 hover:bg-white/10" onClick={close} aria-label="Exit presentation"><Icon name="x" size={18} /></button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
