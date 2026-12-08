// Thin client for the Startup Oracle FastAPI backend.

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

/** The system walkthrough page; it is told where the API lives so its live status works in every environment. */
export const WALKTHROUGH_URL = `/walkthrough?api=${encodeURIComponent(API_BASE)}`;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function readableDetail(detail: unknown): string | null {
  if (!detail) return null;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // FastAPI validation errors
    const first = detail[0] as { msg?: string; loc?: unknown[] } | undefined;
    if (first?.msg) {
      const field = Array.isArray(first.loc) ? String(first.loc[first.loc.length - 1]) : "";
      return field ? `${field.replace(/_/g, " ")}: ${first.msg}` : first.msg;
    }
  }
  return null;
}

const SESSION_KEY = "so_session";

/** Signed session token issued by the backend at sign-in. */
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return (JSON.parse(localStorage.getItem(SESSION_KEY) || "null") as { token?: string } | null)?.token || null;
  } catch {
    return null;
  }
}

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  let res: Response;
  try {
    const headers: Record<string, string> = {};
    if (options.body) headers["Content-Type"] = "application/json";
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method || (options.body ? "POST" : "GET"),
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(
      "Can't reach the Startup Oracle server. Check that the backend is running and try again.",
      0
    );
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.status === 401 && typeof window !== "undefined" && getToken() && !path.startsWith("/auth/")) {
    // Session expired or revoked: tell the app to sign the user out.
    window.dispatchEvent(new Event("so-session-expired"));
  }
  if (!res.ok) {
    const detail = readableDetail((data as { detail?: unknown } | null)?.detail);
    throw new ApiError(detail || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export interface ServerStatus {
  status: string;
  version: string;
  capabilities?: { llm: boolean; live_research: boolean; supabase: boolean };
}

export function getServerStatus(signal?: AbortSignal) {
  return api<ServerStatus>("/", { signal });
}
