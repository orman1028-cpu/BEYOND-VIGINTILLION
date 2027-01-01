# Global Cross-Account Leaderboard — Backend Readiness Specification

Status saat ini: **BELUM AKTIF DI PRODUKSI (Readiness Spec & Offline-First Client Adapter Ready)**

Local Historical Leaderboard (9 kategori, interval 15 menit, retensi 96 snapshot) sudah aktif di perangkat lokal (`src/engine/rivalLeague.ts`).
Global Cross-Account Leaderboard **belum boleh dianggap aktif** sampai worker otoritatif server-side, migrasi database, dan verifikasi end-to-end di lingkungan staging/production selesai dijalankan oleh operator backend.

---

## 1. Baseline Supabase Aktual

- **Project ref**: `knqzcuzjfdwyglfdxhxy` (`eu-west-1`, PostgreSQL 17, Free plan)
- **Private schema**: `bv_private` (RLS aktif, tanpa akses klien langsung)
- **Tabel sync yang sudah ada**: `device_registry`, `sync_commands`, `sync_events`, `sync_cursors`, `save_snapshot_manifests`
- **RPC yang sudah ada**: `bv_register_device`, `bv_enqueue_command`, `bv_pull_sync_events`, `bv_ack_sync_events`
- **Gap aktual**: Belum ada command worker/Edge Function pemroses ekonomi server-side, belum ada proyeksi lintas akun, dan belum ada RPC leaderboard global yang terdeploy.

---

## 2. Prinsip Keamanan & Integritas Ekonomi

1. **Zero Client Score Trust**: Klien **tidak pernah** mengirim skor, kekayaan, atau rank sebagai nilai otoritatif. Tidak ada RPC `submit_score`.
2. **Server-Authoritative Replay (`S(t+1) = F(S(t), A(t), R(v))`)**:
   - Klien hanya mengirim perintah idempoten melalui `bv_enqueue_command` yang sudah ada.
   - Worker server-side (memakai `service_role` hanya di backend/Edge Function — **tidak pernah** di bundle frontend) memverifikasi SHA-256 payload, idempotency key (`leaderboard_command_receipts`), aturan uang bulat (`USD 1.00 = 1 whole ledger unit`), dan pemisahan `BMA_CAPEX_GENESIS` / `BMA_OPERATING_ISSUANCE`.
   - Worker menghitung 8 komponen `EmpireScoreComponents` menggunakan `algorithm_version = 'empire-power-v1'` dan menulis ke `bv_private.leaderboard_score_snapshots`.
3. **Deterministic Ranking & Tie-Breaking**:
   - Ranking kompetisi (`1, 1, 3`) dan urutan deterministik: `score DESC, source_event_seq ASC, player_id ASC`.
   - Hanya akun dengan `has_registered_company = true`, `opted_in = true`, dan `moderation_status = 'eligible'` yang masuk proyeksi publik.
4. **Minim Egress & Privacy by Design**:
   - Proyeksi `bv_private.leaderboard_global_rankings` tidak menyimpan email, token auth, atau blob save.
   - RPC `public.bv_get_global_leaderboard` tidak mengekspos `player_id` UUID mentah (menggunakan hash pendek `entryKey`), dibatasi `p_limit <= 100` (default 25), dan mengembalikan payload JSON ringkas.
   - Adapter klien (`src/lib/globalLeaderboard.ts`) menambahkan cache lokal TTL 5 menit, feature flag default OFF (`VITE_GLOBAL_LEADERBOARD_RPC_ENABLED="false"`), deduplikasi in-flight, dan fail-safe offline melalui `runWithRuntimeFailSafe`.
5. **Non-Paralel**:
   - Tidak membuat Supabase project baru, database paralel, atau sistem autentikasi baru.

---

## 3. Arsitektur Aliran Data

```text
[Browser Client (Offline-First)]
  ├─ Local Simulation & Local Historical Leaderboard (active now)
  ├─ Sync Outbox ──► RPC: bv_enqueue_command (existing)
  └─ Optional Read ──► RPC: bv_get_global_leaderboard (feature-flagged OFF)
                            ▲
                            │ (read-only, bounded <=100, non-PII, cached 5m)
[Supabase Backend (knqzcuzjfdwyglfdxhxy)]
  ├─ bv_private.sync_commands (intake)
  ├─ [PENDING] Trusted Replay Worker / Edge Function (service_role ONLY)
  │    ├─ verifies command hash + idempotency (leaderboard_command_receipts)
  │    ├─ replays economic ruleset R(v) = 'empire-power-v1'
  │    ├─ writes bv_private.leaderboard_score_snapshots
  │    └─ refreshes bv_private.leaderboard_global_rankings
  └─ bv_private.leaderboard_seasons (season & version registry)
```

---

## 4. Kontrak Edge Function / Worker (Handoff ke Operator Backend)

Worker server-side yang perlu dibangun/dideploy di luar workspace frontend:

- **Nama saran**: `bv-leaderboard-projector` (Edge Function terjadwal atau background worker).
- **Auth**: Hanya menerima token internal / cron secret atau `service_role` di lingkungan server.
- **Input batch**: Membaca `sync_commands` yang belum diproses per `player_id` secara urut (`event_seq ASC`, batch max 50 pemain/siklus untuk menjaga konsumsi Free plan).
- **Validasi wajib**:
  - Periksa `leaderboard_command_receipts` agar `command_id` tidak diproses ulang.
  - Tolak perintah dengan `schema_version` tidak didukung, hash payload tidak cocok, atau pelanggaran aturan uang bulat / genesis cap.
  - Hanya hitung skor dari snapshot state hasil replay server, **bukan** dari angka skor di payload.
- **Output**: Upsert ke `bv_private.leaderboard_score_snapshots`, recompute rank kompetisi 9 kategori untuk pemain terdampak atau jendela 15 menit, lalu refresh `bv_private.leaderboard_global_rankings`.
- **Observability**: Log jumlah command ditolak karena replay/mismatch tanpa membocorkan PII.

---

## 5. Checklist Aktivasi Pra-Produksi

1. Review & jalankan `docs/supabase_global_leaderboard_migration.sql` di staging terlebih dahulu.
2. Verifikasi RLS aktif (`rowsecurity = true`) dan tidak ada grant `INSERT/UPDATE/DELETE` untuk `anon`/`authenticated`.
3. Verifikasi `SECURITY DEFINER` RPC memakai `SET search_path = ''` dan `bv_get_global_leaderboard_self` menolak panggilan tanpa `auth.uid()`.
4. Deploy `bv-leaderboard-projector` dan uji idempotency replay + tie-breaking (`1, 1, 3`) + penolakan payload skor palsu.
5. Regenerasi `src/lib/database.types.ts` setelah migrasi resmi terpasang di project Supabase.
6. Set `VITE_GLOBAL_LEADERBOARD_RPC_ENABLED="true"` hanya pada environment yang sudah lolos uji E2E & audit egress.

---

## 6. File Terkait di Workspace Ini

- `docs/supabase_global_leaderboard_migration.sql` — spesifikasi migrasi aditif & RPC read-only.
- `src/lib/globalLeaderboard.ts` — adapter klien read-only offline-first dengan cache TTL, validasi runtime ketat, dan zero score-submission RPC.
- `src/lib/globalLeaderboard.test.ts` — unit & contract test untuk adapter.
- `src/components/LeaderboardView.tsx` — UI menampilkan status jujur bahwa ranking global lintas akun masih menunggu aktivasi backend.
- `.env.example` — dokumentasi flag opsional non-secret.
