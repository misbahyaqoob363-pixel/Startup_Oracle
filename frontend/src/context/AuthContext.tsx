"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";

export type UserRole = "investor" | "team" | "entrepreneur" | null;

/** Landing page for each role (no role yet → the onboarding wizard). */
export function homeFor(role: UserRole) {
  return role === "investor" ? "/investor" : role === "team" ? "/team" : role === "entrepreneur" ? "/" : "/onboarding";
}

export interface UserSession {
  email: string;
  role: UserRole;
  token: string;
}

interface AuthContextType {
  user: UserSession | null;
  role: UserRole;
  isLoading: boolean;
  /** Stores a session returned by /auth/login, /auth/signup or /auth/google. */
  signIn: (session: { email: string; role?: UserRole; token: string }) => void;
  /** Saves the role on the server, then locally. */
  setUserRole: (role: Exclude<UserRole, null>) => Promise<void>;
  logoutUser: () => void;
}

const SESSION_KEY = "so_session";
const LEGACY_KEYS = ["oracle_user_session", "latest_oracle_report", "latest_oracle_report_user"];

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  isLoading: true,
  signIn: () => {},
  setUserRole: async () => {},
  logoutUser: () => {},
});

function readSession(): UserSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null") as UserSession | null;
    return s?.email && s?.token ? s : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const persist = useCallback((next: UserSession | null) => {
    setUser(next);
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  }, []);

  const logoutUser = useCallback(() => {
    persist(null);
    supabase?.auth.signOut().catch(() => {});
    window.location.href = "/login";
  }, [persist]);

  useEffect(() => {
    // Sessions from the previous version had no server-verified token: those users sign in again.
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));

    let cancelled = false;
    const finish = () => !cancelled && setIsLoading(false);

    const stored = readSession();
    if (stored) {
      setUser(stored);
      // Validate in the background; the UI stays responsive offline.
      api<{ email: string; role: UserRole }>("/auth/me")
        .then((me) => {
          if (!cancelled && me.role !== stored.role) persist({ ...stored, role: me.role });
        })
        .catch((e) => {
          if (e?.status === 401 && !cancelled) persist(null);
        });
      finish();
    } else if (supabase) {
      // Returning from Google OAuth: exchange the Supabase session for an app session.
      supabase.auth
        .getSession()
        .then(async ({ data: { session } }) => {
          if (!session?.access_token) return;
          const res = await api<{ email: string; role: UserRole; token: string }>("/auth/google", {
            body: { email: session.user.email || "", access_token: session.access_token },
          });
          if (!cancelled) persist({ email: res.email, role: res.role || null, token: res.token });
          supabase?.auth.signOut().catch(() => {});
        })
        .catch(() => {})
        .finally(finish);
    } else {
      finish();
    }

    const onExpired = () => {
      persist(null);
      if (!window.location.pathname.startsWith("/login")) window.location.href = "/login?expired=1";
    };
    window.addEventListener("so-session-expired", onExpired);
    return () => {
      cancelled = true;
      window.removeEventListener("so-session-expired", onExpired);
    };
  }, [persist]);

  const signIn = useCallback(
    (s: { email: string; role?: UserRole; token: string }) =>
      persist({ email: s.email.trim().toLowerCase(), role: s.role || null, token: s.token }),
    [persist],
  );

  const setUserRole = useCallback(
    async (role: Exclude<UserRole, null>) => {
      const current = readSession();
      if (!current) throw new Error("Not signed in");
      await api("/auth/role", { body: { email: current.email, role } });
      persist({ ...current, role });
    },
    [persist],
  );

  return (
    <AuthContext.Provider value={{ user, role: user?.role ?? null, isLoading, signIn, setUserRole, logoutUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
