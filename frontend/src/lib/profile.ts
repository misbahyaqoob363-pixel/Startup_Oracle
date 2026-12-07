// The user's profile: saved on the server (/auth/profile) and cached on this device for instant reads.
import { api } from "@/lib/api";

export interface UserProfile {
  full_name?: string;
  title?: string;
  company?: string;
  company_stage?: string;
  sector?: string;
  city?: string;
  country?: string;
  linkedin?: string;
  website?: string;
  phone?: string;
  bio?: string;
  goal?: string;
  onboarded?: boolean;
  updated_at?: string;
  /** Legacy local-only field, read for backwards compatibility. */
  name?: string;
}
/** Backwards-compatible alias. */
export type LocalProfile = UserProfile;

const key = (email: string) => `so_profile_${email.toLowerCase()}`;

export function getProfile(email: string): UserProfile {
  if (typeof window === "undefined" || !email) return {};
  try {
    const p = JSON.parse(localStorage.getItem(key(email)) || "{}") as UserProfile;
    if (!p.full_name && p.name) p.full_name = p.name;
    if (!p.name && p.full_name) p.name = p.full_name;
    return p;
  } catch {
    return {};
  }
}

export function saveProfile(email: string, profile: UserProfile) {
  const merged = { ...profile, name: profile.full_name || profile.name };
  localStorage.setItem(key(email), JSON.stringify(merged));
  window.dispatchEvent(new Event("so-profile-changed"));
}

/** Loads the profile from the server and refreshes the local cache. */
export async function fetchProfile(email: string): Promise<UserProfile> {
  const res = await api<{ profile: UserProfile }>("/auth/profile");
  const local = getProfile(email);
  // Migrate details saved before profiles lived on the server.
  const migrate = !res.profile?.full_name && local.full_name;
  const profile = migrate ? await updateProfile(email, { ...local, name: undefined, updated_at: undefined }) : res.profile || {};
  saveProfile(email, profile);
  return profile;
}

/** Saves fields to the server (merged with what's there) and caches the result. */
export async function updateProfile(email: string, fields: UserProfile): Promise<UserProfile> {
  const body: Record<string, unknown> = { ...fields };
  delete body.name;
  delete body.updated_at;
  const res = await api<{ profile: UserProfile }>("/auth/profile", { method: "PUT", body });
  saveProfile(email, res.profile);
  return res.profile;
}

/** Best available human name: profile name, else a tidy version of the email's local part. */
export function displayName(email: string): string {
  const name = (getProfile(email).full_name || "").trim();
  if (name) return name;
  const local = email.split("@")[0] || "";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(" ");
}
