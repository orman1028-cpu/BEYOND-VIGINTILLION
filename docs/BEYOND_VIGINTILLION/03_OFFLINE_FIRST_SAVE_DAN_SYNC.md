# Dokumen 03 — Offline-first Save, Outbox, dan Synchronization

**Versi:** 1.1  
**Tanggal baseline:** 30 Desember 2026  
**Pembaruan backend:** 2 Januari 2027  
**Rujukan implementasi:** docs/SAVE_PERSISTENCE_ARCHITECTURE.md

## 1. Sasaran

Pemain harus tetap dapat membuka permainan dan melanjutkan gameplay ketika jaringan terputus. Google identity dan cloud sync tidak boleh menjadi single point of failure untuk local gameplay.

Pisahkan dengan tegas:
- Local persistence: sudah diterapkan dan tetap menjadi pemulihan utama.
- Profile cloud persistence: private backend table/RPC serta typed Supabase transport kini tersedia; UI/outbox wiring masih pending.
- Causal cloud synchronization: database foundation tersedia, tetapi processor/event/snapshot end-to-end belum selesai.

## 2. Local persistence aktual

IndexedDB adalah primary store bila tersedia.

Database:
- name: beyond-vigintillion-save
- IndexedDB schema version: 1
- Game save schema pada dokumen persistence yang diaudit: 29

Object stores:
| Store | Fungsi |
|---|---|
| snapshots | Current primary dan previous valid backup |
| corruptArchives | Arsip terbatas payload corrupt |
| metadata | Database version dan monotonically increasing save revision |
| leases | Fallback single-writer lease |

localStorage compatibility keys yang dipertahankan:
- beyond_vigintillion_save_v2
- beyond_vigintillion_backup_v2
- legacy corrupt archive keys
- beyond_vigintillion_corrupt_archive_v1

Jangan menghapus primary/backup lama hanya karena IndexedDB sudah diinisialisasi.

## 3. Startup recovery

1. Buka IndexedDB dan acquire writer lock.
2. Baca primary/backup IndexedDB dan legacy localStorage.
3. Validasi envelope, checksum, payload, dan save schema migration.
4. Archive corrupt source bytes; jangan buang bukti recovery.
5. Pilih snapshot valid paling baru.
6. Tulis primary, backup, archive, dan metadata dalam satu IndexedDB transaction.
7. Refresh localStorage compatibility mirror bila quota mengizinkan.
8. Baru bootstrap GameState.

Jika primary corrupt dan backup valid, pulihkan backup menjadi primary. Jika semua snapshot tidak valid, arsipkan payload dan gunakan clean-start recovery secara eksplisit.

## 4. Atomic checkpoint dan multi-tab

- Save IndexedDB melibatkan snapshots, corruptArchives, metadata, dan leases dalam satu readwrite transaction.
- IndexedDB authoritative; localStorage mirror bukan atomic.
- Browser writes diurutkan melalui promise queue.
- Manual Save harus menunggu commit durable sebelum menampilkan sukses.
- Critical gameplay actions meminta checkpoint segera.
- Autosave berjalan setiap lima detik ketika autoSaveEnabled.
- Background/page lifecycle mencoba checkpoint; process kill mendadak masih dapat kehilangan perubahan setelah checkpoint terakhir.

Single writer:
- Preferred: Web Locks exclusive lock beyond-vigintillion-save-writer-v1.
- Fallback: IndexedDB transaction-backed lease, expiry 15 detik, heartbeat 4 detik.
- Non-owner tab read-only.
- BroadcastChannel memberi notifikasi committed revision dan writer release.

## 5. Cloud sync target

Model dasar:
- Device registry: identitas device per user.
- Command outbox: client intent yang belum diproses.
- Event stream: hasil domain yang dapat direplay.
- Per-device cursor: posisi event terakhir yang di-ack.
- Snapshot manifest: metadata snapshot terkompresi di private Storage.

Siklus target:
1. User memiliki Supabase session.
2. Client generate stable device_id.
3. Register device melalui RPC.
4. Local user action ditulis ke outbox dengan UUID command_id.
5. Sync coordinator mengirim batch command ketika online.
6. Server validasi auth, device ownership, schema version, payload limit, idempotency, dan business rules.
7. Processor menulis hasil dan domain event secara atomik.
8. Client pull event setelah cursor terakhir.
9. Client apply event dengan reducer deterministic dan deduplicate.
10. Client acknowledge event sequence.
11. Secara periodik client mengunggah compressed snapshot dan manifest.

## 6. Data authority dan conflict policy

- Backend authoritative untuk pembayaran, wallet, ownership, leaderboard global, dan shared world state.
- Local prediction hanya provisional.
- Server result selalu dapat merekonsiliasi provisional local outcome.
- UUID idempotency mencegah command replay menghasilkan efek ganda.
- Payload yang menggunakan ulang command_id dengan type/schema/hash berbeda harus ditolak.
- Event cursor dan BIGINT sequence dikirim sebagai string pada API agar tidak kehilangan precision JavaScript.
- Konflik tidak boleh diselesaikan dengan last-write-wins untuk saldo atau transaksi.
- Game state lokal tidak boleh menimpa ledger server.

## 7. Egress dan offline efficiency

- Tidak ada full save upload setiap tick.
- Tidak ada polling konstan untuk world state tanpa kebutuhan.
- Batch commands dan events.
- Pull hanya event setelah cursor terakhir.
- Compress snapshots.
- Gunakan cache untuk metadata statis.
- Batas ukuran payload command 64 KiB; event payload 64 KiB; snapshot 64 MiB pada bucket saat baseline.
- Instrumentasikan request count, bytes in/out, retry, dan sync lag.
- Target operasional awal: jaga egress jauh di bawah kuota Free; pantau pemakaian aktual sebelum menetapkan limit keras.

## 8. Snapshot workflow

Private bucket: bv-private-snapshots.

Target object path:
- user_uuid/device_uuid/snapshot_uuid.bin

Manifest minimal:
- snapshot_id, user_id, device_id, world_id;
- snapshot_kind;
- schema_version, engine_version, ruleset_version;
- last_event_seq string-safe;
- storage bucket dan object path;
- SHA-256 dan compressed_size_bytes.

Saat restore:
1. Verify user and device path ownership.
2. Validate manifest schema/version.
3. Download object dari private bucket.
4. Check compressed byte limit dan SHA-256.
5. Decompress dengan resource limits.
6. Validate payload sebelum apply.
7. Archive local state sebelum destructive replace.

## 9. Implementasi yang belum tersedia

- Client-side Supabase Sync Coordinator.
- Device ID lifecycle and revoked device UI.
- Command processor/worker.
- Server event producer and atomic command-to-event processing.
- World/public event access policy and fan-out.
- Snapshot metadata create/read workflow.
- Snapshot upload/download client pipeline.
- Conflict reconciliation and sync repair.
- Multi-device acceptance tests.

RPC pull saat baseline memfilter event user_id sendiri; scope world/public sudah menjadi nilai data tetapi delivery lintas user belum diimplementasikan.

## 10. Player profile cloud sync

Profile metadata memakai queue `profile_outbox` pada IndexedDB dan tidak boleh dimasukkan ke causal domain outbox. Transport backend tersedia pada `src/lib/supabasePlayerProfile.ts`:

- `fetchRemotePlayerProfile(ownerUserId)` membaca snapshot pemilik melalui `bv_get_player_profile`.
- `createSupabasePlayerProfileSyncTransport().upsertProfileRevision(entry, ownerUserId)` menggunakan `revisionId`, `baseSyncedRevision`, dan `profileVersion`.
- `createSupabasePlayerAvatarUploadTransport().uploadAvatarMedia(record, ownerUserId)` mengunggah bytes ke bucket privat, bukan ke RPC.
- `downloadPrivatePlayerAvatar(...)` mengambil avatar pemilik dari bucket privat untuk disimpan kembali ke `profile_media` lokal.

Server revision berbeda dari client profileVersion. Hanya response `status: synced` boleh memajukan `lastSyncedRevision` dan menandai outbox `SYNCED`. `conflict` harus mempertahankan antrean dan masuk ke rebase/merge; network/auth failure tidak boleh menghapus antrean atau mengubah local save. Jangan pernah mengikat event anonymous ke akun aktif otomatis.

Custom avatar harus diunggah sebelum snapshot profil mereferensikan `avatarMediaId`. RPC menolak reference bila object private tidak ditemukan dalam folder akun yang sedang login.

**Integrasi yang masih pending:** `PlayerIdentityEditor` saat ini hanya menyimpan local state dan menulis `profile_outbox`; UI belum memanggil transport di atas. Status `Saved locally · Sync pending backend adapter` tetap benar sampai frontend coordinator terhubung dan menerima ACK remote.

## 11. Kriteria penerimaan

- [ ] Local gameplay berjalan airplane mode.
- [ ] Existing local save dapat dipulihkan setelah online/offline transition.
- [ ] Primary corrupt pulih dari backup tanpa membuang corrupt source.
- [ ] Multi-tab single writer konsisten.
- [ ] Duplicate command tidak menggandakan efek.
- [ ] Command ID reuse dengan payload berbeda ditolak.
- [ ] Event pull/ack tidak kehilangan atau melompati event.
- [ ] Sequence disimpan sebagai string.
- [ ] Snapshot hash/version/ownership divalidasi.
- [ ] Backend failure tidak menghilangkan local progress.
- [ ] Data finansial tidak berasal dari klaim client.

## 12. Referensi

- docs/SAVE_PERSISTENCE_ARCHITECTURE.md
- RPC API dalam 04_SUPABASE_BACKEND_DAN_DATABASE.md