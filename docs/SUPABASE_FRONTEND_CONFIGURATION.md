# Beyond Vigintillion — Supabase Frontend Configuration

**Project:** `knqzcuzjfdwyglfdxhxy`  
**Project URL:** `https://knqzcuzjfdwyglfdxhxy.supabase.co`  
**Region:** `eu-west-1`

## Browser package and client

The application uses `@supabase/supabase-js` for Auth, RPC, and Storage. Only the publishable key is allowed in the browser. Never add a Supabase `service_role` key, database password, or secret API key to a `VITE_*` variable, source file, or repository.

Set these Vite variables locally in an ignored `.env.local` file:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The matching Vercel variables already exist for **Production** and **Development**. Their values are stored encrypted in Vercel and are intentionally not copied into this document.

The shared client is lazy-initialized in `src/lib/supabaseClient.ts`. A missing configuration does not prevent the game from booting offline; an online Supabase operation reports a configuration error when invoked.

## Google OAuth configuration

The application runs Vite on port **5173** (`npm run dev`) so the local origin matches the Google OAuth JavaScript origin and Supabase redirect URL already configured.

In Supabase Dashboard → Authentication → URL Configuration:

- Set the Site URL to the canonical Production domain: `https://beyond-vigintillion.vercel.app`.
- Add `http://localhost:5173/auth/callback` to Redirect URLs.
- Add `https://beyond-vigintillion.vercel.app/auth/callback` to Redirect URLs.
- Add an individual Vercel Preview URL only when that preview is intentionally used for OAuth testing. Avoid a broad wildcard that authorizes unrelated Vercel projects.

In Supabase Dashboard → Authentication → Sign In / Providers → Google:

1. Enable Google.
2. In Google Cloud Console → Google Auth Platform → Clients, create a Web application OAuth client. Set Authorized JavaScript origins to:
   - `http://localhost:5173`
   - `https://beyond-vigintillion.vercel.app`
3. Copy the callback URL displayed by Supabase's Google provider panel into Google's Authorized redirect URIs. For this project URL the standard callback is `https://knqzcuzjfdwyglfdxhxy.supabase.co/auth/v1/callback`; use the exact URL displayed in the Supabase Dashboard if it differs.
4. Enter the Google OAuth Client ID and Client Secret in the Supabase provider settings. Keep the secret in Supabase only; do not put it in Vite, Vercel browser variables, or GitHub.
5. Save, then test sign-in and sign-out on localhost:5173 and the canonical Production domain.

The app uses the shared PKCE Supabase client and the Title Screen's Continue with Google action. OAuth returns to `/auth/callback`, where the SPA entry point and Supabase client complete the PKCE session exchange. The local Enter/Continue Empire action remains available without a session or network connection.

## Existing database foundation — do not recreate

The connected project currently has eight migrations:

1. `001_offline_first_sync_foundation`
2. `002_sync_foreign_key_indexes`
3. `003_private_snapshot_storage`
4. `004_authenticated_offline_sync_rpc`
5. `005_string_safe_sync_cursors`
6. `player_profile_persistence`
7. `player_profile_revision_constraints`
8. `profile_avatar_kind_type_guard`

The repository contains SQL source files for migrations 006–008. The five original foundation migrations (001–005) are recorded in the live Supabase history but do not currently have SQL files in this repository. Do not recreate them blindly; capture and reconcile the exact live definitions before any fresh-project bootstrap or disaster-recovery replay.

The six application tables are in the non-exposed `bv_private` schema:

- `device_registry`
- `sync_commands`
- `sync_events`
- `sync_cursors`
- `save_snapshot_manifests`
- `player_profiles`

The exposed `public` schema contains six authenticated RPC entry points:

- `bv_register_device`
- `bv_enqueue_command`
- `bv_pull_sync_events`
- `bv_ack_sync_events`
- `bv_get_player_profile`
- `bv_upsert_player_profile`

Direct client access to `bv_private` is intentionally denied. The RPCs validate `auth.uid()`, ownership of the registered device, idempotency, payload size, and event cursors. Do not add broad schema/table grants or permissive table policies to silence the advisor's RLS-without-policy information findings.

The private Storage buckets are:
- `bv-private-snapshots` for compressed world snapshots.
- `bv-private-profile-avatars` for user profile portraits (PNG/JPEG/WebP, max 2 MiB).

Both buckets are private and use user-folder ownership policies. Do not make either bucket public.

## Current completion boundary

The backend now includes an owner-only player profile table and authenticated read/upsert RPCs. The application-side typed transport is implemented in `src/lib/supabasePlayerProfile.ts`, but the profile editor/outbox coordinator still needs to invoke it and reconcile remote revisions. Cross-device avatar restore also needs UI integration.

This does **not** claim full cloud synchronization is complete. The server-side causal command processor/event generation, receipt/confirmation path, public/world event fan-out, and client snapshot upload/restore orchestration still need implementation and acceptance tests. Do not enqueue live gameplay commands or rely on cloud recovery until those paths are proven.
