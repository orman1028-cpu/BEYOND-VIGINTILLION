# Beyond Vigintillion — Player Identity & Domain Sync Contract (v2)

- **Owner:** Gemini (Frontend Owner)
- **Status:** Frontend Complete & Verified — Backend Replay / Storage / Profile RPC Endpoints Pending (ChatGPT)
- **Related Prior Contract:** `docs/UNIFIED_LEADERBOARD_CONTRACT_V1.md` (v1.1 preserved)
- **IndexedDB Database:** `bv_unified_leaderboard_v1` (**version 3**)

> **IMPORTANT:** This document defines frontend–backend data contracts and typed transport seams ONLY. No undeployed Supabase RPC names are invented or bound in frontend code, and `src/lib/database.types.ts` is untouched.

---

## 1. Authoritative Ownership & Privacy Separation

| Identity Surface | Source of Truth | Exposed Publicly? | Notes |
| --- | --- | --- | --- |
| Personal Player Profile | `state.playerProfile` | **NO** (default `'private'`) | Shared identically across Personal & Executive views; survives role transitions. |
| Public Player Profile Projection | `projectPublicPlayerProfile()` | Only if `profileVisibility === 'public'` | Strips email, auth UUID, local metadata, `mediaId` bytes. |
| Company Profile Identity | `playerProfile.companyPublicName` | Opt-in / separate | NEVER auto-mirrors owner's personal `displayName`. Default: `'Independent Enterprise'`. |
| Global Leaderboard Identity | Server-projected standings | Only if `leaderboardOptIn === true` | Client NEVER submits authoritative scores or ranks. |
| AI / NPC Registry | `RIVAL_PROFILES` & `portraitManifest.ts` | Static world data | Untouched; never shares `player-default-portrait.png`. |

---

## 2. Player Profile Model (v2 Additive Schema)

Preserves all v1 fields (`displayName`, `title`, `biography`, `emblem`, `createdAt`, `updatedAt`) and adds:

| Field | Type | Limits / Default | Edit Authority |
| --- | --- | --- | --- |
| `displayName` | `string` | 2–48 chars (UI placeholder: `'Player'`) | Player |
| `title` | `string` | Whitelisted earned titles | Domain / Achievement / Prestige Engine |
| `customHeadline` | `string` | 0–100 chars (default `''`) | Player (distinct from earned `title`) |
| `motto` | `string` | 0–120 chars (default `''`) | Player |
| `location` | `string` | 0–80 chars (default `''`) | Player (optional) |
| `biography` | `string` | 0–1,200 chars | Player |
| `expertiseTags` | `string[]` | Max 6 tags, each 1–28 chars, deduplicated | Player |
| `companyPublicName` | `string` | 0–48 chars (default `''`) | Player (separate from `displayName`) |
| `profileVisibility` | `'private' \| 'public'` | Default **`'private'`** | Player |
| `leaderboardOptIn` | `boolean` | Default **`false`** | Player |
| `avatarRef` | `PlayerAvatarRef` | Default `/assets/player/player-default-portrait.png` | Player (metadata only; bytes in `profile_media`) |
| `profileVersion` | `number` | Monotonic integer >= 1 | Local edit increments; remote conflict checked |
| `lastSyncedRevision` | `number` | Integer >= 0 (default `0`) | Advanced ONLY after server ACK |
| `profileUpdatedOffline` | `boolean` | Default `false` | Cleared after server sync ACK |

### Local-First Edit & Revision Conflict Handling

1. Edits commit immediately to local save state and increment `profileVersion`.
2. Structured metadata (NEVER image blobs!) is queued in IndexedDB `profile_outbox`.
3. `detectProfileRevisionConflict(local, remoteRevision)`:
   - `dirtyOffline && remote > base && remote !== local` -> `hasConflict: true`, `merge_required`
   - `!dirtyOffline && remote > local` -> `fast_forward_remote`
   - `dirtyOffline && remote <= base` -> `push_local`
4. Typed frontend transport seam: `PlayerProfileSyncTransport` (`src/lib/playerProfileSync.ts`).

---

## 3. Avatar Media Architecture (Separate From Domain RPCs)

- **Default Player Portrait:** `public/assets/player/player-default-portrait.png` (512×512 PNG, square 1:1, borderless, zero text/frame, zero overlap with `public/assets/npc-portraits/*`).
- **Custom Portrait Validation:** PNG / JPEG / WebP only, max **2 MB**, clamped crop `{ x: -100..100, y: -100..100, zoom: 1..3 }`.
- **Local Durable Persistence:** Stored in IndexedDB object store **`profile_media`** (`keyPath: 'mediaId'`).
- **Upload Status Lifecycle:** `'local_only' | 'pending_upload' | 'uploaded' | 'error'`.
- **Hard Boundary:** Binary image bytes (`Blob`, `ArrayBuffer`, base64 data URLs) are **STRICTLY FORBIDDEN** inside domain command outbox payloads (`causal.*`). Future Object Storage upload uses the typed `PlayerAvatarUploadTransport` seam.

---

## 4. Domain Event Synchronization (`causal.*` Outbox v2 — Replay Envelope Contract)

Primary storage migrated from `localStorage` (`bv_causal_outbox_v1`) to IndexedDB **`domain_outbox`** (`bv_unified_leaderboard_v1` v3). Legacy entries are migrated non-destructively on startup (flag written ONLY after IndexedDB commit succeeds).

### Typed Immutable `DomainCommandEnvelope`

Every committed replayable action builds a frozen `DomainCommandEnvelope` directly from the player's **original action intent & parameters** — NEVER from `latestAudit`, `title`, `cashDelta`, post-transaction balances, wealth, scores, or rank.

| Field | Type | Description |
| --- | --- | --- |
| `commandId` | `string` (UUID v4) | Stable across retries; generated once when player submits the intent (`requestTransaction` / direct action). |
| `commandType` | `string` | Dot-namespaced `causal.<suffix>`, max **80 chars total** (`causal.` = 7 chars, suffix max **73 chars**). |
| `actionId` | `string` | Canonical action identifier executed by the domain gateway or handler. |
| `moduleId` | `string` | Authoritative module ID (e.g. `bv.core`, `bv.personal_career`, `bv.banking_core`). |
| `actorId` | `string` | Originating actor (`'player'`). |
| `idempotencyKey` | `string` | Stable transaction/action idempotency key. |
| `schemaVersion` | `number` | Outbox envelope schema version (`2`). |
| `actionVersion` | `number` | Version of the action parameter contract (default `1`). |
| `rulesetVersion` | `string` | Ruleset identifier for deterministic server replay (`'bv-ruleset-v31'`). |
| `contextVersion` | `number` | Causal context version at execution time. |
| `txSequence` | `number` | Verifiable monotonic transaction sequence number. |
| `createdAt` | `number` | Execution timestamp (epoch ms). |
| `args` | `Json` | Original intent parameters ONLY (e.g. `{ serviceId: 'electricity' }`, `{ businessId, count }`, `{ clickCount }`). |

### Forbidden Authoritative Outcome Keys in `args`

`validateReplayArgsClean()` rejects top-level derived outcome keys inside `args`:
`cashDelta`, `cashAfter`, `finalBalance`, `endingBalance`, `balanceAfter`, `revenueAfter`, `wealth`, `totalWealth`, `netEquity`, `netIncomePerSec`, `score`, `empireScore`, `leaderboardScore`, `rank`.

Binary values (`Blob`, `ArrayBuffer`, `TypedArray`, base64 data URLs) are also strictly rejected.

### Wire Payload (`SyncCommandInput` -> `public.bv_enqueue_command`)

```json
{
  "deviceId": "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx",
  "commandId": "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx",
  "commandType": "causal.build_essential_facility",
  "schemaVersion": 2,
  "payload": {
    "actionId": "build_essential_facility",
    "moduleId": "bv.core",
    "actorId": "player",
    "idempotencyKey": "tx-...",
    "actionVersion": 1,
    "rulesetVersion": "bv-ruleset-v31",
    "contextVersion": 42,
    "txSequence": 42,
    "createdAt": 1700000000000,
    "clientFingerprint": {
      "algorithm": "fnv1a-64-dual",
      "value": "0123456789abcdef",
      "authoritative": false
    },
    "args": {
      "serviceId": "electricity"
    }
  }
}
```

### Strict 80-Character Command Type Validation (Zero Truncation)

- Supabase DB limit: **80 chars total** (`causal.` = **7 chars** + suffix max **73 chars**).
- Pattern: `/^causal\.[a-z0-9][a-z0-9._-]{0,72}$/`.
- **NO silent truncation:** If an unmapped `actionId` exceeds 73 suffix chars (80 total), `tryFormatCausalCommandType` returns `{ ok: false }` and `formatCausalCommandType` throws so two distinct long action IDs can never collide.
- Legacy colon-namespaced action IDs are mapped explicitly via `CAUSAL_COMMAND_TYPE_EXPLICIT_MAP` (`career:action`, `career:accept_offer`, `bpe:fx_open_vault`, `bpe:fx_remit`, `pfm:preset`, `pfm:custom_budget`, `pfm:update_envelope`, `pfm:add_goal`).

### Fingerprint Semantics: Client `fnv1a-64-dual` vs Server `SHA-256`

- Client `payloadHash` (`clientFingerprint.value`) is a **non-cryptographic 64-bit dual FNV-1a local integrity fingerprint** (16 lowercase hex chars) used ONLY for offline duplicate/conflict checks inside IndexedDB.
- It is **NOT cryptographic** and **NOT equivalent** to Supabase/PostgreSQL **SHA-256** (64 lowercase hex chars).
- **Cross-Algorithm ACK Rule:** Neither `parseCommandAckResponse()` nor `classifyCausalAckFailClosed()` ever equates a 64-char SHA-256 digest directly to a 16-char FNV-1a-64 fingerprint. When the server returns a duplicate ACK containing a SHA-256 digest:
  - If the server explicitly signals `idempotency_verified: true` (or `payloadVerified: true`), the client trusts the server's command-ID idempotency verification.
  - Otherwise, it **fails closed** (`MALFORMED` / `DUPLICATE_HASH_ALGORITHM_MISMATCH`) and keeps the entry queued for safe reconciliation without dropping it.

### Invariants

1. `commandId` and `deviceId` are strictly RFC-4122 UUIDs (stable across retries).
2. `commandType` strictly uses dot namespace `causal.<suffix>` (`<= 80` chars, zero truncation).
3. `args` contains immutable player intent only — never derived outcomes, scores, ranks, or binary image blobs.
4. **Account Ownership & Isolation:**
   - Anonymous events (`ownerUserId: null`) stay local and are **NEVER** sent under an arbitrary account.
   - Explicit first-account claim (`controller.claimAnonymousDomainEvents(userId)`) binds unclaimed anonymous events durably.
   - Once bound to Account A, events NEVER move to Account B or mix during account switching.
5. **Device Storage Honesty:** `deviceIdPersistent` is `true` ONLY when backed by IndexedDB (`'indexeddb'`), and `false` when running in `'memory-volatile'`.
6. **Fail-Closed ACK / Receipt Semantics:**
   - `received`, `accepted`, `queued`, `duplicate_pending` -> **`SUBMITTED`** (never `CONFIRMED`!).
   - Duplicate ACK without matching same-algorithm proof or explicit `idempotency_verified: true` -> rejected fail-closed.
   - Only authoritative server confirmation (`confirmed` / `processed` / `applied`) -> **`CONFIRMED`** and advances `lastSyncedAt` / decimal `lastCursor`.
   - Unacknowledged, failed, submitted, or conflicted commands are NEVER dropped or silently evicted.
7. **Unified Coordinator:** Flushed automatically by `UnifiedLeaderboardSyncController` on `startup`, `online`, `auth_recovery`, `pageshow`, `focus`, `visibilitychange`, scheduled exponential backoff retry, and 30s `RPC_MISSING` backend recovery. Zero manual `Sync` button exists.

---

## 5. Leaderboard Checkpoint Separation

`leaderboard.projection_checkpoint` remains strictly metadata (`seasonId`, `algorithmVersion`, `bucket`, `revision`, `resetGeneration`, `simulatedSeconds`, `capturedAt`, `hasRegisteredCompany`, `projectionContentHash`, `categoryCount`). Global rankings MUST be computed server-side by replaying validated `causal.*` domain events.

---

## 6. Readiness Disclosure

Global cross-account leaderboard and cross-device profile sync are **NOT** yet active end-to-end until backend (ChatGPT) implements and deploys:
1. Authoritative server replay worker over `causal.*` `DomainCommandEnvelope` payloads using `rulesetVersion`, `actionVersion`, `txSequence`, and `args`.
2. Server-side **SHA-256** canonical payload hashing & `idempotency_verified` duplicate ACK reporting (never comparing directly to client `fnv1a-64-dual`).
3. Command receipt / processing status read endpoint matching `parseCommandReceiptResponse`.
4. Verified global leaderboard projection RPC honoring `leaderboardOptIn` and separate `companyPublicName`.
5. Authenticated player profile read/write & Object Storage avatar upload endpoints matching the typed seams in `src/lib/playerProfileSync.ts`.

