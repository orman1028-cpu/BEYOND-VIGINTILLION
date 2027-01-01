# Beyond Vigintillion — Engineering Documentation

**Versi:** 1.0  
**Tanggal baseline:** 30 Desember 2026  
**Repository:** orman1028-cpu/Beyond-Vigintillion  
**Branch rilis:** main

Paket ini mendokumentasikan keputusan arsitektur, library, UI/UX, autentikasi, local persistence, cloud synchronization, Supabase backend, keamanan, pengujian, dan prosedur rilis.

## Daftar dokumen

| Dokumen | Isi |
|---|---|
| [00 — Arsitektur Utama dan Status](00_ARSITEKTUR_UTAMA_DAN_STATUS.md) | Gambaran sistem, keputusan inti, kondisi aktual, target, dan gap implementasi. |
| [01 — Library dan Technology Stack](01_KATALOG_LIBRARY_DAN_TECH_STACK.md) | Dependency aktif, library target/kondisional, presisi numerik, worker, visualisasi, dan testing. |
| [02 — UI/UX dan Google Authentication](02_UI_UX_TITLE_SCREEN_DAN_GOOGLE_AUTH.md) | Title Screen, tombol Continue with Google, OAuth setup, callback, sesi, dan keamanan. |
| [03 — Offline-first dan Synchronization](03_OFFLINE_FIRST_SAVE_DAN_SYNC.md) | IndexedDB, save recovery, outbox, events, cursor, snapshot, dan conflict policy. |
| [04 — Supabase Backend dan Database](04_SUPABASE_BACKEND_DAN_DATABASE.md) | Project, migrations, tabel, RPC, Storage, RLS, advisor findings, serta pekerjaan backend tersisa. |
| [05 — Security, Testing, dan Release](05_SECURITY_TESTING_DAN_PRODUCTION_RELEASE.md) | Threat model, acceptance tests, security gates, dan runbook Production. |

## Konvensi status

- **AKTUAL** — diperiksa pada source repository atau layanan.
- **DISETUJUI / ARAH DESAIN** — keputusan untuk implementasi berikutnya.
- **KONDISIONAL** — dipakai hanya bila kebutuhan dan pengukuran membenarkannya.
- **BELUM DIBANGUN** — belum tersedia sebagai alur end-to-end.
- **PERLU VERIFIKASI** — bukti saat ini belum cukup untuk klaim selesai.

## Baseline yang diperiksa

- Supabase project ref: knqzcuzjfdwyglfdxhxy.
- Supabase URL: https://knqzcuzjfdwyglfdxhxy.supabase.co.
- Supabase region: eu-west-1.
- Vercel project: beyond-vigintillion.
- Production domain: https://beyond-vigintillion.vercel.app.
- Repository application: orman1028-cpu/Beyond-Vigintillion.

Tidak ada credential rahasia di dalam paket ini. Google Client Secret dan Supabase service-role/secret key tidak boleh ditulis dalam dokumen, frontend, commit, atau percakapan.

## Catatan status

Dokumen ini adalah snapshot 30 Desember 2026. Google Provider terlihat ENABLED pada dashboard dan URL configuration sudah disiapkan, tetapi login Google end-to-end belum dibuktikan. Supabase memiliki fondasi schema/RPC/private Storage untuk sinkronisasi, tetapi command processor, event generation, client sync integration, dan snapshot workflow belum selesai.

Perbarui dokumen setelah perubahan arsitektur, migration, dependency, atau perilaku Production diverifikasi.