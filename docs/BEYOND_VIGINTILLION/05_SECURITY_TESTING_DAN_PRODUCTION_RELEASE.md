# Dokumen 05 — Security, Testing, dan Production Release Runbook

**Versi:** 1.0  
**Tanggal baseline:** 30 Desember 2026  
**Repository:** orman1028-cpu/Beyond-Vigintillion  
**Production:** https://beyond-vigintillion.vercel.app

## 1. Tujuan

Dokumen ini menetapkan kontrol keamanan dan acceptance gate untuk perubahan Auth, local persistence, Supabase schema/RPC, cloud sync, library, dan Production release. Semua hasil harus didukung source, test, Git, Supabase, atau Vercel evidence.

## 2. Threat model

| Aset | Risiko | Kontrol |
|---|---|---|
| Supabase session | Token dicuri/dipakai ulang | HTTPS, SDK lifecycle, refresh/expiry, no token logging |
| Publishable key | Salah dianggap secret | RLS, auth checks, grants, server validation |
| service_role/secret | Backend privilege bocor | Server-only secret storage; tidak pernah frontend |
| Google Client Secret | Credential OAuth bocor | Simpan langsung di Supabase provider configuration |
| Local save | Corrupt, overwrite, cross-tab race | IndexedDB atomic transaction, backup, checksum, writer lock |
| Sync command | Replay/duplikasi/payload substitution | UUID idempotency, server hash, schema validation, device ownership |
| Snapshot | Unauthorized access/corrupt restore | Private bucket, path ownership, SHA-256, size/version check |
| Financial state | Client memalsukan saldo/ownership | Server authoritative transaction and ledger |
| AI integration | API key/data privat bocor | Server-side secret, context minimization, safe fallback |

## 3. Authentication rules

- Gunakan satu CTA Continue with Google, bukan dua flow terpisah Sign Up/Login.
- Supabase OAuth melakukan sign-up atau sign-in sesuai account state dan project policy.
- Session hanya dianggap session aplikasi setelah Supabase OAuth selesai.
- Supabase SDK melakukan session persistence/restore.
- Gameplay lokal tidak menunggu login.
- Sign-out tidak menghapus IndexedDB/localStorage save.
- Client Secret tidak berada pada frontend/Vercel VITE_ variable.

## 4. Database security baseline

### RLS
- Lima tabel bv_private mempunyai RLS enabled.
- Tidak ada direct-client policies pada baseline.
- Direct table access tetap ditutup kecuali ada akses yang secara eksplisit dirancang dan diuji.
- Storage policies membatasi object ke folder auth.uid().

### SECURITY DEFINER
Empat public RPC callable oleh authenticated memang memunculkan advisor warning.
Kontrol yang harus dipertahankan:
- SET search_path TO kosong;
- auth.uid() wajib tersedia;
- device harus registered, milik user, dan tidak revoked;
- validasi payload/schema/type/size;
- tidak menerima user_id dari client sebagai authority;
- privilege EXECUTE hanya bagi role yang dibutuhkan;
- test unauthorized access, injection, replay, dan idempotency.

### RLS tanpa policy
Advisor info untuk tabel private adalah expected closed-by-default posture. Jangan membuat policy direct access hanya untuk menghilangkan warning.

### Index
Unused-index findings belum cukup menjadi alasan menghapus index ketika workload belum mencerminkan produksi. Review setelah ada telemetry.

## 5. Storage security

- Bucket bv-private-snapshots bersifat private.
- File path diawali auth.uid() dan device UUID.
- Validasi MIME/size/path di client dan server.
- SHA-256 harus diverifikasi sebelum restore.
- Reject oversized, unsupported schema, engine version tidak kompatibel, atau corrupted payload.
- Jangan pernah expose public URL untuk snapshot privat.

## 6. Financial integrity

- Backend adalah authority untuk transaksi finansial dan kepemilikan.
- Client commands hanya menyatakan intent.
- Server harus menghitung ulang price, tax, fee, available funds, ownership, permissions, and state transitions.
- Gunakan exact numeric types; jangan pakai JS Number untuk ledger besar.
- Semua operation yang dapat di-retry harus idempotent.
- Duplicate purchase/payment tidak boleh menciptakan debit atau fulfillment ganda.
- Audit log untuk accepted/rejected commands harus dapat ditelusuri.

## 7. Test plan — Google Auth

- [ ] Google OAuth client bertipe Web application.
- [ ] Authorized JavaScript origins cocok dengan Production dan localhost dev port.
- [ ] Google redirect URI adalah callback Supabase.
- [ ] Supabase Site URL sesuai domain Production.
- [ ] Production dan localhost callback URLs berada dalam allowlist.
- [ ] Google provider ENABLED.
- [ ] Google Client ID tersimpan benar.
- [ ] Client Secret tersimpan pada Supabase provider; tidak di repo atau Vercel frontend env.
- [ ] First-time sign-up berhasil jika sign-up dibuka.
- [ ] Existing user login berhasil.
- [ ] Cancel OAuth memberi feedback dan tidak merusak save.
- [ ] Session restore setelah page reload/reopen (code path implemented; runtime acceptance pending).
- [ ] Expired/revoked session meminta login ulang secara aman.
- [x] Title Screen local Enter/Continue action is not gated by Supabase session; runtime airplane-mode acceptance still required.

## 8. Test plan — Sync

- [ ] Registered device saja yang dapat enqueue/pull/ack.
- [ ] Unknown dan revoked device ditolak.
- [ ] Anonymous invocation ditolak.
- [ ] Payload over limit ditolak.
- [ ] Invalid type/schema/cursor ditolak.
- [ ] Duplicate command id dengan payload sama idempotent.
- [ ] Duplicate command id dengan payload berbeda ditolak.
- [ ] Server hash diverifikasi ulang.
- [ ] Command processor membuat domain result dan event secara atomik.
- [ ] Pull cursor pagination tidak melewatkan event.
- [ ] Ack cursor tidak bisa maju melewati max sequence.
- [ ] Sequence BIGINT dipertukarkan sebagai string.
- [ ] world/public delivery mengikuti access policy teruji.
- [ ] Snapshot manifest/hash/path/version tervalidasi.
- [ ] Cross-device restore tidak mengubah ledger secara tidak sah.
- [ ] Conflict reconciliation deterministik dan tercatat.

## 9. Test plan — Local save dan PWA

- [ ] First-run localStorage → IndexedDB migration.
- [ ] Primary dan backup valid.
- [ ] Primary corrupt, backup valid: recovery berhasil.
- [ ] Corrupt source diarsipkan dan tidak dihapus diam-diam.
- [ ] Atomic checkpoint.
- [ ] Interrupted/mirror failure tidak menghilangkan primary IndexedDB.
- [ ] Multi-tab non-owner menjadi read-only.
- [ ] Writer lease recover setelah tab crash/close.
- [ ] Airplane mode tetap bisa memainkan game.
- [ ] Offline progress dihitung sekali dan tidak double-claim.
- [ ] Save, export, backup, dan restore tidak tergantung Google login.
- [ ] PWA reload/update tetap membuka local save.

## 10. Gerbang rilis

Urutan rilis yang ditetapkan:
1. Implementasikan perubahan.
2. Jalankan typecheck (tsc --noEmit).
3. Jalankan test relevan dan suite yang tersedia.
4. Jalankan production build.
5. Perbaiki kegagalan typecheck/test/build sebelum merge.
6. Commit dan push perubahan.
7. Merge langsung ke main.
8. Biarkan integrasi Git membangun Vercel Production.
9. Verifikasi deployment Production READY dan SHA sama dengan main.
10. Buka URL Production dan uji fitur yang diubah.

GitHub Actions Free bukan gerbang rilis wajib. Tetap baca log kegagalan untuk membedakan limit paket dengan code/test/build error. Jangan membuat deployment alternatif atau menyebut produksi berhasil sebelum bukti Vercel ada.

## 11. Snapshot Vercel saat baseline

- Project name: beyond-vigintillion.
- Project ID: prj_Z9u18Zw0zmwHyDLJzAh5LmUxnln0.
- Framework: Vite.
- Production domain: beyond-vigintillion.vercel.app.
- Deployment terakhir yang diperiksa pada sesi baseline berstatus READY.
- VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY ditambahkan untuk Production dan Development.
- Env update memerlukan deployment baru agar terpakai dalam client build.

## 12. Release status checklist

| Item | Status baseline |
|---|---|
| Supabase project healthy | VERIFIED |
| Google provider visible as ENABLED | VERIFIED FROM DASHBOARD SCREENSHOT |
| Site URL | VERIFIED FROM DASHBOARD SCREENSHOT |
| Production redirect allowlist | VERIFIED FROM DASHBOARD SCREENSHOT |
| Google OAuth Client ID/Secret details | NOT VERIFIED |
| OAuth end-to-end | NOT TESTED |
| Supabase SDK integration in frontend | IMPLEMENTED — PKCE singleton client/session helpers |
| Google button on Title Screen | IMPLEMENTED — optional Continue with Google |
| Local save offline | EXISTING; Enter/Continue Empire no longer gated by auth |
| Cloud sync end-to-end | NOT IMPLEMENTED |
| Command processor/event producer | NOT IMPLEMENTED |
| Snapshot client workflow | NOT IMPLEMENTED |

## 13. Kriteria Auth siap produksi

Auth siap dipakai setelah:
- OAuth client detail dan provider credentials diverifikasi;
- callback Production berhasil;
- account create/login berhasil;
- session restore dan sign-out berhasil;
- Android/PWA standalone teruji;
- local gameplay tetap berjalan ketika OAuth/Supabase unreachable;
- secret scanning tidak menemukan credential;
- Vercel Production deployment READY memakai commit SHA dari main.

## 14. Dokumentasi terkait

- 00_ARSITEKTUR_UTAMA_DAN_STATUS.md
- 01_KATALOG_LIBRARY_DAN_TECH_STACK.md
- 02_UI_UX_TITLE_SCREEN_DAN_GOOGLE_AUTH.md
- 03_OFFLINE_FIRST_SAVE_DAN_SYNC.md
- 04_SUPABASE_BACKEND_DAN_DATABASE.md