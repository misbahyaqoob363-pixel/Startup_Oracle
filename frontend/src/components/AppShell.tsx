"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, type UserRole } from "@/context/AuthContext";
import { AnimatePresence, motion } from "motion/react";
import { Avatar, Icon, Logo } from "@/components/ui";
import CommandPalette, { setTheme } from "@/components/CommandPalette";
import { DemoBanner } from "@/components/demo";
import { getCachedReports, reportId } from "@/lib/reports";
import { displayName, fetchProfile, getProfile } from "@/lib/profile";
import { scoreOf, tierOf, TIERS } from "@/lib/format";
import type { IdeaAnalysisReport } from "@/types";

const PUBLIC_ROUTES = ["/login", "/role-select", "/onboarding"];
const isPublic = (path: string) => PUBLIC_ROUTES.includes(path) || path.startsWith("/analysis/share/");

type NavItem = { href: string; label: string; icon: string; match?: (p: string) => boolean; badge?: string };
type NavGroup = { title?: string; items: NavItem[] };

const NAV: Record<Exclude<UserRole, null>, NavGroup[]> = {
  entrepreneur: [
    {
      items: [
        { href: "/", label: "New analysis", icon: "sparkles", match: (p) => p === "/" },
        { href: "/reports", label: "Reports", icon: "report", match: (p) => p.startsWith("/reports") || p.startsWith("/analysis") },
        { href: "/compare", label: "Compare ideas", icon: "scale" },
      ],
    },
    {
      title: "Raise",
      items: [
        { href: "/investor", label: "Investors", icon: "briefcase" },
        { href: "/pitch", label: "Pitch room", icon: "mic", badge: "New" },
      ],
    },
    {
      title: "Build",
      items: [
        { href: "/simulate", label: "Decision lab", icon: "flask" },
        { href: "/team", label: "Talent & team", icon: "users" },
      ],
    },
  ],
  investor: [
    {
      items: [
        { href: "/investor", label: "Deal flow", icon: "briefcase" },
        { href: "/team", label: "Talent", icon: "users" },
      ],
    },
  ],
  team: [{ items: [{ href: "/team", label: "Talent network", icon: "users" }] }],
};

const ROLE_LABEL: Record<string, string> = { entrepreneur: "Founder", investor: "Investor", team: "Talent" };

function useTheme() {
  const [theme, setLocal] = useState<"light" | "dark">("light");
  useEffect(() => {
    const read = () => setLocal((document.documentElement.dataset.theme as "light" | "dark") || "light");
    read();
    window.addEventListener("so-theme-changed", read);
    return () => window.removeEventListener("so-theme-changed", read);
  }, []);
  const toggle = () => setTheme(theme === "dark" ? "light" : "dark");
  return { theme, toggle };
}

/** Name and company from the profile, kept fresh across the app. */
function useProfileName(email: string) {
  const [state, setState] = useState({ name: "", company: "" });
  useEffect(() => {
    if (!email) return;
    const read = () => {
      const p = getProfile(email);
      setState({ name: displayName(email), company: p.company || "" });
    };
    read();
    fetchProfile(email).then(read).catch(() => {});
    window.addEventListener("so-profile-changed", read);
    return () => window.removeEventListener("so-profile-changed", read);
  }, [email]);
  return state;
}

function RecentReports({ email, pathname }: { email: string; pathname: string }) {
  const [reports, setReports] = useState<IdeaAnalysisReport[]>([]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const load = () => setReports(getCachedReports(email).slice(0, 9));
    load();
    window.addEventListener("so-reports-changed", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("so-reports-changed", load);
      window.removeEventListener("storage", load);
    };
  }, [email]);
  if (!reports.length) return null;
  const groups = TIERS.map((t) => ({ ...t, items: reports.filter((r) => tierOf(scoreOf(r)).key === t.key) })).filter((g) => g.items.length);
  return (
    <div className="mt-6 space-y-3">
      <div className="eyebrow px-3">Recent ideas</div>
      {groups.map((g) => (
        <div key={g.key}>
          <button
            onClick={() => setCollapsed((c) => ({ ...c, [g.key]: !c[g.key] }))}
            className="flex w-full items-center gap-2 px-3 py-1 text-[11.5px] font-medium text-ink-3 hover:text-ink-2"
            aria-expanded={!collapsed[g.key]}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
            {g.label}
            <span className="tabular rounded-full bg-ink/[0.06] px-1.5 text-[10.5px]">{g.items.length}</span>
            <motion.span animate={{ rotate: collapsed[g.key] ? -90 : 0 }} className="ml-auto inline-flex">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m6 9 6 6 6-6" /></svg>
            </motion.span>
          </button>
          <AnimatePresence initial={false}>
            {!collapsed[g.key] && (
              <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                {g.items.map((r) => {
                  const id = reportId(r);
                  const s = scoreOf(r);
                  const active = pathname.startsWith("/analysis") && typeof window !== "undefined" && window.location.search.includes(id);
                  return (
                    <li key={id}>
                      <Link
                        href={`/analysis?id=${encodeURIComponent(id)}`}
                        className={`group flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors ${
                          active ? "bg-ink/[0.06] text-ink" : "text-ink-2 hover:bg-ink/[0.04] hover:text-ink"
                        }`}
                      >
                        <span className="truncate pl-3.5">{r.name}</span>
                        <span className="tabular ml-auto text-[11.5px] text-ink-3">{s}</span>
                      </Link>
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}

function Sidebar({ onNavigate, onSearch, layoutGroup }: { onNavigate?: () => void; onSearch: () => void; layoutGroup: string }) {
  const pathname = usePathname() || "/";
  const { user, role, logoutUser } = useAuth();
  const { theme, toggle } = useTheme();
  const groups = NAV[(role || "entrepreneur") as Exclude<UserRole, null>];
  const [menuOpen, setMenuOpen] = useState(false);
  const { name, company } = useProfileName(user?.email || "");

  return (
    <div className="flex h-full flex-col">
      <Link href="/" onClick={onNavigate} className="group relative flex items-center gap-3 px-4 pb-4 pt-5">
        <span className="absolute left-3 top-3 h-12 w-12 rounded-full bg-accent/30 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100" />
        <motion.span whileHover={{ rotate: -6, scale: 1.06 }} transition={{ type: "spring", stiffness: 400, damping: 18 }} className="relative drop-shadow-[0_6px_14px_rgba(40,80,255,0.35)]">
          <Logo size={34} />
        </motion.span>
        <div className="relative leading-tight">
          <div className="text-[15px] font-semibold tracking-[-0.02em] text-ink">
            Startup <span className="text-gradient">Oracle</span>
          </div>
          <div className="text-[11.5px] text-ink-3">Idea to investor-ready</div>
        </div>
      </Link>
      <div className="px-3 pb-3">
        <button
          onClick={onSearch}
          className="flex w-full items-center gap-2 rounded-[10px] border border-line bg-surface/60 px-3 py-[7px] text-[13px] text-ink-3 shadow-[var(--shadow-sm)] transition-all hover:border-line-strong hover:text-ink-2"
        >
          <Icon name="search" size={15} /> Search or jump to…
          <span className="ml-auto flex gap-0.5"><span className="kbd">⌘</span><span className="kbd">K</span></span>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-4" onClick={onNavigate}>
        {groups.map((group, gi) => (
          <div key={gi} className={gi ? "mt-5" : ""}>
            {group.title && <div className="eyebrow mb-1.5 px-3">{group.title}</div>}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.match ? item.match(pathname) : pathname.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`group relative flex items-center gap-2.5 rounded-[10px] px-3 py-[7px] text-[13.5px] transition-colors ${
                        active ? "text-ink" : "text-ink-2 hover:bg-ink/[0.04] hover:text-ink"
                      }`}
                      aria-current={active ? "page" : undefined}
                    >
                      {active && (
                        <motion.span
                          layoutId={`nav-pill-${layoutGroup}`}
                          className="absolute inset-0 rounded-[10px] border border-line bg-surface shadow-[var(--shadow-sm)]"
                          transition={{ type: "spring", stiffness: 500, damping: 40 }}
                        />
                      )}
                      <span
                        className={`relative flex h-6 w-6 items-center justify-center rounded-[7px] transition-all ${
                          active ? "bg-gradient-to-br from-accent to-[var(--accent-2)] text-white shadow-[0_4px_10px_-3px_var(--accent)]" : "text-ink-3 group-hover:text-ink-2"
                        }`}
                      >
                        <Icon name={item.icon} size={15} />
                      </span>
                      <span className="relative font-medium">{item.label}</span>
                      {item.badge && (
                        <span className="relative ml-auto rounded-full bg-gradient-to-r from-accent to-[var(--accent-2)] px-1.5 py-px text-[10px] font-semibold text-white">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {role === "entrepreneur" && user?.email && <RecentReports email={user.email} pathname={pathname} />}
      </nav>

      <div className="relative border-t border-line p-2">
        <AnimatePresence>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ type: "spring", stiffness: 520, damping: 34 }}
                className="material-strong absolute bottom-[calc(100%+4px)] left-2 right-2 z-20 origin-bottom rounded-2xl border border-line p-1 shadow-pop"
              >
                <Link
                  href="/settings"
                  onClick={() => {
                    setMenuOpen(false);
                    onNavigate?.();
                  }}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                >
                  <Icon name="settings" size={16} /> Settings & profile
                </Link>
                <button
                  onClick={toggle}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                >
                  <Icon name={theme === "dark" ? "sun" : "moon"} size={16} /> {theme === "dark" ? "Light mode" : "Dark mode"}
                </button>
                <div className="my-1 h-px bg-line" />
                <button
                  onClick={logoutUser}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-danger hover:bg-danger-soft"
                >
                  <Icon name="logout" size={16} /> Sign out
                </button>
              </motion.div>
            </>
          )}
        </AnimatePresence>
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-ink/[0.04]"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <Avatar name={name || user?.email || "?"} size={32} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px] font-medium text-ink">{name || user?.email}</div>
            <div className="truncate text-[11.5px] text-ink-3">
              {ROLE_LABEL[role || ""] || "Member"}
              {company ? ` · ${company}` : ""}
            </div>
          </div>
          <Icon name="more" size={16} className="text-ink-3" />
        </button>
      </div>
    </div>
  );
}

/** Pointer-following spotlight on cards (see .card::before in globals.css). */
function useCardSpotlight() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let last: PointerEvent | null = null;
    const apply = () => {
      frame = 0;
      if (!last) return;
      const card = (last.target as HTMLElement | null)?.closest?.(".card") as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${last.clientX - r.left}px`);
      card.style.setProperty("--my", `${last.clientY - r.top}px`);
    };
    const onMove = (e: PointerEvent) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user, role, isLoading } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const publicRoute = isPublic(pathname);
  useCardSpotlight();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (publicRoute || isLoading) return;
    if (!user) router.replace("/login");
    else if (!role) router.replace("/onboarding");
  }, [publicRoute, isLoading, user, role, router]);

  if (publicRoute) return <>{children}</>;

  if (isLoading || !user || !role) {
    // The page stays mounted (hidden) so Next.js can still pre-render and validate the segment.
    return (
      <>
        <div className="flex min-h-screen items-center justify-center">
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} className="flex flex-col items-center gap-4 text-ink-3">
            <div className="float-y"><Logo size={48} animated /></div>
            <span className="text-[13px]">Loading your workspace…</span>
          </motion.div>
        </div>
        <div hidden>{children}</div>
      </>
    );
  }

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="material no-print fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-line lg:block">
        <Sidebar onSearch={() => setPalette(true)} layoutGroup="desk" />
      </aside>

      {/* Mobile top bar */}
      <header className="material no-print sticky top-0 z-30 flex items-center gap-3 border-b border-line px-4 py-3 lg:hidden">
        <button onClick={() => setDrawer(true)} className="btn btn-ghost btn-sm !px-2" aria-label="Open menu">
          <Icon name="menu" size={20} />
        </button>
        <Logo size={26} />
        <span className="text-[14px] font-semibold">
          Startup <span className="text-gradient">Oracle</span>
        </span>
        <button onClick={() => setPalette(true)} className="btn btn-ghost btn-sm ml-auto !px-2" aria-label="Search">
          <Icon name="search" size={19} />
        </button>
      </header>
      <AnimatePresence>
        {drawer && (
          <div className="no-print fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => setDrawer(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
              className="material-strong absolute inset-y-0 left-0 w-[284px] border-r border-line shadow-pop"
            >
              <Sidebar onNavigate={() => setDrawer(false)} onSearch={() => { setDrawer(false); setPalette(true); }} layoutGroup="mobile" />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="print-full lg:pl-[260px]">
        <DemoBanner />
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transitionEnd: { transform: "none" } }}
          transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {children}
        </motion.div>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}
