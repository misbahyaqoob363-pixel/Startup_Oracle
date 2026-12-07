"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { fetchReports, getCachedReport, getLatestReportId, reportId, setLatestReportId } from "@/lib/reports";
import { relativeDate, scoreOf, scoreTone, toneClasses, verdictOf } from "@/lib/format";
import { EmptyState, Field, Icon, Modal, Notice, Spinner, Tabs, useToast } from "@/components/ui";
import { AnimatePresence, motion } from "motion/react";
import ReportView from "@/components/report/ReportView";
import FinancialModel from "@/components/workspace/FinancialModel";
import PitchDeck from "@/components/workspace/PitchDeck";
import BusinessPlan from "@/components/workspace/BusinessPlan";
import type { IdeaAnalysisReport } from "@/types";

type Tab = "report" | "model" | "deck" | "plan";
const TABS: { value: Tab; label: string; icon: string }[] = [
  { value: "report", label: "Report", icon: "report" },
  { value: "model", label: "Model", icon: "sliders" },
  { value: "deck", label: "Pitch deck", icon: "presentation" },
  { value: "plan", label: "Plan", icon: "grid" },
];

function AnalysisInner() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const email = user?.email || "";
  const requestedId = params.get("id");
  const tabParam = params.get("tab") as Tab | null;
  const tab: Tab = tabParam && TABS.some((t) => t.value === tabParam) ? tabParam : "report";

  const [report, setReport] = useState<IdeaAnalysisReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    const id = requestedId || getLatestReportId(email);
    const cached = id ? getCachedReport(email, id) : null;
    if (cached) {
      setReport(cached);
      setLoading(false);
      setLatestReportId(email, reportId(cached));
      return;
    }
    fetchReports(email).then((list) => {
      if (cancelled) return;
      const found = id ? list.find((r) => reportId(r) === id) : list[0];
      setReport(found || null);
      if (found) setLatestReportId(email, reportId(found));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [email, requestedId]);

  useEffect(() => {
    if (report) document.title = `${report.name} · Startup Oracle`;
  }, [report]);

  if (loading) {
    return (
      <div className="page space-y-4 py-10">
        <div className="skeleton h-16 w-2/3" />
        <div className="skeleton h-48" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-20" />)}
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-20">
        <EmptyState
          icon="report"
          title={requestedId ? "Report not found" : "No reports yet"}
          description={requestedId ? "It may have been deleted, or it was created on another device." : "Analyse your first idea to get a full feasibility report."}
          action={<Link href="/" className="btn btn-primary">New analysis</Link>}
        />
      </main>
    );
  }

  const id = reportId(report);
  const score = scoreOf(report);
  const verdict = verdictOf(report);
  const setTab = (t: Tab) => {
    const q = new URLSearchParams(params.toString());
    q.set("id", id);
    if (t === "report") q.delete("tab");
    else q.set("tab", t);
    router.replace(`/analysis?${q.toString()}`, { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const rerun = () => {
    if (report.input) localStorage.setItem("so_draft", JSON.stringify(report.input));
    router.push("/");
  };

  return (
    <>
      <header className="no-print relative overflow-hidden border-b border-line">
        <div className="aurora pointer-events-none absolute -right-32 -top-40 h-[360px] w-[560px] rounded-full opacity-25 blur-3xl" aria-hidden="true" />
        <div className="page relative pt-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} className="flex min-w-0 items-start gap-4">
              {report.logo_url?.startsWith("data:image/svg+xml") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={report.logo_url} alt="" className="h-14 w-14 shrink-0 rounded-[16px] shadow-card" />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-accent text-[18px] font-semibold text-on-accent">
                  {report.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-[30px] leading-tight text-ink sm:text-[36px]">{report.name}</h1>
                  <span className={`tabular inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${toneClasses[scoreTone(score)].bg} ${toneClasses[scoreTone(score)].text}`}>
                    {score} · {verdict.label}
                  </span>
                </div>
                <p className="mt-0.5 text-[15px] text-ink-2">{report.tagline}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-ink-3">
                  <span className="flex items-center gap-1"><Icon name="layers" size={13} />{report.detected_sector}</span>
                  <span className="flex items-center gap-1"><Icon name="pin" size={13} />{report.target_location}</span>
                  {report.input?.budget_range && <span className="flex items-center gap-1"><Icon name="wallet" size={13} />{report.input.budget_range}</span>}
                  {report.created_at && <span className="flex items-center gap-1"><Icon name="clock" size={13} />{relativeDate(report.created_at)}</span>}
                </div>
              </div>
            </motion.div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link href={`/simulate?id=${encodeURIComponent(id)}`} className="btn btn-secondary">
                <Icon name="flask" size={16} /> Decision lab
              </Link>
              <button className="btn btn-secondary" onClick={() => setShareOpen(true)}>
                <Icon name="link" size={16} /> Share
              </button>
              <MoreMenu
                items={[
                  { label: "Download report PDF", icon: "download", onClick: () => (tab === "report" ? window.print() : (setTab("report"), setTimeout(() => window.print(), 600))) },
                  { label: "Edit & re-run", icon: "rotate", onClick: rerun, disabled: !report.input },
                  {
                    label: score >= 75 ? "List for investors" : "List for investors (needs 75+)",
                    icon: "briefcase",
                    onClick: () => setPublishOpen(true),
                    disabled: score < 75,
                  },
                ]}
              />
            </div>
          </div>
          <div className="mt-6 pb-4">
            <Tabs<Tab> value={tab} onChange={setTab} items={TABS} />
          </div>
        </div>
      </header>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0, transitionEnd: { transform: "none" } }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {tab === "report" && <ReportView report={report} planKey={id} embedded onOpenModel={() => setTab("model")} />}
          {tab === "model" && <FinancialModel report={report} id={id} />}
          {tab === "deck" && <PitchDeck report={report} id={id} />}
          {tab === "plan" && <BusinessPlan report={report} id={id} />}
        </motion.div>
      </AnimatePresence>
      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} report={report} onToast={toast} />
      <PublishModal open={publishOpen} onClose={() => setPublishOpen(false)} report={report} email={email} onToast={toast} />
    </>
  );
}

function MoreMenu({ items }: { items: { label: string; icon: string; onClick: () => void; disabled?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className="btn btn-secondary !px-2.5" onClick={() => setOpen((v) => !v)} aria-label="More actions" aria-expanded={open}>
        <Icon name="more" size={18} />
      </button>
      <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 520, damping: 34 }}
            className="material-strong absolute right-0 top-[calc(100%+6px)] z-30 w-64 origin-top-right rounded-2xl border border-line p-1 shadow-pop"
          >
            {items.map((it) => (
              <button
                key={it.label}
                disabled={it.disabled}
                onClick={() => {
                  setOpen(false);
                  it.onClick();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] text-ink-2 hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
              >
                <Icon name={it.icon} size={16} /> {it.label}
              </button>
            ))}
          </motion.div>
        </>
      )}
      </AnimatePresence>
    </div>
  );
}

function ShareModal({
  open,
  onClose,
  report,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  report: IdeaAnalysisReport;
  onToast: (m: string, t?: "positive" | "danger") => void;
}) {
  const key = `so_share_${reportId(report)}`;
  const [shareId, setShareId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setShareId(localStorage.getItem(key));
  }, [open, key]);

  const url = shareId && typeof window !== "undefined" ? `${window.location.origin}/analysis/share/${shareId}` : "";

  const enable = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ share_id: string }>("/predict/share", { body: { is_public: true, report_data: report } });
      localStorage.setItem(key, res.share_id);
      setShareId(res.share_id);
      const link = `${window.location.origin}/analysis/share/${res.share_id}`;
      navigator.clipboard?.writeText(link).then(() => onToast("Link copied to clipboard", "positive")).catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't create the link.");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/predict/share", { body: { is_public: false, share_id: shareId, report_data: report } });
      localStorage.removeItem(key);
      setShareId(null);
      onToast("Public link turned off");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't turn off the link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Share this report" description="Anyone with the link can view a read-only copy. No sign-in needed." size="sm">
      {shareId ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <input readOnly value={url} className="field tabular !text-[13px]" onFocus={(e) => e.currentTarget.select()} />
            <button
              className="btn btn-secondary"
              onClick={() => navigator.clipboard?.writeText(url).then(() => onToast("Link copied", "positive"))}
            >
              <Icon name="copy" size={15} /> Copy
            </button>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
            <span className="flex items-center gap-2 text-[13px] text-ink-2">
              <span className="h-2 w-2 rounded-full bg-positive" /> Public link is on
            </span>
            <button className="btn btn-danger btn-sm" onClick={disable} disabled={busy}>
              {busy ? <Spinner size={14} /> : "Turn off"}
            </button>
          </div>
          <p className="text-[12.5px] text-ink-3">The link shows this version of the report. Re-running the idea creates a new report.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-[13.5px] leading-relaxed text-ink-2">
            Create a link to send to co-founders, mentors or investors. You can turn it off at any time.
          </p>
          <button className="btn btn-primary w-full" onClick={enable} disabled={busy}>
            {busy ? <Spinner size={15} /> : <Icon name="link" size={16} />} Create public link
          </button>
        </div>
      )}
      {error && <div className="mt-4"><Notice tone="danger">{error}</Notice></div>}
    </Modal>
  );
}

function PublishModal({
  open,
  onClose,
  report,
  email,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  report: IdeaAnalysisReport;
  email: string;
  onToast: (m: string, t?: "positive" | "danger") => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    try {
      const profile = JSON.parse(localStorage.getItem(`so_profile_${email}`) || "{}");
      if (profile.name) setName(profile.name);
    } catch {}
  }, [open, email]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/predict/publish", { body: { report, founder_name: name.trim(), founder_email: email } });
      onToast("Listed in the investor deal flow", "positive");
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't list this report.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="List for investors"
      description="Investors on Startup Oracle will see this idea in their deal flow."
      size="sm"
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={submit} disabled={busy || name.trim().length < 2}>
            {busy && <Spinner size={14} />} List idea
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Your name" htmlFor="founder-name" hint="Shown to investors with your email so they can reach you.">
          <input id="founder-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ayesha Khan" />
        </Field>
        <div className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">
          <div className="font-medium text-ink">What investors will see</div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
            <li>{report.name} — {report.tagline}</li>
            <li>Score, sector, city and your budget</li>
            <li>The plain-English summary and your contact email ({email})</li>
          </ul>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </Modal>
  );
}

export default function AnalysisPage() {
  return (
    <Suspense fallback={null}>
      <AnalysisInner />
    </Suspense>
  );
}
