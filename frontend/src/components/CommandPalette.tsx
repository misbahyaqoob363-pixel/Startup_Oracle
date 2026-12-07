"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "@/context/AuthContext";
import { Icon } from "@/components/ui";
import { getCachedReports, reportId } from "@/lib/reports";
import { scoreOf } from "@/lib/format";

type Command = { id: string; label: string; hint?: string; icon: string; group: string; run: () => void; keywords?: string };

export function setTheme(next: "light" | "dark") {
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("so-theme", next);
  window.dispatchEvent(new Event("so-theme-changed"));
}

/** ⌘K launcher: jump to any page, report, model, deck or plan. */
export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { user, role, logoutUser } = useAuth();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const commands: Command[] = (() => {
    if (!open) return [];
    const go = (href: string) => () => router.push(href);
    const list: Command[] = [];
    if (role === "entrepreneur") {
      list.push(
        { id: "new", label: "New analysis", icon: "sparkles", group: "Go to", run: go("/"), keywords: "idea create start" },
        { id: "reports", label: "Reports", icon: "report", group: "Go to", run: go("/reports"), keywords: "library saved" },
        { id: "lab", label: "Decision lab", icon: "flask", group: "Go to", run: go("/simulate"), keywords: "simulate monte carlo" },
        { id: "investors", label: "Investors", icon: "briefcase", group: "Go to", run: go("/investor"), keywords: "intro funding match" },
        { id: "pitch", label: "Pitch room", icon: "mic", group: "Go to", run: go("/pitch"), keywords: "rehearse practice investor evaluate" },
        { id: "compare", label: "Compare ideas", icon: "scale", group: "Go to", run: go("/compare"), keywords: "side by side versus" },
      );
    }
    if (role === "investor") list.push({ id: "deals", label: "Deal flow", icon: "briefcase", group: "Go to", run: go("/investor") });
    list.push(
      { id: "talent", label: role === "team" ? "Talent network" : "Talent", icon: "users", group: "Go to", run: go("/team"), keywords: "team hire cofounder" },
      { id: "settings", label: "Settings", icon: "settings", group: "Go to", run: go("/settings"), keywords: "profile account" },
    );
    if (user?.email && role === "entrepreneur") {
      for (const r of getCachedReports(user.email).slice(0, 8)) {
        const id = encodeURIComponent(reportId(r));
        const base = `/analysis?id=${id}`;
        list.push(
          { id: `r-${id}`, label: r.name, hint: `${scoreOf(r)}/100`, icon: "report", group: "Reports", run: go(base), keywords: r.detected_sector },
          { id: `d-${id}`, label: `${r.name} — Pitch deck`, icon: "presentation", group: "Workspaces", run: go(`${base}&tab=deck`), keywords: "slides deck pitch" },
          { id: `m-${id}`, label: `${r.name} — Financial model`, icon: "sliders", group: "Workspaces", run: go(`${base}&tab=model`), keywords: "assumptions model forecast" },
          { id: `p-${id}`, label: `${r.name} — Business plan`, icon: "grid", group: "Workspaces", run: go(`${base}&tab=plan`), keywords: "lean canvas plan summary" },
        );
      }
    }
    const dark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
    list.push(
      { id: "theme", label: dark ? "Switch to light mode" : "Switch to dark mode", icon: dark ? "sun" : "moon", group: "Actions", run: () => setTheme(dark ? "light" : "dark"), keywords: "theme appearance" },
      { id: "logout", label: "Sign out", icon: "logout", group: "Actions", run: logoutUser },
    );
    return list;
  })();

  const filtered = (() => {
    const term = q.trim().toLowerCase();
    if (!term) return commands.filter((c) => c.group !== "Workspaces");
    const words = term.split(/\s+/);
    return commands.filter((c) => {
      const hay = `${c.label} ${c.keywords || ""} ${c.group}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  })();

  useEffect(() => {
    if (open) {
      setQ("");
      setIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);
  useEffect(() => setIndex(0), [q]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const runAt = (i: number) => {
    const c = filtered[i];
    if (!c) return;
    onClose();
    c.run();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      runAt(index);
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  let lastGroup = "";
  return (
    <AnimatePresence>
      {open && (
        <div className="no-print fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command menu">
          <motion.div
            className="absolute inset-0 bg-black/25 backdrop-blur-[3px]"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ type: "spring", stiffness: 520, damping: 36 }}
            className="material-strong relative w-full max-w-[600px] overflow-hidden rounded-[20px] border border-line shadow-pop"
            onKeyDown={onKey}
          >
            <div className="flex items-center gap-3 border-b border-line px-5">
              <Icon name="search" size={18} className="text-ink-3" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search pages, reports, decks…"
                className="bare-input h-14 flex-1 bg-transparent text-[16px] font-light text-ink outline-none placeholder:text-ink-3"
                aria-label="Search commands"
              />
              <span className="kbd">esc</span>
            </div>
            <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
              {filtered.length === 0 && <div className="px-4 py-10 text-center text-[13.5px] text-ink-3">No matches for “{q}”.</div>}
              {filtered.map((c, i) => {
                const header = c.group !== lastGroup ? c.group : null;
                lastGroup = c.group;
                const active = i === index;
                return (
                  <React.Fragment key={c.id}>
                    {header && <div className="px-3 pb-1 pt-3 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3">{header}</div>}
                    <button
                      data-idx={i}
                      onMouseMove={() => setIndex(i)}
                      onClick={() => runAt(i)}
                      className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] ${active ? "text-white" : "text-ink"}`}
                    >
                      {active && <motion.span layoutId="cmd-active" className="absolute inset-0 rounded-xl bg-accent" transition={{ type: "spring", stiffness: 700, damping: 45 }} />}
                      <Icon name={c.icon} size={17} className={`relative ${active ? "text-white" : "text-ink-3"}`} />
                      <span className="relative flex-1 truncate">{c.label}</span>
                      {c.hint && <span className={`tabular relative text-[12px] ${active ? "text-white/80" : "text-ink-3"}`}>{c.hint}</span>}
                      {active && <Icon name="arrowRight" size={15} className="relative text-white/90" />}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            <div className="flex items-center gap-4 border-t border-line px-5 py-2.5 text-[11.5px] text-ink-3">
              <span className="flex items-center gap-1.5"><span className="kbd">↑</span><span className="kbd">↓</span> navigate</span>
              <span className="flex items-center gap-1.5"><span className="kbd">↵</span> open</span>
              <span className="ml-auto">Type a report name + “deck”, “model” or “plan”</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
