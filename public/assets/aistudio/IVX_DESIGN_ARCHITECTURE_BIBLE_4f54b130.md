# BEYOND VIGINTILLION
# IMMERSIVE VISUAL EXPERIENCE ENGINE (IVX)
## Design & Architecture Bible

**Dokumen:** IVX Design & Architecture Bible  
**Versi:** 1.0.0-draft  
**Tanggal audit dan penyusunan:** 26 Desember 2026  
**Repositori:** `orman1028-cpu/Beyond-Vigintillion`  
**Branch yang diaudit:** `main`  
**Commit acuan:** `7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4`  
**Status:** NORMATIVE DRAFT — menunggu persetujuan pemilik proyek  
**Cakupan:** seluruh modul, mesin simulasi, visualisasi, AI kontekstual, dan pengalaman pemain Beyond Vigintillion.

> Dokumen ini adalah standar desain dan arsitektur. Dokumen ini tidak mengubah kode, mekanik ekonomi, data permainan, navigasi, maupun skema save. Implementasi IVX dilarang dimulai sebelum spesifikasi ini disetujui dan gerbang kesiapan implementasi pada Bab 22 dipenuhi.

---

# 0. Cara membaca dan kekuatan normatif

Istilah **WAJIB**, **DILARANG**, **SEHARUSNYA**, dan **DAPAT** memiliki makna normatif:

- **WAJIB / MUST:** persyaratan yang tidak boleh dilanggar oleh implementasi.
- **DILARANG / MUST NOT:** tindakan atau perilaku yang tidak boleh terjadi.
- **SEHARUSNYA / SHOULD:** standar yang diikuti kecuali ada alasan teknis terdokumentasi.
- **DAPAT / MAY:** pilihan implementasi yang diperbolehkan.

Dokumen ini memiliki dua lapisan:

1. **Baseline terverifikasi:** fakta yang dibaca dari repositori pada commit acuan di atas.
2. **Target normatif IVX:** keputusan desain dan kontrak yang wajib dipenuhi ketika pengembangan dimulai.

Target normatif bukan klaim bahwa fitur tersebut sudah tersedia. Setiap fitur yang belum ada diberi label target, gap, atau keputusan yang belum ditetapkan.

# 1. Visi produk

Beyond Vigintillion diarahkan menjadi **Living Economic Simulation Universe**: sebuah dunia simulasi ekonomi yang memperlihatkan bagaimana perusahaan, tenaga kerja, rantai pasok, infrastruktur, pasar modal, organisasi, teknologi, rival, dan keputusan pemain saling memengaruhi.

IVX adalah lapisan pengalaman visual dan interaksi yang membuat kondisi simulasi dapat dipahami melalui representasi yang kontekstual. IVX tidak menjadi mesin ekonomi baru, tidak menggantikan gameplay, dan tidak membuat dunia visual yang berjalan terpisah dari data permainan.

## 1.1 Tujuan

1. Mengubah data ekonomi dan operasional menjadi visual yang mudah dipahami, kaya konteks, dan terasa hidup.
2. Memberikan representasi visual yang berbeda untuk domain yang berbeda—misalnya pabrik, supply chain, bursa, tenaga kerja, riset, dan layanan publik.
3. Menghubungkan perubahan visual dengan perubahan state simulasi yang benar-benar terjadi.
4. Memberikan cara bagi pemain untuk menjelajahi objek, menginspeksi metrik, memahami hubungan sebab-akibat, dan mengambil keputusan.
5. Menghadirkan AI yang memahami modul, entitas, state, aturan, dan metrik aktual yang sedang dilihat pemain.
6. Memperkuat progression, achievement, rival competition, dan rasa kepemilikan dunia tanpa menciptakan angka atau kejadian palsu.
7. Menjaga pengalaman tetap responsif di desktop, tablet, ponsel, dan instalasi PWA.

## 1.2 Bukan tujuan

IVX **bukan**:

- simulasi fisika atau ekonomi kedua yang berjalan di sisi renderer;
- kewajiban untuk mengubah setiap layar menjadi 3D;
- pengganti tabel, grafik, order book, atau diagram ketika visualisasi data lebih tepat;
- generator dekorasi yang menampilkan aset seolah-olah dimiliki pemain padahal tidak ada dalam state;
- sistem tracking GPS, shipment, karyawan individual, atau fasilitas geografis yang belum dimodelkan oleh engine;
- izin bagi AI untuk mengubah state atau mengeksekusi transaksi tanpa otorisasi pemain;
- alasan untuk membangun ulang modul, merombak navigasi, atau mengganti mesin simulasi yang sudah berjalan.

# 2. Audit baseline repositori

## 2.1 Repositori dan struktur aplikasi

Repositori privat `orman1028-cpu/Beyond-Vigintillion` berhasil diakses melalui koneksi GitHub yang terhubung. Audit pohon repositori pada branch `main` menemukan 217 entri dan pohon tidak terpotong pada commit acuan `7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4`.

Baseline teknologi yang terverifikasi dari `package.json`, `src/main.tsx`, `src/App.tsx`, dan `vite.config.ts`:

- React 19 dan TypeScript.
- Vite 8 dengan Tailwind CSS 4.
- Lucide React untuk ikon antarmuka.
- D3 Geo, TopoJSON, dan `world-atlas` untuk peta/globe.
- PWA dengan service worker, manifest, dan proses precache pada build.
- Build dan test dijalankan melalui script Bun/npm-compatible yang didefinisikan pada `package.json`.
- View modul utama dimuat secara lazy melalui `React.lazy` dan `Suspense`, dengan `ModuleSkeleton` sebagai fallback.

**Belum ada dependency renderer 3D khusus** seperti Three.js, React Three Fiber, atau Babylon.js pada `package.json` yang diaudit. Karena itu, dokumen ini tidak menganggap renderer 3D sudah tersedia dan tidak menetapkan library 3D tertentu sebelum evaluasi teknis dan benchmark.

## 2.2 Batas arsitektur yang sudah ada

Struktur yang harus dipertahankan:

- `src/App.tsx` menjadi application shell, mengelola state permainan, navigasi, callback aksi, serta meneruskan `GameState` dan `EconomicSummary` ke view modul.
- `src/engine/gameEngine.ts` menjadi jalur utama state transition permainan. Fungsi seperti `createInitialState`, `advanceTick`, `buyBusiness`, aksi workforce, aksi pasar modal, dan aksi lain menerima state dan menghasilkan hasil state/action.
- `src/engine/economy.ts` menghitung ringkasan ekonomi melalui `computeEconomy`.
- `src/engine/types.ts` mendefinisikan kontrak `GameState`, `EconomicSummary`, dan tipe domain lainnya.
- `src/engine/worldTime.ts` menjadi sumber waktu simulasi, termasuk kalender dan fase dawn/day/dusk/night.
- `src/engine/saveManager.ts` mengelola serialisasi, migrasi, dan penyimpanan save. Versi skema aktual pada commit acuan adalah **17** (`SAVE_SCHEMA_VERSION = 17`).
- `src/navigation/registry.ts` adalah sumber navigasi kanonis; `src/navigation/routes.ts` mengelola deep link; consumer navigasi harus tetap konsisten.
- `src/components/visuals/` berisi visualisasi yang sudah ada dan menjadi aset arsitektur yang harus digunakan ulang ketika relevan.

IVX harus menempel pada batas-batas tersebut. Jangan membuat engine simulasi alternatif di bawah folder visual.

## 2.3 Ekosistem modul aktual: 21 modul

`src/engine/types.ts` (`NavTab`) dan `src/navigation/registry.ts` menunjukkan 21 ID modul. Dokumen `docs/INFORMATION_ARCHITECTURE.md` saat audit masih menyebut 20 modul dan tabelnya tidak mencantumkan seluruh modul personal/organisasi/workforce. Untuk IVX, daftar registry dan `NavTab` pada kode menjadi acuan aktual; ketidaksesuaian dokumentasi navigasi lama perlu direkonsiliasi sebagai pekerjaan dokumentasi terpisah.

| Grup navigasi | ID kanonis | Modul | Kondisi/identitas penting |
|---|---|---|---|
| Core | `dashboard` | Dashboard | Wealth Core, ringkasan ekonomi, strategic advice |
| Core | `career` | TXT Career | Jalur karier TWENTY 8, shift, misi harian, payroll, tabungan pribadi |
| Core | `profile` | Personal / Executive Profile | Label dinamis berdasarkan status karier dan kepemilikan perusahaan |
| Core | `organization` | Organization & Leadership | Hierarki, kandidat, appointment, governance, succession, KPI eksekutif |
| Empire Management | `workforce` | Workforce Management | Recruitment, schedule, attendance, leave & absence; akses mengikuti kondisi kepemilikan perusahaan |
| Empire Management | `empire` | Business Empire | Kepemilikan perusahaan, 14 sektor, katalog 92 bisnis |
| Empire Management | `operations` | Operations | Delapan rantai pasok, persediaan, produksi, distribusi, penjualan, bottleneck |
| Capital & Growth | `corporate` | Corporate | Treasury, investasi, utang, akuisisi, subsidiary, finance, accounting/regulatory surfaces |
| Capital & Growth | `markets` | Global Capital Markets | Listing, exchange, order book, market depth, settlement, institusi dan compliance |
| Empire Management | `industries` | Industries | DAG dependensi dan sinergi 14 sektor |
| Empire Management | `taxonomy` | Global Strategy Lab | Taksonomi sektor, unit economics, BEP, tier ladder dan strategi |
| Empire Management | `infrastructure` | Essential Infrastructure | 12 layanan esensial, kapasitas, coverage, populasi dan anggaran |
| Empire Management | `map` | World Map | Globe/map, country nodes, corridors, lenses, rival hubs dan realms |
| Capital & Growth | `upgrades` | Upgrades | Upgrade bisnis, corporate, global, cosmic, persyaratan dan efek |
| Technology | `research` | Research & Development | Branch, node, facility, material, proyek dan readiness |
| Capital & Growth | `expansion` | Expansion | Ekspansi skala, fasilitas, distribusi, global hingga interplanetary |
| Progress & Competition | `prestige` | Prestige | Ascension, currencies, sejarah dan legacy progression |
| Progress & Competition | `achievements` | Achievements | Achievement, milestone, tier, syarat dan progres |
| Progress & Competition | `statistics` | Statistics | Metrik ekonomi, sektor, dan progres |
| Progress & Competition | `leaderboard` | Leaderboard | Peringkat perusahaan, rival, kategori kompetisi dan rival intelligence |
| System | `settings` | Settings | Theme, animation quality, performance mode, save/backup dan preferensi |

**Aturan:** IVX tidak boleh mengganti ID, label dinamis, urutan, grup, deep link, Quick Access, atau visibility guard modul. Setiap integrasi visual mengikuti modul yang dipilih oleh registry kanonis.

## 2.4 Sistem visual yang sudah tersedia

Komponen visual yang ditemukan di repositori mencakup:

- `ModuleBanner.tsx`: banner gambar dengan scrim kontras, judul, deskripsi, dan slot konten.
- `FinanceVisuals.tsx`: income waterfall, capital structure, dan sector performance visuals.
- `SupplyChainPipelineDiagram.tsx`: diagram tahap produksi, warehouse, logistics, retail sales, dan net revenue.
- `InfrastructureMapDiagram.tsx`: dependency network 12 essential services dan demographic profile.
- `IndustryDagDiagram.tsx`: DAG 14 sektor dengan dependency dan synergy links.
- `ResearchTreeDiagram.tsx`: pohon riset.
- `RivalRadarChart.tsx`: radar perbandingan rival.
- `EmpirePortfolioChart.tsx`, `ExpansionHorizonDiagram.tsx`, `PrestigeConstellationDiagram.tsx`, dan `WealthLogScaleChart.tsx`.
- `visualMath.ts` dan test terkait untuk kalkulasi visual.
- `FeedbackFxOverlay.tsx` dan `utils/feedbackFx.ts` untuk feedback visual transaksi, unlock, dan peristiwa permainan.
- `visualAssets.ts` mengelola aset visual banner/hero yang saat ini dipakai beberapa modul.
- `WorldMapView.tsx` membuat flat map dan orthographic globe dari data `world-atlas`, D3 Geo, dan TopoJSON. Ini adalah proyeksi geospasial, bukan bukti adanya scene engine 3D.

Aset gambar yang sudah ada antara lain Wealth Core, corporate finance, operations logistics, essential infrastructure, research, prestige, executive boardroom, dan sektor terrestrial/orbital di `src/assets/images/`.

## 2.5 Mesin domain yang harus menjadi sumber kebenaran

Repositori sudah memiliki domain engines untuk, antara lain:

- ekonomi dan angka skala besar (`economy`, `bigNum`);
- business reality, valuation, asset intelligence, dan unit price registry;
- capital investment dan asset lifecycle;
- supply chain dan operations;
- workforce dan workforce management;
- organization dan executive governance;
- corporate finance, registry, accounting, regulatory dan international trade;
- capital markets dan market microstructure;
- essential services dan population;
- research, strategy lab, upgrade, expansion, prestige;
- rival league, achievement intelligence, strategic advisor;
- geospatial atlas/calculations dan world time;
- persistence/offline progression.

Dokumen domain yang ada di `docs/` menegaskan bahwa beberapa harga, quote, market values, dan tax/rule profiles merupakan simulasi atau reference assumptions, bukan live feed atau hasil appraisal independen. Visualisasi wajib mempertahankan label provenance/confidence tersebut.

## 2.6 Baseline AI yang terverifikasi

`src/engine/strategicAdvisor.ts` menyediakan `evaluateStrategicAdvice(state, economy)` yang menganalisis kondisi ekonomi, supply chain, workforce, infrastructure, research, dan peluang strategi untuk menghasilkan rekomendasi terstruktur. `DashboardView.tsx` menggunakan fungsi tersebut.

`package.json` mencantumkan dependency `@google/genai`; namun audit ini tidak menemukan bukti yang cukup dari jalur `App.tsx` dan view inti bahwa ada asisten generatif kontekstual yang sudah terintegrasi end-to-end. Dependency itu **tidak boleh dianggap sebagai bukti** bahwa AI Copilot lengkap sudah tersedia. IVX menetapkan arsitektur target AI di Bab 12.

`ContextualHelpDrawer` adalah komponen bantuan kontekstual yang ada; jangan menyebutnya sebagai AI generatif tanpa bukti implementasi.

## 2.7 Temuan ketidaksesuaian dokumentasi

1. `docs/INFORMATION_ARCHITECTURE.md` menyebut 20 modul; registry dan `NavTab` aktual berisi 21 modul.
2. Beberapa dokumen domain mencatat versi save lama sesuai saat dokumen tersebut dibuat. Kode `saveManager.ts` pada commit audit saat ini menggunakan schema v17. Untuk status teknis terkini, kode aktual dan test migrasi harus menjadi acuan.
3. Dokumen IVX ini tidak otomatis memperbaiki dokumen lama. Rekonsiliasi dokumen tersebut harus dilakukan sebagai perubahan dokumentasi yang terpisah.

# 3. Prinsip desain yang tidak dapat ditawar

## P1 — Simulation Truth First

Semua visual wajib berasal dari `GameState`, `EconomicSummary`, domain metrics, atau snapshot domain resmi. Visual tidak boleh menciptakan fakta permainan.

## P2 — Domain-Specific, Not Generic

Setiap modul memiliki bahasa visual sesuai objek dan prosesnya. Pabrik tidak divisualisasikan seperti bursa saham; workforce tidak ditampilkan sebagai dashboard saham; infrastruktur harus memperlihatkan relasi pelayanan dan coverage.

## P3 — Progressive Immersion

Gunakan media yang paling tepat: data chart, SVG diagram, illustration, 2.5D, atau 3D. 3D adalah kapabilitas terpilih, bukan kewajiban semua halaman.

## P4 — One Simulation, One Timeline

`worldTime` tetap menjadi jam simulasi. Rendering boleh melakukan interpolasi visual, tetapi tidak boleh mengembangkan kalender, biaya, produksi, atau pergerakan ekonomi sendiri.

## P5 — Existing Gameplay Preservation

Tidak menghapus, mengganti, atau mengurangi fitur, aksi, aturan unlock, transaksi, save, atau kompatibilitas. Integrasi bersifat additive dan backward-compatible.

## P6 — Contextual Intelligence

AI memahami modul, entitas terpilih, waktu simulasi, metrik, provenance, dan aturan domain yang relevan. AI tidak menjawab dari konteks yang tidak tersedia.

## P7 — Accessible by Design

Setiap pengalaman interaktif memiliki representasi 2D/teks yang setara, keyboard path, label semantik, dan reduced-motion mode.

## P8 — Performance Is a Feature

Visual hanya aktif saat diperlukan, aset dimuat secara bertahap, scene dibersihkan saat tidak aktif, serta ada fallback ketika WebGL/renderer tidak tersedia.

# 4. Model pengalaman visual

IVX menetapkan lima tingkat pengalaman. Setiap modul boleh menggabungkan lebih dari satu tingkat.

| Tingkat | Nama | Bentuk | Kapan digunakan |
|---|---|---|---|
| V0 | Informational UI | Typography, data table, badges, controls, timeline | Pengaturan, daftar, compliance case, dan detail administratif |
| V1 | Analytical Visualization | Chart, SVG, graph, heatmap, Sankey/pipeline, radar | Keuangan, pasar, workforce metrics, achievement progress, statistik |
| V2 | Contextual Scene | Foto/illustration kontekstual, layered image, animated 2D, 2.5D | Banner modul, aset bisnis, lingkungan kerja, fasilitas, riset |
| V3 | Interactive Object | Objek 3D yang dapat dipilih, dirotasi, di-zoom, atau diinspeksi | Container, kendaraan, mesin, bangunan, peralatan, objek spasial yang memiliki konteks |
| V4 | Spatial Environment | Scene/lingkungan yang memuat beberapa objek dan relasi spasial | Terminal logistik, pabrik, kawasan infrastruktur, portofolio aset atau lokasi global bila data mendukung |

**Aturan pemilihan:**

- Gunakan V1 untuk data yang membutuhkan presisi komparatif.
- Gunakan V2 untuk memperkuat konteks tanpa mengklaim detail operasional yang tidak ada.
- Gunakan V3 ketika pemain perlu memahami bentuk, kondisi, identitas, atau komponen suatu aset.
- Gunakan V4 hanya ketika relasi spasial memberi nilai gameplay yang tidak dapat diberikan V1–V3.
- DILARANG menggunakan V3/V4 sebagai dekorasi yang mengurangi keterbacaan metrik atau menutupi fungsi utama.

# 5. Sistem visual global

## 5.1 Identitas visual

IVX harus memperluas, bukan mengganti, identitas visual yang sudah ada:

- Tema utama: Obsidian/AMOLED Black dengan aksen Gold/Champagne.
- Tema alternatif: Charcoal.
- Font display: Cinzel.
- Font antarmuka: Manrope.
- Font angka/data: JetBrains Mono.
- Token warna utama berasal dari `src/index.css`: obsidian, surface, elevated, gold, gold-bright, gold-muted, champagne, border, text-primary, text-secondary, dan text-muted.

Warna domain dapat ditambahkan sebagai semantic tokens (success, warning, danger, info, logistics, research, infrastructure), tetapi tidak boleh mengubah arti warna yang sudah dipakai oleh status operasional.

## 5.2 Layout scene

Setiap modul yang menggunakan V2–V4 mengikuti pola dasar:

1. **Context Header:** nama modul, entitas/objek yang sedang dilihat, status dan aksi primer.
2. **Visual Stage:** objek atau scene kontekstual; ukuran disesuaikan dengan pentingnya tugas, bukan sekadar dekorasi.
3. **Operational Overlay:** metrik ringkas yang benar-benar berasal dari engine.
4. **Inspection Panel:** detail objek, riwayat, kapasitas, relasi, status, dan provenance.
5. **AI Context Entry:** pintu masuk ke analisis AI dengan konteks yang sudah terikat ke modul/entitas.
6. **Fallback View:** chart, diagram, foto, atau informasi teks ketika scene tidak dapat dirender.

Pola ini bukan kewajiban untuk memaksakan enam panel sekaligus pada layar ponsel. Mobile dapat menyusun ulang menjadi stage ringkas, metrics, tabs, dan detail sheet.

## 5.3 Konsistensi kontrol

- Pemilihan objek, close detail, reset camera, zoom, rotate, dan reset view menggunakan pola interaksi konsisten.
- Semua kontrol harus mempunyai label yang dapat dibaca screen reader.
- Drag bukan satu-satunya cara untuk melakukan rotasi/pan.
- Aksi domain seperti membeli, menjual, merekrut, menyetujui cuti, atau mengeksekusi order tetap menggunakan callback/command domain yang sudah ada.
- Tidak boleh ada tombol dekoratif tanpa aksi yang nyata.

# 6. Arsitektur target IVX

## 6.1 Posisi IVX di arsitektur

IVX ditempatkan di atas domain engine sebagai presentation and interaction layer.

```mermaid
flowchart TD
  A[GameState + WorldTime] --> B[Domain Engine]
  B --> C[computeEconomy / Domain Metrics]
  C --> D[IVX Context & Snapshot Adapters]
  A --> D
  D --> E[Scene Registry]
  E --> F[2D / SVG / Chart Renderer]
  E --> G[2.5D / Image Renderer]
  E --> H[Optional 3D Renderer]
  D --> I[Contextual AI Context Resolver]
  I --> J[Read-only Domain Tools]
  J --> K[AI Explanation / Analysis]
  K --> L[Player Decision]
  L --> M[Existing App Action Handler]
  M --> B
```

## 6.2 Lapisan yang ditetapkan

| Lapisan | Tanggung jawab | Batasan |
|---|---|---|
| Canonical Simulation | `GameState`, `EconomicSummary`, domain engine, `worldTime` | Satu-satunya sumber kebenaran simulasi |
| Domain Visual Adapter | Memetakan domain metrics menjadi snapshot visual | Tidak menghitung ulang rumus ekonomi |
| Visual Context Resolver | Menentukan modul, entity, selected object, time, status, dan metric bindings | Tidak boleh membuat entity fiktif |
| Scene Registry | Memetakan `moduleId + entityType + visualMode` ke scene/visual | Harus mengikuti registry navigasi dan domain IDs |
| Asset Catalog | Manifest media dan model 3D, versi, lisensi, fallback | Tidak menaruh URL/random asset langsung di view |
| Renderer Adapter | Memilih SVG/Canvas/WebGL/image renderer | Renderer bukan pemilik state bisnis |
| Interaction Controller | Mengelola select, camera, hover, focus, inspect | Aksi domain diteruskan melalui handler yang sudah ada |
| Animation Controller | Memetakan status/peristiwa domain ke animasi | Tidak boleh mengarang progress/status |
| Contextual AI | Menganalisis snapshot dan menjelaskan evidence | Read-only secara default; aksi memerlukan konfirmasi |
| Quality/Capability Manager | Menetapkan mode kualitas, fallback, resource disposal | Harus menghormati settings dan device capability |

## 6.3 Kontrak adapter

Setiap modul yang mengintegrasikan IVX wajib menyediakan spesifikasi adapter yang sekurang-kurangnya menjelaskan:

- `moduleId` dan deep link kanonis;
- domain state yang dibaca;
- selector/metrics resmi yang menjadi sumber;
- jenis entitas yang dapat divisualisasikan;
- ID stabil entitas bila memang tersedia;
- status operasional yang didukung engine;
- event/perubahan state yang boleh memicu animasi;
- interaksi yang diperbolehkan;
- sumber AI context dan evidence;
- fallback 2D/teks;
- batasan data yang belum tersedia.

Adapter bersifat read-only. Snapshot dibuat dari state dan metrics saat ini; snapshot bukan tempat menyimpan transaksi atau melakukan mutasi.

# 7. Kontrak data dan integritas visual

## 7.1 Sumber resmi

Prioritas sumber data:

1. `GameState` untuk state permainan yang tersimpan.
2. `EconomicSummary` untuk hasil perhitungan ekonomi/operasional yang sudah disediakan engine.
3. Domain-specific metrics/registry dari engine pemilik domain.
4. `WorldTimeSnapshot` dari `worldTime` untuk waktu simulasi.
5. Metadata visual (asset descriptor, camera state, layout state) hanya untuk presentasi.

Tidak boleh menghitung ulang harga pembelian, valuation, pajak, payroll, market depth, workforce availability, atau output produksi di renderer.

## 7.2 Identitas dan provenance

Setiap nilai yang ditampilkan pada overlay harus dapat ditelusuri ke sumbernya. Secara konseptual, sebuah metric visual membawa:

- nama dan label;
- nilai mentah atau nilai terformat;
- unit/currency;
- sumber selector atau domain field;
- timestamp/period simulasi;
- provenance/confidence bila tersedia;
- status simulasi/reference/live (jika ada klasifikasi tersebut).

Visual tidak boleh menghilangkan status seperti `SIMULATED_BASELINE`, `USER_PROVIDED_UNVERIFIED`, `NOT_APPRAISED`, `REVIEW`, atau status lain yang sudah dipakai domain engine.

## 7.3 Angka skala besar

Beyond Vigintillion menggunakan tipe `BigNum` untuk nilai sangat besar. Oleh karena itu:

- DILARANG melakukan konversi seluruh saldo, valuation, atau wealth ke JavaScript `Number` lalu menggunakannya sebagai nilai authoritative.
- Format tampilan menggunakan formatter existing seperti `formatMoney`, `formatCount`, atau fungsi domain terkait.
- Konversi ke number hanya boleh dilakukan untuk rasio/koordinat/normalisasi yang memang bounded, menggunakan helper seperti `toNumberClamped` dengan guard yang tepat.
- Skala logaritmik, growth ratio, atau lebar bar harus dihitung melalui helper `bigNum` yang sudah ada atau adapter yang telah diuji.
- Angka visual harus sama dengan angka transaksi dan angka di modul sumber.

## 7.4 Waktu dan event

- Semua status gameplay, shift, settlement, offline progress, dan kalender menggunakan `GameState.worldTime` serta engine terkait.
- Wall clock hanya boleh digunakan untuk kebutuhan UI non-simulasi yang sudah dibedakan oleh kode saat ini.
- Animasi visual boleh menginterpolasi transisi selama tidak mengubah waktu atau state simulasi.
- Offline progression harus menampilkan state akhir yang benar setelah claim. Sistem boleh menampilkan ringkasan peristiwa yang memang direkam, tetapi tidak boleh merekonstruksi urutan pergerakan objek jika event history tidak tersedia.
- Event visual harus idempotent dan tidak terpicu berulang hanya karena React rerender.

# 8. Asset & content pipeline

## 8.1 Kategori asset

Asset harus memiliki kategori yang jelas:

- `hero-scene`: image/scene konteks tingkat modul;
- `entity-render`: objek representatif atau model aset;
- `environment`: lingkungan pabrik, kantor, gudang, pelabuhan, fasilitas;
- `iconography`: ikon/status/overlay;
- `motion`: animasi state, particles, transitions;
- `data-texture`: texture/material untuk model;
- `fallback`: still image/diagram saat scene tidak tersedia.

## 8.2 Manifest asset

Setiap asset yang masuk katalog wajib mempunyai metadata:

| Metadata | Ketentuan |
|---|---|
| ID | Stabil, unik, berbasis domain/jenis entitas |
| Nama | Nama manusiawi dan jelas |
| Domain | Modul/domain yang menggunakannya |
| Entity compatibility | Entity type/variant yang cocok |
| File/format | JPG/PNG/WebP/AVIF/SVG/glTF, atau format yang disetujui |
| Source & license | Asal asset, hak penggunaan, syarat atribusi |
| Version | Versi asset dan kompatibilitas scene |
| Fallback | Asset atau diagram pengganti |
| Performance class | Ukuran, resolusi, kompleksitas model, texture budget |
| Accessibility | Alt/description/label atau status dekoratif |

Asset generatif harus diperiksa sebelum dipakai: identitas objek konsisten, tidak ada teks/angka palsu, tidak ada logo atau merek yang tidak berizin, dan tidak membuat status gameplay seolah-olah faktual.

## 8.3 GlTF untuk kandidat model 3D

Jika setelah benchmark proyek memilih pipeline model 3D, glTF 2.0/GLB menjadi kandidat format pertukaran aset karena format ini dirancang untuk pengiriman scene 3D runtime-independent, termasuk mesh, material, hierarki scene, kamera, dan animasi. Pemilihan format tidak sekaligus menentukan renderer/library.

## 8.4 Aturan asset visual yang realistis

- Realistis berarti anatomi objek, skala, material, pencahayaan, dan konteks operasional dapat dipercaya.
- Hindari angka, nomor seri, logo, rute, nama perusahaan, dan label yang dihasilkan secara dekoratif di dalam gambar. Teks operasional harus menjadi UI overlay dari data resmi.
- Asset yang hanya bersifat ilustratif harus ditandai sebagai ilustrasi/representasi, bukan sebagai foto keadaan aset pemain.
- Aset sebuah modul harus bisa dibedakan dan tidak diduplikasi menjadi satu gambar universal untuk semua modul.

# 9. Scene, objek, dan state visual

## 9.1 State visual

Scene boleh mendukung state berikut hanya jika status terkait mempunyai padanan nyata di domain engine:

- `locked` / `unavailable`;
- `idle` / `inactive`;
- `active` / `operating`;
- `selected` / `inspected`;
- `constrained` / `bottleneck`;
- `warning` / `review`;
- `under-construction`;
- `upgraded`;
- `completed`;
- `damaged` / `degraded` hanya bila engine memang mempunyai kondisi aset yang relevan.

State yang tidak ada pada domain dilarang ditampilkan sebagai fakta. Contohnya, renderer tidak boleh menampilkan kontainer "delayed" atau mesin "damaged" jika state pengiriman/maintenance semacam itu tidak tersedia.

## 9.2 Objek interaktif

Objek yang dapat dipilih wajib memiliki:

- nama dan identitas;
- status yang didukung engine;
- ringkasan metrik;
- detail dan sumber data;
- tindakan valid yang tersedia pada domain;
- akses keyboard dan pointer;
- fallback list/detail panel.

## 9.3 Kamera dan ruang

- Default camera harus memperlihatkan objek yang relevan tanpa memaksa pemain mencari objek.
- Reset camera harus selalu tersedia.
- Zoom/pan/rotate dibatasi agar pengguna tidak kehilangan konteks.
- Detail penting tidak boleh hanya muncul dari hover.
- Mode ponsel harus menggunakan preset camera atau alternatif 2D yang tidak membutuhkan gesture presisi.

# 10. Standar animasi

## 10.1 Prinsip

Animasi adalah penanda perubahan state, bukan ornamen tanpa makna. Setiap animasi harus menjawab setidaknya satu hal: apa yang berubah, dari mana ke mana, berapa besar, atau apa dampaknya.

## 10.2 Kategori animasi

1. **Micro-interaction:** select, hover, focus, tab, open panel.
2. **Operational loop:** mesin bergerak, conveyor berjalan, lampu indikator, aliran material.
3. **Transition:** pembangunan, upgrade, perpindahan status, settlement.
4. **Feedback:** transaksi berhasil/gagal, unlock, achievement, milestone.
5. **Environmental:** day/night, lighting, ambience, kondisi lokasi—hanya bila menggunakan data waktu/lokasi yang sah.

## 10.3 Aturan waktu dan gerak

- Setiap animasi memiliki trigger, durasi, easing, dan terminal state.
- Loop harus dihentikan saat scene offscreen, tab tidak aktif, atau mode performa membatasi animasi.
- Efek besar seperti camera shake, zoom agresif, flash, dan particle burst tidak boleh menjadi satu-satunya indikator status.
- Animasi status operasional harus berhenti atau berubah ketika domain state berubah.
- Mengurangi animasi tidak boleh mengurangi informasi; status harus tetap terbaca dari label/ikon/angka.
- `prefers-reduced-motion`, `GameSettings.animationQuality` (`high`/`reduced`), serta `performanceMode` harus dihormati.
- IVX harus menggunakan dan menyelaraskan sistem feedback existing, bukan membuat beberapa sistem celebration yang saling bertabrakan.

## 10.4 Event contoh

| Domain event | Visual response yang boleh dilakukan |
|---|---|
| Business acquired | Unit perusahaan masuk ke portfolio/scene dan status ownership berubah |
| Business level increased | Efek upgrade dan indikator level berubah setelah state engine sukses |
| Supply chain bottleneck changed | Jalur yang terdampak ditandai dan overlay bottleneck berubah |
| Workforce leave approved | Kapasitas tenaga kerja yang efektif berubah; visual coverage diperbarui |
| Market order filled | Bid/ask depth dan trade feed diperbarui sesuai fill aktual |
| Settlement released | Status settlement berubah setelah settlement engine memprosesnya |
| Infrastructure coverage improved | Node layanan dan coverage berubah mengikuti metrics |
| Research completed | Node riset menjadi completed dan unlock yang sah ditampilkan |
| Achievement unlocked | Celebration dan bukti requirement ditampilkan |
| Rival rank changed | Ranking bergerak berdasarkan league state, bukan efek acak |

# 11. Matriks visual wajib per modul

Setiap modul wajib mempunyai **visual contract**. Artinya semua modul harus mempunyai representasi yang sengaja dirancang sesuai konteks; bukan berarti setiap modul harus memiliki model 3D.

| Modul | Visual utama yang ditargetkan | Data otoritatif / sumber | Interaksi kontekstual | Level awal |
|---|---|---|---|---|
| Dashboard | Wealth Core, empire overview, milestone horizon, strategic insight scene | `GameState`, `EconomicSummary`, `getNextWealthMilestone`, `evaluateStrategicAdvice` | Pilih metrik, buka entitas, navigasi ke tindakan rekomendasi | V1–V2 |
| TXT Career | Lingkungan TWENTY 8, status shift, task board, payroll/savings journey | `CareerState`, `worldTime`, career engine | Clock-in/out sesuai aturan yang ada, lihat misi, payroll, progres XP | V1–V2 |
| Profile | Identity stage, executive/personal record, honors, career and legacy timeline | `PlayerProfile`, `CareerState`, achievements, organization/rival metrics | Inspeksi profil, timeline, emblem, gelar dan history | V1–V2 |
| Organization & Leadership | Interactive org chart, board/executive hierarchy, candidate and appointment profiles | `OrganizationState`, organization engine, governance, executive KPI | Pilih jabatan, kandidat, succession plan, autonomy dan decision log sesuai callback existing | V1–V2 |
| Workforce Management | Workforce distribution, role coverage, staffing scene sesuai sektor, schedule/attendance/leave timeline | `WorkforceState`, `WorkforceManagementState`, `EconomicSummary.workforce`, workforce management engine | Filter business/role, inspeksi shortage/leave/attendance, tindakan existing | V1–V2; V3 selektif |
| Business Empire | Business portfolio, sector scene, building/asset representation sesuai business archetype | `BUSINESSES`, `BusinessState`, `BusinessMetrics`, valuation registry, `SECTORS` | Pilih bisnis, level, branch, ownership, capacity, revenue, expense dan valuation label | V1–V3 selektif |
| Operations | Production → warehouse → logistics → retail visual pipeline; warehouse/freight/container/truck/port assets | `SUPPLY_CHAINS`, `supplyChain`, `EconomicSummary.supplyChains`, finance flow metrics | Pilih rantai pasok, stok, capacity, bottleneck, procurement, staffing | V1–V3; V4 setelah data spasial memadai |
| Corporate | Corporate finance room, balance sheet, income waterfall, capital structure, treasury assets | `CorporateFinanceState`, `EconomicSummary.finance`, `CorporateRegistryState`, accounting/regulatory engine | Inspeksi cash/debt/equity/portfolio, acquisition, subsidiary, invoice dan settlement | V1–V2 |
| Global Capital Markets | Exchange venue context, issuer/security stage, order book, depth, executions and portfolio view | `CapitalMarketsState`, `marketMicrostructure`, `capitalMarkets`, settlements, FX marks | Pilih listing/exchange, order book, submit/cancel order, monitor compliance/settlement | V1–V3 selektif |
| Industries | 14-sector topology scene dan dependency/synergy graph | `SECTORS`, `SECTOR_MAP`, sector metrics | Select node, highlight upstream/downstream, navigate ke sector | V1–V2 |
| Global Strategy Lab / Taxonomy | Taxonomy matrix, economic ladder, BEP/cash-flow curves, strategic dependency visualization | `globalTaxonomy`, `strategyLab`, sector definitions, model inputs | Bandingkan model dan parameter, buka detail klasifikasi dan assumptions | V1 |
| Essential Infrastructure | 12-service network, power/water/transport/sanitation/health/education/logistics facility scenes, demographic profile | `EssentialServicesState`, `EconomicSummary.essentialServices`, service definitions/dependencies, population metrics | Inspeksi service node, capacity, demand, coverage, dependency dan budget | V1–V3 selektif |
| World Map | Flat map/globe, trade corridors, country hubs, realm layers | `GEO_COUNTRIES`, `BASELINE_CORRIDOR_DEFS`, geo calculations, map lenses, rival data | Flat/globe projection, map lens, pilih negara/corridor, lihat jurisdiction/risk context | V1–V3 map interaction |
| Upgrades | Upgrade artifact/technology evolution, before-after impact panel, unlock tree | `UPGRADES`, `RESEARCH_NODES`, requirement evaluator, business/economy metrics | Bandingkan cost/effect/requirement, pilih target bisnis | V1–V2 |
| Research & Development | Lab/facility stage, material inventory, technology tree, research node state | `ResearchState`, research facilities/materials/nodes, readiness functions | Pilih branch/node, inspect prerequisite/material/cost/readiness, start research via existing action | V1–V3 selektif |
| Expansion | Project/facility footprint, expansion horizon, investment readiness and asset lifecycle | `EXPANSIONS`, capital investment/asset lifecycle, economy and requirements | Inspeksi project cost, prerequisite, lifecycle and funding readiness | V1–V3 jika aset memiliki model yang jelas |
| Prestige | Ascension/legacy environment, prestige currencies, constellation progression | `PrestigeCurrencies`, `prestigeHistory`, `calculatePrestigePreview`, visual tier | Preview konsekuensi, review reset/retention, confirm existing ascension action | V1–V2 |
| Achievements | Achievement gallery, evidence path, wealth progression timeline, milestone celebration | `ACHIEVEMENTS`, `WEALTH_MILESTONES`, achievement progression engine | Filter tier/category, inspect requirements and claimed status | V1–V2 |
| Statistics | Analytical cockpit, trend, distribution and domain comparisons | `EconomicSummary`, `GameState`, existing metrics and stats selectors | Select period/metric/domain; drill down to module that owns the metric | V1 |
| Leaderboard | Rival company stage, rank progression, competitive radar and activity feed | `LocalRivalLeagueState`, rival profiles/metrics, achievement mastery | Compare rival, inspect rank basis, open competition context | V1–V2 |
| Settings | Visual preference and capability control panel with live preview | `GameSettings`, device/browser capability, app-level settings | Theme, animation quality, performance mode, reset camera/visual options where approved | V0–V1 |

## 11.1 Kriteria konsistensi lintas modul

- Nama entitas, ID, status, angka, dan label harus sama saat objek dibuka dari dua modul.
- Visual modul harus mengikuti label profil yang dinamis, termasuk Career/Profile/Executive Profile ketika identitas pemain berubah.
- Modul yang hanya dapat diakses ketika pemain memiliki perusahaan harus mempertahankan aturan akses yang sekarang.
- Feature/detail tidak boleh dimasukkan sebagai menu global baru tanpa perubahan Information Architecture yang disengaja.
- Komponen scene umum boleh digunakan lintas modul, tetapi konfigurasi aset, domain adapter, status, dan overlay harus spesifik.

# 12. AI kontekstual

## 12.1 Peran AI

AI adalah lapisan penjelasan dan analisis yang membantu pemain memahami dunia simulasi. AI bukan pemilik keputusan ekonomi dan bukan sumber kebenaran data.

Arsitektur target:

1. **Module Context Resolver:** mengetahui modul aktif, route, selected entity, filter, dan panel yang sedang dibuka.
2. **Entity Context Resolver:** mengambil definisi objek, identitas, hubungan, status, dan data yang tersedia.
3. **Evidence Builder:** menyiapkan metrik, sumber, waktu simulasi, provenance, serta batasan data.
4. **Domain Tool Registry:** read-only tools untuk mengambil data aktual atau meminta engine menghitung sesuatu.
5. **Reasoning/Response Layer:** menyusun analisis berdasarkan evidence, bukan angka hasil karangan.
6. **Action Proposal Layer:** jika pemain meminta tindakan, tampilkan target, biaya, dampak, dan prasyarat dari engine.
7. **Authorization Gate:** meminta konfirmasi pemain sebelum perintah mutatif diteruskan melalui handler aplikasi yang sah.

## 12.2 Bentuk konteks wajib

Secara konseptual, konteks pertanyaan sekurang-kurangnya memuat:

- `activeModuleId`;
- `route/deepLink`;
- `selectedEntityType` dan `selectedEntityId` jika tersedia;
- `simulationDay/worldTime`;
- `gameStateRevision` atau identitas snapshot yang dapat dipastikan;
- `metricEvidence[]` dengan source path, nilai, unit, dan provenance;
- `relatedEntities[]` yang memang mempunyai hubungan domain;
- `availableActions[]` yang diizinkan oleh handler domain;
- `missingData[]` serta batasan analisis.

AI harus mengetahui ketika suatu data tidak ada. AI tidak boleh mengasumsikan koordinat, kondisi fisik, harga pasar, identitas karyawan, waktu pengiriman, atau riwayat event yang tidak disimpan.

## 12.3 Mode respons AI

| Mode | Perilaku | Otorisasi |
|---|---|---|
| Explain | Menjelaskan istilah/status/metrik pada layar | Read-only |
| Diagnose | Menganalisis penyebab perubahan atau bottleneck | Read-only |
| Compare | Membandingkan business, sector, rival, atau scenario dengan basis yang eksplisit | Read-only |
| Forecast/Scenario | Menjalankan kalkulasi skenario yang dibatasi input dan assumptions | Read-only; tidak mengubah save |
| Recommend | Memberi rekomendasi dan menunjukkan evidence/prasyarat | Read-only |
| Propose Action | Membuat ringkasan aksi, biaya, target, risiko, dan dampak | Belum dieksekusi |
| Execute Action | Meneruskan aksi ke handler yang ada setelah konfirmasi | Explicit player confirmation |

## 12.4 Guardrail AI

- AI tidak boleh mengarang nominal, status, transaksi, harga, lokasi, hasil appraisal, pajak, atau pergerakan pasar.
- Bedakan **fakta state**, **hasil kalkulasi engine**, **asumsi simulasi**, dan **inferensi AI**.
- Untuk rekomendasi, sertakan data yang mendukung dan metrik yang belum tersedia.
- AI tidak boleh mengubah `GameState`, save, atau subledger secara langsung.
- AI hanya boleh meminta aksi yang tersedia melalui callback/command resmi dan melewati validasi engine.
- Tidak ada aksi finansial, perekrutan, pemecatan, perubahan governance, atau compliance acknowledgement tanpa konfirmasi yang jelas.
- AI harus mengikuti aturan `BLOCK`, `REVIEW`, `FREEZE_FUNDS`, dan guardrail domain yang sudah ada; tidak boleh menyarankan melewati hard stop.
- Konteks harus dibatasi sesuai kebutuhan, tidak mengirim seluruh save tanpa alasan, dan tidak memuat secret/env/API key.
- AI harus fallback menjadi bantuan non-generatif yang jujur ketika provider tidak tersedia.

## 12.5 Contoh konteks

**Operations:** saat pemain memilih `food_staples`, AI boleh menggunakan produksi, stock warehouse/retail, distribusi, demand, sales volume, COGS, dan bottleneck aktual. AI tidak boleh mengklaim nomor kontainer, GPS, nama kapal, atau ETA jika data shipment individual tidak ada.

**Workforce:** AI boleh menjelaskan required/assigned/effective assigned/on leave/absent/missing dan dampaknya pada coverage. AI tidak boleh membuat profil karyawan individual atau rekam kehadiran personal jika data hanya agregat.

**Markets:** AI boleh membaca bid/ask depth, resting orders, executed fills, settlement state, portfolio, FX mark, institutional mandate, dan compliance case. AI tidak boleh mengaku terhubung dengan bursa real-world atau feed broker.

# 13. Gamification dan feedback dunia

## 13.1 Progress harus memiliki bukti visual

Setiap milestone dapat menampilkan perubahan dunia ketika perubahan itu mempunyai padanan dalam engine:

- jumlah perusahaan/sector meningkat;
- kapasitas supply chain berubah;
- workforce coverage membaik atau memburuk;
- aset/upgrade/ekspansi tercatat;
- teknologi dibuka;
- market position atau portfolio berubah;
- rival naik/turun peringkat;
- achievement/prestige tercapai.

## 13.2 Achievement tidak boleh menjadi kosmetik saja

Scene achievement harus menampilkan:

- requirement yang sudah terpenuhi;
- requirement yang belum terpenuhi;
- status klaim;
- reward yang benar-benar diberikan;
- sumber metrik yang digunakan.

## 13.3 Feedback harus mengikuti hasil engine

Celebration transaksi hanya muncul setelah action result berhasil. Error/blocked/review menampilkan feedback yang berbeda sesuai hasil domain. Animasi tidak boleh muncul optimistis sebelum action selesai atau bila transaksi ditolak.

## 13.4 Rival harus berkompetisi berdasarkan data rival engine

Visual rival harus mengacu pada `rivalLeague` dan engine kompetitif. Dilarang mengacak posisi leaderboard hanya untuk efek dramatis. Pergerakan ranking harus punya sebab yang dapat ditelusuri.

# 14. Kesenjangan data: visual realistis yang belum boleh diklaim

Bagian ini sangat penting agar referensi container FleetX tidak diterapkan secara palsu.

## 14.1 Operations: shipment/container individual

State supply chain yang diaudit menyediakan inventory warehouse/retail, paid units/cost basis, cumulative production/sales, capacity, production, distribution, transport, demand, sales, dan bottleneck. Geo engine menyediakan country/corridor baseline. **Belum ditemukan model shipment/container individual yang menyimpan identitas unit, carrier, manifest, posisi aktual, route progress, ETA aktual, atau event tracking individual.**

Implikasi:

- IVX boleh menampilkan container/truck/warehouse sebagai **representative asset scene** untuk menggambarkan kondisi rantai pasok agregat.
- IVX boleh menghubungkan animasi visual ke flow/capacity/bottleneck agregat bila hubungan itu jelas dan dapat diuji.
- IVX dilarang menampilkan identitas seperti `#FSCU 423198`, lokasi GPS, status "in transit", delay, inspection date, atau ETA sebagai fakta permainan tanpa domain shipment yang benar-benar menyimpan data tersebut.
- Fitur tracking individual, bila diinginkan kemudian, adalah domain gameplay/data feature terpisah yang harus mempunyai entity lifecycle, event log, routing, settlement/cost consequences, persistence, dan tests. Itu bukan sekadar pekerjaan renderer.

## 14.2 Workforce: individual employee identity

Model workforce saat ini memuat role requirements, assigned/effective assigned, on leave, absent, requisitions dan leave/attendance record agregat berdasarkan business/role. Visual boleh menampilkan jumlah dan coverage berdasarkan state tersebut. Foto, nama, gender, identitas, dan riwayat personal tidak boleh dibuat seolah-olah data karyawan nyata bila belum ada field domain terkait.

## 14.3 Business / physical location

Model bisnis dan valuation menyediakan katalog, ownership, level, branches, metrics dan asset valuation. Belum semua bisnis memiliki data geospatial site, floor plan, kondisi bangunan individual, maintenance condition, atau physical footprint. Bangunan visual dapat berupa representasi archetype, tetapi tidak boleh mengklaim jumlah gedung/lokasi fisik yang tidak disimpan.

## 14.4 Essential Infrastructure

Engine memiliki 12 jenis layanan, fasilitas count, capacity, demand, coverage, dependencies, budget, dan population. Belum berarti setiap fasilitas mempunyai koordinat lokasi dan identitas bangunan individual. Gunakan network diagram atau representative facility scene hingga data lokasi tersedia.

## 14.5 World Map

Map atlas memiliki country nodes, hub city, koordinat negara, corridor baseline, risk/lens, serta realms. Ini mendukung visualisasi tingkat negara/korridor. Jangan tempatkan subsidiary, factory, container, atau employee pada titik geografis presisi kecuali engine telah memiliki koordinat entitas tersebut.

## 14.6 Market and corporate visuals

Nama exchange/regulator dalam game merupakan label referensi; seluruh transaksi dan order book adalah simulasi. Venue scene tidak boleh memberi kesan bahwa pemain bertransaksi ke bursa nyata.

## 14.7 Appraisal and financial truth

Katalog 208 entry (92 bisnis + 116 jalur investasi) mempunyai kebijakan provenance/confidence. Nilai simulasi, unappraised, atau user-provided-unverified harus tetap ditandai. Visual premium tidak boleh membuat estimasi tampak sebagai appraisal independen.

# 15. Performance architecture

## 15.1 Prinsip rendering

- Satu scene berat aktif untuk modul yang sedang dilihat; scene lain tetap unloaded atau suspended.
- Komponen 3D besar dimuat secara lazy dan dipisahkan dari initial application shell.
- 2D/SVG/data visualization tetap menjadi fallback utama dan tidak memerlukan WebGL.
- Scene harus membuang GPU resources, event listeners, observers, animation frames, texture, dan render targets ketika unmount.
- Tidak ada render loop ketika scene tersembunyi atau tab aplikasi tidak aktif.
- Asset dan texture dimuat berdasarkan jarak/kebutuhan (progressive loading/LOD) bila renderer mendukung.
- Tidak melakukan polling state atau kalkulasi ekonomi tambahan hanya untuk animasi.

## 15.2 Mode kualitas

Mode kualitas IVX harus menggunakan preferensi yang telah ada sebagai baseline:

| Setting existing | Dampak visual yang ditetapkan |
|---|---|
| `animationQuality = high` | Mengizinkan animasi penuh sesuai kemampuan perangkat dan batas performa |
| `animationQuality = reduced` | Mengurangi motion non-esensial, mengganti loop dengan state statis, mempertahankan indikator status |
| `performanceMode = true` | Memprioritaskan chart/2D, mengurangi efek berat, menonaktifkan scene mahal bila perlu |
| `themeMode = amoled` | Menggunakan token AMOLED/obsidian existing |
| `themeMode = charcoal` | Menggunakan token charcoal existing |
| `prefers-reduced-motion` | Harus dihormati walaupun setting aplikasi meminta kualitas high |

Penambahan setting seperti `3D quality`, `texture quality`, atau `motion intensity` hanya boleh setelah kebutuhan terbukti dan perubahan schema/default/migration dirancang.

## 15.3 Target benchmark awal

Angka berikut adalah **target engineering untuk diuji**, bukan klaim performa repositori saat ini:

- 60 FPS merupakan sasaran pada perangkat desktop yang mampu; 30 FPS stabil adalah batas minimum target untuk scene interaktif pada perangkat mobile kelas menengah yang didukung.
- Tidak boleh ada render loop terus berjalan pada view yang tidak terlihat.
- Input selection, panel opening, dan navigasi tidak boleh tertahan karena asset 3D belum selesai dimuat.
- Pengguna harus dapat membaca metrik penting segera, tanpa menunggu scene berat.
- Kegagalan WebGL/context loss tidak boleh menghilangkan fungsionalitas domain.

Benchmark harus dilakukan pada perangkat nyata dengan profil low/mid/high, cold cache/warm cache, ponsel, desktop, serta PWA terpasang. Threshold aset per scene, ukuran texture, jumlah draw call, polygon budget, memory cap, dan waktu interaksi final ditetapkan setelah profiling, bukan ditebak pada tahap dokumen.

## 15.4 PWA, cache, dan offline

- IVX tetap harus berfungsi ketika tidak ada koneksi internet untuk data dan asset yang sudah tersedia secara lokal.
- Jangan memasukkan semua model 3D berukuran besar ke precache tanpa analisis kuota dan storage.
- Cache asset 3D secara bertahap, versioned, dan dapat dibersihkan.
- Static fallback/thumbnail harus tersedia bagi scene penting.
- PWA service worker tidak boleh mengembalikan asset versi lama setelah release; mekanisme cache fingerprint existing pada `vite.config.ts`/`public/sw.js` harus dipertahankan dan dievaluasi ketika format baru ditambahkan.
- Offline progression tetap dijalankan oleh engine existing; renderer hanya menampilkan hasil claim.

# 16. Responsive, mobile, dan PWA experience

## Desktop

- Scene utama dapat menempati area visual besar dengan inspection panel di sisi kanan atau bawah.
- Multi-panel hanya untuk modul analitik yang memang diuntungkan oleh perbandingan.
- Keyboard shortcut dan command palette existing tidak boleh terganggu.

## Tablet

- Scene tetap dapat dipilih dan diinspeksi.
- Detail panel menjadi drawer atau panel stacked.
- Camera controls disederhanakan dan mudah disentuh.

## Mobile/PWA

- Konten kritis tersedia tanpa horizontal overflow yang memaksa.
- Scene 3D menggunakan preset camera; kontrol dapat berupa tombol rotate/zoom/step.
- Metrik dan aksi tidak boleh tertutup oleh scene.
- Ketika kemampuan perangkat terbatas, fallback otomatis ke image/diagram tanpa mengubah hasil gameplay.
- Bottom navigation, quick access, drawer, deep link, dan browser Back/Forward harus tetap mengikuti navigation architecture existing.

# 17. Accessibility dan usability

Target: **WCAG 2.2 Level AA** untuk area interaksi IVX, mengikuti rekomendasi W3C agar pengembangan baru memakai versi guideline terkini.

Persyaratan minimum:

- Semua informasi visual mempunyai nama/label atau padanan teks.
- Kontras teks dan kontrol memenuhi kriteria WCAG yang relevan.
- Status tidak hanya dibedakan melalui warna; gunakan label, ikon, pola, dan nilai.
- Semua aksi tersedia melalui keyboard; fokus terlihat dan tidak terperangkap dalam scene.
- Tidak ada fitur penting yang hanya dapat dicapai dengan hover atau drag.
- SVG yang informatif mempunyai `role`, `aria-label`/accessible name, dan deskripsi bila perlu.
- Gambar dekoratif diberi alt kosong; gambar informatif mempunyai alt yang menjelaskan konten, bukan sekadar "image".
- Mode reduced-motion mengganti pergerakan besar dengan transisi non-motion.
- Tidak ada flashing berbahaya, forced motion, atau auto-rotation yang tidak dapat dihentikan.
- Screen reader dapat mengakses nilai metric dan status tanpa harus membaca struktur 3D.
- Form, panel, dialog, dan detail inspector harus mempertahankan pola aksesibilitas komponen existing.

# 18. Keamanan, privasi, dan batas otorisasi

- Renderer tidak boleh memiliki akses untuk menulis save atau domain database.
- Contextual AI tidak menerima secret, API key, token, atau seluruh save tanpa kebutuhan yang terdokumentasi.
- API key/provider credentials tidak pernah ditanam dalam client bundle.
- Aksi AI harus melewati jalur validasi `gameEngine` dan guard domain.
- Data simulasi dan hasil analisis tidak boleh disamarkan sebagai koneksi ke bank, broker, bursa saham, regulator, GPS, atau service eksternal.
- Asset eksternal harus memiliki provenance, license, integrity/host policy dan fallback.
- Konten AI/asset eksternal diperlakukan sebagai data tidak tepercaya; tidak boleh menjalankan instruksi/skrip yang berasal dari asset.
- User-generated profile/emblem content harus divalidasi dan dibatasi sesuai aturan profile existing.

# 19. Save compatibility dan determinisme

1. Render state dan camera state default tidak perlu disimpan ke `GameState`.
2. IVX tidak boleh menambah field save hanya untuk menyimpan animasi, frame number, transient selection, hover, atau render cache.
3. Preferensi visual persistent harus menggunakan `GameSettings` yang ada bila sesuai. Perubahan preferensi baru yang benar-benar membutuhkan persistence harus mempunyai migration, default, normalize path, dan test.
4. Save schema saat audit adalah v17. IVX dilarang menaikkan schema tanpa kebutuhan domain yang jelas dan rencana migration backward-compatible.
5. Save lama tetap dapat dibuka dan divisualisasikan dengan fallback jika atribut visual baru tidak ada.
6. State engine tetap deterministik dan tidak tergantung pada FPS/render frequency.
7. Refresh, resume PWA, offline progression, serta perubahan karier/ownership tidak boleh menyebabkan visual menampilkan entitas lama atau label modul yang salah.

# 20. Testing dan acceptance criteria

## 20.1 Unit tests

- Adapter mapping: domain state → visual snapshot.
- Metric formatting: BigNum, currency, ratios, negative value, zero output, missing data.
- Status mapping: state domain menghasilkan status visual yang tepat.
- Event mapping: satu event menghasilkan satu visual reaction, bukan berkali-kali.
- Context resolver: modul dan entity context tidak bocor antar entitas.
- Capability manager: low-performance/reduced-motion fallback.

## 20.2 Integration tests

- Setiap view memperoleh sumber data domain yang benar.
- Klik objek hanya memanggil handler domain yang sesuai.
- Tidak ada tindakan domain yang terjadi akibat camera movement atau hover.
- AI menerima evidence yang sama dengan data yang terlihat pemain.
- Pergantian career/ownership memperbarui label profil dan tampilan organisasi/workforce sesuai registry.
- Offline claim memperbarui snapshot sesuai state akhir.
- PWA refresh/cache tidak menampilkan asset versi lama.

## 20.3 Visual tests

- Screenshot baseline per modul pada desktop dan mobile.
- Fallback ketika image/model gagal dimuat.
- Fallback ketika WebGL tidak tersedia/context lost.
- High/reduced/performance mode.
- Light/charcoal? Untuk repo saat ini tema yang terverifikasi adalah AMOLED dan Charcoal; jangan mengasumsikan mode light tanpa perubahan desain tersendiri.
- Layout tidak overflow, text tidak tertutup, dan overlay tidak memotong status penting.

## 20.4 Regression invariants

Semua item berikut harus lulus:

1. `GameState` tidak berubah ketika scene hanya dirender, dipilih, dirotasi, atau di-zoom.
2. Nilai visual sama dengan domain metric yang menjadi sumbernya.
3. Render frequency tidak mengubah ekonomi atau waktu simulasi.
4. Tidak ada duplikasi action/transaksi karena React rerender atau event visual.
5. Semua existing gameplay tests tetap lulus.
6. Save schema v17 dan migrasi legacy tetap lulus kecuali ada ADR dan migrasi yang disetujui.
7. PWA/offline dan navigasi existing tetap berfungsi.
8. Fallback 2D mempertahankan semua informasi serta aksi domain yang esensial.

## 20.5 Repository CI yang sudah ada

`package.json` mendefinisikan script untuk lint/typecheck, test, build, serta PWA verification. Workflow CI di `.github/workflows/ci.yml` menjadi baseline. Implementasi IVX tidak boleh mengganti atau melemahkan pemeriksaan tersebut. Test tambahan IVX harus masuk ke pipeline yang sama setelah diimplementasikan.

# 21. Roadmap implementasi setelah dokumen disetujui

## Gate 0 — Specification Freeze

- Pemilik proyek menyetujui dokumen ini.
- Reconcile daftar 21 modul dengan `docs/INFORMATION_ARCHITECTURE.md`.
- Setujui ADR renderer 3D atau tunda keputusan sampai benchmark.
- Inventarisasi semua visual existing dan tetapkan reuse/replace/extend.
- Susun asset catalog dan ownership/license register.

**Exit:** tidak ada keputusan desain kritis yang dibiarkan ambigu.

## Phase 1 — IVX Foundation (tanpa perubahan ekonomi)

- Bangun kontrak Visual Adapter, Context Resolver, Scene Registry, Asset Catalog, Animation Controller dan fallback.
- Integrasi pertama tetap read-only.
- Pertahankan view existing; tidak ada perubahan formula atau domain action.
- Buat performance/capability profile dan visual regression harness.

**Exit:** renderer/fallback dapat membaca snapshot existing dan terbukti tidak memutasi state.

## Phase 2 — Operations Visual Pilot

Modul pilot yang direkomendasikan adalah `operations`, karena sudah memiliki data pipeline dan visual diagram, serta menjadi domain yang paling dekat dengan referensi container/FleetX.

Ruang lingkup:
- visual object freight/container/warehouse sebagai asset representatif;
- supply-chain stages yang ditambatkan ke metrik aktual;
- overlay inventory, throughput, logistics capacity, demand, sales, margin, dan bottleneck;
- inspect panel dan AI context read-only;
- fallback ke `SupplyChainPipelineDiagram` existing.

**Batas:** belum ada tracking kontainer individual. Pilot tidak boleh menampilkan nomor container, GPS, ETA atau event inspection seolah-olah data nyata di dalam game.

**Exit:** semua angka sama dengan engine, scene tidak mengubah state, dan fallback/low-end/mobile bekerja.

## Phase 3 — Domain Expansion

Urutan rekomendasi:

1. Essential Infrastructure dan World Map (network/corridor/realm).
2. Business Empire, Corporate dan Capital Markets.
3. Workforce Management dan Organization.
4. Research, Industries, Taxonomy, Expansion dan Upgrades.
5. Dashboard, Career, Profile, Prestige, Achievements, Statistics, Leaderboard dan Settings.

Urutan ini adalah prioritas delivery, bukan perubahan urutan menu. Semua modul pada matriks tetap wajib mendapatkan visual contract.

## Phase 4 — Contextual AI Intelligence

- Hubungkan AI ke resolver/context snapshot.
- Implementasi read-only tools dan evidence references.
- Tambahkan explain/diagnose/compare/scenario/recommend.
- Aksi tetap proposal-first dan perlu konfirmasi pemain.
- Gunakan strategicAdvisor deterministic engine sebagai salah satu input/recommendation provider yang sudah ada, bukan menggantinya.

## Phase 5 — Immersive Progression & Rival Experience

- Achievement proof, milestone stage, rival activity, competitive scenes, prestige/ascension.
- Animasi hanya mengikuti event engine.
- Semua ranking/reward diverifikasi terhadap domain state.

## Phase 6 — Optimization & Certification

- Profil perangkat low/mid/high.
- Uji GPU memory, frame time, network/cache, PWA offline, accessibility, visual regression dan gameplay invariants.
- Periksa license asset dan fallback.
- Release hanya setelah CI dan manual QA lulus.

# 22. Gerbang persetujuan sebelum implementasi

Implementasi tidak boleh dimulai sebelum seluruh gerbang berikut terpenuhi:

- [ ] Dokumen IVX disetujui pemilik proyek.
- [ ] Matriks 21 modul disetujui.
- [ ] Batas data yang belum tersedia disetujui; khususnya shipment/container individual, lokasi aset, dan identitas workforce.
- [ ] Keputusan renderer ditetapkan melalui ADR dan benchmark; tidak ada dependency 3D yang ditambahkan tanpa alasan terukur.
- [ ] Kontrak data/adapter disepakati dan seluruh sumber metric dipetakan ke file/selector domain.
- [ ] Asset pipeline, license/provenance, dan fallback ditetapkan.
- [ ] Integrasi AI read-only, evidence, dan authorization flow disetujui.
- [ ] Performance budgets final ditetapkan setelah baseline profiling.
- [ ] Rencana regression test, save compatibility, offline/PWA dan accessibility disetujui.
- [ ] Pekerjaan dibuat pada branch terpisah; tidak menulis langsung ke `main` selama pengembangan fitur.

Jika suatu modul tidak memiliki data yang memadai, modul tersebut tetap boleh mendapatkan visual V0–V2 yang jujur. Kekurangan data bukan alasan untuk membuat data tiruan.

# 23. Architecture Decision Records (ADR)

Keputusan awal yang berlaku untuk dokumen ini:

| ADR | Keputusan | Alasan |
|---|---|---|
| IVX-001 | IVX adalah presentation layer di atas domain engine | Mencegah duplikasi ekonomi dan sumber kebenaran |
| IVX-002 | Tidak semua modul wajib 3D | Setiap domain memiliki kebutuhan visual berbeda; chart/graph lebih tepat untuk banyak kasus |
| IVX-003 | Renderer/library 3D belum dipilih | Repositori saat audit belum memiliki renderer 3D; keputusan perlu benchmark dan evaluasi |
| IVX-004 | `GameState`/`EconomicSummary`/domain metrics tetap authoritative | Konsistensi data dan gameplay |
| IVX-005 | AI read-only by default, aksi memerlukan konfirmasi | Keamanan dan kontrol pemain |
| IVX-006 | Tidak ada fake tracking atau entity identity | Model shipment, lokasi, dan data individual belum tersedia di domain yang diaudit |
| IVX-007 | Tidak ada perubahan save schema tanpa kebutuhan terbukti | Menjaga legacy save dan migration v17 |
| IVX-008 | Navigation IDs/route tetap kanonis | Menjaga deep link, mobile nav, command palette, breadcrumb dan profile context |
| IVX-009 | Existing visual components direuse/ditingkatkan | Menghindari duplikasi dan regresi UI |
| IVX-010 | Operations menjadi pilot visual pertama | Memiliki supply-chain metrics serta visual pipeline yang sudah ada; paling relevan dengan referensi FleetX |

Perubahan terhadap ADR harus dicatat dengan alasan, alternatif, dampak, dan persetujuan. Jangan mengubah keputusan normatif secara diam-diam melalui implementasi.

# 24. Definition of Done per modul IVX

Sebuah modul dianggap terintegrasi IVX jika:

1. Visual contract dan domain adapter tersedia serta direview.
2. Setiap nilai overlay mempunyai source yang dapat ditelusuri.
3. Objek/scene sesuai dengan domain dan tidak mengklaim state yang tidak tersedia.
4. Interaksi hanya memanggil handler domain yang valid.
5. AI context memakai entity dan metrics yang benar.
6. Animasi mengikuti event/state dan menghormati reduced-motion.
7. Fallback 2D/teks tetap lengkap.
8. Desktop/mobile/PWA telah diverifikasi.
9. Tes adapter, integration, visual, accessibility, performance, serta regression lulus.
10. Tidak ada perubahan ekonomi, save, atau navigasi di luar scope yang disetujui.

# 25. Referensi repositori yang diaudit

Baseline diambil dari branch `main` pada commit `7a77967e4c2f1c3fdf9a7933d8b9ffad8bb28ca4`.

| Area | File rujukan |
|---|---|
| Application shell | `src/App.tsx`, `src/main.tsx` |
| Navigation | `src/navigation/registry.ts`, `src/navigation/routes.ts`, `src/navigation/engine.ts`, `src/navigation/navigation.test.ts` |
| Canonical types | `src/engine/types.ts` |
| Simulation and actions | `src/engine/gameEngine.ts`, `src/engine/economy.ts`, `src/engine/bigNum.ts` |
| Persistence/offline | `src/engine/saveManager.ts`, `src/engine/idle.ts`, `src/engine/worldTime.ts` |
| Workforce | `src/engine/workforce.ts`, `src/engine/workforceManagement.ts`, `src/components/WorkforceManagementView.tsx` |
| Organization | `src/engine/organization.ts`, `src/components/ExecutiveWorkspace.tsx` |
| Business & asset | `src/engine/businessReality.ts`, `src/engine/globalBusinessValuation.ts`, `docs/GLOBAL_BUSINESS_VALUATION_AND_ASSET_INTELLIGENCE.md` |
| Operations | `src/engine/supplyChain.ts`, `src/engine/data/supplyChain.ts`, `src/components/OperationsView.tsx`, `src/components/visuals/SupplyChainPipelineDiagram.tsx` |
| Corporate/markets | `src/engine/capitalMarkets.ts`, `src/engine/marketMicrostructure.ts`, `src/engine/regulatory/`, `docs/GLOBAL_MARKET_MICROSTRUCTURE.md` |
| Infrastructure/population | `src/engine/essentialServices.ts`, `src/engine/population.ts`, `src/components/visuals/InfrastructureMapDiagram.tsx` |
| Geo | `src/engine/geo/atlas.ts`, `src/engine/geo/calculations.ts`, `src/components/WorldMapView.tsx` |
| AI/recommendations | `src/engine/strategicAdvisor.ts`, `src/components/DashboardView.tsx` |
| Existing visual system | `src/components/visuals/`, `src/components/fx/FeedbackFxOverlay.tsx`, `src/utils/feedbackFx.ts`, `src/index.css` |
| Build/PWA | `package.json`, `vite.config.ts`, `public/sw.js`, `.github/workflows/ci.yml` |
| Current information architecture (needs reconciliation) | `docs/INFORMATION_ARCHITECTURE.md` |

# 26. Referensi standar eksternal

- W3C, **Web Content Accessibility Guidelines (WCAG) 2.2**, Recommendation: <https://www.w3.org/TR/WCAG22/>.
- MDN, **`prefers-reduced-motion` media feature**: <https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion>.
- Khronos, **glTF 2.0 Specification** (format asset kandidat, bukan keputusan renderer): <https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html>.

# 27. Glossary

| Istilah | Definisi dalam IVX |
|---|---|
| IVX | Immersive Visual Experience Engine; arsitektur presentasi visual dan interaksi |
| Canonical Simulation | Domain engine dan state resmi yang menentukan kebenaran gameplay |
| `GameState` | State permainan yang tersimpan dan menjadi sumber utama data gameplay |
| `EconomicSummary` | Hasil perhitungan ekonomi terstruktur dari engine |
| Visual Adapter | Penghubung read-only dari domain state ke snapshot visual |
| Visual Snapshot | Data immutable untuk merender satu konteks visual pada satu waktu |
| Scene Registry | Registry pemetaan modul/entity ke jenis tampilan |
| Asset Catalog | Katalog asset visual beserta metadata, provenance dan fallback |
| Contextual AI | AI yang menjawab berdasarkan modul/entity/snapshot aktual dan evidence |
| Representative Asset | Gambar/model objek representatif, bukan klaim identitas aset individual |
| Domain Entity | Objek yang benar-benar didefinisikan di model domain dan memiliki identitas stabil |
| Fallback | Representasi alternatif yang menjaga informasi dan fungsi ketika renderer utama gagal/tidak tersedia |
| LOD | Level of Detail; penyesuaian kompleksitas objek berdasarkan kebutuhan tampilan/perangkat |
| Reduced Motion | Mode yang mengurangi gerak non-esensial demi kenyamanan dan aksesibilitas |

---

## Status akhir dokumen

**IVX Design & Architecture Bible v1.0.0-draft telah menetapkan arah visual dan kontrak arsitektur dengan mengacu pada ekosistem Beyond Vigintillion yang ada di repositori.** Dokumen ini belum menjadi persetujuan implementasi sampai owner approval diberikan. Tidak ada kode aplikasi, database, dependency, asset, atau konfigurasi proyek yang diubah ketika dokumen ini disusun.
