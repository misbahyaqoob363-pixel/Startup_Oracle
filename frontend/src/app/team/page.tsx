"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { fetchReports, reportId } from "@/lib/reports";
import { displayName } from "@/lib/profile";
import { compactMoney, isSafeUrl, relativeDate } from "@/lib/format";
import { AVAILABILITY, EXPERIENCE } from "@/lib/taxonomy";
import { Avatar, Badge, EmptyState, Field, Icon, Modal, Notice, PageHeader, Spinner, Tabs, useToast } from "@/components/ui";
import { SimulatedBadge, fitColor } from "@/components/investors";
import type { IdeaAnalysisReport, TalentProfile } from "@/types";
const POPULAR_SKILLS = [
  "React", "Node.js", "Python", "Flutter", "UI/UX Design", "Product Management", "Digital Marketing", "Sales",
  "Finance", "Operations", "Supply Chain", "Data Analysis", "Content", "Customer Support",
];

// Roles a venture in each sector usually needs first; used for “Match my idea”.
const SECTOR_SKILLS: Record<string, string[]> = {
  technology: ["React", "Node.js", "Product Management", "UI/UX Design"],
  fintech: ["Python", "Compliance", "Finance", "Product Management"],
  food: ["Operations", "Supply Chain", "Digital Marketing", "Customer Support"],
  health: ["Operations", "Product Management", "Sales", "Compliance"],
  education: ["Content", "Digital Marketing", "React", "Sales"],
  agri: ["Supply Chain", "Operations", "Sales", "Data Analysis"],
  logistics: ["Operations", "Supply Chain", "Flutter", "Data Analysis"],
  "e-commerce": ["Digital Marketing", "Operations", "React", "Customer Support"],
  real: ["Sales", "Finance", "Digital Marketing", "Operations"],
  energy: ["Sales", "Finance", "Operations", "Engineering"],
  manufacturing: ["Operations", "Supply Chain", "Finance", "Sales"],
  media: ["Content", "Digital Marketing", "Video Editing", "Sales"],
};

function skillsForSector(sector: string): string[] {
  const s = sector.toLowerCase();
  const key = Object.keys(SECTOR_SKILLS).find((k) => s.includes(k));
  return key ? SECTOR_SKILLS[key] : SECTOR_SKILLS.technology;
}

export default function TeamPage() {
  const { user, role } = useAuth();
  const email = user?.email || "";
  const isTalent = role === "team";
  const [talents, setTalents] = useState<TalentProfile[] | null>(null);
  const [mine, setMine] = useState<TalentProfile | null | undefined>(undefined);
  const [wanted, setWanted] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"browse" | "profile" | "builder">(role === "team" ? "browse" : "builder");
  const [ideaSector, setIdeaSector] = useState<string | null>(null);

  const load = useCallback(() => {
    const qs = wanted.length ? `?target_skills=${encodeURIComponent(wanted.join(","))}` : "";
    api<{ talents: TalentProfile[] }>(`/portal/team/feed${qs}`)
      .then((r) => {
        setTalents(r.talents);
        setMine(r.talents.find((t) => (t.details.email || "").toLowerCase() === email) || null);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn’t load the network."));
  }, [wanted, email]);
  useEffect(load, [load]);

  useEffect(() => {
    if (isTalent && mine === null) setTab("profile");
  }, [isTalent, mine]);

  useEffect(() => {
    if (role === "entrepreneur" && email) fetchReports(email).then((r) => setIdeaSector(r[0]?.detected_sector || null));
  }, [role, email]);

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader
        eyebrow="Talent network"
        title={isTalent ? "Get discovered by founders" : "Find your team"}
        description={
          isTalent
            ? "Keep your profile current. Founders search by skill and contact you directly."
            : "Your first four hires, matched from engineers, designers, operators and marketers open to joining early-stage ventures, with payroll and equity worked out."
        }
      />
      {isTalent && (
        <div className="mt-6">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: "profile", label: mine ? "My profile" : "Create profile" },
              { value: "browse", label: "Browse network", count: talents?.length },
            ]}
          />
        </div>
      )}
      {!isTalent && (
        <div className="mt-6">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: "builder", label: "Team builder", icon: "sparkles" },
              { value: "browse", label: "Browse network", icon: "users", count: talents?.length },
            ]}
          />
        </div>
      )}
      {error && <div className="mt-5"><Notice tone="danger">{error}</Notice></div>}
      <div className="mt-5">
        {tab === "builder" && !isTalent ? (
          <TeamBuilder email={email} talents={talents} />
        ) : tab === "profile" && isTalent ? (
          mine === undefined ? <div className="skeleton h-96 max-w-3xl" /> : <TalentForm email={email} profile={mine} onSaved={load} />
        ) : (
          <Directory talents={talents} wanted={wanted} setWanted={setWanted} ideaSector={ideaSector} selfEmail={email} />
        )}
      </div>
    </main>
  );
}

function Directory({
  talents, wanted, setWanted, ideaSector, selfEmail,
}: {
  talents: TalentProfile[] | null;
  wanted: string[];
  setWanted: (s: string[]) => void;
  ideaSector: string | null;
  selfEmail: string;
}) {
  const [q, setQ] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [availability, setAvailability] = useState("all");
  const [experience, setExperience] = useState("all");

  const addSkill = (s: string) => {
    const v = s.trim();
    if (v && !wanted.some((w) => w.toLowerCase() === v.toLowerCase())) setWanted([...wanted, v].slice(0, 8));
    setSkillInput("");
  };

  const visible = useMemo(() => {
    return (talents || []).filter((t) => {
      if (availability !== "all" && (t.details.availability || "").toLowerCase() !== availability.toLowerCase()) return false;
      if (experience !== "all" && (t.details.experience_level || "").toLowerCase() !== experience.toLowerCase()) return false;
      const hay = `${t.name} ${t.details.headline || ""} ${t.details.location || ""} ${t.primary_skills.join(" ")} ${t.details.bio || ""}`.toLowerCase();
      return !q.trim() || hay.includes(q.trim().toLowerCase());
    });
  }, [talents, q, availability, experience]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="space-y-5">
        <div className="card p-4">
          <div className="text-[13.5px] font-semibold text-ink">Skills you need</div>
          <p className="mt-0.5 text-[12.5px] text-ink-3">People are ranked by how many they have.</p>
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              addSkill(skillInput);
            }}
          >
            <input className="field" placeholder="Add a skill and press Enter" value={skillInput} onChange={(e) => setSkillInput(e.target.value)} list="skill-options" />
            <datalist id="skill-options">{POPULAR_SKILLS.map((s) => <option key={s} value={s} />)}</datalist>
          </form>
          {wanted.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {wanted.map((w) => (
                <button key={w} onClick={() => setWanted(wanted.filter((x) => x !== w))} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent-text">
                  {w} <Icon name="x" size={12} />
                </button>
              ))}
            </div>
          )}
          {ideaSector && (
            <button className="btn btn-secondary btn-sm mt-3 w-full" onClick={() => setWanted(skillsForSector(ideaSector))}>
              <Icon name="sparkles" size={14} /> Match my latest idea
            </button>
          )}
          {wanted.length > 0 && <button className="mt-2 w-full text-[12.5px] text-ink-3 hover:text-ink" onClick={() => setWanted([])}>Clear skills</button>}
        </div>
        <div className="card space-y-3 p-4">
          <Field label="Availability" htmlFor="f-avail">
            <select id="f-avail" className="field" value={availability} onChange={(e) => setAvailability(e.target.value)}>
              <option value="all">Any</option>
              {AVAILABILITY.map((a) => <option key={a}>{a}</option>)}
            </select>
          </Field>
          <Field label="Experience" htmlFor="f-exp">
            <select id="f-exp" className="field" value={experience} onChange={(e) => setExperience(e.target.value)}>
              <option value="all">Any</option>
              {EXPERIENCE.map((a) => <option key={a}>{a}</option>)}
            </select>
          </Field>
        </div>
      </aside>

      <section>
        <div className="relative">
          <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input className="field !pl-9" placeholder="Search by name, role, city…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="mt-4">
          {!talents ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-40" />)}</div>
          ) : !talents.length ? (
            <EmptyState icon="users" title="No one has joined the network yet" description="Talent profiles appear here as people sign up with the “I want to join a startup” role." />
          ) : !visible.length ? (
            <EmptyState icon="filter" title="No one matches these filters" description="Loosen the availability or experience filters." />
          ) : (
            <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {visible.map((t) => <TalentCard key={t.id} t={t} wanted={wanted} isSelf={(t.details.email || "").toLowerCase() === selfEmail} />)}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function TalentCard({ t, wanted, isSelf }: { t: TalentProfile; wanted: string[]; isSelf: boolean }) {
  const matched = new Set((t.matched_skills || []).map((s) => s.toLowerCase()));
  const isMatch = (skill: string) => [...matched].some((m) => skill.toLowerCase().includes(m) || m.includes(skill.toLowerCase()));
  const email = t.details.email;
  return (
    <li className="card p-5">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={t.name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15.5px] font-semibold text-ink">{t.name}</h3>
            {isSelf && <Badge tone="info">You</Badge>}
            {t.synthetic && <SimulatedBadge />}
            {t.role && <Badge>{t.role}</Badge>}
          </div>
          <p className="text-[13px] text-ink-2">{t.details.headline}</p>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-ink-3">
            {t.details.location && <span className="inline-flex items-center gap-1"><Icon name="pin" size={12} /> {t.details.location}</span>}
            {t.details.experience_level && <span>{t.details.experience_level}{t.years ? ` · ${t.years} yrs` : ""}</span>}
            {t.monthly_rate_pkr ? <span className="inline-flex items-center gap-1"><Icon name="wallet" size={12} /> {compactMoney(t.monthly_rate_pkr)}/mo{t.equity ? ` + ${t.equity}` : ""}</span> : null}
            {t.details.availability && <span className="inline-flex items-center gap-1"><Icon name="clock" size={12} /> {t.details.availability}</span>}
            {t.created_at && <span>Joined {relativeDate(t.created_at)}</span>}
          </div>
        </div>
        {wanted.length > 0 && typeof t.compatibility_score === "number" && (
          <div className="text-right">
            <div className={`tabular text-[18px] font-semibold ${t.compatibility_score >= 50 ? "text-positive" : t.compatibility_score > 0 ? "text-warning" : "text-ink-3"}`}>
              {(t.matched_skills || []).length}/{wanted.length}
            </div>
            <div className="text-[11.5px] text-ink-3">skills matched</div>
          </div>
        )}
      </div>
      {t.details.bio && <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">{t.details.bio}</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {t.primary_skills.map((s) => (
          <span key={s} className={`rounded-md px-2 py-0.5 text-[12px] ${isMatch(s) ? "bg-positive-soft font-medium text-positive" : "bg-surface-2 text-ink-2"}`}>
            {isMatch(s) && <Icon name="check" size={11} className="mr-0.5 inline" />} {s}
          </span>
        ))}
      </div>
      {!isSelf && !t.synthetic && (email || isSafeUrl(t.portfolio_url)) && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          {email && (
            <a className="btn btn-primary btn-sm" href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Startup opportunity via Startup Oracle")}`}>
              <Icon name="mail" size={14} /> Contact
            </a>
          )}
          {isSafeUrl(t.portfolio_url) && (
            <a className="btn btn-secondary btn-sm" href={t.portfolio_url} target="_blank" rel="noopener noreferrer">
              <Icon name="external" size={14} /> Portfolio
            </a>
          )}
        </div>
      )}
    </li>
  );
}

function TalentForm({ email, profile, onSaved }: { email: string; profile: TalentProfile | null; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: profile?.name || displayName(email),
    headline: profile?.details.headline || "",
    location: profile?.details.location || "",
    experience_level: profile?.details.experience_level || EXPERIENCE[2],
    availability: profile?.details.availability || AVAILABILITY[1],
    bio: profile?.details.bio || "",
    portfolio_url: profile?.portfolio_url || "",
  });
  const [skills, setSkills] = useState<string[]>(profile?.primary_skills || []);
  const [skillInput, setSkillInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const addSkill = (s: string) => {
    const v = s.trim();
    if (v && !skills.some((x) => x.toLowerCase() === v.toLowerCase())) setSkills([...skills, v].slice(0, 15));
    setSkillInput("");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) return setError("Add your name.");
    if (!form.headline.trim()) return setError("Add a headline, e.g. “Full-stack engineer, 4 years in fintech”.");
    if (!skills.length) return setError("Add at least one skill.");
    setBusy(true);
    const body = { ...form, primary_skills: skills, email };
    try {
      if (profile) await api(`/portal/team/profile/${profile.id}`, { method: "PUT", body });
      else await api("/portal/team/register", { body });
      toast(profile ? "Profile updated" : "You’re now discoverable by founders", "positive");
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
      await api(`/portal/team/profile/${profile.id}`, { method: "DELETE" });
      toast("Profile removed");
      setConfirmDelete(false);
      onSaved();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn’t delete the profile", "danger");
    }
  };

  return (
    <form onSubmit={save} className="card max-w-3xl space-y-5 p-6">
      <div>
        <h2 className="text-[16px] font-semibold text-ink">{profile ? "Your talent profile" : "Create your talent profile"}</h2>
        <p className="mt-0.5 text-[13px] text-ink-2">Visible to signed-in founders and investors, including your email.</p>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="t-name"><input id="t-name" className="field" value={form.name} onChange={set("name")} /></Field>
        <Field label="City" htmlFor="t-loc"><input id="t-loc" className="field" value={form.location} onChange={set("location")} placeholder="e.g. Lahore or Remote" /></Field>
      </div>
      <Field label="Headline" htmlFor="t-head"><input id="t-head" className="field" maxLength={140} value={form.headline} onChange={set("headline")} placeholder="Full-stack engineer, 4 years in fintech" /></Field>
      <Field label="Skills" hint="Press Enter after each skill. Founders search by these.">
        <div>
          <input
            className="field"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addSkill(skillInput);
              }
            }}
            list="talent-skill-options"
            placeholder="e.g. React"
          />
          <datalist id="talent-skill-options">{POPULAR_SKILLS.map((s) => <option key={s} value={s} />)}</datalist>
          {skills.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {skills.map((s) => (
                <button type="button" key={s} onClick={() => setSkills(skills.filter((x) => x !== s))} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent-text">
                  {s} <Icon name="x" size={12} />
                </button>
              ))}
            </div>
          )}
        </div>
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Experience" htmlFor="t-exp">
          <select id="t-exp" className="field" value={form.experience_level} onChange={set("experience_level")}>{EXPERIENCE.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
        <Field label="Availability" htmlFor="t-avail">
          <select id="t-avail" className="field" value={form.availability} onChange={set("availability")}>{AVAILABILITY.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
      </div>
      <Field label="About you" htmlFor="t-bio" optional hint="What you’ve built, and the kind of venture you want to join.">
        <textarea id="t-bio" className="field min-h-[110px]" maxLength={800} value={form.bio} onChange={set("bio")} />
      </Field>
      <Field label="Portfolio, GitHub or LinkedIn" htmlFor="t-url" optional>
        <input id="t-url" className="field" value={form.portfolio_url} onChange={set("portfolio_url")} placeholder="github.com/you" />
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
        title="Remove your profile?"
        description="Founders will no longer find you in the network."
        size="sm"
        footer={<><button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>Cancel</button><button type="button" className="btn btn-danger" onClick={remove}>Remove</button></>}
      >
        <p className="text-[13px] text-ink-2">You can create a new one at any time.</p>
      </Modal>
    </form>
  );
}

/* ========================================================= Team builder === */

interface PlanCandidate {
  talent_id: string;
  name: string;
  headline?: string;
  location?: string;
  match: number;
  monthly_rate_pkr?: number;
  equity?: string;
  synthetic: boolean;
  same_city: boolean;
}
interface TeamPlan {
  startup: string;
  sector: string;
  roles: { key: string; title: string; why: string; seniority: string; hire_month: number; equity_range: string; monthly_cost_pkr: number; candidates: PlanCandidate[] }[];
  monthly_payroll_pkr: number;
  first_hires_monthly_pkr: number;
  budget_pkr: number;
  months_covered_by_budget: number;
  equity: { label: string; pct: number }[];
  advice: string[];
}

const EQUITY_COLORS = ["var(--accent)", "var(--accent-2)", "var(--positive)"];

function TeamBuilder({ email, talents }: { email: string; talents: TalentProfile[] | null }) {
  const [reports, setReports] = useState<IdeaAnalysisReport[] | null>(null);
  const [key, setKey] = useState("");
  const [plan, setPlan] = useState<TeamPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (email) fetchReports(email).then((rs) => {
      setReports(rs);
      setKey((k) => k || (rs[0] ? reportId(rs[0]) : ""));
    });
  }, [email]);

  const report = reports?.find((r) => reportId(r) === key) || null;
  useEffect(() => {
    if (!report) return;
    let cancelled = false;
    setBusy(true);
    setError(null);
    api<TeamPlan>("/portal/team/plan", { body: { report } })
      .then((p) => !cancelled && setPlan(p))
      .catch((e) => !cancelled && setError(e instanceof ApiError ? e.message : "Couldn’t build a team plan for this report."))
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [report]);

  const byId = new Map((talents || []).map((t) => [t.id, t]));

  if (reports && !reports.length)
    return <EmptyState icon="users" title="Analyse an idea first" description="The team builder reads your report’s sector, budget and plan, then recommends your first four hires from the network." action={<Link href="/" className="btn btn-primary"><Icon name="sparkles" size={15} /> New analysis</Link>} />;

  return (
    <div className="space-y-6">
      <div className="card flex flex-col gap-4 p-5 md:flex-row md:items-end">
        <div className="flex-1">
          <Field label="Build a team for" htmlFor="tb-report">
            {!reports ? <div className="skeleton h-11" /> : (
              <select id="tb-report" className="field" value={key} onChange={(e) => setKey(e.target.value)}>
                {reports.map((r) => <option key={reportId(r)} value={reportId(r)}>{r.name} · {r.detected_sector}</option>)}
              </select>
            )}
          </Field>
        </div>
        <div className="text-[12.5px] text-ink-3">{busy ? <span className="inline-flex items-center gap-2"><Spinner size={14} /> Matching {talents?.length || ""} people…</span> : plan ? `${plan.roles.length} roles · ${plan.roles.reduce((a, r) => a + r.candidates.length, 0)} candidates` : null}</div>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {!plan ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-64" />)}</div>
      ) : (
        <div className={`space-y-6 transition-opacity ${busy ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Monthly payroll, all four", value: compactMoney(plan.monthly_payroll_pkr), icon: "wallet" },
              { label: "First two hires per month", value: compactMoney(plan.first_hires_monthly_pkr), icon: "users" },
              { label: "Your starting budget", value: compactMoney(plan.budget_pkr), icon: "layers" },
              { label: "Months the budget covers", value: `${plan.months_covered_by_budget}`, icon: "clock", warn: plan.months_covered_by_budget < 6 },
            ].map((s, i) => (
              <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card flex items-center gap-3.5 p-4">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-white ${s.warn ? "bg-gradient-to-br from-[#ff9f0a] to-[#ff375f]" : "bg-gradient-to-br from-accent to-[var(--accent-2)]"}`}><Icon name={s.icon} size={18} /></span>
                <div><div className="tabular text-[22px] font-light leading-none text-ink">{s.value}</div><div className="mt-1 text-[12px] text-ink-3">{s.label}</div></div>
              </motion.div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {plan.roles.map((r, i) => (
              <motion.section key={r.key} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07 }} className="card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tabular flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-accent to-[var(--accent-2)] text-[11.5px] font-medium text-white">{i + 1}</span>
                      <h3 className="text-[16px] font-medium tracking-tight text-ink">{r.title}</h3>
                    </div>
                    <p className="mt-1 text-[13px] text-ink-2">{r.why}</p>
                  </div>
                  <Badge tone="info">Month {r.hire_month}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-3">
                  <span>{r.seniority}</span><span>~{compactMoney(r.monthly_cost_pkr)}/mo</span><span>Equity {r.equity_range}</span>
                </div>
                <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
                  {r.candidates.map((c) => {
                    const full = byId.get(c.talent_id);
                    const mail = full?.details.email;
                    return (
                      <li key={c.talent_id} className="flex items-center gap-3 px-3.5 py-3">
                        <Avatar name={c.name} size={34} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13.5px] font-medium text-ink">{c.name}</span>
                            {c.synthetic && <SimulatedBadge />}
                            {c.same_city && <Badge tone="positive">Same city</Badge>}
                          </div>
                          <div className="truncate text-[12px] text-ink-3">{c.headline}{c.location ? ` · ${c.location}` : ""}{c.monthly_rate_pkr ? ` · ${compactMoney(c.monthly_rate_pkr)}/mo` : ""}</div>
                        </div>
                        <div className="text-right">
                          <div className="tabular text-[15px] font-medium" style={{ color: fitColor(c.match) }}>{c.match}%</div>
                          <div className="text-[10.5px] text-ink-3">match</div>
                        </div>
                        {mail && !c.synthetic && (
                          <a className="btn btn-ghost btn-sm" aria-label={`Email ${c.name}`} href={`mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent(`${r.title} role at ${plan.startup}`)}`}><Icon name="mail" size={14} /></a>
                        )}
                      </li>
                    );
                  })}
                  {!r.candidates.length && <li className="px-3.5 py-3 text-[12.5px] text-ink-3">No one in the network fits yet.</li>}
                </ul>
              </motion.section>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <section className="card p-5">
              <h3 className="text-[15px] font-medium text-ink">Suggested equity split</h3>
              <div className="mt-4 flex h-4 overflow-hidden rounded-full">
                {plan.equity.map((e, i) => (
                  <motion.span key={e.label} initial={{ width: 0 }} animate={{ width: `${e.pct}%` }} transition={{ duration: 0.9, delay: 0.1 * i }} style={{ background: EQUITY_COLORS[i % 3] }} />
                ))}
              </div>
              <ul className="mt-4 space-y-2">
                {plan.equity.map((e, i) => (
                  <li key={e.label} className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-2 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: EQUITY_COLORS[i % 3] }} />{e.label}</span>
                    <span className="tabular font-medium text-ink">{e.pct.toFixed(1)}%</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card p-5">
              <h3 className="text-[15px] font-medium text-ink">Hiring advice</h3>
              <ul className="mt-3 space-y-2.5">
                {plan.advice.map((a) => <li key={a} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-2"><Icon name="lightbulb" size={15} className="mt-0.5 shrink-0 text-accent-text" />{a}</li>)}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
