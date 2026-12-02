// frontend/src/app/team/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";

interface TalentDetail {
  headline: string;
  location: string;
  experience_level: string;
  availability: string;
  compatibility_score: number;
  email: string;
  bio?: string;
}

interface TalentSummaryItem {
  id: string;
  name: string;
  primary_skills: string[];
  compatibility_score?: number;
  is_recommended_match?: boolean;
  matched_skills?: string[];
  details: TalentDetail;
}

export default function TeamPortalPage() {
  const { user, role, logoutUser } = useAuth();
  const [talents, setTalents] = useState<TalentSummaryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // User's own registered talent profile (for 1-profile limit & Edit/Delete)
  const [myTalentProfile, setMyTalentProfile] = useState<TalentSummaryItem | null>(null);

  // Selected person for Detail Modal (when clicked from directory)
  const [selectedPerson, setSelectedPerson] = useState<TalentSummaryItem | null>(null);

  // Add / Edit Skill Profile Modal
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState("");
  const [skills, setSkills] = useState("");
  const [headline, setHeadline] = useState("");
  const [location, setLocation] = useState("Islamabad / Rawalpindi");
  const [experienceLevel, setExperienceLevel] = useState("Mid-Level (3-5 yrs)");
  const [availability, setAvailability] = useState("15-20 hrs/week (Part-Time / Equity)");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Direct Message inside Detail Modal
  const [messageText, setMessageText] = useState("");
  const [messageSent, setMessageSent] = useState(false);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  // Target skills filter
  const [skillFilter, setSkillFilter] = useState("");

  const fetchFeed = async (skillsQuery?: string) => {
    setIsLoading(true);
    try {
      const q = skillsQuery ? `?target_skills=${encodeURIComponent(skillsQuery)}` : "";
      const res = await fetch(`${API_BASE}/portal/team/feed${q}`);
      if (res.ok) {
        const data = await res.json();
        const allTalents: TalentSummaryItem[] = data.talents || [];
        setTalents(allTalents);

        // Identify own profile
        if (user?.email) {
          const myEmail = user.email.toLowerCase();
          const found = allTalents.find(t => t.details?.email?.toLowerCase() === myEmail);
          if (found) {
            setMyTalentProfile(found);
          } else {
            // Check local storage
            const myLocal = localStorage.getItem(`oracle_my_team_profile_${myEmail}`);
            if (myLocal) {
              try {
                setMyTalentProfile(JSON.parse(myLocal));
              } catch {}
            }
          }
        }
      }
    } catch (e) {
      console.error("Failed to load talent feed", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    try {
      const activeReportRaw = localStorage.getItem("latest_oracle_report");
      if (activeReportRaw) {
        const parsed = JSON.parse(activeReportRaw);
        if (parsed.detected_sector) {
          setSkillFilter(parsed.detected_sector);
          fetchFeed(parsed.detected_sector);
          return;
        }
      }
    } catch {}

    fetchFeed();
  }, [user]);

  // Open modal in Create mode
  const handleOpenCreateModal = () => {
    setIsEditing(false);
    setName(user?.email ? user.email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "");
    setSkills("Full-Stack React, Python, Product Design");
    setHeadline("Startup Engineer & Product Generalist");
    setLocation("Islamabad / Rawalpindi");
    setExperienceLevel("Mid-Level (3-5 yrs)");
    setAvailability("15-20 hrs/week (Part-Time / Equity)");
    setEmail(user?.email || "");
    setBio("Passionate about launching early-stage scalable products.");
    setShowProfileModal(true);
  };

  // Open modal in Edit mode
  const handleOpenEditModal = () => {
    if (!myTalentProfile) return;
    setIsEditing(true);
    setName(myTalentProfile.name || "");
    setSkills((myTalentProfile.primary_skills || []).join(", "));
    setHeadline(myTalentProfile.details?.headline || "");
    setLocation(myTalentProfile.details?.location || "Islamabad / Rawalpindi");
    setExperienceLevel(myTalentProfile.details?.experience_level || "Mid-Level (3-5 yrs)");
    setAvailability(myTalentProfile.details?.availability || "Part-Time");
    setEmail(myTalentProfile.details?.email || user?.email || "");
    setBio(myTalentProfile.details?.bio || "");
    setShowProfileModal(true);
  };

  // Delete own profile
  const handleDeleteMyProfile = async () => {
    if (!myTalentProfile || !window.confirm("Are you sure you want to remove your team profile from the directory?")) {
      return;
    }

    const profileId = myTalentProfile.id;
    const userEmail = myTalentProfile.details?.email?.toLowerCase();

    // 1. Immediate UI update
    setMyTalentProfile(null);
    setTalents(prev => prev.filter(t => t.id !== profileId && t.details?.email?.toLowerCase() !== userEmail));

    // 2. Clear localStorage
    if (userEmail) {
      localStorage.removeItem(`oracle_my_team_profile_${userEmail}`);
      localStorage.removeItem(`oracle_team_registered_${userEmail}`);
    }

    // 3. API delete call
    await fetch(`${API_BASE}/portal/team/profile/${profileId}`, { method: "DELETE" }).catch(() => null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !skills.trim() || !email.trim()) return;

    setIsSubmitting(true);
    try {
      const skillsArray = skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const profileId = isEditing && myTalentProfile ? myTalentProfile.id : ("talent-" + Date.now().toString());

      const payload = {
        name: name.trim(),
        primary_skills: skillsArray,
        headline: headline.trim() || "Startup Generalist",
        location: location.trim(),
        experience_level: experienceLevel.trim(),
        availability: availability.trim(),
        email: email.trim(),
        bio: bio.trim(),
        details: {
          headline: headline.trim() || "Startup Generalist",
          location: location.trim(),
          experience_level: experienceLevel.trim(),
          availability: availability.trim(),
          email: email.trim(),
          bio: bio.trim(),
          compatibility_score: 90,
        },
      };

      const fullTalentItem: TalentSummaryItem = {
        id: profileId,
        name: payload.name,
        primary_skills: payload.primary_skills,
        compatibility_score: 90,
        is_recommended_match: false,
        details: payload.details,
      };

      // 1. Local state update
      setMyTalentProfile(fullTalentItem);
      setTalents(prev => [fullTalentItem, ...prev.filter(t => t.id !== profileId && t.details?.email?.toLowerCase() !== fullTalentItem.details.email.toLowerCase())]);

      // 2. Local storage
      const userEmailKey = fullTalentItem.details.email.toLowerCase();
      localStorage.setItem(`oracle_my_team_profile_${userEmailKey}`, JSON.stringify(fullTalentItem));
      localStorage.setItem(`oracle_team_registered_${userEmailKey}`, "true");

      // 3. Dispatch to API (PUT for edit, POST for create)
      const endpoint = isEditing && myTalentProfile ? `${API_BASE}/portal/team/profile/${myTalentProfile.id}` : `${API_BASE}/portal/team/register`;
      const method = isEditing ? "PUT" : "POST";

      const apiRes = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => null);

      if (apiRes && apiRes.ok) {
        const resData = await apiRes.json().catch(() => null);
        if (resData?.profile) {
          const syncedTalent: TalentSummaryItem = {
            id: resData.profile.id,
            name: resData.profile.name,
            primary_skills: resData.profile.primary_skills || payload.primary_skills,
            compatibility_score: resData.profile.compatibility_score || 90,
            is_recommended_match: false,
            details: resData.profile.details || payload.details,
          };
          setMyTalentProfile(syncedTalent);
          setTalents(prev => [syncedTalent, ...prev.filter(t => t.id !== syncedTalent.id && t.details?.email?.toLowerCase() !== syncedTalent.details.email.toLowerCase())]);
          localStorage.setItem(`oracle_my_team_profile_${userEmailKey}`, JSON.stringify(syncedTalent));
        }
      }

      setSubmitSuccess(true);
      setTimeout(() => {
        setShowProfileModal(false);
        setSubmitSuccess(false);
      }, 1200);
    } catch (e) {
      console.error("Failed to save profile", e);
      setShowProfileModal(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    setMessageSent(true);
    setTimeout(() => {
      setMessageText("");
    }, 2000);
  };

  return (
    <div className="min-h-screen flex flex-col font-sans w-full items-center" style={{ color: "var(--text)" }}>
      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 md:p-8 space-y-6">

        {/* Header with Search & One-Profile Registration Button */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b" style={{ borderColor: "var(--border)" }}>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2" style={{ color: "var(--text)" }}>
              <span>👥</span> Co-founder & <span className="shimmer-text">Talent Directory</span>
            </h1>
            <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
              Candidates with skills matching your startup receive an automated <strong className="font-bold" style={{ color: "var(--accent-text)" }}>Compatibility Match Badge</strong>.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={skillFilter}
              onChange={(e) => {
                setSkillFilter(e.target.value);
                fetchFeed(e.target.value);
              }}
              placeholder="Filter by skill (e.g. React, AI, Sales)..."
              className="glass-input rounded-xl px-3.5 py-2 text-xs outline-none w-full sm:w-64 font-mono"
            />
            
            {/* One-Profile Restriction: Button is hidden once profile exists */}
            {!myTalentProfile && (
              <button
                onClick={handleOpenCreateModal}
                className="px-3.5 py-2 gradient-mint-btn font-extrabold rounded-xl text-xs transition cursor-pointer shrink-0"
              >
                + Add Profile
              </button>
            )}

            <span
              className="text-xs font-mono glass-pill px-3 py-2 rounded-xl shrink-0 font-bold border"
              style={{ color: "var(--accent-text)", background: "var(--accent-soft)", borderColor: "var(--border)" }}
            >
              {talents.filter((person) => !user?.email || person.details?.email?.toLowerCase() !== user.email.toLowerCase()).length}
            </span>
          </div>
        </div>

        {/* User's Own Registered Talent Profile Banner (with Edit & Delete Options) */}
        {myTalentProfile && (
          <div
            className="p-4 sm:p-5 rounded-2xl border space-y-3 transition rise"
            style={{ background: "var(--accent-soft)", borderColor: "var(--accent)" }}
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center font-extrabold text-sm font-mono shadow-md"
                  style={{
                    background: "linear-gradient(135deg, var(--btn-from), var(--btn-to))",
                    color: "var(--on-accent)",
                  }}
                >
                  {myTalentProfile.name.split(" ").map((n) => n[0]).join("")}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border" style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--accent-text)" }}>
                      YOUR REGISTERED PROFILE
                    </span>
                    <h3 className="text-sm font-extrabold" style={{ color: "var(--text)" }}>{myTalentProfile.name}</h3>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                    {myTalentProfile.details?.headline} · {myTalentProfile.details?.location} · {myTalentProfile.details?.availability}
                  </p>
                </div>
              </div>

              {/* Edit & Delete Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleOpenEditModal}
                  className="px-3 py-1.5 glass-panel-interactive rounded-xl text-xs font-bold border transition cursor-pointer"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                >
                  ✏️ Edit Profile
                </button>
                <button
                  onClick={handleDeleteMyProfile}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer"
                  style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
                >
                  🗑️ Delete
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {myTalentProfile.primary_skills.map((skill, i) => (
                <span
                  key={i}
                  className="text-xs px-2.5 py-0.5 rounded-lg font-mono border"
                  style={{
                    color: "var(--accent-text)",
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Talent Feed Grid (Displays OTHER registered team members cleanly) */}
        {isLoading ? (
          <div className="p-16 text-center font-mono text-sm" style={{ color: "var(--muted)" }}>
            Calculating algorithmic compatibility...
          </div>
        ) : talents.filter((person) => !user?.email || person.details?.email?.toLowerCase() !== user.email.toLowerCase()).length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center space-y-4" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
            <span className="text-4xl block">👤</span>
            <div className="space-y-1">
              <h3 className="text-base font-bold" style={{ color: "var(--text)" }}>No Other Profiles Added Yet</h3>
              <p className="text-xs max-w-md mx-auto" style={{ color: "var(--muted)" }}>
                Other team members registered on the platform will appear here in the directory.
              </p>
            </div>
            {!myTalentProfile && (
              <button
                onClick={handleOpenCreateModal}
                className="px-5 py-2.5 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
              >
                + Add The First Profile
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rise">
            {talents
              .filter((person) => !user?.email || person.details?.email?.toLowerCase() !== user.email.toLowerCase())
              .map((person) => {
              const isMatch = Boolean(person.is_recommended_match);
              const score = person.compatibility_score || person.details?.compatibility_score || 85;

              return (
                <div
                  key={person.id}
                  onClick={() => setSelectedPerson(person)}
                  className="glass-panel-interactive rounded-3xl p-5 space-y-3.5 cursor-pointer transition shadow-xl relative group border"
                  style={{
                    background: isMatch ? "var(--surface-hover)" : "var(--surface)",
                    borderColor: isMatch ? "var(--accent)" : "var(--border)",
                  }}
                >
                  {/* Algorithmic Match Badge */}
                  {isMatch && (
                    <div
                      className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider border"
                      style={{
                        color: "var(--success)",
                        background: "var(--success-soft)",
                        borderColor: "var(--success)",
                      }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "var(--success)" }} />
                      <span>{score}% Compatibility Match</span>
                    </div>
                  )}

                  {/* Person Name with Initials Avatar */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center font-extrabold text-sm font-mono shadow-md"
                        style={{
                          background: "linear-gradient(135deg, var(--btn-from), var(--btn-to))",
                          color: "var(--on-accent)",
                        }}
                      >
                        {person.name.split(" ").map((n) => n[0]).join("")}
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold transition" style={{ color: "var(--text)" }}>
                          {person.name}
                        </h3>
                        <span className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>Click to view background</span>
                      </div>
                    </div>

                    <span className="text-xs font-mono font-bold group-hover:translate-x-1 transition" style={{ color: "var(--accent-2)" }}>
                      View Profile →
                    </span>
                  </div>

                  {/* Skills Chips */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {person.primary_skills.map((skill, i) => {
                      const isSkillHighlighted = Boolean(
                        person.matched_skills &&
                          person.matched_skills.some((m) => skill.toLowerCase().includes(m))
                      );

                      return (
                        <span
                          key={i}
                          className="text-xs px-2.5 py-1 rounded-xl font-mono border"
                          style={{
                            color: isSkillHighlighted ? "var(--accent-text)" : "var(--muted)",
                            background: isSkillHighlighted ? "var(--accent-soft)" : "var(--surface)",
                            borderColor: isSkillHighlighted ? "var(--accent)" : "var(--border)",
                            fontWeight: isSkillHighlighted ? 700 : 500,
                          }}
                        >
                          {skill}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </main>

      {/* Modal 1: Add or Edit Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div
            className="rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border"
            style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest block font-bold" style={{ color: "var(--accent-text)" }}>
                  {isEditing ? "UPDATE TALENT PROFILE" : "CO-FOUNDER & TALENT REGISTRATION"}
                </span>
                <h3 className="text-xl font-bold mt-1" style={{ color: "var(--text)" }}>
                  {isEditing ? "Edit Your Profile" : "Add Your Skills Profile"}
                </h3>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  {isEditing ? "Update your expertise and availability." : "Showcase your skills to active founders and get matched."}
                </span>
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="text-lg font-mono p-1 cursor-pointer"
                style={{ color: "var(--muted)" }}
              >
                ✕
              </button>
            </div>

            {submitSuccess ? (
              <div
                className="p-6 border rounded-2xl text-center space-y-2"
                style={{ background: "var(--success-soft)", borderColor: "var(--success)" }}
              >
                <span className="text-3xl block" style={{ color: "var(--success)" }}>✓</span>
                <h4 className="text-sm font-bold" style={{ color: "var(--text)" }}>
                  {isEditing ? "Profile Updated!" : "Profile Published!"}
                </h4>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Your profile has been saved to the talent network.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ayesha Tariq"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Headline / Role *</label>
                  <input
                    type="text"
                    required
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Full-Stack Lead Engineer & AI Builder"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Primary Skills (comma-separated) *</label>
                  <input
                    type="text"
                    required
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="e.g. React, Next.js, Node.js, AI, Product Growth"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Experience Level</label>
                    <input
                      type="text"
                      value={experienceLevel}
                      onChange={(e) => setExperienceLevel(e.target.value)}
                      placeholder="e.g. Senior (5+ yrs)"
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Location</label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Islamabad"
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Availability</label>
                  <input
                    type="text"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    placeholder="e.g. 20 hrs/week / Full-time co-founder"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Contact Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ayesha@example.com"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Brief Bio</label>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="What kind of startups are you interested in joining?"
                    className="w-full glass-input rounded-xl p-3 outline-none resize-none"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    {isSubmitting ? "Saving..." : isEditing ? "Save Changes" : "Publish Profile to Directory"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Individual Person Detail Modal */}
      {selectedPerson && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div
            className="rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl relative border"
            style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-3.5">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-lg font-mono shadow-md"
                  style={{
                    background: "linear-gradient(135deg, var(--btn-from), var(--btn-to))",
                    color: "var(--on-accent)",
                  }}
                >
                  {selectedPerson.name.split(" ").map((n) => n[0]).join("")}
                </div>
                <div>
                  <h3 className="text-xl font-black" style={{ color: "var(--text)" }}>{selectedPerson.name}</h3>
                  <p className="text-xs font-semibold" style={{ color: "var(--accent-text)" }}>
                    {selectedPerson.details.headline || "Startup Generalist"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPerson(null)}
                className="text-lg font-mono p-1 cursor-pointer"
                style={{ color: "var(--muted)" }}
              >
                ✕
              </button>
            </div>

            {/* Quick Facts */}
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl border space-y-0.5" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                <span className="text-[10px] uppercase font-bold block" style={{ color: "var(--muted)" }}>Location</span>
                <span className="font-semibold" style={{ color: "var(--text)" }}>{selectedPerson.details.location}</span>
              </div>
              <div className="p-3 rounded-xl border space-y-0.5" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                <span className="text-[10px] uppercase font-bold block" style={{ color: "var(--muted)" }}>Experience</span>
                <span className="font-semibold" style={{ color: "var(--text)" }}>{selectedPerson.details.experience_level}</span>
              </div>
              <div className="p-3 rounded-xl border space-y-0.5 col-span-2" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                <span className="text-[10px] uppercase font-bold block" style={{ color: "var(--muted)" }}>Availability</span>
                <span className="font-semibold" style={{ color: "var(--text)" }}>{selectedPerson.details.availability}</span>
              </div>
            </div>

            {/* Skills */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold block font-mono uppercase" style={{ color: "var(--muted)" }}>Core Competencies</span>
              <div className="flex flex-wrap gap-1.5">
                {selectedPerson.primary_skills.map((skill, i) => (
                  <span
                    key={i}
                    className="text-xs px-3 py-1 rounded-xl font-mono border"
                    style={{
                      color: "var(--accent-text)",
                      background: "var(--accent-soft)",
                      borderColor: "var(--border)",
                    }}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            {/* Bio */}
            {selectedPerson.details.bio && (
              <div className="space-y-1">
                <span className="text-xs font-bold block font-mono uppercase" style={{ color: "var(--muted)" }}>Background</span>
                <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                  {selectedPerson.details.bio}
                </p>
              </div>
            )}

            {/* Direct Connect Section */}
            <div className="pt-2 border-t space-y-2.5" style={{ borderColor: "var(--border)" }}>
              <span className="text-xs font-bold block font-mono uppercase" style={{ color: "var(--text)" }}>Send Intro Message</span>
              {messageSent ? (
                <div
                  className="p-3 rounded-xl border text-xs text-center font-bold"
                  style={{ background: "var(--success-soft)", borderColor: "var(--success)", color: "var(--success)" }}
                >
                  ✓ Introduction request dispatched to {selectedPerson.details.email || selectedPerson.name}!
                </div>
              ) : (
                <form onSubmit={handleSendMessage} className="space-y-2">
                  <textarea
                    rows={2}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={`Hi ${selectedPerson.name}, I'm building a venture and would love to discuss a potential fit...`}
                    className="w-full glass-input rounded-xl p-3 text-xs outline-none resize-none"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 gradient-mint-btn font-extrabold rounded-xl text-xs transition cursor-pointer"
                  >
                    Dispatch Message via Platform
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="py-4 text-center text-xs font-mono" style={{ color: "var(--muted)" }}>
        Startup Oracle Co-Founder & Talent Network · FYP 2026
      </footer>

    </div>
  );
}
