# Dokumen 01 — Katalog Library dan Technology Stack

**Versi:** 1.0  
**Tanggal baseline:** 30 Desember 2026

## 1. Prinsip pemilihan

Beyond Vigintillion memerlukan UI responsif, simulasi deterministik, local persistence, kalkulasi ekonomi presisi, sinkronisasi, dan visualisasi data. Library dipilih berdasarkan manfaat terukur, ukuran bundle, aksesibilitas, stabilitas API, kemampuan offline, dan pemisahan domain.

Aturan:
1. Pertahankan dependency yang sudah digunakan dan terbukti.
2. Satu kategori sebaiknya mempunyai satu library utama.
3. Jangan memasang dependency hanya karena populer.
4. Gunakan adapter boundary supaya engine tidak terikat pada library UI atau visualisasi.
5. Semua dependency baru harus memiliki lockfile yang konsisten serta test.
6. Library visual tidak boleh menjadi financial source of truth.

## 2. Stack aktual

Daftar berikut berasal dari package.json pada baseline; versi adalah rentang dependency yang dideklarasikan.

| Library | Status | Fungsi |
|---|---|---|
| React 19 / React DOM | AKTUAL | UI dan rendering |
| TypeScript | AKTUAL | Type safety |
| Vite 8 + plugin React | AKTUAL | Dev server dan build |
| Tailwind CSS v4 + @tailwindcss/vite | AKTUAL | Styling dan design tokens |
| Framer Motion | AKTUAL | Motion yang sudah dipakai |
| lucide-react | AKTUAL | Ikon |
| `@supabase/supabase-js` 2.121.0 | AKTUAL | Satu browser client, PKCE OAuth, session restore, RPC, dan Storage client |
| Zustand | Tidak ditemukan pada package baseline yang diperiksa | Jangan menganggap sudah aktif |
| React Hook Form | AKTUAL | Form state |
| Zod | AKTUAL | Boundary validation |
| @hookform/resolvers | AKTUAL | Integrasi resolver form |
| TanStack React Virtual | AKTUAL | Virtualized list |
| Custom `src/engine/bigNum.ts` | AKTUAL | Base-10 mantissa/exponent engine untuk progression dan magnitudo besar; bukan financial ledger exact |
| Native IndexedDB + `src/engine/indexedDbSave.ts` | AKTUAL | Snapshot primary/backup, corrupt archive, metadata, leases, atomic checkpoint |
| d3-geo | AKTUAL | Geographic projection |
| topojson-client | AKTUAL | Topology conversion |
| world-atlas | AKTUAL | Geographic dataset |
| @google/genai | AKTUAL | SDK Google GenAI; bukan bukti bahwa AI Copilot end-to-end telah selesai |
| Sonner | AKTUAL | Toast notification |
| dotenv | AKTUAL | Environment loading tooling |

Jangan menganggap Radix UI, Zag.js, Apache ECharts, Chart.js, TanStack Table, Dexie, Comlink, atau PixiJS sudah terpasang hanya karena disebut sebagai opsi desain.

## 3. Library target dan kondisional

| Library | Keputusan | Alasan / batas |
|---|---|---|
| Dexie | DITUNDA | Save manager IndexedDB internal sudah menangani transaksi, recovery, backup, dan multi-tab writer; Dexie akan menjadi lapisan duplikat sebelum ada kebutuhan baru |
| Comlink | KONDISIONAL | Membuat API Web Worker lebih ergonomis; hanya bila kontrak worker kompleks |
| fflate | DIREKOMENDASIKAN untuk kompresi payload/snapshot | Kompresi ringan; validasi checksum tetap terpisah |
| decimal.js | DITUNDA / KONDISIONAL | Pertimbangkan hanya untuk domain decimal yang tidak cocok dengan BigNum; jangan menggantikan ledger BigInt/NUMERIC |
| break_eternity.js | TIDAK DIPERLUKAN SAAT INI | Custom BigNum engine sudah menjadi representasi progression; jangan menambah engine magnitude kedua tanpa benchmark/gap nyata |
| pure-rand | OPSIONAL | Deterministic random source/replayable simulation |
| fast-check | DIREKOMENDASIKAN untuk property-based testing | Invariant dan edge cases |
| ECharts | KONDISIONAL | Satu engine chart bila SVG custom tidak cukup; wajib adapter angka |
| Graphology | KONDISIONAL | Graph analysis; bukan renderer |
| @xyflow/react + elkjs | KONDISIONAL | Editor/diagram interaktif dan layout |
| PixiJS + @pixi/react | KONDISIONAL | Scene 2D kompleks/GPU; jangan membuat 3D jadi syarat |
| Three.js / React Three Fiber | DITUNDA | Berat dan belum menjadi kebutuhan wajib |
| Radix Primitives | EVALUASI SELEKTIF | Dialog/menu/popover dengan focus management |
| CVA | OPSIONAL | Variants pada shared component bila kompleksitas meningkat |

## 4. Numerik dan financial correctness

`src/engine/bigNum.ts` adalah implementasi numerik magnitudo yang aktif. Pertahankan sebagai domain type engine; jangan mengonversi nilai ledger resmi ke JavaScript `Number`. Exact financial accounting tetap membutuhkan fixed-point/BigInt pada kontrak transaksi dan PostgreSQL `NUMERIC` di backend.

| Kebutuhan | Teknologi/kontrak | Batas |
|---|---|---|
| Ledger dan uang otoritatif | BigInt fixed-point + PostgreSQL NUMERIC | Tidak menggunakan floating Number sebagai sumber nilai |
| Kalkulasi desimal | decimal.js | Batas precision dan rounding terdokumentasi |
| Magnitudo progression besar | break_eternity.js | Hanya progression/UI, bukan transaksi finansial |
| API boundary | Zod | Validasi input/API/save/worker boundary |
| Hot arithmetic loop | Lightweight guard | Hindari Zod berulang pada setiap tick |
| Tampilan angka | Formatter khusus | Jangan mengonversi nilai besar ke Number secara lossy |

Buat branded/type wrappers agar dua kelas Decimal yang berbeda tidak tertukar. Backend harus mengulang validasi finansial dan ownership sebelum menulis ledger.

## 5. Worker dan performa

Pekerjaan berat yang berpotensi dipindah ke Worker:
- batch simulation dan kalkulasi sektor;
- graph traversal dan optimization;
- kompresi/dekompresi snapshot;
- validasi save besar;
- analytics yang tidak membutuhkan DOM.

Aturan:
- Worker tidak mengakses DOM.
- Pesan worker memiliki schema version dan boundary validation.
- UI tetap responsif dengan progress/cancel state.
- Jangan mengirim seluruh game state pada setiap interaksi.
- Gunakan deterministic inputs untuk reproduksi hasil.

## 6. Visualization

### Charts
Gunakan satu charting engine utama bila diperlukan. Jika Apache ECharts dipilih, bungkus dengan adapter yang menerima BigInt/Decimal domain types dan mengubah ke plotting coordinates/log scales secara terkontrol. ECharts bukan sumber uang atau ledger.

### Graphs
Graphology untuk graph data/analysis. @xyflow/react + elkjs untuk diagram interaktif jika diperlukan. Hindari menjadikan library graph sebagai bagian dari domain engine.

### 2D/3D
Arah visual utama adalah 2D cinematic, contextual world background, NPC/character, game HUD, dan contextual panel. PixiJS bersifat kondisional untuk scene 2D berperforma tinggi. Three.js/R3F ditunda sampai ada kebutuhan 3D yang konkret.

## 7. State, data fetching, dan form

- React state tetap sesuai penggunaan sekarang.
- Jangan menambahkan Zustand/Redux hanya untuk mengganti state tanpa kebutuhan nyata.
- TanStack Query dapat dipakai untuk remote query/cache dan invalidation bila cloud reads mulai bertambah.
- React Hook Form + Zod dipertahankan untuk input kompleks.
- Offline command queue terpisah dari query cache.
- Server mutation harus idempotent dan memiliki status hasil yang bisa direkonsiliasi.

## 8. Testing stack

| Tool | Status |
|---|---|
| Node test runner via tsx | AKTUAL dalam script package |
| TypeScript noEmit | AKTUAL melalui npm run lint |
| Vite build | AKTUAL |
| fast-check | DIREKOMENDASIKAN |
| Playwright/Cypress | Perlu verifikasi setup aktual untuk acceptance test PWA/OAuth |
| Visual regression | RENCANA |
| Accessibility audit | RENCANA / pengujian bertahap |

Test harus meliputi deterministic replay, rounding, idempotency, recovery, corruption, cross-tab single writer, offline/online transition, dan server/client reconciliation.

## 9. Hindari redundansi

- Jangan memasang Chart.js dan ECharts bersamaan tanpa alasan terukur.
- Jangan memasang dua icon packs.
- Jangan menggunakan dua state machine/UI primitive library untuk pola yang sama.
- Jangan memakai break_eternity.js sebagai ledger.
- Jangan mengganti IndexedDB implementation tanpa menjaga migrasi dan recovery.
- Jangan menambahkan backend/database kedua.

## 10. Workflow dependency

Repository menggunakan bun.lock. Tentukan package manager sebagai source of truth sebelum dependency baru ditambahkan. Instalasi, lockfile update, typecheck, tests, dan build harus konsisten. Jangan menambah workflow GitHub Actions sebagai gerbang wajib rilis; validasi dijalankan langsung dan Production dirilis melalui integrasi Git Vercel.

## 11. Prioritas implementasi

1. Supabase SDK sudah terpasang dan dipakai melalui satu client PKCE; fokus pada verifikasi callback/session lifecycle.
2. Dexie tidak dipasang: IndexedDB save manager native saat ini sudah mencukupi.
3. fflate ditambahkan saat snapshot upload/restore benar-benar diimplementasikan dan membutuhkan kompresi client-side.
4. Comlink/Worker hanya setelah profiling.
5. fast-check untuk invariant ekonomi dan sync.
6. ECharts/Graphology/PixiJS hanya bila kebutuhan dan profiling membenarkan.

## 12. Referensi

- package.json
- bun.lock
- tsconfig.json
- vite.config.ts
- docs/SAVE_PERSISTENCE_ARCHITECTURE.md