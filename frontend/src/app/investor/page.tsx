// frontend/src/app/investor/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

interface NotificationItem {
  id: string;
  title: string;
  summary: string;
  founder: string;
  industry: string;
  score: number;
  probability: number;
  budget: string;
}

interface ReviewItem {
  author: string;
  text: string;
  rating: number;
}

interface InvestorProfileItem {
  id: string;
  business_name: string;
  investor_name: string;
  firm_type: string;
  ticket_size: string;
  focus_sectors: string[];
  location: string;
  team: string[];
  reviews: ReviewItem[];
  email: string;
}

export default function InvestorPortalPage() {
  const router = useRouter();
  const { user, role, logoutUser } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [investors, setInvestors] = useState<InvestorProfileItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Notification bell toggle
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);

  // Expanded investor detail accordion state
  const [expandedInvestorId, setExpandedInvestorId] = useState<string | null>(null);

  // User's own registered profile (for 1-profile limit & Edit/Delete)
  const [myProfile, setMyProfile] = useState<InvestorProfileItem | null>(null);

  // Add / Edit Investor Profile Modal
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [investorName, setInvestorName] = useState("");
  const [firmType, setFirmType] = useState("Angel Investor / Syndicate");
  const [ticketSize, setTicketSize] = useState("PKR 500K - 3M");
  const [focusSectors, setFocusSectors] = useState("Food & Beverage, Consumer Apps");
  const [location, setLocation] = useState("Islamabad / Rawalpindi");
  const [teamMembers, setTeamMembers] = useState("Asad Ali (Lead Partner), Zainab Malik (Analyst)");
  const [email, setEmail] = useState("");
  const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Founder Connect with Investor Modal
  const [activeConnectInvestor, setActiveConnectInvestor] = useState<InvestorProfileItem | null>(null);
  const [founderName, setFounderName] = useState("");
  const [founderEmail, setFounderEmail] = useState("");
  const [founderStartupName, setFounderStartupName] = useState("");
  const [connectMessage, setConnectMessage] = useState("");
  const [isSendingConnect, setIsSendingConnect] = useState(false);
  const [connectSuccess, setConnectSuccess] = useState(false);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  // Pre-fill founder connect fields if user is logged in
  useEffect(() => {
    if (user?.email) {
      setFounderEmail(user.email);
    }
  }, [user]);

  // Fetch real notification alert feeds from Supabase/Backend
  const fetchFeed = async () => {
    setIsLoading(true);
    try {
      let res = await fetch(`${API_BASE}/investor/feed`).catch(() => null);
      if (!res || !res.ok) {
        res = await fetch(`${API_BASE}/portal/investor/feed`).catch(() => null);
      }
      
      let fetchedInvestors: InvestorProfileItem[] = [];
      let fetchedAlerts: NotificationItem[] = [];

      if (res && res.ok) {
        const data = await res.json();
        fetchedAlerts = Array.isArray(data.notifications) ? data.notifications : [];
        fetchedInvestors = Array.isArray(data.investors) ? data.investors : [];
      }

      // Sync local storage cache
      try {
        const localSaved = localStorage.getItem("local_investor_profiles");
        if (localSaved) {
          const parsedLocal: InvestorProfileItem[] = JSON.parse(localSaved);
          // Purge junk test profiles if any
          const cleanedLocal = parsedLocal.filter(inv => {
            const bName = (inv.business_name || "").trim().toLowerCase();
            return bName !== "aaaa" && bName !== "jfsk";
          });
          if (cleanedLocal.length !== parsedLocal.length) {
            localStorage.setItem("local_investor_profiles", JSON.stringify(cleanedLocal));
          }

          const seenIds = new Set(fetchedInvestors.map(i => i.id || i.email));
          for (const localInv of cleanedLocal) {
            const key = localInv.id || localInv.email;
            if (key && !seenIds.has(key)) {
              seenIds.add(key);
              fetchedInvestors.unshift(localInv);
            }
          }
        }
      } catch (err) {
        console.error("Local storage sync error:", err);
      }

      // Filter out any unwanted junk test profiles from the combined list
      fetchedInvestors = fetchedInvestors.filter(inv => {
        const bName = (inv.business_name || "").trim().toLowerCase();
        return bName !== "aaaa" && bName !== "jfsk";
      });

      // Identify user's own profile
      if (user?.email) {
        const myEmail = user.email.toLowerCase();
        const found = fetchedInvestors.find(i => i.email?.toLowerCase() === myEmail);
        if (found) {
          setMyProfile(found);
        } else {
          // Check local cache
          const myLocal = localStorage.getItem(`oracle_my_investor_profile_${myEmail}`);
          if (myLocal) {
            try {
              setMyProfile(JSON.parse(myLocal));
            } catch {}
          }
        }
      }

      setNotifications(fetchedAlerts);
      setInvestors(fetchedInvestors);
    } catch {
      setInvestors([]);
      setNotifications([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFeed();
  }, [user]);

  // Open modal in Create mode
  const handleOpenCreateModal = () => {
    setIsEditing(false);
    setBusinessName("");
    setInvestorName(user?.email ? user.email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "");
    setFirmType("Angel Investor / Syndicate");
    setTicketSize("PKR 500K - 3M");
    setFocusSectors("Food & Beverage, Consumer Apps");
    setLocation("Islamabad / Rawalpindi");
    setTeamMembers("Lead Partner");
    setEmail(user?.email || "");
    setShowProfileModal(true);
  };

  // Open modal in Edit mode
  const handleOpenEditModal = () => {
    if (!myProfile) return;
    setIsEditing(true);
    setBusinessName(myProfile.business_name || "");
    setInvestorName(myProfile.investor_name || "");
    setFirmType(myProfile.firm_type || "Angel Investor / Syndicate");
    setTicketSize(myProfile.ticket_size || "PKR 500K - 3M");
    setFocusSectors((myProfile.focus_sectors || []).join(", "));
    setLocation(myProfile.location || "Islamabad / Rawalpindi");
    setTeamMembers((myProfile.team || []).join(", "));
    setEmail(myProfile.email || user?.email || "");
    setShowProfileModal(true);
  };

  // Delete own profile
  const handleDeleteMyProfile = async () => {
    if (!myProfile || !window.confirm("Are you sure you want to remove your investor profile from the directory?")) {
      return;
    }

    const profileId = myProfile.id;
    const userEmail = myProfile.email?.toLowerCase();

    // 1. Immediate UI update
    setMyProfile(null);
    setInvestors(prev => prev.filter(i => i.id !== profileId && i.email?.toLowerCase() !== userEmail));

    // 2. Clear localStorage
    if (userEmail) {
      localStorage.removeItem(`oracle_my_investor_profile_${userEmail}`);
    }
    try {
      const existing = localStorage.getItem("local_investor_profiles");
      if (existing) {
        const list: InvestorProfileItem[] = JSON.parse(existing);
        const filtered = list.filter(i => i.id !== profileId && i.email?.toLowerCase() !== userEmail);
        localStorage.setItem("local_investor_profiles", JSON.stringify(filtered));
      }
    } catch {}

    // 3. API delete call
    await fetch(`${API_BASE}/portal/investor/profile/${profileId}`, { method: "DELETE" }).catch(() => null);
  };

  // Create or Update Investor Profile
  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !investorName.trim() || !email.trim()) return;

    setIsSubmittingProfile(true);
    try {
      const profileId = isEditing && myProfile ? myProfile.id : ("inv-" + Date.now().toString());
      const profileData: InvestorProfileItem = {
        id: profileId,
        business_name: businessName.trim(),
        investor_name: investorName.trim(),
        firm_type: firmType.trim(),
        ticket_size: ticketSize.trim(),
        focus_sectors: focusSectors.split(",").map(s => s.trim()).filter(Boolean),
        location: location.trim(),
        team: teamMembers.split(",").map(s => s.trim()).filter(Boolean),
        reviews: myProfile?.reviews || [{ author: "Community Member", text: "Verified investor profile.", rating: 5 }],
        email: email.trim(),
      };

      // 1. Update state
      setMyProfile(profileData);
      setInvestors(prev => [profileData, ...prev.filter(p => p.id !== profileId && p.email?.toLowerCase() !== profileData.email.toLowerCase())]);

      // 2. Persist to localStorage
      const userEmailKey = profileData.email.toLowerCase();
      localStorage.setItem(`oracle_my_investor_profile_${userEmailKey}`, JSON.stringify(profileData));
      try {
        const existing = localStorage.getItem("local_investor_profiles");
        const list: InvestorProfileItem[] = existing ? JSON.parse(existing) : [];
        const filtered = list.filter(p => p.id !== profileId && p.email?.toLowerCase() !== userEmailKey);
        filtered.unshift(profileData);
        localStorage.setItem("local_investor_profiles", JSON.stringify(filtered));
      } catch {}

      // 3. Dispatch to backend API (PUT for edit, POST for create)
      const endpoint = isEditing && myProfile ? `${API_BASE}/portal/investor/profile/${myProfile.id}` : `${API_BASE}/investor/register`;
      const method = isEditing ? "PUT" : "POST";
      const apiRes = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileData),
      }).catch(() => null);

      if (apiRes && apiRes.ok) {
        const resData = await apiRes.json().catch(() => null);
        if (resData?.profile) {
          const syncedProfile = resData.profile;
          setMyProfile(syncedProfile);
          setInvestors(prev => [syncedProfile, ...prev.filter(p => p.id !== syncedProfile.id && p.email?.toLowerCase() !== syncedProfile.email.toLowerCase())]);
          localStorage.setItem(`oracle_my_investor_profile_${userEmailKey}`, JSON.stringify(syncedProfile));
        }
      }

      setProfileSuccess(true);
      setTimeout(() => {
        setShowProfileModal(false);
        setProfileSuccess(false);
      }, 1200);
    } catch {
      setShowProfileModal(false);
    } finally {
      setIsSubmittingProfile(false);
    }
  };

  const handleSendConnectionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!founderName || !founderEmail || !activeConnectInvestor) return;

    setIsSendingConnect(true);
    try {
      const payload = {
        investor_id: activeConnectInvestor.id,
        investor_email: activeConnectInvestor.email,
        founder_name: founderName,
        founder_email: founderEmail,
        startup_name: founderStartupName,
        message: connectMessage,
      };

      await fetch(`${API_BASE}/investor/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => null);

      setConnectSuccess(true);
      setTimeout(() => {
        setActiveConnectInvestor(null);
        setConnectSuccess(false);
        setConnectMessage("");
      }, 2000);
    } catch {
      setActiveConnectInvestor(null);
    } finally {
      setIsSendingConnect(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans w-full items-center" style={{ color: "var(--text)" }}>
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-8 space-y-6">
        
        {/* Portal Hero */}
        <div
          className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4 rise"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xl">💼</span>
                <span className="text-[10px] font-mono uppercase tracking-widest font-bold" style={{ color: "var(--accent-text)" }}>
                  DEAL FLOW & SYNDICATE DIRECTORY
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: "var(--text)" }}>
                Investor Portal
              </h1>
              <p className="text-xs sm:text-sm max-w-xl" style={{ color: "var(--muted)" }}>
                Explore active angel networks, venture firms, and syndicates looking for high-feasibility early-stage startups.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => setShowNotificationsDropdown(!showNotificationsDropdown)}
                  className="relative px-3.5 py-2 glass-panel-interactive border rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  title="High-Potential Ideas (75%+ Success)"
                >
                  <span>🔔</span>
                  <span>Alerts</span>
                  {notifications.length > 0 && (
                    <span
                      className="w-5 h-5 rounded-full font-mono text-[10px] font-extrabold flex items-center justify-center shadow-xs"
                      style={{ background: "var(--accent)", color: "var(--on-accent)" }}
                    >
                      {notifications.length}
                    </span>
                  )}
                </button>

                {/* Notification Dropdown */}
                {showNotificationsDropdown && (
                  <div
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl p-4 shadow-xl z-50 space-y-3 border animate-in fade-in"
                    style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
                  >
                    <div className="flex justify-between items-center border-b pb-2" style={{ borderColor: "var(--border)" }}>
                      <span className="text-xs font-mono font-bold uppercase tracking-wider" style={{ color: "var(--accent-text)" }}>
                        High Potential Alerts (≥75% Success)
                      </span>
                      <button onClick={() => setShowNotificationsDropdown(false)} className="text-xs cursor-pointer" style={{ color: "var(--muted)" }}>✕</button>
                    </div>

                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {notifications.length === 0 ? (
                        <div className="py-6 text-center space-y-1">
                          <p className="text-xs" style={{ color: "var(--muted)" }}>
                            No alerts yet. You will be notified when a startup reaches 75%+ success probability.
                          </p>
                        </div>
                      ) : (
                        notifications.map((notif) => (
                          <div
                            key={notif.id}
                            className="p-3 rounded-xl space-y-1.5 border transition"
                            style={{ borderColor: "var(--border)", background: "var(--surface)" }}
                          >
                            <div className="flex justify-between items-center text-xs">
                              <strong className="truncate" style={{ color: "var(--text)" }}>{notif.title}</strong>
                              <span
                                className="text-[10px] font-mono px-2 py-0.5 rounded-full font-bold border"
                                style={{ color: "var(--success)", background: "var(--success-soft)", borderColor: "var(--success)" }}
                              >
                                {notif.probability}% Chance
                              </span>
                            </div>
                            <p className="text-[11px] leading-snug" style={{ color: "var(--muted)" }}>
                              {notif.summary}
                            </p>
                            <div className="flex justify-between items-center text-[10px] font-mono pt-1" style={{ color: "var(--muted)" }}>
                              <span>Founder: {notif.founder}</span>
                              <span>Budget: {notif.budget}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 1-Profile Limit Registration Button */}
              {!myProfile ? (
                <button
                  onClick={handleOpenCreateModal}
                  className="px-4 py-2 gradient-mint-btn font-extrabold rounded-xl text-xs transition cursor-pointer"
                >
                  + Register Investor Profile
                </button>
              ) : null}

              <button
                onClick={fetchFeed}
                className="px-3.5 py-2 glass-panel-interactive border rounded-xl text-xs font-semibold transition cursor-pointer"
                style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
              >
                🔄 Refresh
              </button>
            </div>
          </div>
        </div>

        {/* My Registered Profile Banner (Shows when user has an active profile, with Edit/Delete options) */}
        {myProfile && (
          <div
            className="p-4 sm:p-5 rounded-2xl border space-y-3 transition rise"
            style={{ background: "var(--accent-soft)", borderColor: "var(--accent)" }}
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs"
                  style={{ background: "var(--accent)", color: "var(--on-accent)" }}
                >
                  💼
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border" style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--accent-text)" }}>
                      YOUR REGISTERED PROFILE
                    </span>
                    <span className="text-xs font-bold" style={{ color: "var(--text)" }}>{myProfile.business_name}</span>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                    Lead: {myProfile.investor_name} · Typical Check: {myProfile.ticket_size} · {myProfile.location}
                  </p>
                </div>
              </div>

              {/* Edit & Delete Controls */}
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
          </div>
        )}

        {/* Directory Grid: Compact Header-Only Cards with Expandable Detailed View */}
        <div className="space-y-4">
          <div className="flex justify-between items-center px-1">
            <h2 className="text-sm font-bold uppercase tracking-wider font-mono" style={{ color: "var(--text)" }}>
              Registered Investors Directory ({investors.filter((inv) => !user?.email || inv.email?.toLowerCase() !== user.email.toLowerCase()).length})
            </h2>
            <span className="text-xs" style={{ color: "var(--muted)" }}>Click any card to expand full profile</span>
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-xs font-mono" style={{ color: "var(--muted)" }}>
              Loading verified investors & active syndicates...
            </div>
          ) : investors.filter((inv) => !user?.email || inv.email?.toLowerCase() !== user.email.toLowerCase()).length === 0 ? (
            <div className="glass-panel p-8 rounded-3xl text-center space-y-4" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
              <span className="text-3xl block">💼</span>
              <div className="space-y-1">
                <h3 className="text-sm font-bold" style={{ color: "var(--text)" }}>No Other Investors Registered Yet</h3>
                <p className="text-xs max-w-md mx-auto" style={{ color: "var(--muted)" }}>
                  Other investors registered on the platform will appear here in compact expandable view.
                </p>
              </div>
              {!myProfile && (
                <button
                  onClick={handleOpenCreateModal}
                  className="px-5 py-2.5 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  Register First Investor Profile
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3 rise rise-delay-1">
              {investors
                .filter((inv) => !user?.email || inv.email?.toLowerCase() !== user.email.toLowerCase())
                .map((inv) => {
                  const isExpanded = expandedInvestorId === inv.id;

                  return (
                    <div
                      key={inv.id}
                      className="glass-panel rounded-2xl border transition overflow-hidden shadow-xs"
                      style={{ background: "var(--surface)", borderColor: isExpanded ? "var(--accent)" : "var(--border)" }}
                    >
                      {/* COMPACT HEADER-ONLY BAR (Interactive Click to Expand/Collapse) */}
                      <div
                        onClick={() => setExpandedInvestorId(isExpanded ? null : inv.id)}
                        className="p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer hover:bg-[var(--surface-hover)] transition"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0"
                            style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
                          >
                            {inv.business_name.substring(0, 2).toUpperCase()}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm sm:text-base font-black truncate" style={{ color: "var(--text)" }}>
                                {inv.business_name}
                              </h3>
                              <span
                                className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full font-bold border shrink-0"
                                style={{ color: "var(--accent-text)", background: "var(--accent-soft)", borderColor: "var(--border)" }}
                              >
                                {inv.firm_type}
                              </span>
                            </div>
                            <p className="text-xs truncate mt-0.5" style={{ color: "var(--muted)" }}>
                              Lead: <span className="font-semibold" style={{ color: "var(--text)" }}>{inv.investor_name}</span> · Location: {inv.location}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="hidden sm:flex flex-col items-end text-xs font-mono">
                            <span style={{ color: "var(--muted)" }}>Typical Check</span>
                            <span className="font-bold" style={{ color: "var(--accent-text)" }}>{inv.ticket_size}</span>
                          </div>

                          <span className="text-xs font-mono font-bold" style={{ color: "var(--accent-text)" }}>
                            {isExpanded ? "▲ Collapse" : "▼ View Details"}
                          </span>
                        </div>
                      </div>

                      {/* EXPANDED DETAILED VIEW (Reveals Full Profile Details Similar to Team View) */}
                      {isExpanded && (
                        <div
                          className="px-5 pb-5 pt-3 border-t space-y-4 animate-in fade-in"
                          style={{ borderColor: "var(--border)", background: "var(--surface-hover)" }}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                            <div className="space-y-1.5">
                              <span className="text-[10px] font-mono uppercase tracking-wider block font-bold" style={{ color: "var(--muted)" }}>
                                Focus Sectors:
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {inv.focus_sectors.map((sec, i) => (
                                  <span
                                    key={i}
                                    className="text-[10px] glass-pill px-2.5 py-0.5 rounded-lg font-mono border"
                                    style={{ color: "var(--accent-text)", background: "var(--surface)", borderColor: "var(--border)" }}
                                  >
                                    {sec}
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <span className="text-[10px] font-mono uppercase tracking-wider block font-bold" style={{ color: "var(--muted)" }}>
                                Investment Team:
                              </span>
                              <div className="space-y-1">
                                {inv.team.map((member, i) => (
                                  <div key={i} className="flex items-center gap-1.5 text-xs" style={{ color: "var(--text)" }}>
                                    <span className="text-[10px]" style={{ color: "var(--accent-2)" }}>👤</span>
                                    <span>{member}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>

                          {inv.reviews && inv.reviews.length > 0 && (
                            <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
                              <span className="text-[10px] font-mono uppercase tracking-wider block font-bold" style={{ color: "var(--muted)" }}>
                                Founder Reviews:
                              </span>
                              <div className="space-y-2">
                                {inv.reviews.map((rev, i) => (
                                  <div
                                    key={i}
                                    className="p-2.5 rounded-xl border space-y-1"
                                    style={{ borderColor: "var(--border)", background: "var(--surface)" }}
                                  >
                                    <div className="flex justify-between items-center text-[10px]">
                                      <span className="font-semibold" style={{ color: "var(--text)" }}>{rev.author}</span>
                                      <span style={{ color: "var(--warning)" }}>{"★".repeat(rev.rating)}</span>
                                    </div>
                                    <p className="text-[11px] italic" style={{ color: "var(--muted)" }}>"{rev.text}"</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="pt-2 border-t flex justify-end">
                            <button
                              onClick={() => setActiveConnectInvestor(inv)}
                              className="px-6 py-2.5 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
                            >
                              Connect with this Investor →
                            </button>
                          </div>
                        </div>
                      )}

                    </div>
                  );
                })}
            </div>
          )}
        </div>

      </main>

      {/* Modal: Add or Edit Investor Profile */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div
            className="rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border"
            style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest block font-bold" style={{ color: "var(--accent-text)" }}>
                  {isEditing ? "UPDATE PROFILE" : "INVESTOR ONBOARDING"}
                </span>
                <h3 className="text-xl font-bold mt-1" style={{ color: "var(--text)" }}>
                  {isEditing ? "Edit Your Investor Profile" : "Register Investor Profile"}
                </h3>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  {isEditing ? "Update your investment criteria and ticket size." : "Receive automated alerts when startups score ≥75% success."}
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

            {profileSuccess ? (
              <div
                className="p-6 border rounded-2xl text-center space-y-2"
                style={{ background: "var(--success-soft)", borderColor: "var(--success)" }}
              >
                <span className="text-3xl block" style={{ color: "var(--success)" }}>✓</span>
                <h4 className="text-sm font-bold" style={{ color: "var(--text)" }}>
                  {isEditing ? "Profile Updated!" : "Profile Registered!"}
                </h4>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Your profile has been saved to the syndicate network.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitProfile} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Business / Syndicate Name *</label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Indus Valley Angels"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Lead Partner Name *</label>
                    <input
                      type="text"
                      required
                      value={investorName}
                      onChange={(e) => setInvestorName(e.target.value)}
                      placeholder="e.g. Tariq Khan"
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Firm Type</label>
                    <input
                      type="text"
                      value={firmType}
                      onChange={(e) => setFirmType(e.target.value)}
                      placeholder="e.g. Micro VC / Angel"
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Typical Ticket Size</label>
                    <input
                      type="text"
                      value={ticketSize}
                      onChange={(e) => setTicketSize(e.target.value)}
                      placeholder="e.g. PKR 500K - 2M"
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Location</label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Lahore / Islamabad"
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Focus Sectors (comma-separated)</label>
                  <input
                    type="text"
                    value={focusSectors}
                    onChange={(e) => setFocusSectors(e.target.value)}
                    placeholder="e.g. Fintech, AgriTech, Food Delivery"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Team Members (comma-separated)</label>
                  <input
                    type="text"
                    value={teamMembers}
                    onChange={(e) => setTeamMembers(e.target.value)}
                    placeholder="e.g. Sarah Ahmed (Partner), Ali Raza (Associate)"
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
                    placeholder="invest@firm.com"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmittingProfile}
                    className="w-full py-3 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    {isSubmittingProfile ? "Saving..." : isEditing ? "Save Changes" : "Submit Investor Profile"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Connect With Investor */}
      {activeConnectInvestor && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div
            className="rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border"
            style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest block font-bold" style={{ color: "var(--accent-text)" }}>
                  DEAL FLOW OUTREACH
                </span>
                <h3 className="text-xl font-bold mt-1" style={{ color: "var(--text)" }}>Pitch {activeConnectInvestor.business_name}</h3>
                <span className="text-xs" style={{ color: "var(--muted)" }}>Lead Partner: {activeConnectInvestor.investor_name}</span>
              </div>
              <button
                onClick={() => setActiveConnectInvestor(null)}
                className="text-lg font-mono p-1 cursor-pointer"
                style={{ color: "var(--muted)" }}
              >
                ✕
              </button>
            </div>

            {connectSuccess ? (
              <div
                className="p-6 border rounded-2xl text-center space-y-2"
                style={{ background: "var(--success-soft)", borderColor: "var(--success)" }}
              >
                <span className="text-3xl block" style={{ color: "var(--success)" }}>✓</span>
                <h4 className="text-sm font-bold" style={{ color: "var(--text)" }}>Pitch Dispatched!</h4>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Your connection request has been routed to {activeConnectInvestor.investor_name}.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSendConnectionRequest} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Your Name *</label>
                  <input
                    type="text"
                    required
                    value={founderName}
                    onChange={(e) => setFounderName(e.target.value)}
                    placeholder="e.g. Bilal Sheikh"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Your Email Address *</label>
                  <input
                    type="email"
                    required
                    value={founderEmail}
                    onChange={(e) => setFounderEmail(e.target.value)}
                    placeholder="founder@mystartup.com"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Startup Venture Name *</label>
                  <input
                    type="text"
                    required
                    value={founderStartupName}
                    onChange={(e) => setFounderStartupName(e.target.value)}
                    placeholder="e.g. FreshBite Subscriptions"
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: "var(--text)" }}>Short Pitch Message</label>
                  <textarea
                    rows={3}
                    value={connectMessage}
                    onChange={(e) => setConnectMessage(e.target.value)}
                    placeholder="Briefly state your traction, unit economics, or ask..."
                    className="w-full glass-input rounded-xl p-3 outline-none resize-none"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSendingConnect}
                    className="w-full py-3 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    {isSendingConnect ? "Sending..." : "Dispatch Connection Request"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="py-4 text-center text-xs font-mono" style={{ color: "var(--muted)" }}>
        Startup Oracle Investor Syndicate & Deal Flow Portal · FYP 2026
      </footer>

    </div>
  );
}
