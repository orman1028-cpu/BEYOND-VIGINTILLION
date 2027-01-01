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

The connected project already has five migrations:

1. `001_offline_first_sync_foundation`
2. `002_sync_foreign_key_indexes`
3. `003_private_snapshot_storage`
4. `004_authenticated_offline_sync_rpc`
5. `005_string_safe_sync_cursors`

The five application tables are in the non-exposed `bv_private` schema:

- `device_registry`
- `sync_commands`
- `sync_events`
- `sync_cursors`
- `save_snapshot_manifests`

The exposed `public` schema contains four authenticated RPC entry points:

- `bv_register_device`
- `bv_enqueue_command`
- `bv_pull_sync_events`
- `bv_ack_sync_events`

Direct client access to `bv_private` is intentionally denied. The RPCs validate `auth.uid()`, ownership of the registered device, idempotency, payload size, and event cursors. Do not add broad schema/table grants or permissive table policies to silence the advisor's RLS-without-policy information findings.

The private Storage bucket `bv-private-snapshots` already exists with user-folder RLS policies. Keep it private.

## Current completion boundary

This setup adds the browser SDK client, typed RPC calls, and Google OAuth helpers. It does **not** claim end-to-end cloud synchronization is complete. The server-side command processor/event generation and the client snapshot upload/restore orchestration still need implementation and integration tests. Do not enqueue live gameplay commands or rely on cloud recovery until those paths are proven.
