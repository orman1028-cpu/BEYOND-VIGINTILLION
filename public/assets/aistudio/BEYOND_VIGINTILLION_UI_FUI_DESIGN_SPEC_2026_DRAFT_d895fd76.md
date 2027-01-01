# BEYOND VIGINTILLION
## UI Architecture & Futuristic User Interface Design Specification

**Dokumen:** UI/FUI Architecture, Visual System, dan UX Interaction Standard  
**Versi:** 0.1 — Draft untuk review  
**Tanggal audit:** 26 Desember 2026  
**Repository:** `orman1028-cpu/Beyond-Vigintillion` (private)  
**Branch yang diaudit:** `main`  
**Snapshot:** `7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4`  
**Status:** Analisis baca-saja; belum menjadi izin implementasi.

> Dokumen ini adalah rancangan teknis berbasis repository aktual. Tujuannya membakukan arah UI terlebih dahulu, bukan mengganti arsitektur atau langsung mengubah tampilan aplikasi.

---

## 1. Tujuan dan batasan

Beyond Vigintillion membutuhkan bahasa visual yang konsisten untuk simulasi ekonomi, perusahaan, pasar modal, tenaga kerja, infrastruktur, riset, dan persaingan global. Arah yang dipilih adalah **Strategic AMOLED HUD**: antarmuka gelap yang terkalibrasi, data numerik presisi, hierarki informasi jelas, panel taktis secukupnya, dan interaksi kontekstual.

Prinsip terpenting adalah **visual redesign tanpa mengubah simulasi**. UI merupakan lapisan presentasi terhadap state dan engine yang sudah ada. Tampilan baru tidak boleh mengubah hasil ekonomi, aturan karier, struktur workforce, transaksi, save, kalender simulasi, atau hasil kompetisi.

### Termasuk dalam cakupan dokumen

- Application shell desktop, tablet, mobile, dan mode PWA.
- Sistem navigasi, label karier dinamis, breadcrumb, Quick Access, dan Command Palette.
- Warna, luminansi, tipografi, grid, bentuk panel, garis tepi, indikator status, dan ikon.
- Komponen bersama, tabel, grafik, diagram, tooltip, drawer, modal, dan notifikasi.
- Aksesibilitas, keyboard, sentuhan, reduced motion, dan keterbacaan data.
- Performa rendering, kompatibilitas offline, dan strategi pengujian visual.

### Tidak termasuk dalam cakupan

- Perubahan rumus atau mekanik pada `src/engine/**`.
- Perubahan `GameState`, `SerializedGameState`, save schema, atau migrasi save.
- Perubahan navigasi bisnis yang mengubah ID modul, slug, atau deep link.
- Penggantian React/Vite/Tailwind atau migrasi ke Next.js.
- Penambahan dependensi sebelum keputusan desain dan uji kompatibilitas disetujui.
- Penghapusan fitur lama atau perubahan proses gameplay.

**Status pekerjaan:** tidak ada source code repository yang diedit, dependensi yang dipasang, commit, push, merge, maupun deployment yang dilakukan dalam audit ini.

---

## 2. Ringkasan kondisi repository

### 2.1 Snapshot dan struktur

Repository yang diperiksa adalah `orman1028-cpu/Beyond-Vigintillion`, dengan branch default `main`. Snapshot audit dikunci pada commit `7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4` agar seluruh catatan mengacu pada basis kode yang sama.

Git tree yang dibaca memuat **217 entri** dan tidak terpotong. Struktur penting:

```text
.
├── docs/                 # dokumen rulebook dan information architecture
├── public/               # PWA shell, manifest, service worker, icon, aset
├── scripts/              # verifikasi PWA
├── src/
│   ├── App.tsx           # application shell dan orchestration utama
│   ├── components/       # halaman, komponen UI, visualisasi
│   ├── engine/           # domain model dan simulasi
│   ├── navigation/       # registry, route hash, breadcrumb, Quick Access
│   ├── utils/            # format angka, PWA, UI logic, feedback FX
│   ├── index.css         # Tailwind v4 theme dan CSS global
│   └── main.tsx          # bootstrap React dan PWA
├── package.json
├── bun.lock
└── vite.config.ts
```

`src/App.tsx` berukuran sekitar **2.556 baris / 102 KB** pada snapshot audit. File tersebut menangani banyak tanggung jawab application shell: state permainan, navigasi, autosave/offline boot, notifikasi, command palette, overlay, feedback FX, dan pemilihan halaman. Halaman modul sudah dipisahkan menjadi komponen tersendiri dan sejumlah halaman dimuat secara lazy.

### 2.2 Stack yang benar-benar digunakan

| Lapisan | Kondisi repository | Implikasi untuk rancangan UI |
|---|---|---|
| Runtime UI | React `^19.0.1` + React DOM | Tidak perlu migrasi framework untuk FUI. |
| Build/dev | Vite `^8.3.0` + plugin React | Pertahankan konfigurasi Vite yang sudah ada. |
| Styling | Tailwind CSS `^4.3.3` + `@tailwindcss/vite` | Design token sebaiknya dikembangkan melalui CSS-first `@theme` dan CSS custom properties. |
| Language | TypeScript `^7.0.2`, strict config | Komponen baru harus typed dan menjaga kontrak props yang ada. |
| Icons | `lucide-react ^0.546.0` | Pertahankan satu keluarga ikon; jangan menambah paket ikon kedua tanpa kebutuhan terukur. |
| Geography | `d3-geo`, `topojson-client`, `world-atlas` | Peta geografis sudah memiliki fondasi tersendiri. |
| Charts/diagrams | Komponen SVG kustom yang diperiksa | Belum ada kebutuhan untuk mengganti semua visualisasi dengan library grafik. |
| Local persistence | Save manager, local state, service worker | UI harus kompatibel dengan save lokal dan operasi offline. |

**Tidak tercantum sebagai dependency pada `package.json`:** Radix UI, Zag.js, CVA, Motion, Apache ECharts, Chart.js, dan TanStack Table. Karena itu, seluruh referensi tersebut harus diperlakukan sebagai opsi evaluasi, bukan teknologi yang sudah dipasang.

### 2.3 Catatan workflow dependensi

Repository memiliki `bun.lock`, tetapi workflow CI saat ini melakukan instalasi menggunakan `npm install --no-package-lock` ketika `package-lock.json` tidak tersedia. `npm run lint` menjalankan `tsc --noEmit`, bukan ESLint. Hal ini perlu dipertimbangkan sebelum menambah dependency FUI agar lockfile dan reproduktibilitas instalasi tidak menjadi sumber ketidakpastian.

---

## 3. Arsitektur UI yang ada

### 3.1 Pembagian tanggung jawab

```text
React entry (src/main.tsx)
  └── AppErrorBoundary
      └── App.tsx
          ├── Application shell & global state
          ├── Navigation registry / route engine
          ├── Persistent game state & command handlers
          ├── Global overlays, notifications, feedback FX
          └── Lazy-loaded module views
              ├── Economy / Empire / Operations
              ├── Corporate / Capital Markets
              ├── Workforce / Organization / Career
              ├── Infrastructure / Research / World Map
              └── Statistics / Leaderboard / Progress
```

`App.tsx` menjadi coordinator, sedangkan mesin domain tetap terpisah di `src/engine/**`. Batas ini harus dipertahankan: komponen presentasi menerima data dan callback, bukan mengambil alih aturan simulasi.

### 3.2 Layout desktop

- Sidebar desktop mulai tampil pada breakpoint Tailwind `lg`.
- Lebar sidebar normal `15rem` (240 px), dengan mode ringkas `4.5rem` (72 px).
- Sidebar sticky setinggi viewport; memuat BrandMark, `Corp Cash`, cash flow per detik, navigation tree, dan kontrol save.
- Area kerja memiliki breadcrumb dan workspace toolbar untuk Quick Jump, notifikasi, panduan, serta Actions.
- `WorldClockView` berada di awal konten modul; pada struktur saat ini ia bukan persistent fixed top bar.
- Konten modul dirender melalui `Suspense` dengan `ModuleSkeleton`.

### 3.3 Layout mobile/PWA

- Header sticky setinggi 56 px memuat brand, Corp Cash, cash flow, pencarian, notifikasi, save, dan menu.
- Navigation drawer memiliki lebar sekitar 16rem dan mengambil tinggi viewport.
- Bottom navigation fixed setinggi 60 px menampilkan empat tujuan Quick Access yang dihitung secara dinamis dan satu tombol `More`.
- Quick Access mengikuti kondisi permainan; bukan daftar statis yang boleh diganti tanpa menjaga prioritasnya.
- Navigasi penuh tetap tersedia di drawer.

**Keputusan desain:** desktop sidebar, mobile header, bottom navigation, dan drawer adalah bagian dari kontrak UX. FUI boleh memperhalus warna, garis, status aktif, ikon, serta animasinya; tidak boleh menghilangkan jalur navigasi atau menurunkan aksesibilitasnya.

### 3.4 Title screen dan workspace

`TitleScreen` menggunakan artwork latar, scrim untuk menjaga keterbacaan, BrandMark, judul besar, tombol Continue/Enter, dan kontrol PWA. Workspace setelah masuk menggunakan layout aplikasi yang berbeda dari title screen. Keduanya perlu memiliki art direction yang saling konsisten, tetapi bukan dipaksa menjadi satu template.

---

## 4. Peta navigasi aktual

`src/navigation/registry.ts` adalah sumber tunggal navigasi. Registry tersebut berisi enam kelompok dan **21 item navigasi** pada snapshot audit:

| Kelompok | Item yang didefinisikan registry |
|---|---|
| Core | Dashboard; TXT Career; Profile; Organization & Leadership |
| Empire Management | Workforce Management; Business Empire; Operations; Industries; Global Strategy Lab; Essential Infrastructure; World Map |
| Capital & Growth | Corporate; Global Capital Markets; Upgrades; Expansion |
| Technology | Research & Development |
| Progress & Competition | Prestige; Achievements; Statistics; Leaderboard |
| System | Settings |

Sebagian item disaring menurut kepemilikan perusahaan. `Workforce Management` dan `Organization & Leadership` tidak ditampilkan sebelum pemain memiliki perusahaan. Label Profile juga berubah berdasarkan state karier dan status kepemilikan, sementara ID `profile` tetap stabil.

Registry dipakai bersama oleh:

- Desktop NavigationTree.
- Mobile drawer.
- Mobile Quick Access ranking.
- Breadcrumb.
- Command Palette.
- Deep-link hash resolution.

Deep link memakai pola `#/game/...`, misalnya `#/game/dashboard`, `#/game/empire/sectors/food`, dan `#/game/research/branches/ai`. Browser Back/Forward dipulihkan melalui mekanisme hash/history.

### 4.1 Ketidaksesuaian dokumentasi yang ditemukan

`docs/INFORMATION_ARCHITECTURE.md` menyebut 20 modul, tetapi tabelnya hanya mencantumkan 16 item. Lima item yang ada di registry namun tidak dicantumkan dalam tabel dokumen tersebut adalah Profile, Organization & Leadership, Workforce Management, Global Strategy Lab, dan World Map.

**Implikasi:** dokumen FUI ini menggunakan registry aktual sebagai sumber kebenaran. Dokumen information architecture lama perlu diselaraskan pada tahap dokumentasi berikutnya; jangan mengubah atau menggandakan menu untuk menyesuaikan daftar yang sudah tertinggal.

---

## 5. Audit sistem visual saat ini

### 5.1 Warna dan surface

`src/index.css` sudah memiliki fondasi dark theme:

| Token saat ini | Nilai |
|---|---|
| `--bg-canvas` | `#030305` |
| `--bg-surface` | `#0b0c10` |
| `--bg-elevated` | `#12141b` |
| `--border-subtle` | `rgba(255,255,255,0.08)` |
| `--border-gold` | `rgba(212,175,55,0.24)` |
| `--text-primary` | `#f3f4f6` |
| `--text-secondary` | `#9ca3af` |
| `--text-muted` | `#6b7280` |
| `--accent-gold` | `#d4af37` |
| `--accent-champagne` | `#f5e6c4` |

Tailwind `@theme` juga telah mendefinisikan font dan warna Obsidian/Gold. Mode `amoled` dan `charcoal` sudah menjadi opsi `ThemeMode` di `GameSettings`. Kelas `theme-charcoal` mengganti canvas, surface, elevated surface, dan border subtle. Preferensi tema diterapkan pada elemen `html` dari `App.tsx`.

**Penilaian:** identitas Obsidian + Gold sudah terbentuk. Yang belum terbentuk adalah token LED semantik yang tunggal dan konsisten untuk kondisi operational, warning, critical, dan information. Kode saat ini memakai beberapa kelas warna status langsung pada komponen.

### 5.2 Tipografi

Font yang sudah ditetapkan:

- `Cinzel`: display/branding.
- `Manrope`: teks antarmuka.
- `JetBrains Mono`: angka, data, kode, dan telemetri.

Class `.tabular-nums` sudah didefinisikan dan digunakan pada banyak nilai uang, hitungan, waktu, maupun metrik. Ini harus dipertahankan untuk mencegah pergeseran lebar digit pada nilai yang terus berubah.

Font dimuat dari Google Fonts. Service worker memiliki cache khusus untuk `fonts.googleapis.com` dan `fonts.gstatic.com`, sehingga font dapat tersedia setelah berhasil dimuat saat online. Pada penggunaan offline pertama sebelum font pernah tercache, browser tetap dapat menggunakan fallback system font. Konsistensi font offline perlu menjadi bagian uji PWA.

### 5.3 Geometri dan cahaya

Pola yang sudah ditemukan:

- Panel sebagian besar menggunakan bentuk persegi/sudut tegas dan border 1 px.
- Gold dipakai untuk active state, fokus, garis aksen, dan beberapa KPI.
- Beberapa hero/banner menggunakan artwork, scrim, serta hairline gradient.
- Feedback FX memiliki particle burst, ring, aura, callout, celebration banner, dan sheen.
- Banyak style masih ditulis sebagai kelas Tailwind dan nilai hex/rgba langsung di file komponen.

**Penilaian:** aplikasi sudah memiliki bahasa visual premium dark/corporate. Transformasi yang diperlukan adalah konsolidasi token dan aturan penggunaan, bukan mengganti identitas menjadi neon cyberpunk secara menyeluruh.

---

## 6. Inventory komponen dan pola interaksi

### 6.1 Komponen presentasi yang sudah tersedia

| Komponen / area | Kondisi saat ini | Arah standardisasi |
|---|---|---|
| `NavigationTree` | Group expandable, active state, lock/unlock sector, collapsed rail | Jadikan referensi pola navigasi FUI; pertahankan state dan label dinamis. |
| `CommandPalette` | Pencarian, arrow up/down, Enter, Escape; dibuka dengan Cmd/Ctrl+K | Pertahankan sebagai pusat perintah; perkuat fokus dan status selected. |
| `DropdownMenu` | Menu kustom dengan outside click dan Escape | Uji navigasi keyboard dan focus management sebelum perluasan. |
| `Tooltip` / `InfoPopover` | Tooltip focus/hover dan popover penjelasan metrik | Bakukan delay, collision, dismissal, dan perilaku keyboard. |
| `NotificationCenter` | Drawer dengan kategori, unread, clear, dan navigasi tujuan | Bakukan status LED, prioritas, dan keterbacaan event. |
| `ContextualHelpDrawer` | Drawer manual mekanik dengan topik kontekstual | Pertahankan progressive disclosure dan tautan ke fitur terkait. |
| `DataTable` | Search, sort, pagination, empty state, `aria-sort` | Gunakan sebagai acuan tampilan tabel; jangan menghapus fungsi sorting/filter. |
| Inline tables | Sejumlah modul masih membuat tabel langsung | Selaraskan visual, density, angka, overflow, dan mobile strategy. |
| `ModuleBanner` | Banner gambar dengan scrim dan hairline | Batasi pada modul yang memerlukan identitas visual/hero. |
| Visual components | SVG kustom, chart dan diagram khusus domain | Pertahankan selama hasilnya akurat dan performanya memadai. |

### 6.2 Aksesibilitas overlay

Komponen command palette, notification drawer, help drawer, dan mobile drawer sudah memakai sebagian atribut ARIA serta penanganan Escape. Namun, dari source yang diperiksa belum terlihat pola terpusat yang memastikan seluruh overlay memiliki focus trap, pemulihan fokus ke trigger, inert background, dan collision-aware positioning. Ini bukan vonis bahwa semua overlay gagal; ini adalah area yang harus diuji sebelum FUI baru disahkan.

Radix Primitives layak dievaluasi secara selektif untuk pola Dialog, Dropdown Menu, Popover, dan Tabs karena menyediakan pengelolaan fokus serta dukungan keyboard. Adopsinya tidak berarti mengganti seluruh komponen, dan harus tetap dibungkus oleh visual primitives Beyond Vigintillion.

### 6.3 Keyboard dan input

Shortcut yang sudah ada di workspace:

- `Cmd/Ctrl + K`: membuka Command Palette.
- `?`: membuka Field Manual.
- `Space`: melakukan aksi Wealth Core ketika Dashboard aktif dan tidak ada overlay/transaksi yang memblokir.
- `1–9`: berpindah ke item navigasi yang tersedia.
- `0`: membuka Settings.
- `Escape`: menutup overlay tertentu dan membatalkan pending transaction.

Shortcut ini merupakan kontrak interaksi yang harus dicatat dalam desain. FUI baru tidak boleh menangkap tombol ketika pengguna sedang mengetik di input, textarea, atau select.

---

## 7. Audit visualisasi data

Repository sudah memiliki rangkaian visual khusus domain, antara lain:

- `WealthLogScaleChart` untuk horizon kekayaan eksponensial.
- `EmpirePortfolioChart` untuk komposisi portofolio sektor.
- `FinanceVisuals` untuk visualisasi finansial.
- `InfrastructureMapDiagram` untuk jaringan layanan/infrastruktur esensial.
- `IndustryDagDiagram`, `SupplyChainPipelineDiagram`, `ResearchTreeDiagram`, `ExpansionHorizonDiagram`, dan diagram visual lainnya.

Komponen visual yang diperiksa menggunakan SVG kustom. Dependency `package.json` tidak memuat ECharts atau Chart.js.

### 7.1 Aturan khusus angka ekonomi

Engine menggunakan tipe `BigNum` untuk angka ekonomi sangat besar. Visualisasi tidak boleh mengubah nilai `BigNum` menjadi JavaScript `number` mentah lalu menganggap hasilnya tetap presisi. Gunakan formatter dan helper domain yang sudah ada, misalnya `formatMoney`, `formatCount`, serta fungsi log/normalisasi yang memang dibuat untuk grafik.

- Nilai tampilan harus mempertahankan satuan, suffix, dan konfigurasi notasi pemain.
- Grafik skala eksponensial harus menggunakan transformasi log/rasio terkontrol, bukan memaksa angka besar masuk ke floating-point biasa.
- Tooltip grafik harus menunjukkan nilai terformat yang bersumber dari data asli, bukan hanya posisi visual.
- `tabular-nums` dan alignment angka harus menjadi standar pada KPI, ledger, market depth, payroll, dan tabel finansial.

### 7.2 Keputusan library grafik

Apache ECharts **bukan dependency wajib untuk tahap pertama**. Gunakan hanya jika pengukuran menunjukkan SVG kustom tidak lagi memadai untuk telemetri padat atau ribuan titik data. Peta, diagram struktur, DAG, supply chain, dan visual yang punya bentuk/semantik khusus sebaiknya tetap menggunakan SVG bila sesuai.

TanStack Table juga belum wajib. `DataTable` lokal sudah memberi kemampuan dasar search, sorting, dan pagination. Evaluasi library tabel baru hanya bila ada kebutuhan terukur seperti virtualized rows, pinning kolom kompleks, grouped data, atau filter multi-dimensi yang tidak ekonomis dipertahankan di komponen saat ini.

---

## 8. PWA, offline, dan batas performa

PWA bukan fitur tambahan; ia bagian dari runtime aplikasi. `main.tsx` mendaftarkan service worker. `vite.config.ts` memiliki dua perilaku build khusus yang wajib dipertahankan:

1. Menyalin `src/assets` ke output build agar URL aset relatif yang digunakan aplikasi tetap tersedia.
2. Menginjeksi daftar build asset dan fingerprint ke service worker agar cache offline diperbarui secara aman.

CI juga membangun aplikasi untuk root domain dan GitHub Pages subpath, lalu memverifikasi manifest/offline shell. Setiap perubahan CSS, font, SVG, image, atau lazy-loaded asset harus tetap kompatibel dengan jalur cache tersebut.

### Aturan performa FUI

- Hindari blur/backdrop-filter besar yang diterapkan pada seluruh layar.
- Hindari animasi layout mahal pada elemen yang diperbarui sering.
- Prioritaskan transform dan opacity untuk micro-interaction.
- Jangan mengaktifkan glow/pulse terus-menerus pada semua panel.
- Batasi jumlah elemen SVG/DOM bergerak sekaligus.
- Jangan menambah dependency animasi bila CSS yang ada sudah mencukupi.
- Pertahankan setting Performance Mode, Animation Quality, dan `prefers-reduced-motion`.

`src/index.css` sudah memiliki aturan `prefers-reduced-motion` yang mematikan beberapa animasi CSS, termasuk particle, shimmer, floating number, dan ring. Aturan ini harus tetap aktif dalam setiap tema.

---

## 9. Usulan arah desain: Strategic AMOLED HUD

Bagian ini adalah **proposal desain**, bukan hasil implementasi atau token final.

### 9.1 Prinsip visual

1. **OLED spatial surfaces:** pertahankan tiga atau empat tingkat surface yang dapat dibedakan; gunakan canvas gelap, panel, elevated surface, dan overlay. Jangan mengandalkan drop shadow untuk membentuk kedalaman di atas hitam pekat.
2. **Gold as brand accent:** emas menjadi identitas, selected state, focus accent, dan pencapaian. Jangan jadikan semua informasi berwarna emas.
3. **Semantic status LEDs:** operational, warning, critical, dan information harus mempunyai token warna, label, serta ikon/shape yang konsisten.
4. **Data-first typography:** angka ekonomi memakai JetBrains Mono atau keluarga monospace terukur, `tabular-nums`, alignment yang konsisten, dan satuan yang selalu jelas.
5. **Selective FUI geometry:** chamfer, notched corners, SVG border, dan scan-line hanya dipakai pada panel strategis/hero. Formulir, tabel, menu, dan kontrol dasar tetap tenang dan mudah dipindai.
6. **Contextual interaction:** pilih aset/sektor/perusahaan untuk membuka inspector atau detail kontekstual. Jangan menyembunyikan tindakan kritis seperti membeli, menjual, settlement, reset, atau konfirmasi transaksi.
7. **Progressive disclosure:** analitik mendalam berada dalam tab, drawer, atau inspector yang relevan; dashboard utama tidak menampilkan seluruh detail setiap sistem sekaligus.

### 9.2 Rancangan token

Token existing menjadi baseline. Perluasan dilakukan secara aditif dan terpusat.

| Kelompok token | Baseline / rancangan |
|---|---|
| Canvas AMOLED | Pertahankan `#030305` sebagai baseline saat ini; uji `#000000` hanya sebagai varian, bukan penggantian otomatis. |
| Canvas charcoal | Pertahankan `#0c0d11`. |
| Surface | Pertahankan `#0b0c10` dan `#12141b` sebagai tingkat dasar. |
| Border | Pertahankan hairline netral sekitar 8% opacity sebagai baseline; gold border digunakan lebih selektif. |
| Text | Pertahankan teks primer dan sekunder sebagai baseline, kemudian validasi rasio kontras aktual per surface. |
| Brand | Pertahankan Gold `#d4af37`, Bright Gold `#e5c158`, Champagne `#f5e6c4`. |
| LED success/warning/critical/info | Tambahkan token semantik terpusat; nilai warna final ditentukan setelah uji luminansi, kontras, dan color-vision review. |
| Focus | Satu token focus ring yang konsisten untuk keyboard dan kontrol interaktif. |

Jangan menetapkan semua label dengan opacity global 60–87%. Opacity tidak menjamin rasio kontras dan dapat membuat data kecil sulit dibaca. Setiap pasangan foreground/background harus diukur.

### 9.3 Tipografi dan angka

- `Cinzel` hanya untuk brand/title/display headline yang memang membutuhkan nuansa institusional.
- `Manrope` untuk body, label, navigasi, form, dan instruksi.
- `JetBrains Mono` untuk nilai finansial, jumlah tenaga kerja, world clock, order book, ranking, dan kode status.
- Gunakan `font-variant-numeric: tabular-nums` untuk angka berubah cepat.
- KPI utama boleh besar dan diberi luminous accent; label dan metadata tidak boleh bersaing dengan nilai utama.
- Hindari ukuran microtext sebagai satu-satunya penyampai status; pada layar mobile, teks operasional harus tetap terbaca tanpa zoom.

### 9.4 Komponen visual inti yang direncanakan

| Primitive | Peran | Batas penggunaan |
|---|---|---|
| `HudPanel` | Panel FUI dengan border/geometry terukur | Untuk ringkasan strategis, status, dan data penting. |
| `SurfacePanel` | Panel netral untuk form dan konten reguler | Default untuk mayoritas modul agar tidak melelahkan. |
| `TelemetryMetric` | Nilai besar, unit, delta, status | Menggunakan formatter dan tabular numerals yang sudah ada. |
| `StatusLED` | Indikator status mekanik | Wajib disertai teks atau ikon, bukan warna saja. |
| `HairlineDivider` | Pembatas spasial | Satu piksel, kontras rendah dan konsisten. |
| `ContextInspector` | Detail aset/sektor/entitas terpilih | Tidak mengganti halaman atau menghilangkan deep link. |
| `CommandPalette` | Navigasi/aksi keyboard | Mempertahankan shortcut dan filter peran/karier. |
| `DataGrid` | Tampilan data padat | Mempertahankan search, sort, pagination, dan aksesibilitas. |
| `HudChartFrame` | Frame konsisten untuk grafik/diagram | Tidak mengubah skala atau interpretasi data sumber. |

### 9.5 Motion standard

- Micro-interaction harus singkat dan memiliki tujuan: selection, state change, loading, atau feedback.
- Animasi tidak boleh mengubah geometri layout secara berulang sehingga angka/tabel bergeser.
- Glow menjadi penanda fokus atau event, bukan dekorasi permanen.
- Feedback FX pencapaian besar tetap menjadi efek episodik; efek kosmetik biasa harus lebih tenang.
- Hormati `prefers-reduced-motion` dan opsi Performance Mode.

### 9.6 Responsif

- Mobile-first untuk seluruh komponen baru.
- Pertahankan 4 slot Quick Access dinamis + More.
- Target interaksi pointer minimum mengikuti WCAG 2.2; untuk kontrol utama mobile, sasaran desain yang lebih nyaman adalah sekitar 44 × 44 CSS px.
- Tabel padat harus memiliki strategi overflow atau mode ringkas yang disengaja; jangan mengecilkan font sampai kolom tidak terbaca.
- Inspector pada mobile sebaiknya berubah menjadi drawer/full-height sheet bila ruang horizontal tidak cukup.

---

## 10. Keputusan penggunaan library

| Teknologi | Status rekomendasi | Alasan |
|---|---|---|
| Tailwind CSS v4 | **Pertahankan** | Sudah menjadi fondasi build dan token CSS-first. |
| Lucide React | **Pertahankan** | Sudah terpasang dan dipakai secara luas. |
| Radix Primitives | **Evaluasi selektif** | Kandidat untuk dialog/menu/popover/tab yang membutuhkan focus management dan keyboard behavior lebih kuat. |
| Zag.js | **Belum diperlukan** | Tidak ada kebutuhan yang membenarkan penambahan state-machine UI library kedua saat ini. |
| CVA | **Opsional** | Baru berguna jika variasi komponen bersama bertambah dan class composition menjadi sulit dikendalikan. |
| Motion | **Tunda** | CSS animation dan FX engine sudah ada; ukur kebutuhan sebelum menambah runtime. |
| Apache ECharts | **Kondisional** | Gunakan bila profiling membuktikan visualisasi padat lebih sesuai dengan Canvas. |
| Chart.js | **Belum dipilih** | Tidak ada kebutuhan spesifik yang lebih baik daripada visualisasi SVG domain yang sudah ada. |
| TanStack Table | **Kondisional** | Evaluasi ketika fitur tabel melampaui kemampuan DataTable internal. |
| augmented-ui / SVG geometry | **Evaluasi visual** | Geometri panel dapat dibuat tanpa menjadikan seluruh UI bergantung pada library FUI eksternal. |
| Cosmic UI / SCIFICN/UI / NeonBlade / FutureUI | **Referensi/evaluasi per komponen** | Tidak dipasang secara wholesale; audit kualitas, aksesibilitas, lisensi, source footprint, dan konsistensi API terlebih dahulu. |

Tidak boleh ada dua library yang sama-sama mengendalikan pola interaksi yang sama tanpa alasan arsitektural. Komponen UI hasil adopsi tetap harus dibungkus token dan API desain Beyond Vigintillion.

---

## 11. Risiko dan pekerjaan dokumentasi yang perlu diselesaikan

| Prioritas | Temuan | Dampak | Tindakan pada tahap desain |
|---|---|---|---|
| Tinggi | Dokumentasi navigasi menyebut 20 modul tetapi registry memiliki 21 item; tabel dokumen hanya mencantumkan 16. | Blueprint UI bisa salah menyusun menu atau melupakan halaman. | Gunakan registry sebagai sumber kebenaran dan selaraskan dokumen IA. |
| Tinggi | `App.tsx` menggabungkan banyak tanggung jawab shell dan orchestration dalam satu file besar. | Perubahan layout global berisiko menyentuh state/handler gameplay. | Batasi desain pada shell/komponen presentasi; jangan refactor orchestration pada tahap UI. |
| Tinggi | Overlay kustom belum menunjukkan pola focus management terpusat dari source yang diperiksa. | Potensi masalah keyboard dan screen reader. | Buat matriks modal, drawer, menu, popover, tooltip dan uji fokus. |
| Menengah | Warna, border, dan status sering ditulis langsung di kelas komponen. | Inkonsistensi saat tema FUI diterapkan. | Buat token semantik sebelum migrasi tampilan. |
| Menengah | Tabel memakai kombinasi `DataTable` dan markup tabel lokal. | Density, sort/filter, dan responsive behavior dapat berbeda antar-modul. | Tetapkan table patterns dan kapan masing-masing pola boleh digunakan. |
| Menengah | Font eksternal bergantung pada Google Fonts dan cache service worker. | Perbedaan tipografi pada offline first-run. | Uji font fallback/offline; pertimbangkan self-hosting hanya setelah lisensi dan ukuran dievaluasi. |
| Menengah | CI belum menjalankan browser screenshot/E2E atau automated accessibility suite pada script yang diperiksa. | Regresi visual dan keyboard mungkin luput dari unit tests. | Tambahkan strategi visual/a11y regression dalam rencana pengujian, bukan sekarang. |
| Menengah | `bun.lock` ada, tetapi CI menginstal melalui npm tanpa lockfile npm. | Risiko dependency resolution berubah pada instalasi. | Tetapkan package-manager source of truth sebelum dependency baru dipasang. |

Audit ini merupakan inspeksi source dan konfigurasi repository. Pengujian runtime, inspeksi visual browser, device matrix, contrast scan, dan screen-reader test **belum dijalankan**.

---

## 12. Paket dokumen desain yang harus disetujui sebelum coding

Sebelum implementasi UI dimulai, rancangan perlu dilengkapi dan disetujui dalam urutan berikut:

1. **UI Architecture & FUI Design System** — dokumen ini; berisi aturan, token, komponen, batas arsitektur, dan library policy.
2. **Navigation & Workspace Blueprint** — desktop shell, mobile shell, dynamic career/profile labels, Quick Access, command palette, breadcrumb, dan deep-link rules.
3. **Visual Token Catalogue** — swatch AMOLED/charcoal, semantic LEDs, text hierarchy, borders, focus, elevation, typography, motion tokens, dan hasil kontras.
4. **Component Specification** — panel, metric, LED, button, form control, tab, menu, popover, drawer, modal, table, chart frame, loading, empty/error states.
5. **Module Screen Blueprint** — minimal Dashboard, Business Empire, Corporate, Global Capital Markets, Workforce Management, Essential Infrastructure, Research, Statistics/Leaderboard, dan Settings.
6. **Responsive & Accessibility Matrix** — ukuran target, keyboard, focus, screen reader, reduced motion, narrow viewport, landscape, dan PWA standalone.
7. **Visual Regression & Acceptance Checklist** — baseline screenshot dan pengujian tanpa mengubah hasil simulasi.

### Screen blueprint prioritas

| Template | Isi utama | Perhatian desain |
|---|---|---|
| Dashboard cockpit | Wealth Core, KPI, wealth horizon, milestone, strategic advice | Hierarki KPI dan fokus utama harus jelas. |
| Business/sector detail | Business cards, capacity, staff, supply chain, branch, ownership | Banyak data dan tindakan; jangan menyamarkan affordability/prerequisite. |
| Corporate finance | Treasury, debt, acquisitions, subsidiaries, invoices, financial status | Angka presisi, konfirmasi transaksi, risiko, dan ledger harus eksplisit. |
| Global Capital Markets | Exchange, order execution, portfolio, IPO, institutions, compliance, settlement, FX | Data grid, order state, bid/ask, halt/compliance, dan tindakan kritis. |
| Workforce Management | Overview, directory/cohorts, planning, recruitment, schedule, attendance, leave | Leave & Absence harus tetap terlihat sebagai fungsi inti, bukan tab tersembunyi yang sulit ditemukan. |
| Infrastructure | Public/private services, facility, reliability, tax/budget, map/diagram | Status jaringan dan dependensi harus terbaca selain dari warna. |
| Research | Branch tree, facilities, materials, project progress | Struktur dependency dan state locked/available harus konsisten. |
| Settings | Theme, number format, animation, performance, backup/restore, PWA | Opsi pengguna yang ada tidak boleh hilang saat visual refresh. |

---

## 13. Batas implementasi setelah dokumen disetujui

Jika dokumen dan wireframe sudah disetujui, urutan implementasi yang paling aman adalah:

### Gate 1 — Design tokens

Konsolidasikan CSS variables dan token semantik. Jangan mengubah struktur state, engine, atau konten halaman.

### Gate 2 — Primitives

Buat atau rapikan primitive bersama: surface, panel, metric, LED, divider, button state, focus ring, tabs, tooltip, drawer, dialog, dan table frame. Uji aksesibilitas pada primitive sebelum digunakan lintas modul.

### Gate 3 — Application shell

Terapkan bahasa visual pada desktop sidebar, mobile header, workspace bar, bottom navigation, breadcrumb, command palette, dan global overlays. Dynamic career navigation dan hash route harus tetap sama.

### Gate 4 — Modul prioritas

Migrasi per template, bukan mengganti seluruh halaman sekaligus. Urutan awal: Dashboard → Business Empire → Corporate → Capital Markets → Workforce → modul lainnya.

### Gate 5 — Regression

Bandingkan screenshot, navigasi, keyboard, save/load, offline/online, angka, hasil transaksi, dan seluruh test suite. Jika terjadi perubahan ekonomi atau state, perubahan UI dianggap gagal.

**Tidak ada satu pun gate tersebut yang dikerjakan dalam audit ini.**

---

## 14. Kriteria penerimaan dokumen sebelum implementasi

Dokumen desain baru siap menjadi spesifikasi implementasi ketika seluruh butir berikut terpenuhi:

- [ ] Semua 21 tujuan navigasi dan aturan tampil dinamis tercantum benar.
- [ ] Desktop, mobile, dan PWA shell memiliki blueprint yang disetujui.
- [ ] Theme AMOLED dan charcoal memiliki token final dan contrast evidence.
- [ ] Semantic LEDs memiliki arti mekanik, label, dan bentuk/ikon yang konsisten.
- [ ] Tipografi, skala teks, angka, dan `tabular-nums` distandardisasi.
- [ ] Komponen bersama memiliki state default, hover, active, focus, disabled, loading, error, dan empty.
- [ ] Drawer/modal/menu/tooltip memiliki aturan keyboard dan fokus yang teruji.
- [ ] Grafik dan tabel mempertahankan presisi `BigNum` serta format angka pemain.
- [ ] Semua shortcut yang ada dipertahankan atau memiliki keputusan perubahan eksplisit.
- [ ] Reduced motion, Performance Mode, dan target sentuh mobile ditetapkan.
- [ ] Offline-first, asset cache, dan font fallback tetap berfungsi.
- [ ] Tidak ada perubahan mekanik, save schema, data, atau kontrak API.
- [ ] Regression plan tersedia sebelum kode UI diubah.

---

## 15. Referensi repository dan standar

### Source repository (snapshot commit audit)

- [Repository snapshot](https://github.com/orman1028-cpu/Beyond-Vigintillion/tree/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4)
- [package.json](https://github.com/orman1028-cpu/Beyond-Vigintillion/blob/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4/package.json)
- [Application shell — App.tsx](https://github.com/orman1028-cpu/Beyond-Vigintillion/blob/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4/src/App.tsx)
- [Global tokens and CSS — index.css](https://github.com/orman1028-cpu/Beyond-Vigintillion/blob/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4/src/index.css)
- [Navigation registry](https://github.com/orman1028-cpu/Beyond-Vigintillion/blob/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4/src/navigation/registry.ts)
- [Navigation information architecture document](https://github.com/orman1028-cpu/Beyond-Vigintillion/blob/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4/docs/INFORMATION_ARCHITECTURE.md)
- [PWA service worker](https://github.com/orman1028-cpu/Beyond-Vigintillion/blob/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4/public/sw.js)
- [CI workflow](https://github.com/orman1028-cpu/Beyond-Vigintillion/blob/7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4/.github/workflows/ci.yml)

### External standards / technical references

- [Tailwind CSS v4 — CSS-first configuration](https://tailwindcss.com/blog/tailwindcss-v4)
- [Tailwind CSS with Vite](https://tailwindcss.com/docs/installation/using-vite)
- [Radix Primitives — Overview](https://www.radix-ui.com/primitives/docs/overview/introduction)
- [Radix Primitives — Accessibility](https://www.radix-ui.com/primitives/docs/overview/accessibility)
- [W3C WCAG 2.2 — Contrast Minimum (1.4.3)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum)
- [W3C WCAG 2.2 — Use of Color (1.4.1)](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color)
- [W3C WCAG 2.2 — Target Size Minimum (2.5.8)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)
- [MDN — prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion)

---

## Kesimpulan audit

Repository sudah memiliki fondasi yang cukup kuat untuk dikembangkan menuju FUI tanpa migrasi framework. React 19, Vite 8, Tailwind CSS v4, token Obsidian/Gold, navigasi terpusat, SVG domain visualization, serta PWA offline sudah tersedia.

Pekerjaan desain yang paling penting bukan menambah banyak efek atau library baru. Prioritasnya adalah menyatukan token, mengunci blueprint shell, merapikan komponen interaksi, memperjelas LED semantik, menguji aksesibilitas overlay, dan memastikan seluruh modul mengikuti satu aturan visual tanpa mengganggu state permainan.

**Rekomendasi akhir:** jadikan dokumen ini dasar review pertama. Setelah disepakati, lengkapi Navigation & Workspace Blueprint dan Visual Token Catalogue. Baru setelah ketiganya disetujui, implementasi FUI boleh dimulai secara bertahap dan dengan regression gate.
