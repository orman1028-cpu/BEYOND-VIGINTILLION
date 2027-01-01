# Dokumen 00 — Arsitektur Utama dan Status Program

**Versi:** 1.0  
**Tanggal baseline:** 30 Desember 2026  
**Repository:** orman1028-cpu/Beyond-Vigintillion  
**Backend utama:** Supabase  
**Hosting Production:** Vercel

## 1. Tujuan

Dokumen ini menjadi peta induk keputusan teknis Beyond Vigintillion: frontend, game engine, numerik ekonomi, local persistence, sinkronisasi, autentikasi Google, Supabase, keamanan, testing, dan release workflow.

Dokumen ini tidak menyatakan semua target telah selesai. Setiap bagian membedakan implementasi aktual dari arah desain dan pekerjaan tersisa.

## 2. Keputusan arsitektur inti

1. Pertahankan React 19, TypeScript, Vite 8, dan Tailwind CSS v4. Jangan migrasi framework hanya untuk menambahkan OAuth atau PWA.
2. Supabase adalah backend utama. Jangan membuat backend/database paralel di Neon.
3. Vercel tetap hosting Production melalui integrasi Git dari branch main.
4. Gameplay harus offline-first. Pengguna tetap dapat membuka permainan dan memuat local save tanpa login atau koneksi jaringan.
5. IndexedDB adalah primary local store yang sudah digunakan. localStorage tetap menjadi compatibility mirror/fallback.
6. Supabase Auth mengelola identitas, sesi, dan akses cloud. Google account login di browser tidak otomatis berarti aplikasi sudah memiliki Supabase session.
7. Backend harus authoritative untuk pembelian, wallet, kepemilikan aset, kompetisi global, dan shared world state.
8. Client boleh melakukan prediksi lokal untuk respons UI, tetapi tidak boleh mengklaim transaksi resmi berhasil sebelum backend mengonfirmasinya.
9. Jangan mengirim full game state pada setiap tick. Gunakan command batching, delta events, idempotency, dan snapshots terkompresi.
10. Jangan menambahkan dependency baru tanpa alasan, adapter boundary, lockfile yang konsisten, dan pengujian.

## 3. Arsitektur sistem

Browser/PWA berisi React UI, game engine deterministik, IndexedDB save/backup/recovery, offline command outbox, dan sync coordinator. Komunikasi cloud dilakukan melalui HTTPS, OAuth, RPC, dan private Storage ke Supabase. Vercel menyediakan Production dari Git integration.

Lapisan Supabase:
- Auth: Google identity dan application sessions.
- PostgreSQL: private sync tables dan application data.
- RPC: authenticated synchronization API.
- Storage: private compressed snapshots.
- Future server processor/event producer: belum dibangun.

## 4. Kondisi aktual pada baseline

### 4.1 Frontend dan persistence

- React 19 + Vite 8 + Tailwind CSS v4 ditemukan di package.json.
- Application shell berada di src/App.tsx.
- Title Screen berada di src/components/TitleScreen.tsx.
- Google Auth telah diintegrasikan ke Title Screen melalui Supabase JS SDK; tombol Continue with Google bersifat opsional dan Enter/Continue Empire tetap terbuka dalam mode lokal tanpa login.
- Save utama memakai IndexedDB database beyond-vigintillion-save, schema version 1.
- IndexedDB object stores: snapshots, corruptArchives, metadata, leases.
- Game save schema pada dokumen persistence yang diaudit adalah version 29; jangan mencampurnya dengan versi schema IndexedDB.
- Aplikasi memiliki backup/recovery, checksum validation, writer lease, dan localStorage compatibility path.
- Local save bukan cloud sync dan belum membuat progress portable antar-perangkat.

### 4.2 Supabase

- Project ref: knqzcuzjfdwyglfdxhxy.
- Project status saat pemeriksaan: ACTIVE_HEALTHY.
- Region: eu-west-1.
- Database: PostgreSQL 17.
- Organization plan saat pemeriksaan: Free.
- Lima migration offline-first sudah diterapkan.
- Lima tabel berada di schema bv_private dan RLS aktif tanpa client policies.
- Empat RPC authenticated tersedia pada schema public.
- Private Storage bucket bv-private-snapshots tersedia dengan batas ukuran 64 MiB.
- Tidak ada Edge Function yang terdaftar pada saat pemeriksaan.
- Belum ada processor untuk memproses command, event producer, client sync integration, atau snapshot metadata workflow end-to-end.

### 4.3 Google OAuth

- Supabase Google Provider terlihat ENABLED pada dashboard screenshot.
- Site URL telah diisi ke domain Production.
- Redirect allowlist berisi callback Production dan localhost.
- OAuth client detail, Client ID/Secret yang tersimpan, serta end-to-end callback belum diverifikasi.
- Repository telah memiliki Supabase Auth client PKCE, session restore/listener, tombol Continue with Google, dan sign-out lokal. End-to-end OAuth masih perlu diuji dengan credential Google yang aktif.

### 4.4 Vercel

- Project: beyond-vigintillion.
- Domain Production: beyond-vigintillion.vercel.app.
- Vercel environment Production dan Development telah ditambahkan VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY.
- Deployment Production pada baseline sebelum patch ini berstatus READY untuk SHA main sebelumnya. Patch ini membutuhkan deployment Production baru setelah merge; status READY dan SHA baru harus diverifikasi.

## 5. Akurasi numerik dan otoritas ekonomi

- Gunakan BigInt/fixed-point untuk uang otoritatif dan ledger.
- Gunakan PostgreSQL NUMERIC untuk nilai finansial di backend.
- `src/engine/bigNum.ts` tetap menjadi engine magnitudo/progression yang aktif; jangan menambahkan break_eternity.js sebagai engine kedua tanpa gap terukur.
- `decimal.js` belum dipasang karena tidak ada domain kalkulasi client yang membutuhkannya saat ini; ledger exact tetap memakai fixed-point/BigInt dan PostgreSQL NUMERIC.
- Semua adapter angka harus mempertahankan exact value dan formatting tanpa konversi Number yang berpotensi kehilangan presisi.
- Backend memvalidasi ulang transaksi, biaya, saldo, kepemilikan, dan idempotency.

## 6. Security boundaries

- Browser hanya menerima Supabase URL dan publishable key.
- Supabase service_role/secret key hanya pada server-side secret storage.
- Google Client Secret disimpan langsung di Supabase Auth Provider settings.
- Semua tabel privat tetap tertutup untuk akses direct client kecuali kontrak policy yang eksplisit.
- SECURITY DEFINER RPC harus menjaga search_path kosong, memverifikasi auth.uid(), kepemilikan device, validasi input, dan privilege yang tepat.

## 7. Daftar pekerjaan

| Area | Aktual | Pekerjaan tersisa |
|---|---|---|
| UI Title Screen | Google Auth terpasang; local Enter/Continue selalu tersedia | Verifikasi UX offline dan callback end-to-end |
| Supabase SDK | Terpasang (`@supabase/supabase-js` 2.121.0) | Uji callback/session pada Production dan integrasikan device lifecycle |
| Google Auth | Provider terlihat ENABLED | Verifikasi OAuth client dan login end-to-end |
| Local persistence | Sudah berjalan | Jangan merusak recovery saat cloud account ditambahkan |
| Sync schema | Sudah dibuat | Processor, event generation, cursor integration |
| Snapshot storage | Bucket dan policy tersedia | Upload/download, manifest, checksum, retention |
| Global transactions | Domain simulation lokal | Backend authoritative transaction pipeline |
| Production release | Git + Vercel | Release terverifikasi setelah implementasi |

## 8. Urutan implementasi yang disarankan

1. Selesaikan Google OAuth client configuration dan verifikasi credential di Supabase.
2. Pertahankan satu Supabase client frontend dengan PKCE dan session persistence; jangan membuat client kedua.
3. Pertahankan Continue with Google sebagai opsi akun dan Enter/Continue Empire sebagai jalur lokal yang tidak bergantung autentikasi.
4. Pulihkan sesi secara otomatis ketika token/session valid; jangan memblokir local gameplay.
5. Hubungkan identitas user dengan device registry.
6. Implementasikan sync coordinator lokal dan outbox idempotent.
7. Implementasikan server-side command processor serta event producer.
8. Tambahkan snapshot manifest/upload/download dan restore verification.
9. Uji security, correctness, offline, multi-device, dan egress.
10. Jalankan typecheck, test, build, commit, push, merge main, lalu verifikasi Production Vercel READY dan SHA yang sama.

## 9. Dokumen pendamping

- 01_KATALOG_LIBRARY_DAN_TECH_STACK.md
- 02_UI_UX_TITLE_SCREEN_DAN_GOOGLE_AUTH.md
- 03_OFFLINE_FIRST_SAVE_DAN_SYNC.md
- 04_SUPABASE_BACKEND_DAN_DATABASE.md
- 05_SECURITY_TESTING_DAN_PRODUCTION_RELEASE.md

## 10. Referensi repository

- Title Screen: src/components/TitleScreen.tsx
- App shell: src/App.tsx
- Save persistence: docs/SAVE_PERSISTENCE_ARCHITECTURE.md
- Package manifest: package.json
- Navigation registry: src/navigation/registry.ts