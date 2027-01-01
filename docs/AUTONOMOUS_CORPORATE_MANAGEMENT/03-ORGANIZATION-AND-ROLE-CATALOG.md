# Organization & Role Catalog

## 1. Prinsip struktur

Organization & Leadership menggunakan satu role catalogue kanonis. Jabatan membentuk rantai pelaporan dan mandat. Semua role ID harus stabil untuk menjaga kompatibilitas save, appointment, log dan deep link.

Pemain adalah Owner dan Board Chair. Sampai Group CEO diangkat, pemain dapat bertindak sebagai Acting CEO. Board menjalankan oversight; Group CEO mengoordinasikan eksekutif; C-Suite memiliki domain fungsional; struktur sektoral menghubungkan strategi grup ke operasi unit bisnis.

## 2. Board of Directors — tiga kursi

| Role ID saat ini | Jabatan | Mandat |
|---|---|---|
| `independent_director` | Independent Director | Menguji kualitas keputusan, kepentingan jangka panjang dan tata kelola |
| `finance_director` | Board Finance Director | Menilai kontrol keuangan, modal, audit dan integritas laporan |
| `risk_director` | Board Risk Director | Mengawasi risiko perusahaan, ketahanan dan eksposur material |

Board tidak menjalankan operasional harian. Board menilai usulan material, mengawasi CEO, meninjau risiko dan memberi persetujuan sesuai policy. Keputusan yang memerlukan Board approval tidak boleh otomatis lolos jika quorum/majority tidak terpenuhi.

## 3. Group CEO

| Jabatan | Reporting line | Mandat |
|---|---|---|
| Group CEO | Board of Directors | Menerjemahkan strategi Owner menjadi target grup, mengoordinasikan C-Suite, menyelesaikan konflik operasional dan mengawasi kinerja portofolio |

CEO dapat mendelegasikan pekerjaan ke C-Suite, tetapi tidak boleh melewati kebijakan Owner, batas modal, reserved decisions atau keputusan yang memerlukan Board approval.

## 4. C-Suite — 13 jabatan fungsional

| Role ID | Jabatan | Domain utama | Mandat operasional |
|---|---|---|---|
| `coo` | Chief Operating Officer | Operations | Kapasitas, produksi, inventori, supply chain, utilisasi dan efisiensi |
| `cfo` | Chief Financial Officer | Finance & Treasury | Likuiditas, budgeting, cash reserve, utang, investasi dan kontrol keuangan |
| `cto` | Chief Technology Officer | Technology | Arsitektur teknologi, otomasi, reliability dan kapabilitas teknis |
| `chro` | Chief Human Resources Officer | People & Culture | Workforce planning, recruitment, training, payroll policy, engagement dan retention |
| `cmo` | Chief Marketing Officer | Marketing & Growth | Brand, campaign, demand, acquisition, retention dan marketing ROI |
| `cso` | Chief Strategy Officer | Corporate Strategy | Portfolio strategy, expansion, competitive positioning dan capital priorities |
| `caio` | Chief AI Officer | AI & Automation | Forecasting, analytics, AI-assisted decisions dan automation governance |
| `cro` | Chief Risk Officer | Enterprise Risk | Risk register, exposure monitoring, mitigation dan resilience |
| `crio` | Chief Research & Innovation Officer | Research & Innovation | R&D portfolio, product innovation, laboratories dan IP priorities |
| `cco` | Chief Commercial Officer | Commercial | Sales, pricing proposals, contract, partnership, channel dan customer value |
| `clo` | Chief Legal Officer | Legal & Compliance | Contract review, legal exposure, licensing, policy dan compliance |
| `cio` | Chief Infrastructure Officer | Infrastructure | Facilities, essential infrastructure, capacity dan resilience |
| `cso_sustainability` | Chief Sustainability Officer | Sustainability | Resource efficiency, environmental performance dan sustainable growth |

Catatan: `CIO` berarti Chief Infrastructure Officer dalam role catalogue repository saat audit, bukan Chief Information Officer. `CSO` dan `CSO Sustainability` adalah dua posisi berbeda dengan role ID berbeda.

## 5. Sector leadership — enam posisi per sektor

Untuk setiap sektor kanonis, sistem menyediakan enam lapisan:

| Lapisan | Jabatan | Reporting line | Fokus |
|---|---|---|---|
| 1 | Sector President | Group CEO / COO | Kinerja portofolio dan strategi sektor |
| 2 | Subsidiary CEO | Sector President | Kinerja anak usaha |
| 3 | Division Director | Subsidiary CEO | Anggaran dan eksekusi divisi |
| 4 | General Manager | Division Director | Target business unit dan delivery |
| 5 | Operations Manager | General Manager | Kapasitas, inventori, workforce dan aktivitas harian |
| 6 | Supervisor | Operations Manager | Shift, standar kerja, kualitas dan frontline execution |

Dengan 14 sektor kanonis, enam posisi per sektor menghasilkan 84 posisi. Role catalogue saat ini berjumlah 101 posisi termasuk 17 posisi inti.

## 6. Kontrak wajib untuk setiap role

Setiap role definition harus menjelaskan:

- Stable `roleId`, nama, layer, departemen dan reporting line.
- Prasyarat jumlah/jenis bisnis, kepemilikan sektor, jabatan induk dan kemampuan membayar.
- Mandat, ruang lingkup bisnis dan batas otoritas.
- Input state yang boleh dibaca dan output state yang boleh diubah.
- Budget authority, approval requirement dan tindakan terlarang.
- KPI primer/sekunder dan metode evaluasi.
- Modul yang menjadi owner serta modul yang menjadi dependency.
- Kandidat dengan spesialisasi yang sesuai.
- Replacement/succession behavior saat posisi kosong.

Role tidak boleh menulis state modul lain secara bebas. Setiap tindakan harus melewati fungsi domain/engine yang memiliki data tersebut.

## 7. Aturan posisi kosong

- Posisi terkunci tidak boleh menghasilkan kandidat rekrutmen seolah-olah eligible.
- Posisi eligible namun kosong tidak memberikan bonus atau tindakan jabatan.
- Parent role yang kosong mengikuti acting/reporting policy; posisi anak tidak boleh memperoleh otoritas palsu.
- Posisi yang sudah terisi tetapi tidak ter-deploy tidak menjalankan tindakan otonom.
- Kekosongan jabatan kritis memunculkan alert dan kebutuhan succession, bukan menciptakan pejabat otomatis tanpa biaya.
- Satu kandidat/appointment tidak boleh menempati dua kursi aktif secara bersamaan kecuali aturan acting assignment secara eksplisit mengizinkan dan tercatat.

## 8. Aturan delegasi

COO, CFO dan fungsi C-Suite lain dapat mendelegasikan ke Sector President, Subsidiary CEO, Director, General Manager, Operations Manager dan Supervisor. Delegasi harus mempunyai scope, effective period, budget cap dan audit trail. Delegasi tidak memperluas otoritas melampaui batas pemberi mandat.
