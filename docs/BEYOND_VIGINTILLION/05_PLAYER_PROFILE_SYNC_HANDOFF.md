# Beyond Vigintillion — Player Profile Backend Integration Handoff

**Tanggal:** 2 Januari 2027  
**Status:** Backend transport and editor/outbox coordinator implemented; live authenticated browser acceptance remains an environment-dependent release gate.
**Frontend owner:** Gemini (do not redesign UI or change theme).

## 1. Scope

Connect the existing Player Identity Editor and its IndexedDB profile outbox to the Supabase profile transport. Preserve the current UI, theme, local save ordering, and offline-first recovery contract.

Do not create a second database, account system, profile store, or cloud provider. Use the existing shared Supabase client and the existing IndexedDB stores.

## 2. Backend contract now deployed

Project ref: \`knqzcuzjfdwyglfdxhxy\`.

Private table:
- \`bv_private.player_profiles\` — one row per \`auth.uid()\`, server revision, profile version, metadata snapshot, last revision UUID and SHA-256 receipt.

Authenticated RPC:
- \`bv_get_player_profile()\`
- \`bv_upsert_player_profile(p_revision_id, p_expected_revision, p_snapshot)\`

Private avatar bucket:
- \`bv-private-profile-avatars\`
- PNG/JPEG/WebP, max 2 MiB, owner-folder policies.
- Object path: \`{auth.uid()}/{mediaId}.{png|jpg|webp}\`.

Browser transport module:
- \`src/lib/supabasePlayerProfile.ts\`
- \`fetchRemotePlayerProfile(ownerUserId)\`
- \`createSupabasePlayerProfileSyncTransport()\`
- \`createSupabasePlayerAvatarUploadTransport()\`
- \`downloadPrivatePlayerAvatar(mediaId, ownerUserId)\` — resolves the object extension from verified image bytes.

Types have been added to \`src/lib/database.types.ts\`. No service-role key is used by the browser.

## 3. Implemented frontend integration sequence

### On explicit profile save

1. Keep the existing local state commit as the first durable operation.
2. Keep the structured revision in IndexedDB \`profile_outbox\`; never place avatar bytes in that queue or in domain command RPCs.
3. Only read and process entries matching the active authenticated \`ownerUserId\`. Anonymous entries remain unclaimed and unsent.
4. For \`avatarKind === 'custom'\`, load the matching \`profile_media\` record, verify its owner, upload it through the avatar transport, and persist \`uploadStatus: 'uploaded'\` plus \`remoteStoragePath\` locally before submitting profile metadata.
5. Submit metadata through \`createSupabasePlayerProfileSyncTransport()\` and \`upsertProfileRevision(entry, ownerUserId)\`.
6. Only an acknowledged \`outcome: 'synced'\` may set the queue entry to \`SYNCED\` and advance the profile's \`lastSyncedRevision\` to the returned remote server revision.
7. A network/auth failure must preserve local profile and queue data. A \`rejected\` response must be visible as a retryable or actionable failure, never as success.
8. An \`outcome: 'conflict'\` is durably marked \`CONFLICT\` with its remote revision/snapshot and pauses subsequent revisions. The editor offers an explicit “Keep my edits” reconciliation, queued against that remote server revision.

### Queue ordering and repeated edits

- Read only entries belonging to the exact authenticated owner.
- Process pending entries sequentially by \`profileVersion\` / creation time.
- After a revision ACK, the next queued entry must use the just-returned \`remoteRevision\` as its \`baseSyncedRevision\`; do not reuse a stale base revision for all queued entries.
- Retry a revision with the same \`revisionId\` and identical snapshot. The backend supports idempotent retry for the last committed revision.
- Never use last-write-wins for a remote revision conflict.
- If the current local profile has changed since the acknowledged queue snapshot, update its server base revision but keep \`profileUpdatedOffline = true\` for the newer unsent edit.

### Cross-device profile hydration

- Call \`fetchRemotePlayerProfile(ownerUserId)\` only after the current Supabase session is established.
- \`status: empty\` means no remote profile exists; preserve the local save.
- \`status: found\` returns a structured snapshot and a separate server revision.
- Merge only fields explicitly included in \`PublicProfileSyncPayload\`. Keep system-earned title, account identity, timestamps, and engine-derived career/ownership data authoritative in the game engine; do not accept those from the profile snapshot.
- Do not overwrite local dirty edits or a pending local revision.
- Download private avatar media only for the active owner, validate PNG/JPEG/WebP from object bytes, and persist it into local \`profile_media\` before rendering it as a custom avatar.
- Current snapshot payload does not include full image bytes. Keep avatar transport separate.

## 4. Important revision semantics

There are two different counters:

- \`profileVersion\`: client-local profile edit version.
- \`serverRevision\`: backend optimistic-concurrency revision, returned as \`remoteRevision\` / \`remoteRevisionText\`.

Do not compare these counters as if they were the same number. \`baseSyncedRevision\` and \`lastSyncedRevision\` refer to backend server revision. \`profileVersion\` only orders client-side edits.

If helper \`detectProfileRevisionConflict\` is reused, audit its assumptions before using it for server revision conflict detection.

## 5. User-visible save status

Keep the existing local-save acknowledgement separate from backend synchronization:

- Local durable commit succeeded, backend pending: show wording equivalent to “Saved on this device · Waiting to sync”.
- Remote RPC acknowledged: show “Synced” (or the existing equivalent).
- Remote conflict: show a clear conflict state; do not say Synced.
- Remote unavailable: preserve local save and queue, with a retry affordance.

Never infer remote sync success from IndexedDB write success.

## 6. Required tests

Add tests for:
- Save while offline: local state and profile_outbox survive; no false Synced status.
- Authenticated profile save: first write returns remote revision 1.
- Duplicate retry with same revision UUID and payload is idempotent.
- Stale expected revision returns CONFLICT without replacing the remote profile.
- Two accounts cannot read or modify each other's profile.
- Signed-out / anonymous queue entries are never transmitted or auto-claimed.
- Custom avatar upload uses owner-scoped private path and does not enter domain outbox.
- Failed avatar upload blocks metadata referencing that avatar.
- Profile update while an earlier revision is in-flight does not lose the newer local edit.
- Cross-device hydration preserves engine-derived title/career and local dirty state.
- Network loss after local commit keeps queue retryable.

## 7. Out of scope

- No theme, palette, layout, or visual redesign.
- No replacement of IndexedDB with a cloud-only profile write.
- No Supabase service-role or secret key in client bundles.
- No public profile/leaderboard endpoint in this task.
- No causal command worker or world event fan-out in this task.

## 8. Completion evidence required

Report exact files changed, exact test names/results, typecheck, build output, and a test matrix for online/offline/auth-conflict cases. Live browser verification against this configured Supabase project and a second authenticated browser/device must be recorded before claiming production end-to-end acceptance.

## 9. Verification status for this branch

- `npx --no-install tsc --noEmit`: passed.
- `npm test`: passed, 845 tests.
- `npx --no-install vite build` and `npm run verify:pwa`: passed.
- GitHub Actions `Typecheck, Unit Tests & Build` and the GitHub Pages build/PWA job: passed on the submitted commit.
- Local browser profile check: an anonymous profile save remained `PENDING_LOCAL` after reload; the IndexedDB database was version 4; avatar bytes remained in `profile_media`, while `profile_outbox` held only the avatar media ID and no image bytes.
- GitHub Actions `Browser Acceptance — Banking, Responsive, Offline & Backup` still fails in the banking seed fixture because it has no active personal bank account. The same assertion failed on the pre-change PR head, before this profile integration.
- Live authenticated Supabase writes, server ACK/retry/conflict, and cross-device hydration were not exercised: this workspace had no configured project URL/key or Supabase CLI token. These remain release gates; do not treat this handoff or the local browser check as live backend acceptance.
