"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { homeFor, useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { fetchProfile, updateProfile, type UserProfile } from "@/lib/profile";
import {
  AVAILABILITY, COMPANY_STAGES, EXPERIENCE, FIRM_TYPES, INVESTOR_CATEGORIES, SECTORS, SKILL_SUGGESTIONS, STAGES, TICKETS, categoryOf,
} from "@/lib/taxonomy";
import { Avatar, Field, Icon, Logo, Notice, Spinner } from "@/components/ui";

type Role = "entrepreneur" | "investor" | "team";

const ROLES: { value: Role; title: string; tag: string; icon: string; blurb: string; gets: string[]; grad: string }[] = [
  {
    value: "entrepreneur", title: "I’m making a decision", tag: "Founder", icon: "lightbulb",
    blurb: "Test an idea, plan the money and get in front of investors.",
    gets: ["Feasibility verdict, live model and pitch deck", "Simulated investor pitches", "Team builder and decision lab"],
    grad: "from-[#0a84ff] to-[#5e5ce6]",
  },
  {
    value: "investor", title: "I invest", tag: "Investor", icon: "briefcase",
    blurb: "Apps, capital markets, fintech, real assets or debt: see deals that fit your thesis.",
    gets: ["Deal flow scored against your thesis", "Founder intro inbox", "A public profile founders can pitch"],
    grad: "from-[#30d158] to-[#0a84ff]",
  },
  {
    value: "team", title: "I want to join a startup", tag: "Talent", icon: "users",
    blurb: "Get matched with founders who need your skills.",
    gets: ["A profile founders can search", "Automatic role matching", "Direct contact from founders"],
    grad: "from-[#ff9f0a] to-[#ff375f]",
  },
];

const STEPS = ["Your role", "About you", "Your details", "All set"];

interface Form extends UserProfile {
  // Investor
  firm_type: string;
  ticket_size: string;
  category: string;
  stages: string[];
  focus_sectors: string[];
  thesis: string;
  // Talent
  headline: string;
  skills: string[];
  experience_level: string;
  availability: string;
}

const EMPTY: Form = {
  full_name: "", title: "", company: "", company_stage: COMPANY_STAGES[0], sector: SECTORS[0], city: "", country: "Pakistan",
  linkedin: "", website: "", phone: "", bio: "", goal: "",
  firm_type: FIRM_TYPES[0], ticket_size: TICKETS[1], category: "apps", stages: ["Pre-seed", "Seed"], focus_sectors: [], thesis: "",
  headline: "", skills: [], experience_level: EXPERIENCE[2], availability: AVAILABILITY[1],
};

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={on} onClick={onClick}>
      {on && <Icon name="check" size={12} />} {children}
    </button>
  );
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Live preview of the profile being built. */
function PreviewCard({ role, form, email }: { role: Role; form: Form; email: string }) {
  const r = ROLES.find((x) => x.value === role)!;
  const name = form.full_name?.trim() || email.split("@")[0] || "You";
  const sub =
    role === "investor"
      ? [form.title, form.company].filter(Boolean).join(" · ") || "Your firm"
      : role === "team"
        ? form.headline || "Your headline"
        : [form.title || "Founder", form.company].filter(Boolean).join(" · ");
  const tags =
    role === "investor"
      ? [categoryOf(form.category).label, form.ticket_size, ...form.stages.slice(0, 2)]
      : role === "team"
        ? form.skills.slice(0, 4)
        : [form.sector, form.company_stage].filter(Boolean) as string[];
  return (
    <motion.div layout className="card card-featured overflow-hidden p-0">
      <div className={`h-20 bg-gradient-to-br ${r.grad} gradient-pan relative`}>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(255,255,255,0.35),transparent_60%)]" />
        <span className="absolute right-4 top-3 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur">{r.tag}</span>
      </div>
      <div className="-mt-8 px-5 pb-5">
        <div className="inline-block rounded-full ring-4 ring-[var(--surface)]">
          <Avatar name={name} size={56} />
        </div>
        <div className="mt-2 text-[17px] font-medium tracking-tight text-ink">{name}</div>
        <div className="text-[13px] text-ink-2">{sub}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-3">
          {form.city && <span className="inline-flex items-center gap-1"><Icon name="pin" size={12} /> {form.city}{form.country ? `, ${form.country}` : ""}</span>}
          {form.linkedin && <span className="inline-flex items-center gap-1"><Icon name="linkedin" size={12} /> LinkedIn</span>}
        </div>
        {tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((t) => <span key={t} className="rounded-full bg-surface-2 px-2.5 py-1 text-[11.5px] text-ink-2">{t}</span>)}
          </div>
        )}
        {(form.bio || form.thesis) && <p className="mt-3 line-clamp-3 text-[12.5px] leading-relaxed text-ink-2">{role === "investor" ? form.thesis || form.bio : form.bio}</p>}
      </div>
    </motion.div>
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isLoading, setUserRole, logoutUser } = useAuth();
  const email = user?.email || "";
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [role, setRole] = useState<Role>("entrepreneur");
  const [form, setForm] = useState<Form>(EMPTY);
  const [skillDraft, setSkillDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!user) return void router.replace("/login");
    if (user.role) setRole(user.role as Role);
    fetchProfile(user.email)
      .then((p) => setForm((f) => ({ ...f, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) })))
      .catch(() => {});
  }, [isLoading, user, router]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const problem = useMemo(() => {
    if (step === 1) {
      if ((form.full_name || "").trim().length < 2) return "Add your full name.";
      if ((form.city || "").trim().length < 2) return "Add your city.";
    }
    if (step === 2) {
      if (role === "investor" && (form.company || "").trim().length < 2) return "Add your firm or syndicate name (or “Independent”).";
      if (role === "team" && (form.headline || "").trim().length < 2) return "Add a one-line headline.";
      if (role === "team" && form.skills.length === 0) return "Add at least one skill.";
    }
    return null;
  }, [step, form, role]);

  const go = (n: number) => {
    setError(null);
    setDir(n > step ? 1 : -1);
    setStep(n);
  };

  const next = () => {
    if (problem) return setError(problem);
    if (step === 2) return finish();
    go(step + 1);
  };

  const addSkill = (s: string) => {
    const v = s.trim();
    if (!v || form.skills.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    setForm((f) => ({ ...f, skills: [...f.skills, v].slice(0, 15) }));
    setSkillDraft("");
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const sector = role === "investor" ? categoryOf(form.category).label : role === "team" ? form.skills.slice(0, 3).join(", ") : form.sector;
      await updateProfile(email, {
        full_name: form.full_name, title: role === "team" ? form.headline : form.title, company: form.company,
        company_stage: role === "entrepreneur" ? form.company_stage : undefined, sector, city: form.city, country: form.country,
        linkedin: form.linkedin, website: form.website, phone: form.phone, bio: role === "investor" ? form.thesis || form.bio : form.bio,
        goal: form.goal, onboarded: true,
      });
      await setUserRole(role);
      const location = [form.city, form.country].filter(Boolean).join(", ");
      if (role === "investor") {
        await api("/portal/investor/register", {
          body: {
            business_name: form.company, investor_name: form.full_name, firm_type: form.firm_type, ticket_size: form.ticket_size,
            focus_sectors: form.focus_sectors.length ? form.focus_sectors : SECTORS.slice(0, 2), location, team: [form.full_name],
            email, thesis: form.thesis, website: form.website || form.linkedin, category: form.category, stage: form.stages,
          },
        });
      } else if (role === "team") {
        await api("/portal/team/register", {
          body: {
            name: form.full_name, primary_skills: form.skills, headline: form.headline, location, experience_level: form.experience_level,
            availability: form.availability, email, bio: form.bio, portfolio_url: form.website || form.linkedin,
          },
        });
      }
      go(3);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn’t save your profile. Check the details and try again.");
    } finally {
      setBusy(false);
    }
  };

  const variants = {
    enter: (d: number) => ({ opacity: 0, x: d * 40, filter: "blur(6px)" }),
    center: { opacity: 1, x: 0, filter: "blur(0px)" },
    exit: (d: number) => ({ opacity: 0, x: d * -40, filter: "blur(6px)" }),
  };

  return (
    <div className="relative min-h-screen">
      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2.5">
          <Logo size={30} animated />
          <span className="text-[15px] font-semibold tracking-tight">Startup <span className="text-gradient">Oracle</span></span>
        </div>
        <button onClick={logoutUser} className="btn btn-ghost btn-sm"><Icon name="logout" size={15} /> Sign out</button>
      </header>

      <main className="page relative z-10 pb-16">
        {/* Progress */}
        <div className="mx-auto mb-10 flex max-w-3xl items-center gap-2">
          {STEPS.map((s, i) => (
            <React.Fragment key={s}>
              <button
                type="button"
                disabled={i >= step || step === 3}
                onClick={() => go(i)}
                className={`flex items-center gap-2 whitespace-nowrap text-[12.5px] font-medium transition-colors ${i <= step ? "text-ink" : "text-ink-3"}`}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] transition-all ${
                  i < step ? "bg-gradient-to-br from-accent to-[var(--accent-2)] text-white" : i === step ? "ring-2 ring-accent text-accent-text" : "bg-surface-2 text-ink-3"
                }`}>
                  {i < step ? <Icon name="check" size={12} /> : i + 1}
                </span>
                <span className="hidden sm:inline">{s}</span>
              </button>
              {i < STEPS.length - 1 && (
                <span className="relative h-px flex-1 overflow-hidden bg-line">
                  <motion.span className="absolute inset-y-0 left-0 bg-gradient-to-r from-accent to-[var(--accent-2)]" initial={false} animate={{ width: i < step ? "100%" : "0%" }} transition={{ duration: 0.5 }} />
                </span>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className={`mx-auto grid grid-cols-1 gap-8 ${step === 0 || step === 3 ? "max-w-6xl" : "max-w-6xl lg:grid-cols-[minmax(0,1fr)_360px]"}`}>
          <AnimatePresence mode="wait" custom={dir}>
            <motion.section
              key={step}
              custom={dir}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {step === 0 && (
                <div>
                  <div className="text-center">
                    <div className="eyebrow uppercase tracking-[0.1em]">Welcome{form.full_name ? `, ${form.full_name.split(" ")[0]}` : ""}</div>
                    <h1 className="font-display mt-3 text-[36px] text-ink sm:text-[48px]">How will you use <span className="text-gradient">Startup Oracle</span>?</h1>
                    <p className="mx-auto mt-2 max-w-xl text-[15px] text-ink-2">Pick the workspace that fits. You can switch at any time in Settings.</p>
                  </div>
                  <div role="radiogroup" aria-label="Choose your role" className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
                    {ROLES.map((r, idx) => {
                      const active = role === r.value;
                      return (
                        <motion.button
                          key={r.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          initial={{ opacity: 0, y: 24 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.08 * idx, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
                          whileHover={{ y: -4 }}
                          onClick={() => setRole(r.value)}
                          onDoubleClick={() => go(1)}
                          className={`card group flex flex-col overflow-hidden p-0 text-left ${active ? "card-featured ring-2 ring-accent" : ""}`}
                        >
                          <div className={`relative h-28 bg-gradient-to-br ${r.grad} ${active ? "gradient-pan" : "opacity-80"}`}>
                            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_0%,rgba(255,255,255,0.4),transparent_60%)]" />
                            <span className="absolute bottom-4 left-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 text-white backdrop-blur-md">
                              <Icon name={r.icon} size={24} />
                            </span>
                            <span className={`absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white/80 ${active ? "bg-white text-accent" : ""}`}>
                              {active && <Icon name="check" size={13} />}
                            </span>
                          </div>
                          <div className="flex flex-1 flex-col p-6">
                            <div className="text-[12px] font-medium uppercase tracking-[0.08em] text-ink-3">{r.tag}</div>
                            <h2 className="mt-1 text-[19px] font-medium tracking-tight text-ink">{r.title}</h2>
                            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{r.blurb}</p>
                            <ul className="mt-5 space-y-2 border-t border-line pt-4">
                              {r.gets.map((g) => (
                                <li key={g} className="flex gap-2 text-[13px] text-ink-2"><Icon name="check" size={14} className="mt-0.5 shrink-0 text-positive" /> {g}</li>
                              ))}
                            </ul>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="card p-6 sm:p-8">
                  <div className="eyebrow uppercase tracking-[0.1em]">Step 2 of 3</div>
                  <h1 className="font-display mt-2 text-[30px] text-ink sm:text-[36px]">Tell us about you</h1>
                  <p className="mt-1 text-[14px] text-ink-2">This fills your profile, investor intros and listings, so you never type it twice.</p>
                  <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Full name" htmlFor="o-name"><input id="o-name" className="field" value={form.full_name} onChange={set("full_name")} placeholder="Sara Khan" autoFocus /></Field>
                    <Field label={role === "team" ? "Current title" : "Your title"} htmlFor="o-title" optional>
                      <input id="o-title" className="field" value={form.title} onChange={set("title")} placeholder={role === "investor" ? "Partner" : role === "team" ? "Product designer" : "Founder & CEO"} />
                    </Field>
                    <Field label="City" htmlFor="o-city"><input id="o-city" className="field" value={form.city} onChange={set("city")} placeholder="Lahore" /></Field>
                    <Field label="Country" htmlFor="o-country" optional><input id="o-country" className="field" value={form.country} onChange={set("country")} /></Field>
                    <Field label="LinkedIn" htmlFor="o-li" optional><input id="o-li" className="field" value={form.linkedin} onChange={set("linkedin")} placeholder="linkedin.com/in/you" /></Field>
                    <Field label="Phone" htmlFor="o-phone" optional><input id="o-phone" className="field" value={form.phone} onChange={set("phone")} placeholder="+92 300 0000000" inputMode="tel" /></Field>
                    <div className="sm:col-span-2">
                      <Field label="Short bio" htmlFor="o-bio" optional>
                        <textarea id="o-bio" className="field min-h-[88px]" value={form.bio} onChange={set("bio")} maxLength={600} placeholder="Two lines on what you’ve done and what you care about." />
                      </Field>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && role === "entrepreneur" && (
                <div className="card p-6 sm:p-8">
                  <div className="eyebrow uppercase tracking-[0.1em]">Step 3 of 3</div>
                  <h1 className="font-display mt-2 text-[30px] text-ink sm:text-[36px]">Your company</h1>
                  <p className="mt-1 text-[14px] text-ink-2">No company yet? Leave the name blank: you can still analyse ideas.</p>
                  <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Company or project name" htmlFor="o-co" optional><input id="o-co" className="field" value={form.company} onChange={set("company")} placeholder="ClinicQ" /></Field>
                    <Field label="Website" htmlFor="o-web" optional><input id="o-web" className="field" value={form.website} onChange={set("website")} placeholder="clinicq.pk" /></Field>
                    <Field label="Sector" htmlFor="o-sector"><select id="o-sector" className="field" value={form.sector} onChange={set("sector")}>{SECTORS.map((s) => <option key={s}>{s}</option>)}</select></Field>
                    <Field label="Stage" htmlFor="o-stage"><select id="o-stage" className="field" value={form.company_stage} onChange={set("company_stage")}>{COMPANY_STAGES.map((s) => <option key={s}>{s}</option>)}</select></Field>
                    <div className="sm:col-span-2">
                      <Field label="What decision are you trying to make?" htmlFor="o-goal" optional hint="For example: “Should I quit my job to launch this?” or “Which of my two ideas should I build?”">
                        <textarea id="o-goal" className="field min-h-[80px]" value={form.goal} onChange={set("goal")} maxLength={400} />
                      </Field>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && role === "investor" && (
                <div className="card p-6 sm:p-8">
                  <div className="eyebrow uppercase tracking-[0.1em]">Step 3 of 3</div>
                  <h1 className="font-display mt-2 text-[30px] text-ink sm:text-[36px]">Your investment thesis</h1>
                  <p className="mt-1 text-[14px] text-ink-2">Founders see this profile. Deal flow is scored against it.</p>
                  <div className="mt-7 space-y-6">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field label="Firm or syndicate" htmlFor="o-firm"><input id="o-firm" className="field" value={form.company} onChange={set("company")} placeholder="Independent" /></Field>
                      <Field label="Investor type" htmlFor="o-type"><select id="o-type" className="field" value={form.firm_type} onChange={set("firm_type")}>{FIRM_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
                      <Field label="Typical cheque" htmlFor="o-ticket"><select id="o-ticket" className="field" value={form.ticket_size} onChange={set("ticket_size")}>{TICKETS.map((t) => <option key={t}>{t}</option>)}</select></Field>
                    </div>
                    <div>
                      <div className="mb-2 text-[13px] font-medium text-ink">What are you looking to get into?</div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {INVESTOR_CATEGORIES.map((c) => {
                          const on = form.category === c.key;
                          return (
                            <button key={c.key} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, category: c.key }))}
                              className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition-all ${on ? "border-accent bg-accent-soft ring-1 ring-accent" : "border-line hover:-translate-y-0.5 hover:border-line-strong"}`}>
                              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${on ? "bg-gradient-to-br from-accent to-[var(--accent-2)] text-white" : "bg-surface-2 text-ink-2"}`}><Icon name={c.icon} size={17} /></span>
                              <span><span className="block text-[13.5px] font-medium text-ink">{c.label}</span><span className="block text-[12px] leading-snug text-ink-3">{c.blurb}</span></span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="mb-2 text-[13px] font-medium text-ink">Stages</div>
                      <div className="flex flex-wrap gap-2">{STAGES.map((s) => <Chip key={s} on={form.stages.includes(s)} onClick={() => setForm((f) => ({ ...f, stages: toggle(f.stages, s) }))}>{s}</Chip>)}</div>
                    </div>
                    <div>
                      <div className="mb-2 text-[13px] font-medium text-ink">Focus sectors</div>
                      <div className="flex flex-wrap gap-2">{SECTORS.map((s) => <Chip key={s} on={form.focus_sectors.includes(s)} onClick={() => setForm((f) => ({ ...f, focus_sectors: toggle(f.focus_sectors, s).slice(0, 8) }))}>{s}</Chip>)}</div>
                    </div>
                    <Field label="Thesis" htmlFor="o-thesis" optional>
                      <textarea id="o-thesis" className="field min-h-[88px]" value={form.thesis} onChange={set("thesis")} maxLength={600} placeholder="What you back, and why." />
                    </Field>
                  </div>
                </div>
              )}

              {step === 2 && role === "team" && (
                <div className="card p-6 sm:p-8">
                  <div className="eyebrow uppercase tracking-[0.1em]">Step 3 of 3</div>
                  <h1 className="font-display mt-2 text-[30px] text-ink sm:text-[36px]">Your skills</h1>
                  <p className="mt-1 text-[14px] text-ink-2">Founders search by skill. We match you to roles in their team plans.</p>
                  <div className="mt-7 space-y-5">
                    <Field label="Headline" htmlFor="o-head"><input id="o-head" className="field" value={form.headline} onChange={set("headline")} placeholder="Flutter engineer who ships fintech apps" maxLength={140} /></Field>
                    <div>
                      <label htmlFor="o-skill" className="mb-1.5 block text-[13px] font-medium text-ink">Skills</label>
                      <div className="field flex min-h-[46px] flex-wrap items-center gap-1.5 !py-1.5">
                        {form.skills.map((s) => (
                          <span key={s} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[12.5px] text-accent-text">
                            {s}
                            <button type="button" aria-label={`Remove ${s}`} onClick={() => setForm((f) => ({ ...f, skills: f.skills.filter((x) => x !== s) }))}><Icon name="x" size={11} /></button>
                          </span>
                        ))}
                        <input id="o-skill" className="min-w-[120px] flex-1 bg-transparent text-[14px] outline-none" value={skillDraft} onChange={(e) => setSkillDraft(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addSkill(skillDraft); } }} placeholder={form.skills.length ? "Add another" : "Type a skill and press Enter"} />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {SKILL_SUGGESTIONS.filter((s) => !form.skills.includes(s)).slice(0, 12).map((s) => (
                          <button key={s} type="button" className="chip" onClick={() => addSkill(s)}><Icon name="plus" size={11} /> {s}</button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field label="Experience" htmlFor="o-exp"><select id="o-exp" className="field" value={form.experience_level} onChange={set("experience_level")}>{EXPERIENCE.map((x) => <option key={x}>{x}</option>)}</select></Field>
                      <Field label="Availability" htmlFor="o-av"><select id="o-av" className="field" value={form.availability} onChange={set("availability")}>{AVAILABILITY.map((x) => <option key={x}>{x}</option>)}</select></Field>
                      <Field label="Portfolio" htmlFor="o-port" optional><input id="o-port" className="field" value={form.website} onChange={set("website")} placeholder="github.com/you" /></Field>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="mx-auto max-w-xl py-6 text-center">
                  <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 180, damping: 14 }}
                    className="relative mx-auto flex h-28 w-28 items-center justify-center">
                    <span className="absolute inset-0 rounded-full bg-gradient-to-br from-accent to-[var(--accent-2)] opacity-30 blur-2xl" />
                    {[0, 1, 2].map((i) => (
                      <motion.span key={i} className="absolute inset-0 rounded-full border border-accent/40" initial={{ scale: 0.6, opacity: 0.8 }} animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.6 }} />
                    ))}
                    <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-accent to-[var(--accent-2)] text-white shadow-pop"><Icon name="check" size={36} /></span>
                  </motion.div>
                  <h1 className="font-display mt-8 text-[36px] text-ink sm:text-[44px]">You’re all set{form.full_name ? `, ${form.full_name.split(" ")[0]}` : ""}</h1>
                  <p className="mt-2 text-[15px] text-ink-2">
                    {role === "investor" ? "Your investor profile is live. Founders can find you, and your deal flow is ready." : role === "team" ? "Your talent profile is live. Founders’ team plans will surface you." : "Your workspace is ready. Describe an idea and get a verdict, a model and a deck."}
                  </p>
                  <div className="mx-auto mt-8 max-w-sm text-left"><PreviewCard role={role} form={form} email={email} /></div>
                  <button className="btn btn-primary btn-lg mt-8 min-w-[240px]" onClick={() => router.replace(homeFor(role))}>
                    Open my workspace <Icon name="arrowRight" size={16} />
                  </button>
                </div>
              )}
            </motion.section>
          </AnimatePresence>

          {(step === 1 || step === 2) && (
            <aside className="hidden lg:block">
              <div className="sticky top-8 space-y-3">
                <div className="text-[12px] font-medium uppercase tracking-[0.08em] text-ink-3">Live preview</div>
                <PreviewCard role={role} form={form} email={email} />
                <p className="text-[12px] leading-relaxed text-ink-3">Edit any of this later in Settings &amp; profile.</p>
              </div>
            </aside>
          )}
        </div>

        {step < 3 && (
          <div className="mx-auto mt-8 max-w-6xl">
            {error && <div className="mx-auto mb-4 max-w-md"><Notice tone="danger">{error}</Notice></div>}
            <div className={`flex items-center gap-3 ${step === 0 ? "justify-center" : "justify-between lg:pr-[392px]"}`}>
              {step > 0 && <button type="button" className="btn btn-secondary btn-lg" onClick={() => go(step - 1)}><Icon name="arrowLeft" size={16} /> Back</button>}
              <button type="button" className="btn btn-primary btn-lg min-w-[220px]" onClick={next} disabled={busy || !user}>
                {busy && <Spinner size={16} />} {step === 2 ? "Finish setup" : "Continue"} <Icon name="arrowRight" size={16} />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
