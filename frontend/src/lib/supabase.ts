import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Google sign-in goes through Supabase Auth. It is only enabled when both public env vars are set;
// without them the app still works with email + password accounts on the backend.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;
export const googleSignInEnabled = Boolean(supabase);
