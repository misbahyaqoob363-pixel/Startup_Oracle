"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { homeFor, useAuth } from "@/context/AuthContext";
import { API_BASE, ApiError, WALKTHROUGH_URL, getServerStatus, type ServerStatus } from "@/lib/api";
import { fetchProfile, getProfile, updateProfile, type UserProfile } from "@/lib/profile";
import { COMPANY_STAGES, SECTORS } from "@/lib/taxonomy";
import { googleSignInEnabled } from "@/lib/supabase";
import { Avatar, Badge, Field, Icon, Modal, Notice, PageHeader, Spinner, useToast } from "@/components/ui";

type Theme = "light" | "dark" | "system";
type Role = "entrepreneur" | "investor" | "team";

const ROLE_LABEL: Record<Role, string> = { entrepreneur: "Founder", investor: "Investor", team: "Talent" };

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-8 first:border-0 first:pt-0 md:grid-cols-[260px_minmax(0,1fr)] md:gap-12">
      <div>
        <h2 className="text-[15px] font-medium text-ink">{title}</h2>
        {description && <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{description}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { user, role, setUserRole, logoutUser } = useAuth();
  const email = user?.email || "";
  const [profile, setProfile] = useState<UserProfile>({});
  const [saving, setSaving] = useState(false);
  const [theme, setTheme] = useState<Theme>("system");
  const [server, setServer] = useState<ServerStatus | null | "down">(null);
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (email) {
      setProfile(getProfile(email));
      fetchProfile(email).then(setProfile).catch(() => {});
    }
    setTheme((localStorage.getItem("so-theme") as Theme) || "system");
    getServerStatus().then(setServer).catch(() => setServer("down"));
  }, [email]);

  const applyTheme = (t: Theme) => {
    setTheme(t);
    const resolved = t === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t;
    document.documentElement.setAttribute("data-theme", resolved);
    if (t === "system") localStorage.removeItem("so-theme");
    else localStorage.setItem("so-theme", t);
    window.dispatchEvent(new Event("so-theme-changed"));
  };

  const saveProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      setProfile(await updateProfile(email, { ...profile, onboarded: true }));
      toast("Profile saved", "positive");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn’t save your profile", "danger");
    } finally {
      setSaving(false);
    }
  };
  const setP = (k: keyof UserProfile) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setProfile((p) => ({ ...p, [k]: e.target.value }));

  const changeRole = async () => {
    if (!pendingRole) return;
    setRoleBusy(true);
    try {
      await setUserRole(pendingRole);
      toast(`Switched to the ${ROLE_LABEL[pendingRole]} workspace`, "positive");
      setPendingRole(null);
      router.push(homeFor(pendingRole));
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn’t switch roles", "danger");
    } finally {
      setRoleBusy(false);
    }
  };

  const clearLocal = () => {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("so_") && k !== "so_session")
      .forEach((k) => localStorage.removeItem(k));
    window.dispatchEvent(new Event("so-reports-changed"));
    setConfirmClear(false);
    toast("Local data cleared. Saved reports reload from the server.");
  };

  const caps = server && server !== "down" ? server.capabilities : undefined;

  return (
    <main className="page py-8 lg:py-10">
      <PageHeader eyebrow="Settings" title="Settings" description="Your profile, appearance and account." />

      <div className="card mt-8 p-6 sm:p-8">
        <Section title="Profile" description="Pre-fills investor intros, listings and your talent or investor profile. Saved to your account.">
          <form onSubmit={saveProfileForm} className="space-y-5">
            <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface-2/50 p-4">
              <Avatar name={profile.full_name || email} size={52} />
              <div className="min-w-0">
                <div className="truncate text-[16px] font-medium text-ink">{profile.full_name || "Add your name"}</div>
                <div className="truncate text-[13px] text-ink-3">{[profile.title, profile.company, profile.city].filter(Boolean).join(" · ") || email}</div>
              </div>
              {profile.updated_at && <div className="ml-auto hidden text-[12px] text-ink-3 sm:block">Updated {new Date(profile.updated_at).toLocaleDateString()}</div>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Full name" htmlFor="p-name"><input id="p-name" className="field" value={profile.full_name || ""} onChange={setP("full_name")} /></Field>
              <Field label="Title" htmlFor="p-title" optional><input id="p-title" className="field" value={profile.title || ""} onChange={setP("title")} placeholder="Founder & CEO" /></Field>
              <Field label={role === "investor" ? "Firm" : "Company"} htmlFor="p-company" optional><input id="p-company" className="field" value={profile.company || ""} onChange={setP("company")} /></Field>
              {role !== "investor" && role !== "team" && (
                <>
                  <Field label="Company stage" htmlFor="p-stage" optional>
                    <select id="p-stage" className="field" value={profile.company_stage || ""} onChange={setP("company_stage")}>
                      <option value="">Not set</option>{COMPANY_STAGES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </Field>
                  <Field label="Sector" htmlFor="p-sector" optional>
                    <select id="p-sector" className="field" value={profile.sector || ""} onChange={setP("sector")}>
                      <option value="">Not set</option>{SECTORS.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </Field>
                </>
              )}
              <Field label="City" htmlFor="p-city" optional><input id="p-city" className="field" value={profile.city || ""} onChange={setP("city")} /></Field>
              <Field label="Country" htmlFor="p-country" optional><input id="p-country" className="field" value={profile.country || ""} onChange={setP("country")} /></Field>
              <Field label="LinkedIn" htmlFor="p-li" optional><input id="p-li" className="field" value={profile.linkedin || ""} onChange={setP("linkedin")} placeholder="linkedin.com/in/you" /></Field>
              <Field label="Website" htmlFor="p-web" optional><input id="p-web" className="field" value={profile.website || ""} onChange={setP("website")} /></Field>
              <Field label="Phone" htmlFor="p-phone" optional><input id="p-phone" className="field" value={profile.phone || ""} onChange={setP("phone")} inputMode="tel" /></Field>
            </div>
            <Field label="Bio" htmlFor="p-bio" optional><textarea id="p-bio" className="field min-h-[80px]" value={profile.bio || ""} onChange={setP("bio")} maxLength={600} /></Field>
            {role !== "investor" && role !== "team" && (
              <Field label="The decision you’re working on" htmlFor="p-goal" optional><textarea id="p-goal" className="field min-h-[64px]" value={profile.goal || ""} onChange={setP("goal")} maxLength={400} /></Field>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn btn-primary" disabled={saving}>{saving && <Spinner size={15} />} Save profile</button>
              {(role === "investor" || role === "team") && (
                <span className="text-[12.5px] text-ink-3">Your public {role === "investor" ? "investor" : "talent"} card is edited on the {role === "investor" ? "Investors" : "Talent"} page.</span>
              )}
            </div>
          </form>
        </Section>

        <Section title="Appearance" description="Choose a theme or follow your device.">
          <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Theme">
            {(["light", "dark", "system"] as Theme[]).map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={theme === t}
                onClick={() => applyTheme(t)}
                className={`rounded-2xl border p-3 text-left transition-all ${theme === t ? "border-accent ring-1 ring-accent" : "border-line hover:-translate-y-0.5 hover:border-line-strong"}`}
              >
                <div className={`relative h-16 overflow-hidden rounded-xl border border-line ${t === "light" ? "bg-[#f5f5f7]" : t === "dark" ? "bg-[#0b0b0d]" : "bg-[linear-gradient(105deg,#f5f5f7_50%,#0b0b0d_50%)]"}`}>
                  <span className={`absolute left-2 top-2 bottom-2 w-6 rounded-md ${t === "dark" ? "bg-white/10" : "bg-black/[0.06]"}`} />
                  <span className={`absolute left-10 right-3 top-2.5 h-2 rounded-full ${t === "dark" ? "bg-white/20" : "bg-black/10"}`} />
                  <span className="absolute bottom-2.5 left-10 h-3 w-10 rounded-full bg-[#0a84ff]" />
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[13px] font-medium capitalize text-ink">
                  <Icon name={t === "light" ? "sun" : t === "dark" ? "moon" : "sliders"} size={14} /> {t}
                </div>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Account" description="Your workspace changes with your role. Your reports and profiles are kept when you switch.">
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
              <div>
                <div className="text-[12.5px] text-ink-3">Signed in as</div>
                <div className="text-[14px] font-medium text-ink">{email}</div>
              </div>
              <Badge tone="info">{ROLE_LABEL[(role || "entrepreneur") as Role]}</Badge>
            </div>
            <div>
              <div className="mb-2 text-[13px] font-medium text-ink">Switch workspace</div>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                  <button key={r} className="btn btn-secondary btn-sm" disabled={r === role} onClick={() => setPendingRole(r)}>
                    {ROLE_LABEL[r]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <button className="btn btn-secondary btn-sm" onClick={() => setConfirmClear(true)}><Icon name="trash" size={14} /> Clear data on this device</button>
              <button className="btn btn-ghost btn-sm text-danger" onClick={logoutUser}><Icon name="logout" size={14} /> Sign out</button>
            </div>
          </div>
        </Section>

        <Section title="Service status" description="What this server can do right now.">
          {server === null ? (
            <Spinner />
          ) : server === "down" ? (
            <Notice tone="danger" title="Server unreachable">Can’t reach {API_BASE}. Analyses and saving won’t work until it’s back.</Notice>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {[
                ["AI-written analysis", caps?.llm, "Reports use a language model for the business plan and risks.", "Reports use the built-in sector playbooks instead of an AI model."],
                ["Live web research", caps?.live_research, "Recent sources are pulled in for each analysis.", "Analyses use the built-in dataset only."],
                ["Cloud database", caps?.supabase, "Data is mirrored to Supabase.", "Data is stored in the server’s local database."],
                ["Google sign-in", googleSignInEnabled, "Available on the sign-in page.", "Email and password only."],
              ].map(([label, on, yes, no]) => (
                <li key={String(label)} className="flex items-start justify-between gap-4 px-4 py-3">
                  <div>
                    <div className="text-[13.5px] font-medium text-ink">{label}</div>
                    <div className="text-[12.5px] text-ink-3">{on ? yes : no}</div>
                  </div>
                  <Badge tone={on ? "positive" : "neutral"} dot>{on ? "On" : "Off"}</Badge>
                </li>
              ))}
              <li className="px-4 py-3 text-[12px] text-ink-3">API {API_BASE} · version {server.version}</li>
            </ul>
          )}
        </Section>

        <Section title="How Startup Oracle works" description="An interactive tour of the system: the analysis pipeline, the feasibility formula, every API endpoint and how to run it.">
          <a href={WALKTHROUGH_URL} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
            <Icon name="layers" size={16} /> Open the system walkthrough <Icon name="external" size={14} />
          </a>
          <p className="mt-2 text-[12.5px] text-ink-3">Opens in a new tab.</p>
        </Section>
      </div>

      <Modal
        open={!!pendingRole}
        onClose={() => setPendingRole(null)}
        title={pendingRole ? `Switch to the ${ROLE_LABEL[pendingRole]} workspace?` : ""}
        description="Navigation and your home page will change. Nothing is deleted."
        size="sm"
        footer={<><button className="btn btn-secondary" onClick={() => setPendingRole(null)}>Cancel</button><button className="btn btn-primary" onClick={changeRole} disabled={roleBusy}>{roleBusy && <Spinner size={15} />} Switch</button></>}
      >
        <p className="text-[13px] text-ink-2">You can switch back at any time from Settings.</p>
      </Modal>

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear data on this device?"
        description="Removes cached reports, action-plan checkmarks, decision-lab runs and your local profile from this browser."
        size="sm"
        footer={<><button className="btn btn-secondary" onClick={() => setConfirmClear(false)}>Cancel</button><button className="btn btn-danger" onClick={clearLocal}>Clear</button></>}
      >
        <p className="text-[13px] text-ink-2">Reports saved to your account stay on the server and reload next time.</p>
      </Modal>
    </main>
  );
}
