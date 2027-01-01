import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const supabaseUrl = viteEnv?.VITE_SUPABASE_URL?.trim() ?? "";
const supabasePublishableKey =
  viteEnv?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

let browserClient: SupabaseClient<Database> | null = null;

/**
 * True when the public Supabase settings are available in this Vite build.
 * The app remains bootable offline or in an unconfigured local environment.
 */
export function isSupabaseConfigured(): boolean {
  return supabaseUrl.length > 0 && supabasePublishableKey.length > 0;
}

/**
 * Returns one shared browser client. A missing configuration is reported only
 * when an online Supabase feature is actually invoked, preserving offline boot.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase belum dikonfigurasi. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  browserClient ??= createClient<Database>(
    supabaseUrl,
    supabasePublishableKey,
    {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
        persistSession: true,
      },
    }
  );

  return browserClient;
}
