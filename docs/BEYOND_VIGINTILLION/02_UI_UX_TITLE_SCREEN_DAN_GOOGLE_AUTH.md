# Dokumen 02 — UI/UX Title Screen dan Google Authentication

**Versi:** 1.0  
**Tanggal baseline:** 30 Desember 2026  
**Komponen:** src/components/TitleScreen.tsx  
**Production:** https://beyond-vigintillion.vercel.app

## 1. Tujuan

Menambahkan Google account sign-in pada Title Screen tanpa merusak desain cinematic, tombol Enter/Continue Empire, PWA controls, atau jalur gameplay offline.

## 2. Title Screen aktual

Screenshot mobile menunjukkan:
- latar vault/observatory interior yang gelap dengan arch/window besar;
- crest/kompas emas dan wordmark BEYOND VIGINTILLION;
- deskripsi bisnis, sepuluh industri, deterministic upgrades, dan wealth progression;
- CTA Enter Empire;
- Manage / Uninstall melalui PWA controls;
- petunjuk kontrol dan autosave.

Source TitleScreen.tsx memperlihatkan background + contrast scrim, crest SVG, judul display, narasi, saved wealth ketika tersedia, CTA Enter/Continue Empire, dan PwaControls.

### Yang harus dipertahankan
- Background, crest, wordmark, font, scrim, dan spacing visual utama.
- Tombol Enter/Continue Empire.
- Manage / Uninstall dan semua PWA controls.
- Keyboard shortcut dan gameplay.
- Saved wealth preview dan state hasSave.

## 3. Rancangan tombol

Gunakan satu tombol autentikasi:

**Continue with Google**

Tombol ini sudah ditambahkan pada Title Screen. Tombol Enter/Continue Empire tetap tersedia terpisah dan tidak lagi disembunyikan ketika pengguna belum login atau Supabase sedang offline.

Jangan buat tombol Sign Up dan Login terpisah. Supabase OAuth dapat membuat user baru jika pendaftaran diizinkan atau mengautentikasi user lama melalui provider yang sama.

Penempatan yang disarankan:
- letakkan tombol Google di bawah deskripsi; CTA Enter/Continue Empire tetap terlihat di kelompok aksi yang sama;
- pertahankan CTA Enter Empire sebagai aksi permainan;
- pada mobile gunakan lebar yang mudah disentuh dan kontras yang konsisten dengan Gold/Obsidian;
- tampilkan state connecting, redirecting, error, signed-in account, dan signed-out;
- jangan menampilkan email lengkap pada layar publik tanpa kebutuhan.

## 4. Sign-up, login, dan automatic session restore

| Kondisi | Hasil yang diharapkan |
|---|---|
| Pengguna belum pernah membuat akun | OAuth membuat akun Supabase baru jika sign-up diizinkan |
| Pengguna sudah mempunyai akun yang sama | OAuth mengautentikasi akun tersebut |
| Supabase session masih valid | SDK memulihkan session secara otomatis |
| Session expired/revoked | Minta autentikasi ulang |
| Google login browser aktif tetapi belum pernah menghubungkan aplikasi | Tetap perlu consent/auth flow Supabase minimal satu kali |
| Offline dan belum ada session | Game tetap dapat dimainkan lokal; cloud features menunggu koneksi |
| Offline dengan session tersimpan | UI dapat menunjukkan cached account/session state, tetapi jangan menganggap token masih dapat diverifikasi server |

Login Google pada Android/browser bukan bukti bahwa aplikasi sudah mempunyai Supabase session.

## 5. OAuth configuration

### Google Cloud OAuth client

- Client type: Web application.
- Client name: Beyond Vigintillion – Production Web Client.
- AI-powered agent option: OFF untuk login aplikasi biasa.
- Allow ID tokens with any nonce: OFF.
- Allow authentication without email address: OFF.
- Minimum scopes: openid, email, profile.

Authorized JavaScript origins:
- https://beyond-vigintillion.vercel.app
- http://localhost:5173 jika dev server dijalankan pada port 5173.

Authorized redirect URI Google:
- https://knqzcuzjfdwyglfdxhxy.supabase.co/auth/v1/callback

Jangan memasukkan app callback Vercel sebagai Google provider redirect URI. Google OAuth redirect harus kembali ke callback Supabase.

### Supabase URL Configuration

Site URL:
- https://beyond-vigintillion.vercel.app

Redirect URL allowlist:
- https://beyond-vigintillion.vercel.app/auth/callback
- http://localhost:5173/auth/callback

Screenshot dashboard yang diperiksa memperlihatkan Site URL sesuai dan kedua redirect URL terdaftar.

**Local port alignment:** script `npm run dev` / `bun run dev` sekarang menggunakan Vite port 5173 dengan `--strictPort`, sesuai dengan Google Authorized JavaScript Origin dan Supabase localhost redirect yang sudah didaftarkan.

## 6. Provider status dan credential

- Google Provider terlihat ENABLED pada Supabase dashboard screenshot.
- Client ID/Secret detail belum diperiksa langsung melalui konektor.
- Keberhasilan login end-to-end belum diuji.
- Simpan Google Client Secret langsung di Supabase Dashboard → Authentication → Sign In / Providers → Google.
- Jangan kirim Client Secret melalui chat, repository, Vercel VITE_ variable, atau frontend bundle.

## 7. Implementasi aplikasi yang dibutuhkan

1. `@supabase/supabase-js` 2.121.0 sudah ada di package.json.
2. Buat satu Supabase client di module singleton.
3. Gunakan VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY.
4. Gunakan PKCE flow dan session persistence SDK.
5. Pasang listener onAuthStateChange dan panggil getSession pada bootstrap sesuai lifecycle SDK.
6. Hindari membuat banyak client atau listener berulang.
7. OAuth helper mengarahkan callback ke `/auth/callback`; Supabase client memakai `flowType: pkce` dan `detectSessionInUrl: true` untuk memulihkan session pada SPA entry point. Uji roundtrip tetap wajib.
8. Setelah session valid, tautkan user.id ke device registry melalui bv_register_device.
9. Jangan memblokir local save/game ketika Supabase unreachable.
10. Sign-out tidak boleh otomatis menghapus local IndexedDB save.

Vercel environment Production dan Development telah ditambahkan dua variable:
- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY

Keduanya adalah variabel client-safe. Tidak boleh ada service-role key pada VITE_ variable.

## 8. Session restore dan offline UX

Urutan startup:
1. Inisialisasi local storage dan pulihkan game save.
2. Periksa Supabase session lokal.
3. Jika session ada, tampilkan account status cached dan coba refresh/verify ketika jaringan tersedia.
4. Jika refresh gagal karena offline, game tetap dapat masuk ke local mode.
5. Jika user memilih Continue with Google, mulai OAuth redirect.
6. Setelah callback, simpan session sesuai SDK dan lanjutkan device registration.
7. Sinkronisasi cloud berjalan terpisah dari local gameplay.

## 9. Kriteria penerimaan

- [ ] Continue with Google tampil tanpa mengubah art direction Title Screen.
- [x] Enter/Continue Empire selalu tersedia tanpa Supabase session; pengujian runtime offline tetap wajib.
- [ ] Pengguna baru dapat mendaftar melalui Google jika sign-up diizinkan.
- [ ] Pengguna lama dapat login.
- [ ] Session dipulihkan setelah refresh/browser relaunch.
- [ ] Callback berhasil pada Production.
- [x] Dev server dikunci ke port 5173 yang cocok dengan allow-list localhost; callback end-to-end tetap perlu diuji.
- [ ] Error/cancel OAuth mempunyai feedback dan tidak merusak local save.
- [ ] Sign-out mempertahankan local save.
- [ ] Client Secret dan service-role key tidak pernah masuk frontend.

## 10. Referensi

- https://console.cloud.google.com/auth/clients
- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy/auth/providers
- https://supabase.com/dashboard/project/knqzcuzjfdwyglfdxhxy/auth/url-configuration
- https://supabase.com/docs/guides/auth/social-login/auth-google