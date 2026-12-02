// frontend/src/app/role-select/page.tsx
"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, UserRole } from "@/context/AuthContext";
import ThemeToggle from "@/components/ThemeToggle";

export default function RoleSelectionPage() {
  const router = useRouter();
  const { user, setUserRoleState, logoutUser } = useAuth();
  const [selectedRole, setSelectedRole] = useState<"entrepreneur" | "investor" | "team">("entrepreneur");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  const handleBackToLogin = async () => {
    await logoutUser();
    router.push("/login");
  };

  const handleConfirmRole = async () => {
    setIsSubmitting(true);
    try {
      if (user?.email) {
        await fetch(`${API_BASE}/auth/role`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: user.email, role: selectedRole })
        }).catch(() => {});
      }

      setUserRoleState(selectedRole as UserRole);

      if (selectedRole === "investor") {
        router.push("/investor");
      } else if (selectedRole === "team") {
        router.push("/team");
      } else {
        router.push("/");
      }
    } catch {
      router.push("/");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between w-full" style={{ color: "var(--text)" }}>
      {/* Top Header with Theme Toggle */}
      <header className="px-6 py-4 flex justify-between items-center w-full max-w-4xl mx-auto">
        <Link href="/" className="flex items-center gap-2 group">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-600 to-teal-500 flex items-center justify-center shadow-md p-1.5 shrink-0">
            <svg viewBox="0 0 24 24" fill="none" className="w-full h-full text-white">
              <path d="M12 2L2 22h20L12 2z" fill="currentColor" fillOpacity="0.85" />
              <path d="M12 7L6 19h12L12 7z" fill="#ffffff" />
            </svg>
          </div>
          <span className="font-bold text-sm tracking-tight" style={{ color: "var(--text)" }}>
            Startup<span style={{ color: "var(--accent-2)" }}>Oracle</span>
          </span>
        </Link>
        <ThemeToggle />
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-auto">
        <div
          className="w-full max-w-3xl glass-panel rounded-3xl p-6 sm:p-10 space-y-8 shadow-xl relative rise"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="text-center space-y-2">
            <div
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 glass-pill rounded-full text-[11px] font-mono uppercase tracking-wider font-bold border"
              style={{ color: "var(--accent-text)", background: "var(--accent-soft)", borderColor: "var(--border)" }}
            >
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
              <span>CUSTOMIZE PLATFORM ACCESS</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight" style={{ color: "var(--text)" }}>
              Select How You Want to Use the Platform
            </h1>
            <p className="text-xs sm:text-sm max-w-lg mx-auto" style={{ color: "var(--muted)" }}>
              Your role tailors the navigation, features, and visibility of startup data.
            </p>
          </div>

          {/* 3 Role Selection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* 1. Entrepreneur */}
            <div
              onClick={() => setSelectedRole("entrepreneur")}
              className="p-6 rounded-2xl cursor-pointer transition flex flex-col justify-between space-y-4 border"
              style={{
                background: selectedRole === "entrepreneur" ? "var(--accent-soft)" : "var(--surface)",
                borderColor: selectedRole === "entrepreneur" ? "var(--accent)" : "var(--border)",
                borderWidth: selectedRole === "entrepreneur" ? "2px" : "1px",
                boxShadow: selectedRole === "entrepreneur" ? "var(--shadow)" : "none",
                transform: selectedRole === "entrepreneur" ? "scale(1.02)" : "scale(1)",
              }}
            >
              <div className="space-y-3">
                {/* 44px rounded tile for high contrast icon visibility in both themes */}
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shadow-xs border"
                  style={{ background: "var(--surface-solid)", borderColor: "var(--border)" }}
                >
                  🚀
                </div>
                <h3 className="font-extrabold text-base" style={{ color: "var(--text)" }}>Entrepreneur</h3>
                <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                  Validate ideas, run Monte Carlo simulations, export PDF reports, and publish to investors.
                </p>
              </div>
              <div className="pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--accent-text)" }}>
                  ✓ Full Platform Access
                </span>
              </div>
            </div>

            {/* 2. Investor */}
            <div
              onClick={() => setSelectedRole("investor")}
              className="p-6 rounded-2xl cursor-pointer transition flex flex-col justify-between space-y-4 border"
              style={{
                background: selectedRole === "investor" ? "var(--accent-soft)" : "var(--surface)",
                borderColor: selectedRole === "investor" ? "var(--accent)" : "var(--border)",
                borderWidth: selectedRole === "investor" ? "2px" : "1px",
                boxShadow: selectedRole === "investor" ? "var(--shadow)" : "none",
                transform: selectedRole === "investor" ? "scale(1.02)" : "scale(1)",
              }}
            >
              <div className="space-y-3">
                {/* 44px rounded tile for high contrast icon visibility in both themes */}
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shadow-xs border"
                  style={{ background: "var(--surface-solid)", borderColor: "var(--border)" }}
                >
                  💼
                </div>
                <h3 className="font-extrabold text-base" style={{ color: "var(--text)" }}>Investor</h3>
                <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                  Discover verified startups, receive 75%+ success alert notifications, and connect with founders.
                </p>
              </div>
              <div className="pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--accent-text)" }}>
                  Deal Flow & Team Portal
                </span>
              </div>
            </div>

            {/* 3. Team Member / Seeker */}
            <div
              onClick={() => setSelectedRole("team")}
              className="p-6 rounded-2xl cursor-pointer transition flex flex-col justify-between space-y-4 border"
              style={{
                background: selectedRole === "team" ? "var(--accent-soft)" : "var(--surface)",
                borderColor: selectedRole === "team" ? "var(--accent)" : "var(--border)",
                borderWidth: selectedRole === "team" ? "2px" : "1px",
                boxShadow: selectedRole === "team" ? "var(--shadow)" : "none",
                transform: selectedRole === "team" ? "scale(1.02)" : "scale(1)",
              }}
            >
              <div className="space-y-3">
                {/* 44px rounded tile for high contrast icon visibility in both themes */}
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shadow-xs border"
                  style={{ background: "var(--surface-solid)", borderColor: "var(--border)" }}
                >
                  👥
                </div>
                <h3 className="font-extrabold text-base" style={{ color: "var(--text)" }}>Team Member</h3>
                <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                  Add your skills, get matched with high-compatibility startups, and connect with co-founders.
                </p>
              </div>
              <div className="pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--accent-text)" }}>
                  Dedicated Talent Directory
                </span>
              </div>
            </div>

          </div>

          {/* Confirm Button */}
          <div className="text-center pt-2">
            <button
              onClick={handleConfirmRole}
              disabled={isSubmitting}
              className="w-full sm:w-auto px-10 py-4 gradient-mint-btn font-extrabold rounded-2xl text-xs transition cursor-pointer disabled:opacity-50 tracking-wide"
            >
              {isSubmitting ? "Configuring Access..." : `Continue as ${selectedRole.charAt(0).toUpperCase() + selectedRole.slice(1)} →`}
            </button>
          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-xs font-mono" style={{ color: "var(--muted)" }}>
        Startup Oracle Role-Based Access Control (RBAC) · FYP 2026
      </footer>

    </div>
  );
}
