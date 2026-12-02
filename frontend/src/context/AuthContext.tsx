// frontend/src/context/AuthContext.tsx
"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type UserRole = "investor" | "team" | "entrepreneur" | null;

interface UserSession {
  email: string;
  role: UserRole;
}

interface AuthContextType {
  user: UserSession | null;
  role: UserRole;
  isLoading: boolean;
  loginUser: (email: string, role?: UserRole) => void;
  setUserRoleState: (role: UserRole) => void;
  logoutUser: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  isLoading: true,
  loginUser: () => {},
  setUserRoleState: () => {},
  logoutUser: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [isLoading, setIsLoading] = useState(true);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  useEffect(() => {
    // 1. Check local session storage first
    const storedUser = localStorage.getItem("oracle_user_session");
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        setUser(parsed);
        setRole(parsed.role || null);
      } catch {
        localStorage.removeItem("oracle_user_session");
      }
    }

    // 2. Check Supabase OAuth redirect session (e.g. Google Sign-In)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.email) {
        const email = session.user.email.toLowerCase();
        // Check if role is stored
        const existingRole = (localStorage.getItem(`oracle_role_${email}`) as UserRole) || null;
        const userObj: UserSession = { email, role: existingRole };
        setUser(userObj);
        setRole(existingRole);
        localStorage.setItem("oracle_user_session", JSON.stringify(userObj));

        // Sync with backend google endpoint
        fetch(`${API_BASE}/auth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, name: session.user.user_metadata?.full_name || "" })
        }).catch(() => {});
      }
      setIsLoading(false);
    });

    // 3. Listen to auth state changes from Supabase
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.email) {
        const email = session.user.email.toLowerCase();
        const existingRole = (localStorage.getItem(`oracle_role_${email}`) as UserRole) || null;
        const userObj: UserSession = { email, role: existingRole };
        setUser(userObj);
        setRole(existingRole);
        localStorage.setItem("oracle_user_session", JSON.stringify(userObj));
      }
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, []);

  const loginUser = (email: string, initialRole?: UserRole) => {
    const cleanEmail = email.trim().toLowerCase();
    const resolvedRole = initialRole || (localStorage.getItem(`oracle_role_${cleanEmail}`) as UserRole) || null;
    const sessionObj: UserSession = { email: cleanEmail, role: resolvedRole };
    
    // If switching or logging into a different user account, clear old cached analysis
    const prevSession = localStorage.getItem("oracle_user_session");
    if (prevSession) {
      try {
        const prev = JSON.parse(prevSession);
        if (prev?.email && prev.email !== cleanEmail) {
          localStorage.removeItem("latest_oracle_report");
        }
      } catch {}
    }

    setUser(sessionObj);
    setRole(resolvedRole);
    localStorage.setItem("oracle_user_session", JSON.stringify(sessionObj));
  };

  const setUserRoleState = (newRole: UserRole) => {
    setRole(newRole);
    if (user?.email) {
      const updated = { ...user, role: newRole };
      setUser(updated);
      localStorage.setItem("oracle_user_session", JSON.stringify(updated));
      if (newRole) {
        localStorage.setItem(`oracle_role_${user.email}`, newRole);
      }
    }
  };

  const logoutUser = async () => {
    setUser(null);
    setRole(null);
    localStorage.removeItem("oracle_user_session");
    localStorage.removeItem("latest_oracle_report");
    localStorage.removeItem("latest_oracle_report_user");
    // Clear Supabase session asynchronously
    try {
      await supabase.auth.signOut();
    } catch {}
    // Instant hard redirect to login page without lingering session states
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  };

  return (
    <AuthContext.Provider value={{ user, role, isLoading, loginUser, setUserRoleState, logoutUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
