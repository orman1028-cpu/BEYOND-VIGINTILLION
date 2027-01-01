import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import {
  runStrictRuntimeOnlineCall,
  runWithRuntimeFailSafe,
} from "./onlineRuntime";
import { getSupabaseClient } from "./supabaseClient";
import { reportSupabaseBackendError } from "./serverStatus";

/**
 * Starts Google OAuth and returns to the app callback route.
 * Supabase Auth exchanges the PKCE code on the SPA entry point; local game
 * startup remains independent of the resulting cloud session.
 */
export async function signInWithGoogle(redirectTo?: string): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("Google Sign-In hanya dapat dimulai dari browser.");
  }

  const target =
    redirectTo ?? new URL("/auth/callback", window.location.origin).toString();
  await runStrictRuntimeOnlineCall({
    serviceId: "cloud_auth",
    onRemoteError: (error) => {
      reportSupabaseBackendError(error);
    },
    remoteCall: async () => {
      const { error } = await getSupabaseClient().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: target,
        },
      });

      if (error) {
        throw error;
      }
    },
  });
}

export async function getCurrentSession(): Promise<Session | null> {
  const outcome = await runWithRuntimeFailSafe<Session | null>({
    serviceId: "cloud_auth",
    remoteCall: async () => {
      const { data, error } = await getSupabaseClient().auth.getSession();
      if (error) {
        reportSupabaseBackendError(error);
        throw error;
      }
      return data.session;
    },
    // Offline-first: startup continues seamlessly without flashing an auth error.
    localFallback: () => null,
  });

  return outcome.value;
}

export async function signOutCurrentSession(): Promise<void> {
  await runStrictRuntimeOnlineCall({
    serviceId: "cloud_auth",
    onRemoteError: (error) => {
      reportSupabaseBackendError(error);
    },
    remoteCall: async () => {
      const { error } = await getSupabaseClient().auth.signOut({ scope: "local" });
      if (error) {
        throw error;
      }
    },
  });
}

export function subscribeToAuthChanges(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): () => void {
  const { data } = getSupabaseClient().auth.onAuthStateChange(callback);
  return () => data.subscription.unsubscribe();
}
