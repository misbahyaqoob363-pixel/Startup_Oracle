// frontend/src/components/AppSidebar.tsx
"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import ThemeToggle from "@/components/ThemeToggle";

interface NavItem {
  name: string;
  href: string;
  icon: (active: boolean) => React.ReactNode;
}

export default function AppSidebar() {
  const pathname = usePathname();
  const { user, role, logoutUser } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync avatar from localStorage for current user
  useEffect(() => {
    if (user?.email) {
      const email = user.email.toLowerCase();
      const savedAvatar = localStorage.getItem(`oracle_avatar_${email}`);
      setAvatarUrl(savedAvatar || null);
    }
  }, [user, pathname]);

  // Update document wrapper padding when desktop sidebar is collapsed/expanded
  useEffect(() => {
    const mainEl = document.getElementById("main-content-canvas");
    if (mainEl) {
      if (isCollapsed) {
        mainEl.classList.remove("lg:pl-64");
        mainEl.classList.add("lg:pl-[72px]");
      } else {
        mainEl.classList.remove("lg:pl-[72px]");
        mainEl.classList.add("lg:pl-64");
      }
    }
  }, [isCollapsed]);

  // Hidden on login and public share pages
  if (pathname === "/login" || pathname?.startsWith("/analysis/share/")) {
    return null;
  }

  // Role-based Nav Item filtering according to specifications:
  // - Investor portal side panel: ONLY "Investor", "Team", and "Settings"
  // - Team portal side panel: ONLY "Team" and "Settings"
  // - Default / Entrepreneur: full platform navigation
  const getNavItems = (): NavItem[] => {
    const itemMap: Record<string, NavItem> = {
      idea: {
        name: "Input Idea",
        href: "/",
        icon: (active) => (
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
        ),
      },
      analysis: {
        name: "Analysis",
        href: "/analysis",
        icon: (active) => (
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        ),
      },
      simulate: {
        name: "Simulation",
        href: "/simulate",
        icon: (active) => (
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
          </svg>
        ),
      },
      investor: {
        name: "Investor",
        href: "/investor",
        icon: (active) => (
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        ),
      },
      team: {
        name: "Team",
        href: "/team",
        icon: (active) => (
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        ),
      },
      settings: {
        name: "Settings",
        href: "/settings",
        icon: (active) => (
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        ),
      },
    };

    if (role === "team" || pathname === "/team") {
      return [itemMap.team, itemMap.settings];
    }
    if (role === "investor" || pathname === "/investor") {
      return [itemMap.investor, itemMap.team, itemMap.settings];
    }
    return [itemMap.idea, itemMap.analysis, itemMap.simulate, itemMap.investor, itemMap.team, itemMap.settings];
  };

  const navItems = getNavItems();

  return (
    <>
      {/* Mobile Toggle Button */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="lg:hidden fixed bottom-5 right-5 z-50 w-11 h-11 rounded-full gradient-brand text-white flex items-center justify-center shadow-lg cursor-pointer active:scale-95"
        aria-label="Toggle navigation menu"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={mobileOpen ? "M6 18L18 6M6 6l12 12" : "M4 6h16M4 12h16M4 18h16"} />
        </svg>
      </button>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-xs z-40 animate-in fade-in"
        />
      )}

      {/* Main Sidebar Container */}
      <aside
        style={{
          width: isCollapsed ? "72px" : "248px",
          background: "var(--sidebar-bg)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
        className={`fixed top-0 bottom-0 left-0 z-40 flex flex-col sidebar-navy-panel transition-all duration-250 ease-in-out ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Top-Left Sidebar Branding & Profile Card (LinkedIn-Style Top Card) */}
        <div
          className="p-3 border-b space-y-2.5"
          style={{ borderColor: "var(--border)", background: "var(--sidebar-bg)" }}
        >
          <div className="flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2 group overflow-hidden">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-600 to-teal-500 flex items-center justify-center shadow-xs p-1 shrink-0">
                <svg viewBox="0 0 24 24" fill="none" className="w-full h-full text-white">
                  <path d="M12 2L2 22h20L12 2z" fill="currentColor" fillOpacity="0.85" />
                  <path d="M12 7L6 19h12L12 7z" fill="#ffffff" />
                </svg>
              </div>
              {!isCollapsed && (
                <span className="font-black text-xs tracking-tight truncate" style={{ color: "var(--text)" }}>
                  Startup<span style={{ color: "var(--accent-2)" }}>Oracle</span>
                </span>
              )}
            </Link>

            {/* Collapse button for desktop */}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="hidden lg:flex w-6 h-6 rounded-md items-center justify-center transition cursor-pointer"
              style={{ color: "var(--muted)" }}
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <span className="text-[11px]">{isCollapsed ? "▶" : "◀"}</span>
            </button>
          </div>

          {/* LinkedIn-Style Profile Card in Top-Left Sidebar */}
          {mounted && user && (
            <Link
              href="/settings"
              title="View & Edit Profile in Settings"
              className={`flex items-center gap-3 p-2.5 rounded-2xl transition hover:shadow-xs border cursor-pointer group ${
                isCollapsed ? "justify-center p-2" : ""
              }`}
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <div
                className="w-9 h-9 rounded-xl overflow-hidden flex items-center justify-center font-black text-xs shrink-0 shadow-xs relative transition group-hover:scale-105"
                style={{
                  background: "linear-gradient(135deg, var(--btn-from), var(--btn-to))",
                  color: "var(--on-accent)",
                }}
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="User Avatar" className="w-full h-full object-cover" />
                ) : (
                  <span>{user.email?.charAt(0).toUpperCase() || "U"}</span>
                )}
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
              </div>

              {!isCollapsed && (
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-bold truncate block leading-tight group-hover:text-[var(--accent)] transition"
                      style={{ color: "var(--text)" }}
                      title={user.email || ""}
                    >
                      {user.email?.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                    </span>
                  </div>
                  <span
                    className="text-[10px] font-mono tracking-wide truncate block font-medium mt-0.5"
                    style={{ color: "var(--accent-text)" }}
                  >
                    {role === "investor" ? "Investor / Syndicate" : role === "team" ? "Team Specialist" : "Entrepreneur"}
                  </span>
                </div>
              )}
            </Link>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item, index) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(item.href);

            return (
              <Link
                key={index}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                style={{ height: "42px" }}
                className={`group flex items-center gap-3 px-3 text-[14px] font-medium sidebar-nav-item ${
                  isActive ? "sidebar-nav-item-active" : ""
                } ${isCollapsed ? "justify-center px-0" : ""}`}
                title={item.name}
              >
                <div className="shrink-0">{item.icon(isActive)}</div>
                {!isCollapsed && (
                  <span className="truncate tracking-wide">{item.name}</span>
                )}
                {/* Active Indicator Dot */}
                {isActive && !isCollapsed && (
                  <span
                    className="ml-auto w-1.5 h-1.5 rounded-full"
                    style={{ background: "var(--accent)" }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Footer Area: Theme Toggle & Sign out */}
        <div
          className="p-3 border-t space-y-2"
          style={{
            borderColor: "var(--border)",
            background: "var(--sidebar-bg)",
          }}
        >
          {/* Theme Toggle row */}
          <div className={`flex items-center ${isCollapsed ? "justify-center" : "justify-between px-1"}`}>
            {!isCollapsed && (
              <span className="text-[12px] font-medium" style={{ color: "var(--muted)" }}>
                Theme
              </span>
            )}
            <ThemeToggle />
          </div>

          {/* Quick Sign Out row when logged in */}
          {mounted && user && (
            <div className={`flex items-center ${isCollapsed ? "justify-center" : "justify-between px-1"} pt-1`}>
              {!isCollapsed && (
                <Link
                  href="/settings"
                  className="text-[11px] font-medium transition hover:underline"
                  style={{ color: "var(--muted)" }}
                >
                  Account Settings
                </Link>
              )}
              <button
                onClick={logoutUser}
                title="Sign out"
                className="text-[11px] font-semibold transition cursor-pointer hover:underline"
                style={{ color: "var(--danger)" }}
              >
                {isCollapsed ? "⎋" : "Sign out"}
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
