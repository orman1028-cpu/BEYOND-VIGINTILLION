# Dokumen 04 — Supabase Backend, Database, RPC, dan Storage

**Versi:** 1.1  
**Tanggal verifikasi:** 2 Januari 2027  
**Project ref:** knqzcuzjfdwyglfdxhxy  
**Supabase account label:** BEYOND VIGINTILLION

## 1. Status ringkas

Project Supabase berstatus `ACTIVE_HEALTHY`. Delapan migration telah diterapkan: lima migration offline-sync foundation, satu migration persistensi profil, dan satu migration pengencangan constraint hash, serta satu migration guard tipe avatar. Enam tabel private dan enam authenticated RPC tersedia. Dua private Storage bucket telah dibuat.

Persistensi profil kini tersedia pada backend dan memiliki transport TypeScript. Integrasi dari editor/outbox UI ke transport masih harus diselesaikan. Ini tetap bukan cloud synchronization end-to-end: command processor, event producer, receipt confirmation, world/public fan-out, dan snapshot client workflow belum tersedia. Tidak ada Edge Function terpasang.

## 2. Project configuration

| Item | Nilai aktual |
|---|---|
| Project name | beyondvigintillion-afk's Project |
| Project ref | knqzcuzjfdwyglfdxhxy |
| URL | https://knqzcuzjfdwyglfdxhxy.supabase.co |
| Region | eu-west-1 |
| PostgreSQL | 17 |
| Status saat diperiksa | ACTIVE_HEALTHY |
| Organization | folgygzolvwxxfdburaq |
| Plan saat diperiksa | Free |

Region eu-west-1 tidak dekat Indonesia. Jangan memindahkan project tanpa evaluasi cost, migration, downtime, dan approval. Minimalkan roundtrip dengan local-first, batching, serta delta sync.

## 3. Migration history

| Migration | Tujuan |
|---|---|
| 001_offline_first_sync_foundation | Tabel inti device/outbox/event/cursor/snapshot |
| 002_sync_foreign_key_indexes | Index untuk foreign keys |
| 003_private_snapshot_storage | Private snapshot bucket dan Storage policies |
| 004_authenticated_offline_sync_rpc | RPC device registration, enqueue, pull, ack |
| 005_string_safe_sync_cursors | Cursor BIGINT disajikan sebagai string |
| 006_player_profile_persistence | Private profile row, authenticated read/upsert RPC, private avatar bucket & owner policies |
| 007_player_profile_revision_constraints | Wajibkan SHA-256 non-null pada profile revision tersimpan |
| 008_profile_avatar_kind_type_guard | Tolak avatarKind JSON null/non-string |

Versi migration aktual:
- 20261230052837
- 20261230052856
- 20261230052904
- 20261230052922
- 20261230053009
- 20270102031741
- 20270102032005
- 20270102033612

### Migration source-of-truth note
The repository currently contains the three profile migration SQL files (006–008), named to match the applied remote versions. The five original foundation migrations (001–005) exist in the live Supabase migration history but their SQL files are not present in the repository's `supabase/migrations` directory. Do not reapply or recreate them blindly on the live project. Before disaster-recovery bootstrap or provisioning a fresh Supabase project, export/reconstruct those five exact definitions from the live schema and commit/reconcile them as an adopted baseline.

## 4. Tabel schema bv_private

Semua tabel memiliki RLS enabled dan tidak mempunyai direct client policies pada baseline. Akses browser langsung ke tabel tidak diberikan; jalur client memakai RPC authenticated yang secara eksplisit memvalidasi auth.uid() dan device ownership.

### 4.1 device_registry
- Composite primary key: user_id, device_id.
- Device name, platform, client_version.
- created_at, last_seen_at, revoked_at.
- Platform dibatasi pada web, android, ios, desktop, unknown.

### 4.2 sync_commands
- id BIGINT identity.
- user_id, device_id, command_id.
- command_type dan schema_version.
- payload JSONB dan payload_sha256.
- status: received, accepted, rejected.
- received_at, processed_at, result, rejection_code.
- Unique idempotency scope: user_id + command_id.
- Payload dibatasi 64 KiB; result 16 KiB.

### 4.3 sync_events
- event_seq BIGINT identity.
- user_id, optional device_id dan command_id.
- event_scope: player, world, public.
- optional world_id.
- event_type, event_version, payload, created_at.
- Event payload dibatasi 64 KiB.
- Tabel dirancang untuk append-only compact events, bukan full world snapshots.

### 4.4 sync_cursors
- user_id + device_id composite primary key.
- last_acked_event_seq BIGINT, minimum zero.
- updated_at.
- Cursor API menggunakan TEXT agar aman dari JavaScript Number precision.

### 4.5 save_snapshot_manifests
- snapshot_id UUID primary key.
- user_id, device_id, optional world_id.
- snapshot_kind: checkpoint, manual, recovery.
- schema_version, engine_version, ruleset_version.
- last_event_seq BIGINT.
- storage_bucket, object_path, sha256, compressed_size_bytes, created_at.
- Snapshot bytes tidak disimpan di row database.

### 4.6 player_profiles
- Satu row per `auth.users.id`; identitas user ditentukan server melalui `auth.uid()`.
- Menyimpan `server_revision` monotonik terpisah dari client `profileVersion`.
- Snapshot hanya metadata profil terstruktur; tidak ada email, UUID auth, title hasil engine, atau byte avatar.
- `last_revision_id` + SHA-256 snapshot mendukung retry idempoten.
- RLS enabled, tanpa direct client policy/GRANT. Akses hanya melalui RPC authenticated.
- Revisi committed wajib memiliki snapshot, revision ID, dan SHA-256 non-null 64 karakter.

## 5. RPC API

Enam RPC berada pada schema public. Semuanya mengambil identitas dari `auth.uid()` dan menggunakan `search_path=''`. Empat RPC device/sync mengharuskan device terdaftar dan tidak revoked. Profile RPC memproses hanya row milik `auth.uid()`. `PUBLIC`/`anon` execution dicabut; `authenticated` mendapat EXECUTE. Direct table access ke `bv_private` tetap ditolak.

### 5.1 bv_register_device
Arguments:
- p_device_id UUID
- p_device_name TEXT default null
- p_platform TEXT default unknown
- p_client_version TEXT default null

Fungsi upsert device milik auth.uid(), memperbarui last_seen_at, menolak device yang revoked, dan memastikan row sync cursor tersedia.

### 5.2 bv_enqueue_command
Arguments:
- p_device_id UUID
- p_command_id UUID
- p_command_type TEXT
- p_schema_version SMALLINT
- p_payload JSONB

Validasi:
- user terautentikasi;
- device milik user dan active;
- command type mengikuti allowlisted pattern;
- schema version positif;
- payload tidak lebih dari 64 KiB;
- server menghitung SHA-256 dari payload JSONB;
- duplicate command id dengan type/schema/hash sama mengembalikan duplicate result;
- command id yang sama dengan payload berbeda ditolak.

RPC ini baru menerima command ke outbox dengan status received. Ia belum memproses domain command.

### 5.3 bv_pull_sync_events
Arguments:
- p_device_id UUID
- p_after_event_seq TEXT default 0
- p_limit INTEGER default 100, dibatasi maksimal 200.

Menghasilkan event berurutan setelah cursor. event_seq dikembalikan sebagai string dan hasMore memberi informasi pagination.

**Batas aktual:** filter saat ini adalah user_id milik pemanggil. world/public cross-user fan-out belum diimplementasikan walaupun event_scope memiliki nilai world dan public.

### 5.4 bv_ack_sync_events
Arguments:
- p_device_id UUID
- p_event_seq TEXT

Memastikan cursor format valid, device milik user, sequence tidak lebih besar dari max user event, lalu melakukan monotonic cursor update menggunakan greatest().

### 5.5 bv_get_player_profile
- Tanpa argumen; mengembalikan `status: empty` atau `found`, `remoteRevisionText` (string aman untuk BIGINT), dan snapshot profil pemilik saja.

### 5.6 bv_upsert_player_profile
Arguments:
- `p_revision_id UUID` — stable revision UUID untuk retry.
- `p_expected_revision BIGINT` — server revision terakhir yang diketahui client.
- `p_snapshot JSONB` — metadata profil terstruktur tanpa binary image.

Validasi field, panjang, tags, emblem, visibility, crop, profileVersion, payload size, custom-avatar ownership, dan schema allowlist dilakukan di database. Per-user advisory transaction lock + row lock menserialkan write. Write hanya committed jika expected revision cocok; stale write mengembalikan `status: conflict` dan remote snapshot. Retry dengan revision ID + hash identik mengembalikan idempotent `synced`; pemakaian ulang ID dengan payload berbeda ditolak.

## 6. Private Storage

| Item | Nilai |
|---|---|
| Bucket | bv-private-snapshots |
| Public | false |
| Max file size | 67,108,864 bytes (64 MiB) |
| Allowed MIME | application/octet-stream, application/gzip, application/zip |

Storage policies pada storage.objects:
- authenticated users can INSERT/upload own snapshots;
- SELECT/read own snapshots;
- UPDATE own snapshots;
- DELETE own snapshots.

Ownership diperiksa dari folder pertama object path yang harus sama dengan auth.uid(). Rekomendasi object path: user_id/device_id/snapshot_id.

### 6.2 Profile avatars
| Item | Nilai |
|---|---|
| Bucket | `bv-private-profile-avatars` |
| Public | false |
| Max file size | 2,097,152 bytes (2 MiB) |
| Allowed MIME | image/png, image/jpeg, image/webp |

Owner policies berlaku untuk INSERT/SELECT/UPDATE/DELETE dan membatasi folder pertama ke `auth.uid()`. Object path: `user_id/media_id.(png|jpg|webp)`. RPC profile menolak referensi custom avatar bila objek milik user belum terunggah. Avatar bytes tidak boleh dimasukkan ke domain command RPC.

## 7. RLS dan function security

- Private tables RLS enabled, no direct policies: intended closed-by-default design.
- Six SECURITY DEFINER warnings from linter: expected because authenticated calls public RPC; tetap perlu audit rutin atas grants, ownership, input, auth.uid(), search_path, and function body.
- All functions had search_path="" in inspection.
- Privilege inspection showed EXECUTE for postgres and authenticated; no PUBLIC or anon.
- Jangan membuka direct policies untuk menyelesaikan lint warning tanpa desain data access baru.

## 8. Google Auth dan URL Configuration

Frontend telah memiliki `@supabase/supabase-js` 2.121.0, shared PKCE client, `getCurrentSession`, `onAuthStateChange` subscription, Google OAuth helper, serta sign-out lokal. Title Screen menampilkan Continue with Google untuk pengguna signed-out dan tetap mengizinkan Enter/Continue Empire tanpa autentikasi. Callback tujuan aplikasi adalah `/auth/callback`.

Dashboard screenshots:
- Site URL: https://beyond-vigintillion.vercel.app
- Redirect allowlist: Production /auth/callback dan localhost:5173/auth/callback
- Google Provider status: ENABLED

Belum diverifikasi:
- Google Client ID/Secret detail;
- credential valid dan cocok dengan Google OAuth web client;
- callback roundtrip end-to-end;
- user create/sign-in and session persistence;
- sign-in and sign-out behavior on installed Android PWA.

Google provider secret harus disimpan di Supabase Dashboard; jangan masuk ke frontend atau repository.

## 9. Vercel environment

Sudah ditambahkan ke project Vercel untuk target Production dan Development:
- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY

Publishable key aman untuk client dengan RLS yang tepat. Jangan menaruh service_role/secret key dalam VITE_ variables. Environment change tidak otomatis mengubah deployment yang sudah ada.

## 10. Linter/advisor findings pada baseline

### Security
- 6 warning authenticated_security_definer_function_executable pada enam RPC. Warning ini perlu ditinjau pada function body/grants; seluruh RPC memang sengaja hanya callable role authenticated dan wajib memeriksa `auth.uid()`.
- 6 info rls_enabled_no_policy pada enam tabel private; sesuai desain deny-direct-client.
- Jangan mengabaikan warning tanpa review.

### Performance
- 9 unused_index findings; workload masih sangat kecil/kosong, jadi jangan drop index hanya berdasarkan status belum digunakan.

Foreign key index warning yang lebih awal telah ditangani pada migration 002.

## 11. Status implementasi profil dan sisa pekerjaan

Sudah diterapkan:
- Table `bv_private.player_profiles` dengan optimistic revision, per-user isolation, JSON schema validation, size limits, dan idempotent last-revision retry.
- RPC `bv_get_player_profile` dan `bv_upsert_player_profile` authenticated-only.
- Private avatar bucket + four owner-folder policies.
- Typed frontend transport `src/lib/supabasePlayerProfile.ts` untuk read, upsert, avatar upload, dan avatar download.
- Pure transport guard tests `src/lib/supabasePlayerProfile.test.ts`.

Belum end-to-end:
- `PlayerIdentityEditor` belum memanggil transport. Queue `profile_outbox` masih lokal dan status UI masih menyebut `Sync pending backend adapter`.
- Profile hydrate/rebase, queue retries, marking `SYNCED`, conflict resolution, and cross-device avatar restore must be integrated with the frontend owner.
- Authenticated browser acceptance test for two real users/devices has not been completed.

## 12. Pekerjaan backend berikutnya

1. Security review dan test RPC dengan authenticated, anon, invalid device, revoked device, oversized payload, idempotency mismatch.
2. Implement command processor server-side.
3. Implement atomic command result + event generation.
4. Rancang access/fan-out untuk world/public events.
5. Implement snapshot manifest create/read/update.
6. Integrasikan upload/download private Storage.
7. Tambahkan retention dan cleanup.
8. Hubungkan client sync coordinator.
9. Implement observability untuk queue age, rejection, replay, event lag, snapshot checksum, storage, dan egress.
10. Uji restore lintas perangkat dan konflik.

## 13. Referensi dashboard

- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy
- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy/auth/providers
- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy/auth/url-configuration