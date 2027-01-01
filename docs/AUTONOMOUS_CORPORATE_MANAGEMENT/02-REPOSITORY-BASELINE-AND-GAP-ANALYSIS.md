# Repository Baseline & Gap Analysis

## 1. Snapshot audit

Audit dokumentasi ini membaca repository `orman1028-cpu/Beyond-Vigintillion`, branch `main`, baseline commit `db2f1b98db560142701e532292a2ccabc3fdaeea` pada 29 Desember 2026. Pemeriksaan berfokus pada role catalogue, Organization state/engine, ExecutiveWorkspace, tipe workforce dan test organisasi.

Dokumen ini adalah inventaris berbasis kode yang diperiksa, bukan klaim bahwa semua jalur runtime dan deployment telah diuji.

## 2. Fondasi yang sudah tersedia

| Area | Kondisi yang ditemukan |
|---|---|
| Role catalogue | `getOrganizationRoles()` menyusun 101 posisi: 17 posisi inti dan 84 posisi per sektor. |
| Core roles | 3 posisi Board dan 14 posisi executive termasuk Group CEO. |
| Sector hierarchy | Enam posisi per masing-masing 14 sektor: Sector President, Subsidiary CEO, Division Director, General Manager, Operations Manager dan Supervisor. |
| Eligibility | Memeriksa jumlah bisnis, reporting prerequisite, kepemilikan unit per sektor dan net operating income positif. |
| Candidate generation | Shortlist 3 kandidat per role; identitas kandidat dan atribut diturunkan dari seed role/generation/index sehingga hasilnya deterministik. |
| Candidate traits | Competence, leadership, integrity, loyalty, adaptability, risk tolerance dan strategic intelligence. Model saat ini belum memiliki field tier/rarity. |
| Appointment | Kandidat dapat diangkat jika posisi eligible, kandidat masih tersedia dan kas cukup untuk signing cost. |
| Default autonomy | Appointment baru saat ini dimulai pada mode `assisted`, bukan `autonomous`. |
| Governance | Tersedia risk appetite, global autonomy toggle, maximum payroll share, delegated capital limit dan persyaratan Board approval. |
| Succession | Successor dapat dicadangkan; pejabat yang dilepas masuk former-executive history. |
| Promotion | Transfer pejabat ke role lain diperiksa terhadap eligibility dan standar competence/integrity minimum. |
| KPI | Tersedia `getExecutiveKpi()` untuk skor dan metrik operasional beberapa jabatan. |
| Organization effects | Menghitung leadership score, revenue multiplier, expense multiplier dan payroll ratio yang dibatasi kebijakan. |
| Simulation cadence | `advanceOrganizationSimulation()` memproses review organisasi setiap 21.600 detik simulasi (enam jam game). |
| CFO autonomy | CFO non-manual dapat mengusulkan/melakukan pelunasan utang berbunga tertinggi dari surplus setelah cadangan satu hari biaya operasi; tindakan dibatasi delegated capital limit dan Board approval. |
| COO/CHRO autonomy | COO/CHRO non-manual dapat melakukan satu rebalancing/hiring plan pada bisnis yang kekurangan staffing, jika income positif dan tenaga kerja berkualifikasi tersedia. |
| Workforce integration | Hiring eksekutif operasional menggunakan fungsi workforce yang ada sehingga staffing/payroll/output menggunakan ledger workforce kanonis. |
| Tests | Test organisasi mencakup role catalogue, candidate generation, appointment effects, autonomy mode, governance bounds, eligibility, KPI, workforce hire, CFO debt repayment, succession dan normalization. |

## 3. Struktur role yang saat ini ada

### Board
- Independent Director
- Board Finance Director
- Board Risk Director

### Executive
- Group CEO
- COO
- CFO
- CTO
- CHRO
- CMO
- CSO
- CAIO
- CRO
- CRIO
- CCO
- CLO
- CIO (Chief Infrastructure Officer dalam role catalogue)
- CSO · Sustainability

### Enam posisi untuk masing-masing 14 sektor
1. Sector President
2. Subsidiary CEO
3. Division Director
4. General Manager
5. Operations Manager
6. Supervisor

Total: 3 Board + 14 executive = 17 posisi inti; 14 sektor × 6 posisi = 84 posisi sektoral; total 101 posisi.

Role catalogue ini adalah source of truth. Jangan membuat katalog kedua yang menduplikasi role ID atau menghilangkan posisi yang tidak terlihat pada screenshot awal.

## 4. Perbedaan kondisi saat ini dan target

| Kapabilitas | Baseline yang diperiksa | Target |
|---|---|---|
| Candidate tier | Tidak ada field tier di `ExecutiveCandidate`; workforce candidate juga memakai atribut tersendiri tanpa tier bersama | Satu tier taxonomy 8 tingkat yang digunakan lintas recruitment |
| Rarity UI | Belum ada standar delapan warna rarity yang ditetapkan di role model | Tier color token konsisten untuk kandidat, pegawai, hierarki dan profil |
| Deployment | Appointment dan autonomy delegation tersedia; belum ditemukan lifecycle deployment eksplisit | Deployment readiness/status per posisi dan aktivasi otomatis setelah validasi |
| Default behavior | Appointment baru berstatus `assisted` | Appointment yang valid di-deploy sebagai autonomous secara default, kecuali owner memilih override |
| Executive actions | Tindakan otonom yang diperiksa terutama CFO serta COO/CHRO | Seluruh jabatan memiliki tindakan domain yang relevan, dengan batas kewenangan |
| Functional integration | Sebagian efek masih berupa multiplier/leadership score | Keputusan mengubah data operasional domain secara langsung dan terukur |
| Recruitment scope | Executive candidate pool dan workforce recruitment memakai model domain berbeda | Satu taxonomy tier/assessment, tetapi tetap memakai record dan ledger domain masing-masing |
| Decision trace | Decision log tekstual tersedia | Log keputusan terstruktur yang menghubungkan keputusan, input, approval, transaksi dan hasil |
| Coordination | Governance/Board approval tersedia pada skenario tertentu | Alur proposal, konflik, negosiasi lintas departemen dan eskalasi CEO/Board |
| Operational KPI | KPI eksekutif dasar tersedia | KPI spesifik jabatan, target, tren, dampak dan evaluasi yang konsisten |

## 5. Batasan implementasi yang harus dihormati

- `GameState.worldTime` tetap satu-satunya jam simulasi.
- `computeEconomy` tetap otoritas perhitungan pendapatan, biaya, aset dan income bisnis milik pemain.
- `state.workforce` dan modul workforce tetap sumber data assignment/headcount/employee/payroll.
- State corporate/accounting yang sudah ada tetap menjadi sumber catatan transaksi dan laporan.
- `organization` menyimpan appointment, kandidat eksekutif, governance dan histori organisasi; jangan menggunakannya sebagai pengganti employee ledger.
- Jangan membuat cash flow atau revenue dari bonus eksekutif yang tidak ditautkan ke perubahan operasional.
- Jangan mengubah navigation ID `organization` atau `workforce` hanya untuk memperkenalkan subfitur baru.

## 6. Prioritas kesenjangan

**P0 — fondasi dan keselamatan**
1. Tier taxonomy/configuration dan backfill deterministik untuk save lama.
2. Deployment lifecycle dan aturan aktivasi yang jelas.
3. Otoritas tindakan, limit anggaran, idempotency dan audit trail.
4. Penguncian integrasi pada canonical economy/workforce/accounting.

**P1 — coverage jabatan**
1. Implementasi domain actions untuk seluruh C-Suite.
2. Workforce recruitment yang dapat didelegasikan oleh CHRO.
3. Sector/subsidiary/director/manager/supervisor execution.
4. Interdepartmental request/approval workflow.

**P2 — kedalaman simulasi**
1. Talent development, retention, poaching dan succession.
2. Corporate event yang dipicu state.
3. Forecasting, crisis management, market response dan KPI trend.
4. Balancing tier odds, salary, impact, dan cost.

## 7. Catatan audit

Tidak ada kode yang diubah oleh pembuatan dokumen ini. Seluruh poin target di dokumen lain harus dibaca sebagai spesifikasi sampai implementasi dan test terpisah membuktikannya.
