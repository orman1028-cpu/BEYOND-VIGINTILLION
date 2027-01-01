# Save Persistence & Recovery Architecture

## Status and scope

This document describes the browser-local save implementation introduced with the centralized Shop release.

There are two independent version numbers:

| Version | Meaning |
|---|---|
| Game save schema | SAVE_SCHEMA_VERSION = 29 — serialized GameState format, including Shop |
| IndexedDB database schema | beyond-vigintillion-save, database version 1 — browser storage layout |

The IndexedDB backend migration does not change the serialized GameState format. It does not require a schema v30 bump.

## Storage authority

IndexedDB is the authoritative primary store when available. The database contains four object stores:

| Store | Purpose |
|---|---|
| snapshots | Current primary and the previous valid backup |
| corruptArchives | Bounded raw corrupt snapshot archive |
| metadata | Database version and monotonically increasing save revision |
| leases | Fallback single-writer lease when Web Locks is unavailable |

The existing localStorage keys remain as a compatibility mirror during the migration and rollout:

- beyond_vigintillion_save_v2
- beyond_vigintillion_backup_v2
- legacy single-slot corrupt archive keys
- beyond_vigintillion_corrupt_archive_v1 — bounded five-entry-per-slot compatibility archive

The migration never deletes the existing primary or backup merely because IndexedDB has been initialized. A successful IndexedDB checkpoint is mirrored to the legacy keys where browser quota permits. This preserves compatibility with manual backup/export and emergency fallback code.

This is browser-local persistence. It is not cloud synchronization and does not make progress portable between devices or browser profiles.

## Startup migration

The application displays a storage initialization screen before opening the game.

The migration procedure is:

1. Open or create the IndexedDB database and acquire the save writer lock.
2. Read the current IndexedDB primary/backup and the legacy localStorage primary/backup.
3. Validate each envelope by parsing the payload, checking its checksum, and running the existing save-schema migration.
4. Collect invalid primary/backup bytes and the old fixed archive keys without discarding them.
5. Select the newest complete valid snapshots using their save timestamps and revision metadata.
6. In one IndexedDB readwrite transaction, write the selected primary, previous valid backup, bounded corrupt archives, and migration/revision metadata.
7. Read the committed IndexedDB slots and refresh the localStorage compatibility mirror.
8. Only then initialize the game with the recovered GameState.

If the primary is corrupt but a valid backup exists, the backup becomes the recovered primary. The damaged source is retained in the archive. If no valid snapshot exists, the damaged bytes are archived and the existing clean-start recovery behavior remains explicit.

The old localStorage source is deliberately retained after migration. Do not clear browser site data during rollout.

## Atomic checkpoint transaction

Each IndexedDB save uses one readwrite transaction covering snapshots, corruptArchives, metadata, and leases.

Inside the transaction the storage layer:

- validates the existing primary and backup before rotation;
- archives corrupt primary/backup bytes;
- selects the newest valid previous snapshot;
- writes that snapshot to the backup slot;
- writes the new primary;
- advances the revision counter;
- retains at most five unique corrupt payloads per slot.

The browser commits all object-store changes together or aborts the transaction. A partial primary/backup update must not be treated as a committed IndexedDB checkpoint.

The localStorage mirror is not an atomic database transaction. IndexedDB is authoritative; if the mirror cannot be updated because of quota or browser restrictions, IndexedDB remains the durable copy and an error event is surfaced if the IndexedDB transaction itself fails.

The save API remains synchronous at existing gameplay call sites to avoid changing every action contract. Browser writes are serialized through one promise queue. The compatibility mirror is written synchronously and IndexedDB commits asynchronously in the same ordered queue. The manual Save action awaits that queue before reporting success; destructive reset waits for the new primary commit before clearing recovery history. The app surfaces asynchronous IndexedDB failures rather than silently treating them as durable success.

## Single-writer multi-tab policy

Only one same-origin tab may write the empire save.

Preferred coordination uses the browser Web Locks API with an exclusive lock named beyond-vigintillion-save-writer-v1.

When Web Locks is unavailable, the storage layer uses an IndexedDB transaction-backed lease with:

- a 15-second lease expiry;
- a heartbeat every 4 seconds;
- owner ID validation before each checkpoint;
- automatic recovery after a tab crash or browser termination once the lease expires.

If IndexedDB itself is unavailable, Web Locks protect the localStorage fallback where supported; otherwise a best-effort expiring localStorage lease is used.

A non-owner tab is read-only and cannot call the browser save writer. The UI explains that another tab owns the save session. After the owner tab closes, the user can reload the read-only tab to acquire the writer lock. BroadcastChannel communicates committed revisions and writer release events; the localStorage storage event remains the compatibility notification.

A page entering the back-forward cache retains its writer lock because it is still a live resumable editor. The lock is released on an actual page exit after queued IndexedDB writes have drained.

## Corrupt archive retention

The archive is a bounded ring, not a single permanently occupied slot:

- maximum five unique raw payloads for the primary slot;
- maximum five unique raw payloads for the backup slot;
- newest archives are retained;
- repeated identical payloads are de-duplicated;
- archive metadata includes slot, source, reason, and archive time.

The IndexedDB archive is authoritative when IndexedDB is available. The localStorage archive ring preserves compatibility and is used by the synchronous fallback and legacy tests.

This bounds storage growth while preserving multiple recent recovery points. The ring is not an unlimited forensic history; users should export a backup code before destructive resets or browser/device migration.

## Autosave and lifecycle

The existing gameplay autosave cadence remains five seconds when autoSaveEnabled is true. Critical actions continue to request immediate checkpoints. Backgrounding and page lifecycle handlers attempt a checkpoint so offline progression can resume from the last persisted timestamp.

Closing the page drains the queued IndexedDB writes before releasing the writer lock and closing the database connection. A sudden process kill can still lose progress generated after the last completed checkpoint; no browser storage system can guarantee execution of an unload handler after an operating-system kill.

## Recovery and failure policy

- Valid primary: load primary.
- Primary missing/invalid and valid backup exists: recover backup and report recovery.
- Both snapshots invalid: archive available bytes and use explicit clean-start behavior; never silently overwrite the corrupt bytes without archiving.
- IndexedDB unavailable: use the single-writer localStorage fallback.
- IndexedDB transaction fails: retain localStorage mirror and surface a persistent save error notification.
- Another tab owns the writer: remain read-only; do not silently fork or overwrite the shared save.
- Archive ring full: rotate the oldest archive for that slot only after retaining the newer archive record.

## Verification coverage

The unit suite covers:

- current and legacy save-schema migration;
- checksum and corruption validation;
- primary/backup recovery;
- bounded local corrupt-archive rotation;
- preservation of the valid backup after an interrupted mirror write;
- clear-history and reset behavior.

The Chromium browser acceptance harness covers:

- first-run migration from populated localStorage into IndexedDB;
- preservation of source primary/backup bytes during migration;
- atomic primary advance and backup retention;
- corrupt IndexedDB/localStorage primary recovery from a valid backup;
- retention of both corrupt raw payloads;
- post-recovery save and backup rotation;
- second same-origin tab being read-only while the first owns the Web Lock;
- writer reacquisition after the first tab closes.

Run the browser harness through CI with the Vite test server and Playwright Chromium. A successful Vite bundle alone is not evidence that these storage transactions passed.
