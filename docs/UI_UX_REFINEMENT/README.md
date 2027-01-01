# Beyond Vigintillion — Global UI Interaction & Feedback

Dokumentasi ini mencatat audit UI/UX lintas-modul dan spesifikasi perbaikan untuk dialog, popup, achievement, notifikasi, dropdown, tooltip, serta perilaku responsif.

Audit awal dibuat dari pemeriksaan statis repository `main` pada baseline commit `4968014532f6920b19e4e2f8b85b07953f05814b` (30 December 2026). Implementasi lanjutan dicatat terpisah per fase dan tidak menggantikan dokumen desain aktif.

## Dokumen

| Dokumen | Isi |
|---|---|
| [01 — Global UI Interaction & Feedback Audit](./01-GLOBAL-UI-INTERACTION-AND-FEEDBACK-AUDIT.md) | Temuan kode yang terverifikasi, tingkat risiko, komponen terdampak, serta batas audit. |
| [02 — Global Overlay & Feedback System Specification](./02-GLOBAL-OVERLAY-AND-FEEDBACK-SYSTEM-SPEC.md) | Arsitektur target untuk overlay, dialog, achievement queue, toast, notification history, dropdown, tooltip, dan aturan kontekstual. |
| [03 — UI Interaction & Responsive QA Matrix](./03-UI-INTERACTION-RESPONSIVE-QA-MATRIX.md) | Matriks pengujian viewport, keyboard, touch, fokus, event bersamaan, persistence, serta acceptance criteria. |
| [04 — Phase 1 Implementation Report](./04-PHASE-1-IMPLEMENTATION-REPORT.md) | Cakupan event pipeline, celebration queue, preservation boundary, dan status integrasi. |
| [05 — Phase 2: Shared Overlay Stack and Portal](./05-PHASE-2-OVERLAY-STACK-PORTAL-IMPLEMENTATION.md) | Implementasi stack global, Escape/Tab arbitration, body scroll lock, dan portal untuk dialog utama. |
| [06 — Phase 2 Follow-up: Local Blocking Dialog Integration](./06-PHASE-2-LOCAL-DIALOG-INTEGRATION.md) | Migrasi dialog PWA, reset Settings, dan ascension Prestige ke overlay manager bersama. |
| [07 — Phase 2 Follow-up: Background Interaction Isolation](./07-PHASE-2-BACKGROUND-ISOLATION.md) | Isolasi konten belakang modal melalui inert dan aria-hidden. |
| [08 — Phase 2 Follow-up: Floating Menu Portal Layer](./08-PHASE-2-FLOATING-MENU-PORTAL-LAYER.md) | Portal untuk ContextMenu dan DropdownMenu dengan pointer passthrough serta penempatan dalam viewport. |
| [09 — Shop Checkout Confirmation Modal](./09-SHOP-CHECKOUT-CONFIRMATION-MODAL.md) | Memindahkan konfirmasi pembelian Shop dari panel rincian ke modal blocking tersendiri. |
| [10 — Shop Offer Details Modal](./10-SHOP-OFFER-DETAILS-MODAL.md) | Menjadikan View details sebagai dialog tersendiri dan menumpuk konfirmasi pembelian di atasnya. |
| [11 — Offline Claim Feedback Composition](./11-OFFLINE-CLAIM-FEEDBACK-COMPOSITION.md) | Mengganti shockwave hijau yang menutupi KPI dengan notifikasi sukses yang aman untuk layar ponsel. |
| [12 — Mobile Navigation Drawer Ergonomics](./12-MOBILE-NAVIGATION-DRAWER-ERGONOMICS.md) | Menata ulang lebar drawer, target sentuh, scroll, safe area, serta kontrol navigasi dan ekspansi submenu. |
| [13 — Floating Help & Notification Persistence](./13-FLOATING-HELP-AND-NOTIFICATION-PERSISTENCE.md) | Memindahkan Tooltip/InfoPopover ke portal collision-aware dan menyimpan riwayat notifikasi di save kanonis. |

## Prinsip dokumentasi

1. **Source code aktif menjadi baseline visual.** Dokumen desain lama belum direvisi dalam pekerjaan ini. Ketidaksesuaian spesifikasi dengan implementasi dicatat sebagai temuan, bukan diperbaiki secara diam-diam.
2. **Audit statis bukan bukti runtime.** Temuan yang berasal dari inspeksi source harus dibuktikan kembali melalui browser/device QA sebelum status defect ditutup.
3. **Tidak mengubah domain engine.** Rencana perbaikan UI harus mempertahankan gameplay rules, financial logic, ledger, save compatibility, navigation IDs, dan action handlers.
4. **UI harus kontekstual.** Popup hanya digunakan ketika tingkat risiko, kebutuhan informasi, atau urgensi memang membutuhkannya. Aksi sederhana tidak perlu dipaksa menjadi modal.
5. **English UI copy.** Copy antarmuka aplikasi konsisten menggunakan bahasa Inggris; nama dan konten yang dimasukkan pemain tetap dipertahankan.

## Status

- Audit statis: documented.
- Target architecture: partially implemented; see phase reports for exact scope.
- Phase 1: merged to `main` and included in the Git-integrated Production deployment verified at merge commit `38066e0ffbb54fa2fe0ad996562174ef04b2c999`.
- Phase 2: shared managed overlay stack, primary portal migration, and local blocking-dialog migration are integrated; runtime QA pending.
- Tooltip and InfoPopover portal/viewport behavior, Select/Combobox consistency, notification persistence, and device QA remain pending. DropdownMenu and ContextMenu now render through the shared portal with pointer-safe layering and viewport-aware placement; background isolation is implemented, with runtime accessibility QA pending.
