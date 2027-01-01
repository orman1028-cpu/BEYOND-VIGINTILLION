# Cross-Module Integration & Causality

## 1. Aturan integrasi

Setiap eksekutif memiliki domain owner dan dependency. Eksekutif mengirim command/proposal ke engine domain terkait; hanya domain owner yang berhak memvalidasi dan mengubah state miliknya. Hindari direct mutation terhadap state modul lain.

Satu keputusan boleh menghasilkan beberapa konsekuensi, tetapi setiap konsekuensi harus melewati API/fungsi domain kanonis dan dapat ditelusuri ke keputusan asal.

## 2. Matriks tanggung jawab

| Jabatan | Modul utama yang dikelola | Modul pendukung / dependency | Contoh aktivitas otonom |
|---|---|---|---|
| Board | Organization, Governance, Risk, Finance oversight | Accounting, Corporate, Strategy | Review keputusan material, voting, risk oversight, evaluasi CEO |
| Group CEO | Business Empire, Organization, Strategy | Semua C-Suite dan business units | Menetapkan target, menyusun prioritas, koordinasi konflik dan eskalasi |
| COO | Operations, Restaurant, Industry, Supply Chain | Workforce, Inventory, Finance | Rebalance kapasitas, prioritas produksi, procurement/stock planning, operational recovery |
| CFO | Finance, Corporate, Accounting, Treasury | Operations, Investment, Risk | Cash forecast, budget allocation, reserve control, debt review dan investment gate |
| CTO | Technology, Infrastructure, Automation | Operations, R&D, CAIO | Reliability review, automation roadmap, technology capacity dan maintenance planning |
| CHRO | Workforce Management, Recruitment, Payroll policy | COO, Finance, Legal | Headcount planning, sourcing, hiring, scheduling, training, retention dan succession |
| CMO | Marketing, Brand, Demand | CCO, COO, Finance, CAIO | Campaign allocation, demand forecast, customer acquisition/retention |
| CSO | Corporate Strategy, Competitive Intelligence, Expansion | CEO, CFO, CMO, COO | Portfolio analysis, opportunity screening dan expansion proposal |
| CAIO | AI Intelligence, Analytics, Forecasting | Semua domain data, CTO | Demand/workforce/finance forecast dan anomaly detection |
| CRO | Enterprise Risk, Risk Register, Resilience | CFO, COO, CLO, CTO | Monitor exposure, stress test, mitigation dan early warning |
| CRIO | Research & Development, Innovation | CTO, CFO, CSO, business units | Prioritas R&D, experiment portfolio, product/technology roadmap |
| CCO | Commercial, Sales, Partnership, Distribution | CMO, COO, CFO, Legal | Pricing/contract proposal, channel allocation, sales pipeline dan partner management |
| CLO | Legal, Contract, Compliance | CCO, CRO, CHRO, Board | Contract review, obligation check dan compliance escalation |
| CIO | Essential Infrastructure, Facilities | COO, CTO, CFO, CRO | Capacity planning, reliability dan infrastructure investment proposal |
| CSO Sustainability | Sustainability, Resource Efficiency | COO, CIO, CRO, CRIO | Energy/material efficiency, environmental impact dan sustainability program |
| Sector President | Business Empire sector portfolio | COO, CSO, CFO | Sector target, unit performance, cross-company allocation |
| Subsidiary CEO | Subsidiary business units | Sector President, CFO, COO, CHRO | Anak usaha, budget, staffing dan operating plan |
| Division Director | Division operations | Subsidiary CEO, functional C-Suite | Divisional budget dan execution coordination |
| General Manager | Business-unit management | Director, COO, CHRO, CCO | Unit target, staffing plan, quality dan delivery |
| Operations Manager | Daily operations | GM, COO, CHRO, supply chain | Shift, staffing, inventory, capacity dan maintenance coordination |
| Supervisor | Frontline execution | Operations Manager, workforce | Attendance, shift discipline, quality checks dan issue escalation |

## 3. Causal chain yang wajib berfungsi

### A. Marketing → Demand → Operations → Workforce → Finance
1. CMO mengalokasikan campaign berdasarkan demand forecast.
2. Campaign mengubah demand/customer acquisition melalui engine bisnis yang relevan.
3. COO membandingkan demand dengan kapasitas.
4. CHRO menilai kebutuhan tenaga kerja dan jadwal.
5. CFO memastikan anggaran, working capital dan payroll terjangkau.
6. CCO mengelola penjualan/kontrak dan customer fulfillment.
7. Pendapatan, biaya, kapasitas, backlog dan customer outcome dihitung oleh modul kanonis.

Jika capacity/staff tidak cukup, demand tidak boleh otomatis berubah menjadi revenue penuh. Kehilangan penjualan, keterlambatan atau penurunan kepuasan harus muncul melalui mekanisme bisnis yang sudah ada.

### B. Finance → Maintenance → Downtime → Commercial
1. CFO memotong atau mengatur ulang budget maintenance.
2. COO/CTO menilai konsekuensi terhadap kondisi fasilitas dan availability.
3. Jika maintenance ditunda, risk/downtime exposure dapat meningkat sesuai model aset yang tersedia.
4. Kapasitas operasi berkurang.
5. CCO harus menyesuaikan delivery dan kontrak.
6. CFO melihat dampak biaya, cash flow dan profit.

### C. Workforce → Productivity → Quality → Demand
1. CHRO menentukan recruitment, training dan retention policy.
2. Workforce engine memperbarui employee/candidate/contract/payroll data.
3. Kompetensi, coverage, fatigue, satisfaction dan absensi memengaruhi operational capacity.
4. COO mengatur produksi dan service level.
5. Customer experience, defects, lead time dan retention memengaruhi demand/brand apabila domain model mendukung.

### D. R&D → Technology → Cost/Quality → Competitive Position
1. CRIO memprioritaskan portfolio penelitian.
2. CTO menilai feasibility, integration cost dan technical capacity.
3. CFO menyetujui anggaran sesuai batas.
4. Research engine menjalankan progress/cost.
5. Hasil riset baru dapat memengaruhi produktivitas, kualitas, produk atau biaya setelah milestone tercapai.

## 4. Contract antar-modul

Setiap integrasi harus mendefinisikan:
- Event/command yang diterima.
- Input metrics yang dibutuhkan.
- Validasi domain owner.
- Output state yang boleh berubah.
- Cost/revenue/asset effects.
- Failure response dan rollback.
- Idempotency key dan simulation period.
- KPI yang menerima dampak.

Contoh: `CFO -> Operations budget proposal` bukan perintah untuk CFO mengubah inventory atau produksi secara langsung. Finance memutuskan budget; Operations memutuskan bagaimana memakai kapasitas dan sumber daya yang disetujui.

## 5. Domain ownership

| Data | Domain owner |
|---|---|
| Player business revenue, expenses, assets, income | Economy/business engine |
| Production, inventory, supply-chain state | Operations/industry/supply-chain engines |
| Employee, contract, attendance, leave, payroll | Workforce engines |
| Executive appointment, governance, succession | Organization engine |
| Cash, debt, treasury and corporate finance | Existing corporate/finance state and engine |
| Accounting journal | Existing accounting/corporate ledger |
| Market conditions, simulated securities and trades | Existing market engines |
| Simulation timestamp | `GameState.worldTime` |

Jabatan boleh memengaruhi domain melalui public engine function, tidak boleh membuat projection paralel sebagai source of truth.

## 6. Anti-pattern yang dilarang

- Semua eksekutif memberi bonus revenue yang sama tanpa tindakan domain.
- CMO menghasilkan revenue secara langsung tanpa demand, kapasitas dan fulfillment.
- CHRO merekrut pegawai ke tabel/array baru yang tidak dibaca workforce engine.
- CFO mengubah cash atau debt tanpa posting transaksi kanonis.
- COO meningkatkan produksi dengan mengabaikan inventory, staffing dan kapasitas.
- Event krisis acak yang tidak terkait metrik atau riwayat.
- Dua eksekutif mengubah satu state tanpa koordinasi, idempotency dan authority check.
