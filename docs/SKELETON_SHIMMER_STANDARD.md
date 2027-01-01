# Beyond Vigintillion — Skeleton & Shimmer Fidelity Standard

Standar arsitektur jangka panjang untuk seluruh loading state, skeleton, dan shimmer di Beyond Vigintillion.

## 1. Shared Layout Contract (Single Source of Truth)
- Sumber kontrak tunggal: `src/components/ui/skeletonContract.ts`.
- **Container & Padding**: `App.tsx` dan `ModuleSkeleton.tsx` wajib memakai `getPlaystagePaddingClass(moduleId)` dan `getPlaystageContentClass(moduleId)`:
  - `dashboard`: full-bleed (`p-0`, `w-full`).
  - Seluruh modul lain: `px-3 sm:px-5 lg:px-6 py-3 lg:py-3.5 pb-6`, `mx-auto w-full max-w-[1600px]`.
- **Banner Height**: `ModuleBanner.tsx` dan `SkeletonBanner` wajib memakai konstanta `BANNER_HEIGHT_CLASS` agar tidak terjadi lonjakan tinggi saat chunk selesai dimuat.
- **Route Archetypes**: 7 arketipe resmi (`hero_dashboard`, `map_war_room`, `full_banner_workspace`, `card_grid`, `tabbed_workspace`, `ledger_table`, `section_stack`) memetakan seluruh 28 rute lazy.

## 2. Reusable Primitives
Gunakan primitif resmi dari `src/components/ui` (`SkeletonPrimitives.tsx`), bukan markup ad-hoc:
- `SkeletonBlock` (selalu `aria-hidden="true"`, mendukung `tone="default" | "glass"` dan `rounded`).
- `SkeletonBanner`, `SkeletonTabBar`, `SkeletonToolbar`, `SkeletonMetricStrip`, `SkeletonCardGrid`, `SkeletonTableRows`, `SkeletonSectionStack`.

## 3. Shimmer & Performance Rules
- Animasi wajib compositor-only (`transform: translate3d(...)`) dengan `contain: layout paint` dan `will-change: transform` di `src/index.css`.
- Token desain terpusat di `:root`: `--skeleton-base`, `--skeleton-border`, `--skeleton-highlight`, `--skeleton-glass-base`, `--skeleton-glass-border`, `--skeleton-radius`, `--skeleton-duration`, `--skeleton-delay`.
- `animation-delay: var(--skeleton-delay)` (`80ms`) mencegah kilatan shimmer pada chunk cepat.
- Wajib mengikuti tema tunggal kanonis (**AMOLED True Black × Obsidian × Luxury Gold**), mendukung `html.theme-high-contrast`, serta `@media (prefers-reduced-motion: reduce)` (`animation: none !important; opacity: 0 !important`). Dilarang menambahkan `html.theme-light` atau tema alternatif.
- Dilarang memakai `animate-pulse` atau `transition-[width]` untuk indikator loading.

## 4. State Synchronization Matrix (Offline-First)
| Kondisi | Yang Harus Ditampilkan |
|---|---|
| Initial load (belum ada data valid / lazy chunk belum siap) | `ModuleSkeleton` sesuai `moduleId` + `aria-busy="true"` |
| Cache lokal / state valid tersedia | Langsung tampilkan konten (tanpa skeleton) |
| Background refresh (online sync / telemetry) | Pertahankan data saat ini + indikator halus non-blocking |
| Slow load (`> 8000ms`) | Tampilkan pesan singkat & tombol `Reload` inline di header yang sudah dipesan (`min-h-[34px]`) |
| Empty state | Pesan kosong informatif + CTA relevan |
| Error / Offline | `WidgetErrorBoundary` / fallback lokal deterministik (`onlineFailSafe.ts`) |

## 5. Accessibility Checklist
- Root loading memakai `role="status"`, `aria-live="polite"`, `aria-busy="true"`, dan teks status terlihat (bukan `sr-only`).
- Semua elemen shimmer dekoratif memakai `aria-hidden="true"`.
- Hormati `prefers-reduced-motion` (`MotionConfig reducedMotion="user"` di `main.tsx` + override CSS).

## 6. Contribution Rule
Setiap route atau modul lazy baru **wajib**:
1. Menambahkan entri di `MODULE_SKELETON_SPECS` (`src/components/ui/skeletonContract.ts`).
2. Menggunakan `BANNER_HEIGHT_CLASS` jika memakai `ModuleBanner`.
3. Memperbarui jumlah test di `src/components/ui/moduleSkeleton.test.tsx`.
