# Dokumen 04 — Supabase Backend, Database, RPC, dan Storage

**Versi:** 1.0  
**Tanggal verifikasi:** 30 Desember 2026  
**Project ref:** knqzcuzjfdwyglfdxhxy  
**Supabase account label:** BEYOND VIGINTILLION

## 1. Status ringkas

Project Supabase aktif sehat. Lima migration foundation offline sync telah diterapkan, lima tabel private dibuat, empat authenticated RPC tersedia, dan private snapshot bucket sudah dibuat.

Ini adalah backend foundation, bukan cloud synchronization end-to-end. Belum ada command worker, event producer, snapshot workflow yang terhubung ke aplikasi, atau Edge Function.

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

Versi migration aktual:
- 20261230052837
- 20261230052856
- 20261230052904
- 20261230052922
- 20261230053009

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

## 5. RPC API

Keempat RPC berada pada schema public, menggunakan SECURITY DEFINER, SET search_path TO kosong, mengambil user ID dari auth.uid(), dan mengharuskan device terdaftar serta tidak revoked. Public/anon execution dicabut; authenticated mendapat EXECUTE.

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

## 7. RLS dan function security

- Private tables RLS enabled, no direct policies: intended closed-by-default design.
- Four SECURITY DEFINER warnings from linter: expected because authenticated calls public RPC; tetap perlu audit rutin atas grants, ownership, input, auth.uid(), search_path, and function body.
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
- 4 warning authenticated_security_definer_function_executable pada empat RPC.
- 5 info rls_enabled_no_policy pada lima tabel private; sesuai desain deny-direct-client.
- Jangan mengabaikan warning tanpa review.

### Performance
- 9 unused_index findings; workload masih sangat kecil/kosong, jadi jangan drop index hanya berdasarkan status belum digunakan.

Foreign key index warning yang lebih awal telah ditangani pada migration 002.

## 11. Pekerjaan backend berikutnya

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

## 12. Referensi dashboard

- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy
- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy/auth/providers
- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy/auth/url-configuration