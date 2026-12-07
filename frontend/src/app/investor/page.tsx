"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { fetchReports, reportId } from "@/lib/reports";
import { displayName } from "@/lib/profile";
import { relativeDate, scoreOf, toList } from "@/lib/format";
import { Avatar, Badge, EmptyState, Field, Icon, Modal, Notice, PageHeader, ScoreChip, Spinner, Tabs, useToast } from "@/components/ui";
import type { DealListing, IdeaAnalysisReport, InvestorMatch, InvestorProfile, IntroRequest } from "@/types";
import { FIRM_TYPES, INVESTOR_CATEGORIES, SECTORS, STAGES, TICKETS, categoryOf } from "@/lib/taxonomy";
import { CategoryChips, ContactNote, InvestorCard, InvestorSheet, SimulatedBadge, categoryCounts } from "@/components/investors";
import { motion } from "motion/react";
import { RaisePicker, formatUsd, useRaise } from "@/components/raise";

interface Feed {
  investors: InvestorProfile[];
  notifications: DealListing[];
}

const mailto = (to: string, subject: string, body = "") =>
  `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;

function useFeed() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Feed>("/portal/investor/feed")
      .then((f) => {
        setFeed({ investors: f.investors || [], notifications: f.notifications || [] });
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn’t load the directory."));
  }, []);
  useEffect(load, [load]);
  return { feed, error, reload: load };
}

export default function InvestorPage() {
  const { role } = useAuth();
  return role === "investor" ? <InvestorWorkspace /> : <FounderInvestors />;
}

/* ============================================================ Investor === */

function InvestorWorkspace() {
  const { user } = useAuth();
  const email = user?.email || "";
  const { feed, error, reload } = useFeed();
  const [tab, setTab] = useState<"deals" | "inbox" | "profile">("deals");
  const [inbox, setInbox] = useState<IntroRequest[] | null>(null);
  const myProfile = feed?.investors.find((i) => (i.email || "").toLowerCase() === email) || null;

  const loadInbox = useCallback(() => {
    api<{ requests: IntroRequest[] }>("/portal/investor/requests").then((r) => setInbox(r.requests)).catch(() => setInbox([]));
  }, []);
  useEffect(loadInbox, [loadInbox]);

  const pending = inbox?.filter((r) => r.status === "pending").length || 0;

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader
        eyebrow="Investor workspace"
        title="Deal flow"
        description="Founders choose to list ideas here only after they score 75 or higher. Contact details are shared with their consent."
      />
      {!myProfile && feed && (
        <div className="mt-6">
          <Notice tone="info" title="Founders can’t find you yet">
            Create your investor profile so founders can send you intro requests.{" "}
            <button className="font-medium underline" onClick={() => setTab("profile")}>Create profile</button>
          </Notice>
        </div>
      )}
      <div className="mt-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "deals", label: "Listed startups", count: feed?.notifications.length },
            { value: "inbox", label: "Intro requests", count: pending || undefined },
            { value: "profile", label: myProfile ? "My profile" : "Create profile" },
          ]}
        />
      </div>
      <div className="mt-5">
        {error && <Notice tone="danger">{error}</Notice>}
        {tab === "deals" && <DealFlow listings={feed?.notifications} profile={myProfile} />}
        {tab === "inbox" && <Inbox requests={inbox} onChange={loadInbox} />}
        {tab === "profile" && feed && <InvestorProfileForm email={email} profile={myProfile} onSaved={reload} />}
      </div>
    </main>
  );
}

function DealFlow({ listings, profile }: { listings?: DealListing[]; profile: InvestorProfile | null }) {
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("all");
  const [minScore, setMinScore] = useState(75);
  const focus = toList(profile?.focus_sectors).map((s) => s.toLowerCase());

  const visible = useMemo(() => {
    const list = (listings || []).filter((l) => {
      const score = l.probability ?? l.success_probability ?? 0;
      if (score < minScore) return false;
      if (sector !== "all" && l.industry !== sector) return false;
      const hay = `${l.name} ${l.tagline || ""} ${l.summary} ${l.city} ${l.industry}`.toLowerCase();
      return !q.trim() || hay.includes(q.trim().toLowerCase());
    });
    // Startups in the investor's focus sectors first, then by score
    return list.sort((a, b) => {
      const fa = focus.some((f) => a.industry.toLowerCase().includes(f) || f.includes(a.industry.toLowerCase())) ? 1 : 0;
      const fb = focus.some((f) => b.industry.toLowerCase().includes(f) || f.includes(b.industry.toLowerCase())) ? 1 : 0;
      return fb - fa || (b.probability ?? 0) - (a.probability ?? 0);
    });
  }, [listings, q, sector, minScore, focus]);

  if (!listings) return <SkeletonList />;
  if (!listings.length)
    return (
      <EmptyState
        icon="briefcase"
        title="No listed startups yet"
        description="When a founder’s idea scores 75+ and they choose to list it, it appears here with their contact details."
      />
    );

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input className="field !pl-9" placeholder="Search startups…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="field sm:!w-56" value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Sector">
          <option value="all">All sectors</option>
          {SECTORS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="field sm:!w-40" value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} aria-label="Minimum score">
          {[75, 80, 85, 90].map((n) => <option key={n} value={n}>Score {n}+</option>)}
        </select>
      </div>
      {!visible.length ? (
        <div className="mt-4"><EmptyState icon="filter" title="No startups match these filters" description="Try a different sector or a lower minimum score." /></div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {visible.map((l) => {
            const score = l.probability ?? l.success_probability ?? 0;
            const inFocus = focus.some((f) => l.industry.toLowerCase().includes(f) || f.includes(l.industry.toLowerCase()));
            return (
              <article key={l.id} className="card flex flex-col p-5">
                <div className="flex items-start gap-3.5">
                  <ScoreChip score={score} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-semibold text-ink">{l.name}</h3>
                      {inFocus && <Badge tone="positive">In your focus</Badge>}
                      {l.synthetic && <Badge tone="neutral">Sample listing</Badge>}
                    </div>
                    {l.tagline && <p className="mt-0.5 text-[13px] text-ink-2">{l.tagline}</p>}
                  </div>
                </div>
                <p className="mt-3 line-clamp-3 text-[13.5px] leading-relaxed text-ink-2">{l.summary}</p>
                <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-[12.5px]">
                  <div><dt className="text-ink-3">Sector</dt><dd className="mt-0.5 truncate font-medium text-ink">{l.industry}</dd></div>
                  <div><dt className="text-ink-3">City</dt><dd className="mt-0.5 truncate font-medium text-ink">{l.city}</dd></div>
                  <div><dt className="text-ink-3">Budget</dt><dd className="mt-0.5 truncate font-medium text-ink">{l.budget_required || "—"}</dd></div>
                </dl>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2 text-[12.5px] text-ink-3">
                    <Avatar name={l.founder_name || "F"} size={24} />
                    <span className="truncate">{l.founder_name} · listed {relativeDate(l.created_at)}</span>
                  </div>
                  {l.synthetic ? <span className="text-[12px] text-ink-3">Sample: no contact details</span> : l.founder_email && (
                    <a className="btn btn-primary btn-sm" href={mailto(l.founder_email, `Interested in ${l.name}`, `Hi ${l.founder_name || ""},\n\nI saw ${l.name} on Startup Oracle and would like to learn more.\n\n`)}>
                      <Icon name="mail" size={14} /> Contact founder
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function Inbox({ requests, onChange }: { requests: IntroRequest[] | null; onChange: () => void }) {
  const toast = useToast();
  const setStatus = async (r: IntroRequest, status: IntroRequest["status"]) => {
    try {
      await api(`/portal/investor/requests/${r.id}`, { method: "PUT", body: { status } });
      toast(status === "accepted" ? "Marked as accepted. Reply by email to set up a call." : "Request declined", status === "accepted" ? "positive" : "neutral");
      onChange();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn’t update the request", "danger");
    }
  };
  if (!requests) return <SkeletonList />;
  if (!requests.length)
    return <EmptyState icon="mail" title="No intro requests yet" description="Founders who want to pitch you will appear here. Keep your profile and thesis up to date." />;
  return (
    <ul className="space-y-3">
      {requests.map((r) => (
        <li key={r.id} className="card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <Avatar name={r.founder_name} size={36} />
              <div>
                <div className="text-[14.5px] font-semibold text-ink">{r.startup_name}</div>
                <div className="text-[12.5px] text-ink-3">{r.founder_name} · {r.founder_email} · {relativeDate(r.created_at)}</div>
              </div>
            </div>
            <Badge tone={r.status === "accepted" ? "positive" : r.status === "declined" ? "neutral" : "warning"} dot>
              {r.status === "pending" ? "Awaiting reply" : r.status[0].toUpperCase() + r.status.slice(1)}
            </Badge>
          </div>
          <p className="mt-3 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-2">{r.message}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {r.report_share_id && (
              <Link href={`/analysis/share/${r.report_share_id}`} target="_blank" className="btn btn-secondary btn-sm">
                <Icon name="report" size={14} /> View their report
              </Link>
            )}
            <a className="btn btn-secondary btn-sm" href={mailto(r.founder_email, `Re: ${r.startup_name}`)}>
              <Icon name="mail" size={14} /> Reply
            </a>
            <span className="flex-1" />
            {r.status !== "declined" && <button className="btn btn-ghost btn-sm" onClick={() => setStatus(r, "declined")}>Decline</button>}
            {r.status !== "accepted" && <button className="btn btn-primary btn-sm" onClick={() => setStatus(r, "accepted")}><Icon name="check" size={14} /> Accept</button>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function InvestorProfileForm({ email, profile, onSaved }: { email: string; profile: InvestorProfile | null; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    business_name: profile?.business_name || "",
    investor_name: profile?.investor_name || displayName(email),
    firm_type: profile?.firm_type || FIRM_TYPES[0],
    ticket_size: profile?.ticket_size || TICKETS[1],
    location: profile?.location || "",
    thesis: profile?.thesis || "",
    website: profile?.website || "",
    team: toList(profile?.team).join(", "),
    category: profile?.category || "generalist",
  });
  const [stages, setStages] = useState<string[]>(toList(profile?.stage).length ? toList(profile?.stage) : ["Pre-seed", "Seed"]);
  const [sectors, setSectors] = useState<string[]>(toList(profile?.focus_sectors));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.business_name.trim().length < 2 || form.investor_name.trim().length < 2 || form.location.trim().length < 2)
      return setError("Fill in your name, firm and location.");
    if (!sectors.length) return setError("Pick at least one focus sector.");
    setBusy(true);
    const body = { ...form, stage: stages, focus_sectors: sectors, team: form.team.split(",").map((t) => t.trim()).filter(Boolean), email };
    try {
      if (profile) await api(`/portal/investor/profile/${profile.id}`, { method: "PUT", body });
      else await api("/portal/investor/register", { body });
      toast(profile ? "Profile updated" : "Profile published", "positive");
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t save your profile.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!profile) return;
    try {
      await api(`/portal/investor/profile/${profile.id}`, { method: "DELETE" });
      toast("Profile removed");
      setConfirmDelete(false);
      onSaved();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn’t delete the profile", "danger");
    }
  };

  return (
    <form onSubmit={save} className="card max-w-4xl space-y-5 p-6">
      <div>
        <h2 className="text-[16px] font-semibold text-ink">{profile ? "Your investor profile" : "Create your investor profile"}</h2>
        <p className="mt-0.5 text-[13px] text-ink-2">Visible to signed-in founders, including your email so they can request intros.</p>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="inv-name"><input id="inv-name" className="field" value={form.investor_name} onChange={set("investor_name")} /></Field>
        <Field label="Firm or syndicate" htmlFor="inv-firm"><input id="inv-firm" className="field" value={form.business_name} onChange={set("business_name")} placeholder="e.g. Indus Angels" /></Field>
        <Field label="Investor type" htmlFor="inv-type">
          <select id="inv-type" className="field" value={form.firm_type} onChange={set("firm_type")}>{FIRM_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        </Field>
        <Field label="Typical cheque" htmlFor="inv-ticket">
          <select id="inv-ticket" className="field" value={form.ticket_size} onChange={set("ticket_size")}>{TICKETS.map((t) => <option key={t}>{t}</option>)}</select>
        </Field>
        <Field label="Based in" htmlFor="inv-loc"><input id="inv-loc" className="field" value={form.location} onChange={set("location")} placeholder="e.g. Karachi" /></Field>
        <Field label="Website" htmlFor="inv-web" optional><input id="inv-web" className="field" value={form.website} onChange={set("website")} placeholder="yourfirm.com" /></Field>
      </div>
      <Field label="What are you looking to get into?" hint="Founders filter the directory by this, and your deal flow is scored against it.">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {INVESTOR_CATEGORIES.map((c) => {
            const on = form.category === c.key;
            return (
              <button key={c.key} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, category: c.key }))}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[13px] transition-all ${on ? "border-accent bg-accent-soft text-accent-text ring-1 ring-accent" : "border-line text-ink-2 hover:border-line-strong"}`}>
                <Icon name={c.icon} size={15} /> {c.label}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Stages">
        <div className="flex flex-wrap gap-2">
          {STAGES.map((st) => (
            <button key={st} type="button" className="chip" aria-pressed={stages.includes(st)} onClick={() => setStages((p) => (p.includes(st) ? p.filter((x) => x !== st) : [...p, st]))}>{st}</button>
          ))}
        </div>
      </Field>
      <Field label="Focus sectors" hint="Founders in these sectors see you first.">
        <div className="flex flex-wrap gap-2">
          {SECTORS.map((s) => {
            const on = sectors.includes(s);
            return (
              <button
                type="button"
                key={s}
                onClick={() => setSectors((prev) => (on ? prev.filter((x) => x !== s) : [...prev, s]))}
                className={`rounded-full border px-3 py-1 text-[12.5px] transition-colors ${on ? "border-accent bg-accent-soft text-accent-text" : "border-line text-ink-2 hover:border-line-strong"}`}
                aria-pressed={on}
              >
                {s}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Investment thesis" htmlFor="inv-thesis" optional hint="What you look for, stage, and how you help.">
        <textarea id="inv-thesis" className="field min-h-[96px]" maxLength={600} value={form.thesis} onChange={set("thesis")} />
      </Field>
      <Field label="Partners" htmlFor="inv-team" optional hint="Comma-separated names.">
        <input id="inv-team" className="field" value={form.team} onChange={set("team")} />
      </Field>
      <div className="flex items-center justify-between border-t border-line pt-5">
        {profile ? (
          <button type="button" className="btn btn-ghost text-danger" onClick={() => setConfirmDelete(true)}><Icon name="trash" size={15} /> Remove profile</button>
        ) : <span />}
        <button className="btn btn-primary" disabled={busy}>{busy && <Spinner size={15} />} {profile ? "Save changes" : "Publish profile"}</button>
      </div>
      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Remove your investor profile?"
        description="Founders will no longer see you or be able to send intro requests."
        size="sm"
        footer={<><button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>Cancel</button><button type="button" className="btn btn-danger" onClick={remove}>Remove</button></>}
      >
        <p className="text-[13px] text-ink-2">Requests you’ve already received stay in your inbox.</p>
      </Modal>
    </form>
  );
}

/* ============================================================= Founder === */

const usd = formatUsd;

function FounderInvestors() {
  const { user } = useAuth();
  const email = user?.email || "";
  const { feed, error } = useFeed();
  const [tab, setTab] = useState<"matches" | "directory" | "activity">("matches");
  const [reports, setReports] = useState<IdeaAnalysisReport[]>([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [target, setTarget] = useState<InvestorProfile | null>(null);
  const [open, setOpen] = useState<InvestorProfile | null>(null);
  const [sent, setSent] = useState<IntroRequest[] | null>(null);
  const [listings, setListings] = useState<DealListing[] | null>(null);
  const [reportKey, setReportKey] = useState("");
  const [matchData, setMatchData] = useState<{ ask_usd: number; matches: InvestorMatch[] } | null>(null);
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);

  const loadActivity = useCallback(() => {
    api<{ requests: IntroRequest[] }>("/portal/requests/sent").then((r) => setSent(r.requests)).catch(() => setSent([]));
    api<{ listings: DealListing[] }>("/portal/listings").then((r) => setListings(r.listings)).catch(() => setListings([]));
  }, []);
  useEffect(() => {
    if (email) fetchReports(email).then((rs) => {
      setReports(rs);
      setReportKey((k) => k || (rs[0] ? reportId(rs[0]) : ""));
    });
    loadActivity();
  }, [email, loadActivity]);

  const report = reports.find((r) => reportId(r) === reportKey) || null;
  const [ask, setAsk] = useRaise(reportKey);
  const [planned, setPlanned] = useState<number | undefined>();

  useEffect(() => {
    if (!report) return;
    let cancelled = false;
    setMatchBusy(true);
    setMatchError(null);
    api<{ ask_usd: number; matches: InvestorMatch[] }>("/portal/investor/matches", { body: { report, ask_usd: ask } })
      .then((d) => {
        if (cancelled) return;
        setMatchData(d);
        if (ask === null) setPlanned(d.ask_usd);
      })
      .catch((e) => !cancelled && setMatchError(e instanceof ApiError ? e.message : "Couldn’t rank investors for this report."))
      .finally(() => !cancelled && setMatchBusy(false));
    return () => {
      cancelled = true;
    };
  }, [report, ask]);

  const matchById = useMemo(() => new Map((matchData?.matches || []).map((m) => [m.investor_id, m])), [matchData]);
  const all = feed?.investors || [];
  const search = (i: InvestorProfile) => {
    if (category !== "all" && categoryOf(i.category).key !== category) return false;
    const hay = `${i.business_name} ${i.investor_name} ${i.location} ${i.firm_type} ${toList(i.focus_sectors).join(" ")} ${i.thesis || ""}`.toLowerCase();
    return !q.trim() || hay.includes(q.trim().toLowerCase());
  };
  const directory = all.filter(search).sort((a, b) => (matchById.get(b.id)?.fit ?? 0) - (matchById.get(a.id)?.fit ?? 0));
  const ranked = (matchData?.matches || []).filter((m) => search(m.investor));
  const meetings = ranked.filter((m) => m.verdict === "meeting").length;
  const requested = new Set((sent || []).map((r) => r.investor_id));
  const replies = (sent || []).filter((r) => r.reply).length;

  const filters = (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input className="field !pl-9" placeholder="Search by name, city, sector or thesis…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <CategoryChips value={category} onChange={setCategory} counts={categoryCounts(all)} />
    </div>
  );

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader
        eyebrow="Raise"
        title="Investors"
        description="Angels, VCs, capital-markets funds, family offices, lenders and grant programmes, each with a thesis. Rank them against your report, rehearse your pitch, then request intros."
        actions={<Link href="/pitch" className="btn btn-secondary"><Icon name="mic" size={15} /> Pitch room</Link>}
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Investors in the network", value: all.length, icon: "users", sub: `${Object.keys(categoryCounts(all)).length} categories` },
          { label: "Would take a meeting", value: matchData ? meetings : "—", icon: "calendar", sub: report ? `for ${report.name}` : "Pick a report" },
          { label: "Intro requests sent", value: sent?.length ?? "—", icon: "send", sub: replies ? `${replies} replied` : "No replies yet" },
          { label: "Your raise", value: matchData ? usd(matchData.ask_usd) : "—", icon: "wallet", sub: ask ? "Set by you" : "Estimated from your plan" },
        ].map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card flex items-center gap-3.5 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-[var(--accent-2)] text-white shadow-[0_6px_18px_-6px_var(--accent)]"><Icon name={s.icon} size={18} /></span>
            <div className="min-w-0">
              <div className="tabular text-[22px] font-light leading-none text-ink">{s.value}</div>
              <div className="mt-1 truncate text-[12px] text-ink-3">{s.label} · {s.sub}</div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="mt-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "matches", label: "Best matches", icon: "target", count: matchData ? meetings : undefined },
            { value: "directory", label: "Directory", icon: "grid", count: all.length || undefined },
            { value: "activity", label: "Requests & listings", icon: "send", count: (sent?.length || 0) + (listings?.length || 0) || undefined },
          ]}
        />
      </div>
      {error && <div className="mt-5"><Notice tone="danger">{error}</Notice></div>}

      {tab === "matches" && (
        <div className="mt-5 space-y-5">
          {!reports.length ? (
            <EmptyState icon="target" title="Run an analysis first" description="Investors are ranked against a report’s score, market, unit economics and raise. Analyse an idea to see who would take the meeting." action={<Link href="/" className="btn btn-primary"><Icon name="sparkles" size={15} /> New analysis</Link>} />
          ) : (
            <>
              <div className="card grid grid-cols-1 gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Rank investors for" htmlFor="m-report">
                    <select id="m-report" className="field" value={reportKey} onChange={(e) => setReportKey(e.target.value)}>
                      {reports.map((r) => <option key={reportId(r)} value={reportId(r)}>{r.name} · score {scoreOf(r)}</option>)}
                    </select>
                  </Field>
                  <div>
                    <div className="mb-1.5 text-[13px] font-medium text-ink">How much are you raising?</div>
                    <RaisePicker value={ask} onChange={setAsk} planned={planned} />
                  </div>
                </div>
                <div className="text-[12.5px] text-ink-3 lg:text-right">{matchBusy ? <span className="inline-flex items-center gap-2"><Spinner size={14} /> Scoring {all.length} investors…</span> : matchData ? `Ranked ${matchData.matches.length} investors for a ${usd(matchData.ask_usd)} raise` : null}</div>
              </div>
              {filters}
              {matchError && <Notice tone="danger">{matchError}</Notice>}
              {!matchData ? <SkeletonList /> : !ranked.length ? (
                <EmptyState icon="filter" title="No investors match" description="Try another category or search term." />
              ) : (
                <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3 transition-opacity ${matchBusy ? "opacity-60" : ""}`}>
                  {ranked.map((m, i) => (
                    <InvestorCard key={m.investor_id} index={i} inv={m.investor} match={m} requested={requested.has(m.investor_id)} onOpen={() => setOpen(m.investor)} onIntro={() => setTarget(m.investor)} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === "directory" && (
        <div className="mt-5 space-y-4">
          {filters}
          {!feed ? (
            <SkeletonList />
          ) : !all.length ? (
            <EmptyState icon="briefcase" title="No investors have joined yet" description="Investors appear here once they create a profile." />
          ) : !directory.length ? (
            <EmptyState icon="filter" title="No investors match" description="Try another category or search term." />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {directory.map((inv, i) => (
                <InvestorCard key={inv.id} index={i} inv={inv} requested={requested.has(inv.id)} onOpen={() => setOpen(inv)} onIntro={() => setTarget(inv)} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "activity" && <FounderActivity sent={sent} listings={listings} investors={all} onChange={loadActivity} />}

      <InvestorSheet inv={open} match={open ? matchById.get(open.id) : undefined} requested={open ? requested.has(open.id) : false} onClose={() => setOpen(null)} onIntro={() => { setTarget(open); setOpen(null); }} />
      <IntroModal investor={target} reports={reports} email={email} onClose={() => setTarget(null)} onSent={() => { loadActivity(); setTab("activity"); }} />
    </main>
  );
}

function FounderActivity({ sent, listings, investors, onChange }: { sent: IntroRequest[] | null; listings: DealListing[] | null; investors: InvestorProfile[]; onChange: () => void }) {
  const toast = useToast();
  const byId = new Map(investors.map((i) => [i.id, i]));
  const withdraw = async (l: DealListing) => {
    try {
      await api(`/portal/listings/${l.id}`, { method: "DELETE" });
      toast("Listing withdrawn");
      onChange();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn’t withdraw the listing", "danger");
    }
  };
  return (
    <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section>
        <h2 className="mb-3 text-[14px] font-semibold text-ink">Intro requests you’ve sent</h2>
        {!sent ? <SkeletonList /> : !sent.length ? (
          <EmptyState icon="send" title="No requests yet" description="Find an investor in Best matches and request an intro." />
        ) : (
          <ul className="space-y-3">
            {sent.map((r) => {
              const inv = r.investor_id ? byId.get(r.investor_id) : undefined;
              return (
                <li key={r.id} className="card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={inv?.business_name || "Investor"} size={36} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[14px] font-medium text-ink">
                          {inv?.business_name || "Investor"}
                          {r.simulated && <SimulatedBadge />}
                        </div>
                        <div className="truncate text-[12px] text-ink-3">{r.startup_name} · sent {relativeDate(r.created_at)}{typeof r.fit === "number" ? ` · fit ${r.fit}` : ""}</div>
                      </div>
                    </div>
                    <Badge tone={r.status === "accepted" ? "positive" : r.status === "declined" ? "neutral" : "warning"} dot>
                      {r.status === "pending" ? "Pending" : r.status === "accepted" ? "Meeting offered" : "Passed"}
                    </Badge>
                  </div>
                  <div className="mt-3">
                    {r.status === "accepted" ? <ContactNote email={r.investor_email} /> : r.status === "pending" && <ContactNote compact />}
                  </div>
                  {r.reply && (
                    <div className="mt-3 rounded-2xl rounded-tl-md bg-surface-2 px-4 py-3">
                      <div className="mb-1 text-[11.5px] text-ink-3">{inv?.investor_name || "Investor"} replied {relativeDate(r.replied_at)}</div>
                      <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink">{r.reply}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-3 text-[14px] font-semibold text-ink">Listed in investor deal flow</h2>
        {!listings ? <SkeletonList /> : !listings.length ? (
          <EmptyState icon="briefcase" title="Nothing listed" description="Reports scoring 75+ can be listed from the report’s “More” menu." />
        ) : (
          <ul className="card divide-y divide-line">
            {listings.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                <ScoreChip score={l.probability ?? 0} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-medium text-ink">{l.name}</div>
                  <div className="text-[12px] text-ink-3">Listed {relativeDate(l.created_at)}</div>
                </div>
                <button className="btn btn-ghost btn-sm text-danger" onClick={() => withdraw(l)}>Withdraw</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function IntroModal({
  investor, reports, email, onClose, onSent,
}: {
  investor: InvestorProfile | null;
  reports: IdeaAnalysisReport[];
  email: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const toast = useToast();
  const [reportKey, setReportKey] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const report = reports.find((r) => reportId(r) === reportKey) || null;

  useEffect(() => {
    if (!investor) return;
    const first = reports[0];
    setReportKey(first ? reportId(first) : "");
    setName(displayName(email));
    setError(null);
  }, [investor, reports, email]);

  useEffect(() => {
    if (!investor) return;
    const r = report;
    setMessage(
      r
        ? `Hi ${investor.investor_name.split(" ")[0]},\n\nI’m building ${r.name}: ${r.tagline}. It scores ${scoreOf(r)}/100 on Startup Oracle${r.target_location ? `, launching in ${r.target_location}` : ""}. I’ve attached the full report with financials and risks.\n\nWould you have 20 minutes for a quick call?`
        : `Hi ${investor.investor_name.split(" ")[0]},\n\nI’d love to tell you about what I’m building. Would you have 20 minutes for a quick call?`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [investor, reportKey]);

  const send = async () => {
    if (!investor) return;
    setError(null);
    if (name.trim().length < 2) return setError("Add your name.");
    if (message.trim().length < 10) return setError("Write a short message.");
    setBusy(true);
    try {
      let shareId: string | null = null;
      if (report) {
        const key = `so_share_${reportId(report)}`;
        shareId = localStorage.getItem(key);
        if (!shareId) {
          const res = await api<{ share_id: string }>("/predict/share", { body: { is_public: true, report_data: report } });
          shareId = res.share_id;
          localStorage.setItem(key, shareId);
        }
      }
      await api("/portal/investor/connect", {
        body: {
          investor_id: investor.id,
          founder_name: name.trim(),
          founder_email: email,
          startup_name: report?.name || "My startup",
          message: message.trim(),
          report_share_id: shareId,
        },
      });
      toast(`Intro request sent to ${investor.business_name}`, "positive");
      onSent();
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn’t send the request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!investor}
      onClose={onClose}
      title={investor ? `Request an intro to ${investor.business_name}` : ""}
      description="They’ll see your message, your email, and a read-only link to the report you attach."
      footer={<><button className="btn btn-secondary" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={send} disabled={busy}>{busy ? <Spinner size={15} /> : <Icon name="send" size={15} />} Send request</button></>}
    >
      <div className="space-y-4">
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Your name" htmlFor="intro-name"><input id="intro-name" className="field" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Attach a report" htmlFor="intro-report" hint={report ? "A share link will be created for this report." : undefined}>
          <select id="intro-report" className="field" value={reportKey} onChange={(e) => setReportKey(e.target.value)}>
            <option value="">Don’t attach a report</option>
            {reports.map((r) => <option key={reportId(r)} value={reportId(r)}>{r.name} (score {scoreOf(r)})</option>)}
          </select>
        </Field>
        <Field label="Message" htmlFor="intro-msg">
          <textarea id="intro-msg" className="field min-h-[160px]" maxLength={1500} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function SkeletonList() {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-44" />)}</div>;
}
