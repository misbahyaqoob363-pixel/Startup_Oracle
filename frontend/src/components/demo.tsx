"use client";

// Explore-the-demo: a throwaway, pre-loaded account per visitor, so anyone can try every tool without signing up.
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { homeFor, useAuth, type UserRole } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { fetchReports, setLatestReportId } from "@/lib/reports";
import { Icon, Spinner } from "@/components/ui";

export const DEMO_DOMAIN = "demo.startup-oracle.local";
export const isDemoEmail = (email?: string | null) => !!email && email.toLowerCase().endsWith("@" + DEMO_DOMAIN);

const ROLES: { role: Exclude<UserRole, null>; label: string; blurb: string; icon: string; dot: string }[] = [
  { role: "entrepreneur", label: "Founder", blurb: "Three sample reports, investors, pitch room", icon: "sparkles", dot: "#0a84ff" },
  { role: "investor", label: "Investor", blurb: "A deal-flow inbox with intro requests", icon: "briefcase", dot: "#30d158" },
  { role: "team", label: "Talent", blurb: "A talent profile and open startup roles", icon: "users", dot: "#ff9f0a" },
];

export function DemoPicker() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (role: Exclude<UserRole, null>) => {
    setBusy(role);
    setError(null);
    try {
      const res = await api<{ email: string; role: UserRole; token: string }>("/auth/demo", { body: { role } });
      signIn(res);
      const reports = await fetchReports(res.email);
      if (reports[0]?.analysis_id) setLatestReportId(res.email, reports[0].analysis_id);
      window.dispatchEvent(new Event("so-reports-changed"));
      router.replace(homeFor(res.role));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The demo couldn’t start. Is the server running?");
      setBusy(null);
    }
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-3 text-[12px] text-ink-3">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <button type="button" onClick={() => setOpen((v) => !v)} className="btn btn-secondary btn-lg mt-5 w-full" aria-expanded={open}>
        <Icon name="play" size={16} /> Explore the demo, no account needed
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-1 gap-2 pt-3">
              <p className="text-[12.5px] text-ink-3">Explore as:</p>
              {ROLES.map((r) => (
                <button
                  key={r.role}
                  type="button"
                  disabled={!!busy}
                  onClick={() => start(r.role)}
                  className="group flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left transition hover:border-accent/50 hover:bg-accent/[0.04] disabled:opacity-60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${r.dot}1f`, color: r.dot }}>
                    <Icon name={r.icon} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-ink">{r.label}</span>
                    <span className="block truncate text-[12.5px] text-ink-3">{r.blurb}</span>
                  </span>
                  {busy === r.role ? <Spinner size={16} /> : <Icon name="arrowRight" size={16} className="text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-ink" />}
                </button>
              ))}
              {error && <p className="text-[12.5px] text-danger">{error}</p>}
              <p className="text-[11.5px] text-ink-3">Sample data only. Your demo is private to you and clears after 24 hours.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Thin strip across the app while exploring the demo. */
export function DemoBanner() {
  const router = useRouter();
  const { user, logoutUser } = useAuth();
  if (!isDemoEmail(user?.email)) return null;
  return (
    <div className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-line bg-accent/[0.07] px-4 py-2 text-center text-[12.5px] text-ink-2 backdrop-blur">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" /> You’re exploring a demo with sample data. It clears after 24 hours.
      </span>
      <button
        type="button"
        className="font-medium text-accent-text hover:underline"
        onClick={() => {
          logoutUser();
          router.replace("/login?mode=signup");
        }}
      >
        Create your free account
      </button>
    </div>
  );
}
