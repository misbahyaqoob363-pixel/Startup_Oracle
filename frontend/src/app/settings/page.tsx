// frontend/src/app/settings/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import ThemeToggle from "@/components/ThemeToggle";
import { IdeaAnalysisReport } from "@/types";

interface UserProfileData {
  name: string;
  email: string;
  title: string;
  location: string;
  avatar_url: string;
  bio: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, role, isLoading: isAuthLoading, logoutUser } = useAuth();
  const [activeTab, setActiveTab] = useState<"ideas" | "profile">("ideas");
  const [savedReports, setSavedReports] = useState<IdeaAnalysisReport[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState(false);

  // Profile Edit State
  const [profile, setProfile] = useState<UserProfileData>({
    name: "",
    email: "",
    title: "",
    location: "Pakistan",
    avatar_url: "",
    bio: "",
  });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveSuccess, setProfileSaveSuccess] = useState(false);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  // Load User Profile & Reports
  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push("/login");
      return;
    }

    if (user?.email) {
      const email = user.email.toLowerCase();
      // Load cached profile
      const localProfile = localStorage.getItem(`oracle_profile_${email}`);
      if (localProfile) {
        try {
          setProfile(JSON.parse(localProfile));
        } catch {}
      } else {
        setProfile({
          name: email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          email: email,
          title: role === "investor" ? "Angel Investor" : role === "team" ? "Startup Operator" : "Founder",
          location: "Pakistan",
          avatar_url: localStorage.getItem(`oracle_avatar_${email}`) || "",
          bio: "Building and backing visionary ventures across regional markets.",
        });
      }

      // Fetch saved reports from API and localStorage
      fetchReports(email);
    }
  }, [user, isAuthLoading, role, router]);

  const fetchReports = async (email: string) => {
    setIsLoadingReports(true);
    let list: IdeaAnalysisReport[] = [];

    // 1. Fetch from localStorage first
    try {
      const localKey = `oracle_saved_reports_${email}`;
      const savedLocal = localStorage.getItem(localKey);
      if (savedLocal) {
        list = JSON.parse(savedLocal);
      }
      
      const singleReport = localStorage.getItem(`oracle_report_${email}`);
      if (singleReport) {
        const parsed = JSON.parse(singleReport);
        if (parsed?.name && !list.some((r) => r.name === parsed.name)) {
          list.unshift(parsed);
        }
      }
    } catch {}

    // 2. Fetch from backend
    try {
      const res = await fetch(`${API_BASE}/predict/user-reports?email=${encodeURIComponent(email)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.reports)) {
          const seenNames = new Set(list.map((r) => r.name));
          for (const rep of data.reports) {
            if (rep?.name && !seenNames.has(rep.name)) {
              seenNames.add(rep.name);
              list.push(rep);
            }
          }
        }
      }
    } catch {}

    setSavedReports(list);
    setIsLoadingReports(false);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.email) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setProfile((prev) => ({ ...prev, avatar_url: result }));
      localStorage.setItem(`oracle_avatar_${user.email.toLowerCase()}`, result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;

    setIsSavingProfile(true);
    const email = user.email.toLowerCase();
    localStorage.setItem(`oracle_profile_${email}`, JSON.stringify(profile));
    if (profile.avatar_url) {
      localStorage.setItem(`oracle_avatar_${email}`, profile.avatar_url);
    }

    setTimeout(() => {
      setIsSavingProfile(false);
      setProfileSaveSuccess(true);
      setTimeout(() => setProfileSaveSuccess(false), 2500);
    }, 400);
  };

  const openReport = (rep: IdeaAnalysisReport) => {
    if (!user?.email) return;
    const email = user.email.toLowerCase();
    localStorage.setItem(`oracle_report_${email}`, JSON.stringify(rep));
    localStorage.setItem("latest_oracle_report", JSON.stringify(rep));
    localStorage.setItem("latest_oracle_report_user", email);
    router.push("/analysis");
  };

  return (
    <div className="min-h-screen flex flex-col font-sans w-full items-center" style={{ color: "var(--text)" }}>
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-8 space-y-6">
        
        {/* Header Banner */}
        <div
          className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4 shadow-xl rise"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-widest font-bold" style={{ color: "var(--accent-text)" }}>
                ACCOUNT & VENTURE PREFERENCES
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: "var(--text)" }}>
                Platform Settings
              </h1>
              <p className="text-xs sm:text-sm" style={{ color: "var(--muted)" }}>
                Manage your user profile, personal avatar, and review all saved startup feasibility analyses.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                onClick={logoutUser}
                className="px-4 py-2 border rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                style={{ borderColor: "var(--danger)", color: "var(--danger)", background: "var(--danger-soft)" }}
              >
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Navigation Pill Switcher */}
          <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            <button
              onClick={() => setActiveTab("ideas")}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold font-mono transition cursor-pointer ${
                activeTab === "ideas" ? "gradient-mint-btn shadow-md" : "glass-panel-interactive border"
              }`}
              style={{
                color: activeTab === "ideas" ? "var(--on-accent)" : "var(--text)",
                borderColor: "var(--border)",
              }}
            >
              📊 My Analyzed Ideas ({savedReports.length})
            </button>

            <button
              onClick={() => setActiveTab("profile")}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold font-mono transition cursor-pointer ${
                activeTab === "profile" ? "gradient-mint-btn shadow-md" : "glass-panel-interactive border"
              }`}
              style={{
                color: activeTab === "profile" ? "var(--on-accent)" : "var(--text)",
                borderColor: "var(--border)",
              }}
            >
              👤 My Profile
            </button>
          </div>
        </div>

        {/* TAB 1: MY ANALYZED IDEAS */}
        {activeTab === "ideas" && (
          <div className="space-y-4 rise">
            <div className="flex justify-between items-center px-1">
              <h2 className="text-sm font-bold uppercase tracking-wider font-mono" style={{ color: "var(--text)" }}>
                Saved Feasibility Analyses
              </h2>
              <Link
                href="/"
                className="text-xs font-bold transition hover:underline"
                style={{ color: "var(--accent-text)" }}
              >
                + Analyze New Idea
              </Link>
            </div>

            {isLoadingReports ? (
              <div className="p-12 text-center text-xs font-mono" style={{ color: "var(--muted)" }}>
                Loading saved reports...
              </div>
            ) : savedReports.length === 0 ? (
              <div
                className="glass-panel p-10 rounded-3xl text-center space-y-4 border shadow-sm"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="text-3xl block">📋</span>
                <div className="space-y-1">
                  <h3 className="text-base font-bold" style={{ color: "var(--text)" }}>No Analyzed Ideas Found</h3>
                  <p className="text-xs max-w-md mx-auto" style={{ color: "var(--muted)" }}>
                    Every startup idea you validate through the analysis engine will be permanently archived here for instant review.
                  </p>
                </div>
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 px-6 py-3 gradient-mint-btn font-extrabold rounded-xl text-xs transition cursor-pointer"
                >
                  <span>⚡ Analyze Your First Idea</span>
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savedReports.map((rep, idx) => {
                  const score = Math.round((rep.feasibility_score || rep.metrics?.feasibility_score || 0.5) * 100);
                  return (
                    <div
                      key={idx}
                      className="glass-panel-interactive rounded-2xl p-5 border space-y-3 flex flex-col justify-between"
                      style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            {rep.logo_url ? (
                              <img src={rep.logo_url} alt="" className="w-10 h-10 rounded-xl shadow-xs shrink-0" />
                            ) : (
                              <div
                                className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs"
                                style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
                              >
                                {rep.name.substring(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <h3 className="font-bold text-sm" style={{ color: "var(--text)" }}>{rep.name}</h3>
                              <span className="text-[11px] font-mono block truncate max-w-xs" style={{ color: "var(--muted)" }}>
                                {rep.detected_sector} · {rep.target_location || "Pakistan"}
                              </span>
                            </div>
                          </div>

                          <span
                            className="text-[11px] font-mono px-2.5 py-0.5 rounded-full font-bold border shrink-0"
                            style={{
                              color: score >= 65 ? "var(--success)" : score >= 45 ? "var(--warning)" : "var(--danger)",
                              background: score >= 65 ? "var(--success-soft)" : score >= 45 ? "var(--warning-soft)" : "var(--danger-soft)",
                              borderColor: score >= 65 ? "var(--success)" : score >= 45 ? "var(--warning)" : "var(--danger)",
                            }}
                          >
                            {score}% Viability
                          </span>
                        </div>

                        <p className="text-xs line-clamp-2" style={{ color: "var(--muted)" }}>
                          {rep.tagline || rep.plain_english_summary || "Full business plan and feasibility analysis."}
                        </p>
                      </div>

                      <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                        <span className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>
                          Break-even: {rep.metrics?.breakeven_months || "12 months"}
                        </span>
                        <button
                          onClick={() => openReport(rep)}
                          className="px-4 py-1.5 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
                        >
                          View Report →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MY PROFILE (WITH PICTURE UPLOAD & DETAILS EDIT) */}
        {activeTab === "profile" && (
          <form onSubmit={handleSaveProfile} className="space-y-6 rise">
            <div
              className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border shadow-xl"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 border-b pb-6" style={{ borderColor: "var(--border)" }}>
                {/* Avatar Display & Upload */}
                <div className="relative group shrink-0">
                  <div
                    className="w-24 h-24 rounded-2xl overflow-hidden flex items-center justify-center font-bold text-2xl border shadow-md relative"
                    style={{
                      background: "linear-gradient(135deg, var(--btn-from), var(--btn-to))",
                      borderColor: "var(--border)",
                      color: "var(--on-accent)",
                    }}
                  >
                    {profile.avatar_url ? (
                      <img src={profile.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <span>{profile.name.charAt(0).toUpperCase() || "U"}</span>
                    )}
                  </div>
                  <label
                    htmlFor="avatar-file-input"
                    className="absolute inset-0 bg-black/60 rounded-2xl opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center text-[10px] text-white font-mono cursor-pointer"
                  >
                    <span>📷 Upload</span>
                    <span>Photo</span>
                  </label>
                  <input
                    id="avatar-file-input"
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </div>

                <div className="space-y-1 text-center sm:text-left flex-1">
                  <h3 className="text-lg font-black" style={{ color: "var(--text)" }}>
                    {profile.name || "Your Name"}
                  </h3>
                  <p className="text-xs font-mono" style={{ color: "var(--accent-text)" }}>
                    {profile.title} · {profile.location}
                  </p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    {profile.email}
                  </p>
                  <p className="text-[11px] pt-1" style={{ color: "var(--muted)" }}>
                    Click on the profile photo to upload a custom image (JPG, PNG). Changes sync instantly across the side navigation.
                  </p>
                </div>
              </div>

              {/* Form Input Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                    className="w-full glass-input rounded-xl px-4 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Email Address</label>
                  <input
                    type="email"
                    disabled
                    value={profile.email}
                    className="w-full glass-input rounded-xl px-4 py-2.5 outline-none opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Headline / Title *</label>
                  <input
                    type="text"
                    required
                    value={profile.title}
                    onChange={(e) => setProfile({ ...profile, title: e.target.value })}
                    placeholder="e.g. Fintech Angel Investor / Co-founder"
                    className="w-full glass-input rounded-xl px-4 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Location *</label>
                  <input
                    type="text"
                    required
                    value={profile.location}
                    onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                    placeholder="e.g. Lahore / Islamabad"
                    className="w-full glass-input rounded-xl px-4 py-2.5 outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Professional Bio</label>
                  <textarea
                    rows={3}
                    value={profile.bio}
                    onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                    placeholder="Brief overview of your experience, sector interests, or background..."
                    className="w-full glass-input rounded-xl p-3 outline-none resize-none"
                  />
                </div>
              </div>

              {/* Save Feedback */}
              {profileSaveSuccess && (
                <div
                  className="p-3 border rounded-xl text-xs flex items-center gap-2"
                  style={{ background: "var(--success-soft)", borderColor: "var(--success)", color: "var(--success)" }}
                >
                  <span className="font-bold">✓</span>
                  <span>Profile updated successfully!</span>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-6 py-3 gradient-mint-btn font-extrabold rounded-xl text-xs transition cursor-pointer"
                >
                  {isSavingProfile ? "Saving Profile..." : "Save Profile Changes"}
                </button>
              </div>

            </div>
          </form>
        )}

      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-xs font-mono" style={{ color: "var(--muted)" }}>
        Startup Oracle System Settings · FYP 2026
      </footer>
    </div>
  );
}
