# 01 — Global UI Interaction & Feedback Audit

**Project:** Beyond Vigintillion  
**Repository:** `orman1028-cpu/Beyond-Vigintillion`  
**Audit branch:** `main`  
**Audited baseline:** `4968014532f6920b19e4e2f8b85b07953f05814b`  
**Audit date:** 30 December 2026 (Asia/Makassar)  
**Audit method:** Static source inspection through GitHub repository files  
**Implementation status:** Findings documented; no application source changes made.

---

## 1. Executive Summary

Audit ini menilai konsistensi dan keandalan interaksi lintas-modul, terutama dialog konfirmasi, popup, achievement celebration, notification center, toast, dropdown, tooltip, guided tour, dan perilaku responsif.

Kesimpulan utama:

1. Achievement dan milestone belum memiliki antrean event yang menjamin semua event tampil ketika beberapa perubahan state terjadi bersamaan.
2. Achievement yang dideteksi oleh progression watcher belum selalu masuk ke Notification Center. Cabang sector unlock dan research completion juga dapat menghentikan pemrosesan event lain dalam perubahan state yang sama.
3. Achievement banner memiliki risiko posisi horizontal salah pada viewport kecil karena memakai `left-1/2` tanpa translasi pemusat yang terlihat pada class.
4. Feedback FX menggunakan sejumlah class animasi khusus yang tidak ditemukan definisinya pada stylesheet aplikasi yang diperiksa.
5. Modal yang dirender dari dalam routed module dapat terpengaruh oleh ancestor `motion.div` yang menganimasikan posisi melalui transform. Modal perlu dipindahkan ke lapisan global melalui Portal.
6. Overlay belum dikelola oleh satu stack. Z-index, keyboard shortcut, Escape, focus management, dan state overlay tersebar di beberapa komponen.
7. Setidaknya 65 native `<select>` ditemukan pada 14 komponen. Styling elemen tertutup tidak menjamin popup `option` konsisten antar-browser atau sistem operasi.
8. Sejumlah dialog belum mempunyai batas tinggi dan scroll internal yang memadai untuk layar pendek.
9. Guided Tour memiliki target desktop yang tidak tersedia pada instance navigasi mobile.
10. Notification Center menyimpan riwayat di React state lokal dengan batas 40 item; jalur persistence ke canonical save belum ditemukan dalam pemeriksaan ini.
11. Masih ada copy antarmuka berbahasa Indonesia di Wallet Payments, sedangkan pesan startup sudah berbahasa Inggris pada baseline audit ini.
12. Dokumen Unified UI System belum sepenuhnya sinkron dengan visual token dan font yang sedang dimuat oleh source aktif.

Temuan ini adalah **static code findings**. Tidak seluruh gejala telah direproduksi dalam browser. Karena itu, status runtime tetap memerlukan visual QA.

## 2. Scope dan Preservation Boundary

### 2.1 Area yang diperiksa

- Global application shell dan routed module wrapper.
- Confirmation / transaction review surfaces.
- Achievement, milestone, sector unlock, research completion, dan FX feedback.
- Sonner toast dan internal notification state.
- Notification Center dan unread state.
- Command Palette, mobile navigation drawer, Field Manual, Product Tour.
- PWA installation, uninstall, dan iOS instruction dialogs.
- Business Audit, IVX context panel, Offline Report, Employment Letter.
- Tooltip dan InfoPopover.
- Native select usage dan global form-control styling.
- CSS token/font declarations yang terkait dengan visual aktif.

### 2.2 Yang tidak diubah

Audit dan dokumentasi ini tidak mengubah:

- Formula ekonomi, financial ledger, transaksi, saldo, valuasi, payroll, dan tax calculations.
- Gameplay rules, achievement requirements, milestone requirements, progression, rival logic, serta world-time behavior.
- Navigation IDs, route resolution, deep links, dan module availability.
- Action handlers, API contracts, save ownership, save serialization, atau schema migrations.
- Existing business logic dan persistence contracts.

Setiap implementasi berikutnya harus menjaga batas tersebut.

## 3. Active UI Baseline

Source aktif, bukan asumsi desain baru, menjadi baseline visual sementara.

| Area | Observasi source |
|---|---|
| Entry point | `src/main.tsx` |
| Display font | Cinzel diimpor dan dipakai melalui `--font-display` |
| Interface font | Manrope |
| Numeric/technical font | JetBrains Mono |
| Main stylesheet | `src/index.css` |
| Compatibility styling | `src/styles/original-ui-compat.css` |
| Module styling | `src/styles/module-layouts.css` |
| Motion wrapper | Framer Motion di `src/App.tsx` |
| Toast layer | Sonner `Toaster` di application shell |
| Shared primitives | `src/components/ui/index.ts` |

### 3.1 Document-to-source divergence

`docs/UNIFIED_UI_SYSTEM.md` saat ini menyebut Oxanium sebagai display font dan radius surface 12 px. Source entry point memuat Cinzel, Manrope, dan JetBrains Mono. Compatibility layer mendefinisikan beberapa radius UI sebagai 0 px dan menormalkan permukaan serta tombol ke bentuk bersudut tegas.

Dokumen desain tersebut **tidak direvisi dalam audit ini**. Divergensi ini dicatat agar revisi dokumentasi UI berikutnya mengikuti implementasi yang sudah aktif, bukan memperkenalkan visual kedua yang tidak konsisten.

### 3.2 English UI copy

Pada baseline `4968014532f6`, pesan startup di `src/main.tsx` sudah menggunakan bahasa Inggris:

- “Inspecting and restoring local storage…”
- “Legacy checkpoints are preserved during migration.”

Pemeriksaan Wallet Payments masih menemukan copy Indonesia, antara lain:

- `Pendaftaran merchant`
- `Nama usaha`
- `Kategori`
- `Ajukan merchant`
- `QR dinamis`
- Opsi `Statis` dan `Dinamis`

Ini adalah temuan terarah pada file terkait, bukan klaim bahwa seluruh aplikasi telah menjalani census bahasa lengkap.

## 4. Findings

Severity:
- **P0 — Critical:** dapat menyebabkan event penting hilang, aksi tidak dapat ditangani dengan andal, atau elemen inti tidak dapat diakses.
- **P1 — High:** masalah lintas-modul/responsivitas yang secara nyata mengganggu interaksi.
- **P2 — Medium:** masalah konsistensi, kejelasan, atau usability yang perlu dibenahi.
- **P3 — Low:** penyempurnaan atau technical debt yang tidak memblokir fungsi utama.

### UI-001 — Achievement celebration banner tidak terpusat secara horizontal

**Severity:** P1  
**File:** `src/components/fx/FeedbackFxOverlay.tsx`  
**Area:** celebration banner, sekitar baris 189–260.

Banner menggunakan `left-1/2` dan lebar `calc(100vw - 2rem)`, tetapi class yang terlihat tidak menyertakan `-translate-x-1/2` atau mekanisme pemusatan lain. Pada viewport kecil, titik awal banner berada di tengah layar dan lebar panel meluas ke kanan. Ini berpotensi membuat bagian panel keluar viewport.

Konten judul dan subtitle juga memakai `truncate`, sehingga nama achievement atau deskripsi panjang dapat kehilangan informasi penting.

**Required correction:** pusatkan banner dengan geometry yang benar, gunakan batas lebar viewport dan safe-area, izinkan teks membungkus, serta pertahankan action/dismiss controls dalam area yang dapat disentuh.

### UI-002 — Feedback FX class definitions tidak ditemukan pada stylesheet aktif

**Severity:** P1  
**File:** `src/components/fx/FeedbackFxOverlay.tsx`, `src/main.tsx`, dan stylesheet yang diimpor entry point.

Class yang dipakai komponen meliputi:

- `animate-fx-aura`
- `animate-fx-ring`
- `animate-fx-particle`
- `animate-fx-callout`
- `animate-fx-celebration`
- `animate-fx-sheen`

Definisi class tersebut tidak ditemukan pada stylesheet global yang diimpor entry point (`index.css`, `original-ui-compat.css`, dan `module-layouts.css`). `luxury-glass.css` juga diperiksa dan tidak berisi definisi tersebut. Dari inventory CSS/config yang diperiksa, tidak ditemukan konfigurasi utility tambahan yang menghasilkan class tersebut.

**Impact:** efek gerak yang diharapkan oleh komponen tidak dapat dianggap tersedia hanya karena class terpasang pada JSX. Verifikasi computed styles dan hasil render browser tetap diperlukan.

**Required correction:** implementasikan definisi animasi yang benar-benar dimuat atau ganti dengan motion primitive yang sudah disetujui. Efek harus patuh pada Reduced Motion dan Performance Mode; informasi reward tidak boleh bergantung pada animasi.

### UI-003 — Progression watcher tidak memproses semua event dalam satu state transition

**Severity:** P0  
**File:** `src/App.tsx`, progression watcher sekitar baris 1320–1445.

Watcher mendeteksi:

- Newly unlocked sectors.
- Completed research.
- Newly claimed wealth milestones.
- Newly added achievements.

Namun, setelah memperbarui previous-state references, watcher menjalankan cabang sector unlock dan research completion dengan early `return`. Jika achievement/milestone berubah pada saat yang sama, event tersebut dapat terlewat karena baseline previous-state telah ikut diperbarui.

Ketika tidak ada sector/research event, cabang achievement/milestone hanya menggunakan indeks pertama:
- `addedAchievements[0]`
- `addedMilestones[0]`

Jika keduanya muncul bersama, achievement memiliki prioritas dan milestone tidak ditampilkan. Jika beberapa achievement atau milestone muncul bersamaan, sisanya tidak masuk ke banner.

**Required correction:** ubah pola cabang menjadi pembentukan daftar event lengkap terlebih dahulu. Setiap event harus masuk queue dengan stable event ID, tanpa early return yang membuang event lain. Event dapat dikelompokkan untuk pengalaman pengguna, tetapi tidak boleh hilang.

### UI-004 — Achievement watcher tidak selalu menulis ke Notification Center

**Severity:** P1  
**File:** `src/App.tsx`.

Pada watcher utama, achievement/milestone memanggil `showCelebration()` dan `playFxCue()`, tetapi tidak memanggil `notify()`. Akibatnya, achievement yang hanya lewat jalur watcher tersebut dapat tampil sebagai banner sementara tanpa menjadi item Notification Center.

Sector unlock memanggil `notify()`; cabang research completion tidak melakukan hal yang sama dalam blok watcher yang diperiksa. Jalur transaction result juga hanya memproses `result.unlockedItems[0]`, bukan seluruh item unlock.

**Required correction:** satu domain event harus diterbitkan ke dua consumer yang berbeda:
1. Durable notification history.
2. Ephemeral celebration queue.

Jangan membuat dua event berbeda untuk satu hasil domain yang sama. Gunakan stable ID untuk deduplikasi.

### UI-005 — Celebration state hanya menampung satu event dan event baru menggantikan event sebelumnya

**Severity:** P0  
**File:** `src/App.tsx`, `showCelebration()` sekitar baris 670–685.

State `fxCelebration` hanya menyimpan satu `FxCelebrationEvent`. Pemanggilan baru menimpa event sebelumnya, sedangkan timer 4,3 detik menghapus banner yang sedang aktif.

**Impact:** dua atau lebih celebration yang datang berdekatan dapat saling menggantikan sebelum pemain membacanya.

**Required correction:** gunakan queue FIFO dengan prioritas yang eksplisit, deduplikasi berdasarkan event ID, satu active event, serta aturan pause/resume saat tab tidak terlihat atau modal blocking sedang terbuka. Event yang ditampilkan harus tetap tersedia di Notification Center.

### UI-006 — Transaction unlock juga hanya mengambil item pertama

**Severity:** P1  
**File:** `src/App.tsx`, `handleConfirmTransaction` sekitar baris 1515–1570.

Setelah transaksi berhasil, kode membaca `result.unlockedItems[0]`. Jika satu transaksi menghasilkan beberapa unlock, item lain tidak memperoleh alur notifikasi/celebration yang sama.

**Required correction:** iterasi seluruh unlock result, bentuk event IDs yang stabil, lalu kirim ke dispatcher/queue yang sama dengan achievement dan milestone watcher.

### UI-007 — Notification history bersifat local component state dan tidak ditemukan pada canonical save

**Severity:** P1  
**Files:** `src/App.tsx`, `src/utils/uiLogic.ts`.

Notifications dibuat melalui React `useState`, dan `appendNotification()` membatasi daftar menjadi 40 item. Dalam jalur save/state yang diperiksa, tidak ditemukan integrasi history ini ke canonical save envelope.

**Impact:** Notification Center tidak boleh diperlakukan sebagai arsip lintas sesi. Reload/restart berisiko menghilangkan history.

**Required correction:** putuskan retention/persistence contract. Rekomendasi: simpan bounded notification history melalui canonical save/persistence system yang sudah ada, dengan migration/version handling yang eksplisit jika state shape berubah. Jangan membuat database, storage namespace, atau notification ledger paralel.

### UI-008 — Notification Center memiliki beberapa kelemahan interaksi

**Severity:** P1  
**File:** `src/components/NotificationCenter.tsx`.

Temuan:
- Read All dan Clear All berada dalam toolbar yang sama dengan category tabs tanpa wrapping/scroll strategy yang memadai untuk viewport sangat sempit.
- Category tab menggunakan `whitespace-nowrap`; kombinasi kategori dan action buttons dapat menekan lebar baris.
- Empty state selalu menyebut “No recorded events yet”, walaupun hasil kosong mungkin hanya karena filter kategori.
- Membuka target tab dari item tidak menandai item terkait sebagai read.
- Tidak ada per-action mark-as-read control.
- Clear All menghapus history tanpa confirmation atau Undo.
- Notification timestamp memakai `toLocaleTimeString()` tanpa locale explicit, sehingga format dapat mengikuti pengaturan perangkat.

**Required correction:** toolbar responsif, empty state filter-aware, kebijakan read/unread yang eksplisit, aksi Clear dengan Undo atau konfirmasi sesuai dampak, dan format waktu yang konsisten.

### UI-009 — Toast state ganda dan Sonner menjadi visible toast layer

**Severity:** P2  
**File:** `src/App.tsx`, `notify()` sekitar baris 710–765.

`notify()` melakukan tiga hal:
1. Menambahkan NotificationItem.
2. Mengatur internal `toast` state dan timer 3,2 detik.
3. Menampilkan Sonner toast dengan durasi berdasarkan tone.

Di markup, legacy inline toast telah dihapus dan komentar menyatakan Sonner sebagai visible toast layer. Internal `toast` state masih dipakai pada kondisi Scroll-to-Top (`scrolledDown && !toast`), sehingga state lama tetap memengaruhi UI walaupun tidak lagi menjadi toast visible.

**Required correction:** tentukan satu sumber visible transient feedback. Hapus state/timer legacy hanya setelah semua consumer diverifikasi. Notification history tetap terpisah dari toast visual.

### UI-010 — Modal dalam routed module terpengaruh animated module ancestor

**Severity:** P0  
**Files:** `src/App.tsx`, `src/components/PrestigeView.tsx`, `SettingsView.tsx`, `ShopView.tsx`, `EmpireView.tsx`, `BusinessAuditModal.tsx`, `DashboardView.tsx`, `OperationsView.tsx`, `IvxAiContextPanel.tsx`.

Routed module dibungkus oleh Framer Motion `motion.div` yang mengubah `y` position. Modal dengan `position: fixed` yang dibuat di dalam descendant modul berisiko menggunakan transformed ancestor sebagai containing block.

Komponen yang teridentifikasi meliputi:
- Prestige Ascension confirmation.
- Settings Permanent Reset.
- Shop purchase/cancel confirmation.
- Business Audit Modal yang dikelola EmpireView.
- IVX context drawer yang dikelola Dashboard/Operations/WorldClock module tree.

**Required correction:** render global modal/drawer/popup melalui Portal ke `document.body`. Jangan menaruh global fixed overlay di dalam module card, grid, atau animated module wrapper.

### UI-011 — Beberapa konfirmasi bukan global popup

**Severity:** P1  
**Files:** `ShopView.tsx`, `ExecutiveWorkspace.tsx`, `WorkforceManagementView.tsx`.

Contoh:
- Shop personal purchase confirmation dirender sebagai inline block dalam product panel.
- Shop service cancellation dirender sebagai inline role=group dalam card layanan.
- Executive dismissal menggunakan `window.confirm()`.
- Workforce termination button memiliki label “Confirm Employee Termination”, tetapi langsung memanggil handler dari panel tanpa shared review dialog.

**Required correction:** gunakan contextual confirmation surface untuk tindakan material/irreversible. Dialog harus menjelaskan entitas, dampak, biaya/refund, data yang dipertahankan, serta consequences. Aksi ringan dan reversible tetap langsung dengan feedback/Undo; jangan menjadikan semua tombol sebagai popup.

### UI-012 — Overlay z-index dan input ownership tersebar

**Severity:** P1  
**Files:** `App.tsx`, `CommandPalette.tsx`, `NotificationCenter.tsx`, `ContextualHelpDrawer.tsx`, `OnboardingGuide.tsx`, `PwaControls.tsx`, `IvxAiContextPanel.tsx`, modal-module files.

Nilai z-index berbeda digunakan di sejumlah layer, termasuk 50, 65, 70, 75, 80, 85, 90, 95, 96, 97, dan 110. Pengelolaan keyboard Escape dan focus juga tersebar pada App, `useOverlayFocus`, dan komponen masing-masing.

Global shortcut handler menghitung beberapa overlay dalam `anyOverlayOpen`, tetapi state modal lokal PWA tidak ikut dikelola oleh daftar tersebut. Ctrl/Cmd+K diproses sebelum pengecekan `anyOverlayOpen`, sehingga masih dapat memicu Command Palette ketika overlay lain aktif.

**Required correction:** central overlay stack. Hanya overlay paling atas boleh menerima Escape, shortcut, dan interaksi modal. Global host mengendalikan focus, scroll lock, inert background, layer order, serta restoration.

### UI-013 — Mobile modal sizing belum merata

**Severity:** P1  
**Files:** `OfflineReportModal.tsx`, `PwaControls.tsx`, `OnboardingGuide.tsx`, dan modal lain.

Contoh yang belum memperlihatkan batas tinggi/scroll internal yang seragam:
- Offline Report dialog.
- PWA Uninstall dialog.
- iOS install instructions dialog.
- Product Tour card.

Sebaliknya, PWA Install Introduction, Employment Letter, Business Audit, dan Transaction Review sudah memiliki beberapa pola max-height/overflow yang bisa menjadi referensi.

**Required correction:** setiap panel overlay harus menggunakan viewport-aware max-height, internal scrolling, safe-area padding, dan header/footer yang tetap terjangkau.

### UI-014 — Guided Tour mobile tidak memiliki target main navigation

**Severity:** P1  
**Files:** `OnboardingGuide.tsx`, `App.tsx`, `NavigationTree.tsx`.

Guided Tour step navigation menargetkan `data-tour-target="main-nav"`. Desktop NavigationTree menerima `tourTarget`; NavigationTree yang dirender di mobile drawer tidak menerima prop tersebut.

**Impact:** tahap tour yang menyorot navigasi tidak menemukan target pada struktur mobile yang aktif.

**Required correction:** target harus menunjuk elemen navigasi yang benar-benar terlihat pada breakpoint aktif. Recalculate geometry setelah drawer terbuka dan setelah scroll/resize.

### UI-015 — Tooltip/InfoPopover positioning dan activation terbatas

**Severity:** P1  
**File:** `src/components/ui/Tooltip.tsx`.

Tooltip dan InfoPopover memakai posisi absolut relatif parent:
- Tooltip berada di atas parent dan dapat terpotong oleh ancestor overflow.
- InfoPopover membuka ke bawah dan hanya memilih align kiri/kanan; belum ada collision-aware flip/clamp.
- Tooltip terutama menggunakan pointer hover/focus. Touch users memerlukan trigger yang dapat diaktifkan dan ditutup secara eksplisit jika informasi tidak bisa dijangkau melalui focus.

**Required correction:** gunakan floating layer portal/positioning yang dapat melakukan flip, shift, viewport clamp, dan mempertahankan semantics keyboard/touch.

### UI-016 — Floating FX callout dapat terpotong di tepi viewport

**Severity:** P2  
**File:** `src/utils/feedbackFx.ts`, `src/components/fx/FeedbackFxOverlay.tsx`.

Callout memakai absolute position berbasis pointer, `whitespace-nowrap`, dan container viewport dengan `overflow-hidden`. `clampViewportPoint()` membatasi titik anchor menggunakan padding tetap, tetapi tidak memperhitungkan lebar teks aktual.

**Required correction:** hitung ukuran panel/callout atau posisikan berdasarkan bounding box aktual. Callout harus berpindah sisi/berubah align saat mendekati tepi. Informasi penting tetap dapat dibaca.

### UI-017 — Native select belum memakai satu control system

**Severity:** P1  
**Files:** 14 component files.

Static count pada baseline audit:

| Component | Native `<select>` |
|---|---:|
| BankingView | 4 |
| CapitalMarketsView | 2 |
| SettingsView | 4 |
| CareerView | 2 |
| CorporateView | 9 |
| DigitalBankingPanel | 6 |
| FreelanceMarketplaceView | 2 |
| GlobalCorporateUniverseView | 2 |
| InterbankPanel | 3 |
| ShopView | 4 |
| WalletPaymentsPanel | 7 |
| WorkforceManagementView | 15 |
| WorkforceEnterprisePanels | 4 |
| EssentialServicesView | 1 |
| **Total** | **65** |

Global CSS mengatur appearance dari input/select/textarea tertutup, tetapi popup pilihan `option` masih dapat mengikuti rendering browser/OS. Menyeragamkan panah atau background kontrol tertutup tidak menjamin daftar popup.

**Required correction:** buat shared `BvSelect` untuk pilihan sederhana dan `BvCombobox` untuk daftar panjang/dinamis. Popup dikendalikan aplikasi dan dirender melalui floating portal layer. Native control hanya dipertahankan jika ada alasan platform/aksesibilitas yang terdokumentasi dan tampilannya diterima.

### UI-018 — Wallet Payments copy belum sepenuhnya English

**Severity:** P2  
**File:** `src/components/WalletPaymentsPanel.tsx`.

Masih ada label dan aksi berbahasa Indonesia pada merchant registration dan QR mode. Startup messages telah diperbaiki menjadi English pada baseline ini, sehingga tidak lagi dicatat sebagai defect aktif.

**Required correction:** selesaikan English UI copy audit pada seluruh visible strings, termasuk options, placeholder, validation, status, tooltip, notification, error, dan dynamic copy dari UI layer. Konten yang dimasukkan pemain tidak diterjemahkan.

## 5. Risiko Lintas-Modul

Temuan tidak boleh diperbaiki secara lokal tanpa shared architecture. Risiko regresi utama:

- Perubahan z-index satu modul menutup overlay lain.
- Portal memutus CSS inheritance atau theme context bila root/portal context tidak disiapkan.
- Perubahan event watcher menyebabkan duplicate reward atau duplicate notification bila tidak memakai idempotent event IDs.
- Notification persistence dapat mengubah save state; perlu migration dan backward compatibility.
- Migrasi 65 select memengaruhi keyboard, touch, form validation, selected values, disabled options, dan serialization.
- Penggunaan custom floating listbox tanpa semantics benar dapat menurunkan aksesibilitas.
- Menghapus legacy toast state tanpa mencari seluruh consumer dapat mengubah visibility Scroll-to-Top.
- Memperbaiki motion tanpa Reduced Motion handling dapat menyebabkan motion berlebihan pada perangkat tertentu.

## 6. Recommended Remediation Order

| Order | Workstream | Required outcome |
|---|---|---|
| 1 | Global Overlay Host + stack | Modal, drawer, popup, menu, tooltip punya layer/focus/keyboard ownership tunggal |
| 2 | Domain UI event dispatcher + event queue | Tidak ada achievement/milestone/unlock yang hilang atau duplicate |
| 3 | Achievement banner + FX positioning/animation | Celebration visible, readable, viewport-safe, motion-aware |
| 4 | Responsive modal primitives | Semua dialog scrollable dan safe-area aware |
| 5 | Notification Center lifecycle | History, read/unread, filter, action, clear policy konsisten |
| 6 | Shared select/combobox | Tidak ada browser-native popup yang tidak dikendalikan desain aplikasi |
| 7 | Tooltip, popover, context menu positioning | Collision-aware portal positioning |
| 8 | English UI copy audit | Semua copy authored by application konsisten English |
| 9 | Full route visual QA | 26 registered application modules diperiksa pada viewport/state terkait |

## 7. Verification Boundary

Belum dilakukan dalam audit ini:
- Browser visual reproduction.
- Android Chrome/PWA physical-device testing.
- iOS/Safari testing.
- Keyboard/screen-reader test.
- Screenshot comparison before/after.
- Typecheck, unit tests, production build, atau PWA verification setelah perubahan.

Karena tidak ada source-code changes dalam pekerjaan audit ini, status produksi aplikasi tidak dinilai ulang.

## 8. Source References

- `src/App.tsx` — overlay state, notification state, progression watcher, transaction result, module wrapper, Toaster, NotificationCenter, FeedbackFxOverlay.
- `src/components/fx/FeedbackFxOverlay.tsx` — aura, particle, callout, celebration banner.
- `src/utils/feedbackFx.ts` — FX types, classifier, viewport point helper.
- `src/utils/uiLogic.ts` — NotificationItem, category inference, append/filter/read behavior.
- `src/components/NotificationCenter.tsx` — notification drawer/filter/list.
- `src/components/OnboardingGuide.tsx` — Guided Tour and spotlight.
- `src/components/ui/Tooltip.tsx` — Tooltip and InfoPopover.
- `src/components/ui/useOverlayFocus.ts` — existing focus helper.
- `src/components/PwaControls.tsx` — PWA dialogs/status.
- `src/components/OfflineReportModal.tsx` — offline report dialog.
- `src/components/ShopView.tsx` — inline purchase/service confirmation.
- `src/components/ExecutiveWorkspace.tsx` — native browser confirmation.
- `src/components/WorkforceManagementView.tsx` — employee termination action.
- `src/main.tsx`, `src/index.css`, `src/styles/original-ui-compat.css` — active font/style baseline.
- `docs/UNIFIED_UI_SYSTEM.md` — existing design contract whose visual declarations require later alignment with the active source baseline.
