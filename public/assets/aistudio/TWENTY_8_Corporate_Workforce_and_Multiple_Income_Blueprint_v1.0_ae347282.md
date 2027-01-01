---
title: "TWENTY 8 — Corporate Workforce & Multiple Income Policy"
project: "Beyond Vigintillion"
version: "1.0 — Baseline Design Blueprint"
date: "2027-01-01"
status: "Proposed Canonical Design — Menunggu ratifikasi pemilik produk"
source: "TWENTY_8_Corporate_Workforce_and_Multiple_Income_Blueprint_v1.0.docx"
conversion: "Faithful Markdown conversion with separate editorial analysis appendix"
---

# BEYOND VIGINTILLION

## TWENTY 8

# CORPORATE WORKFORCE & MULTIPLE INCOME POLICY

*Blueprint end-to-end untuk hubungan kerja, kompensasi, kepemilikan bisnis pribadi, restoran, dan pengakhiran hubungan kerja.*

> **DOKUMEN DESAIN PRODUK & TATA KELOLA**  
> Bukan kebijakan resmi Google dan bukan pendapat hukum. Benchmark Google bersumber dari materi publik; ketentuan implementasi TWENTY 8 adalah rancangan produk.

## Metadata Dokumen

| Field | Detail |
|---|---|
| Dokumen | Corporate Workforce & Multiple Income Policy |
| Versi | 1.0 — Baseline Design Blueprint |
| Tanggal | 1 Januari 2027 |
| Status | Proposed Canonical Design — Menunggu ratifikasi pemilik produk |

## Daftar Isi

- [RINGKASAN EKSEKUTIF](#ringkasan-eksekutif)
  - [Keputusan inti yang direkomendasikan](#keputusan-inti-yang-direkomendasikan)
  - [Status keputusan](#status-keputusan)
- [1. BENCHMARK PERUSAHAAN TEKNOLOGI — GOOGLE](#1-benchmark-perusahaan-teknologi-google)
  - [1.1 Etika dan konflik kepentingan](#11-etika-dan-konflik-kepentingan)
  - [1.2 Kompensasi dan peninjauan gaji](#12-kompensasi-dan-peninjauan-gaji)
  - [1.3 Jam kerja dan posisi operasional](#13-jam-kerja-dan-posisi-operasional)
- [2. TUJUAN, RUANG LINGKUP, DAN PRINSIP KANONIS](#2-tujuan-ruang-lingkup-dan-prinsip-kanonis)
  - [2.1 Tujuan](#21-tujuan)
  - [2.2 Ruang lingkup](#22-ruang-lingkup)
  - [2.3 Prinsip kanonis](#23-prinsip-kanonis)
- [3. ARSITEKTUR HUBUNGAN KERJA DAN SIKLUS KARYAWAN](#3-arsitektur-hubungan-kerja-dan-siklus-karyawan)
  - [3.1 Jenis hubungan kerja](#31-jenis-hubungan-kerja)
  - [3.2 Tahapan employee lifecycle](#32-tahapan-employee-lifecycle)
- [4. JAM KERJA, JADWAL, SHIFT, PRESENSI, DAN LEMBUR](#4-jam-kerja-jadwal-shift-presensi-dan-lembur)
  - [4.1 Baseline jam kerja Indonesia](#41-baseline-jam-kerja-indonesia)
  - [4.2 Model waktu kerja per job family](#42-model-waktu-kerja-per-job-family)
  - [4.3 Pola shift dan handover](#43-pola-shift-dan-handover)
  - [4.4 Presensi dan pencatatan waktu](#44-presensi-dan-pencatatan-waktu)
  - [4.5 Lembur](#45-lembur)
- [5. KOMPENSASI, STRUKTUR GAJI, PAYROLL, DAN MANFAAT](#5-kompensasi-struktur-gaji-payroll-dan-manfaat)
  - [5.1 Arsitektur total compensation](#51-arsitektur-total-compensation)
  - [5.2 Struktur dan skala upah](#52-struktur-dan-skala-upah)
  - [5.3 Formula payroll](#53-formula-payroll)
  - [5.4 Siklus payroll bulanan](#54-siklus-payroll-bulanan)
  - [5.5 Bonus, equity, dan kenaikan gaji](#55-bonus-equity-dan-kenaikan-gaji)
- [6. CUTI, IZIN, KESEJAHTERAAN, DAN KESELAMATAN KERJA](#6-cuti-izin-kesejahteraan-dan-keselamatan-kerja)
  - [6.1 Hak istirahat dan cuti sebagai baseline Indonesia](#61-hak-istirahat-dan-cuti-sebagai-baseline-indonesia)
  - [6.2 Alur pengajuan cuti](#62-alur-pengajuan-cuti)
  - [6.3 Kesejahteraan dan K3](#63-kesejahteraan-dan-k3)
- [7. MANAJEMEN KINERJA, PROMOSI, DAN PENGEMBANGAN KARIER](#7-manajemen-kinerja-promosi-dan-pengembangan-karier)
  - [7.1 Scorecard kinerja](#71-scorecard-kinerja)
  - [7.2 Ritme evaluasi](#72-ritme-evaluasi)
  - [7.3 Jenjang karier](#73-jenjang-karier)
- [8. PEKERJAAN LUAR, KEPEMILIKAN BISNIS, DAN KONFLIK KEPENTINGAN](#8-pekerjaan-luar-kepemilikan-bisnis-dan-konflik-kepentingan)
  - [8.1 Kebijakan inti](#81-kebijakan-inti)
  - [8.2 Klasifikasi risiko bisnis sampingan](#82-klasifikasi-risiko-bisnis-sampingan)
  - [8.3 Faktor pemeriksaan konflik](#83-faktor-pemeriksaan-konflik)
  - [8.4 Prosedur disclosure dan review](#84-prosedur-disclosure-dan-review)
  - [8.5 Contoh kasus restoran](#85-contoh-kasus-restoran)
- [9. MODEL PENDAPATAN GANDA DAN AKUNTANSI RESTORAN](#9-model-pendapatan-ganda-dan-akuntansi-restoran)
  - [9.1 Satu pemain, beberapa entitas ekonomi](#91-satu-pemain-beberapa-entitas-ekonomi)
  - [9.2 Omzet bukan penghasilan pemilik](#92-omzet-bukan-penghasilan-pemilik)
  - [9.3 Alur keuangan restoran](#93-alur-keuangan-restoran)
  - [9.4 Pemisahan gaji dan keuntungan restoran](#94-pemisahan-gaji-dan-keuntungan-restoran)
  - [9.5 Tiga mode operasional restoran](#95-tiga-mode-operasional-restoran)
- [10. PENGUNDURAN DIRI, PENGAKHIRAN KONTRAK, DAN OFFBOARDING](#10-pengunduran-diri-pengakhiran-kontrak-dan-offboarding)
  - [10.1 Tiga skenario keluar](#101-tiga-skenario-keluar)
  - [10.2 Aturan resign untuk hubungan kerja di Indonesia](#102-aturan-resign-untuk-hubungan-kerja-di-indonesia)
  - [10.3 Risiko khusus PKWT](#103-risiko-khusus-pkwt)
  - [10.4 Hak akhir untuk resign yang memenuhi syarat](#104-hak-akhir-untuk-resign-yang-memenuhi-syarat)
  - [10.5 Offboarding checklist](#105-offboarding-checklist)
- [11. TATA KELOLA, PERAN, DAN ALUR OPERASIONAL HR](#11-tata-kelola-peran-dan-alur-operasional-hr)
  - [11.1 Peran dan tanggung jawab](#111-peran-dan-tanggung-jawab)
  - [11.2 Approval matrix ringkas](#112-approval-matrix-ringkas)
  - [11.3 Kebijakan disiplin dan pengaduan](#113-kebijakan-disiplin-dan-pengaduan)
- [12. ARSITEKTUR SISTEM DAN KONTRAK DATA BEYOND VIGINTILLION](#12-arsitektur-sistem-dan-kontrak-data-beyond-vigintillion)
  - [12.1 Batas domain](#121-batas-domain)
  - [12.2 Model relasi konseptual](#122-model-relasi-konseptual)
  - [12.3 Prinsip data dan integritas](#123-prinsip-data-dan-integritas)
  - [12.4 State machine utama](#124-state-machine-utama)
  - [12.5 Kontrak ledger dan sumber uang](#125-kontrak-ledger-dan-sumber-uang)
- [13. SKENARIO UJI END-TO-END DAN KRITERIA PENERIMAAN](#13-skenario-uji-end-to-end-dan-kriteria-penerimaan)
  - [13.1 Kasus A — Karyawan TWENTY 8 sekaligus pemilik restoran](#131-kasus-a-karyawan-twenty-8-sekaligus-pemilik-restoran)
  - [13.2 Kasus B — Restoran menjadi pemasok employer](#132-kasus-b-restoran-menjadi-pemasok-employer)
  - [13.3 Kasus C — Resign pada hari pertama](#133-kasus-c-resign-pada-hari-pertama)
  - [13.4 Kasus D — Lembur operasional](#134-kasus-d-lembur-operasional)
  - [13.5 Kriteria penerimaan sistem](#135-kriteria-penerimaan-sistem)
- [14. ROADMAP IMPLEMENTASI, RISIKO, DAN PENGENDALIAN](#14-roadmap-implementasi-risiko-dan-pengendalian)
  - [14.1 Tahapan implementasi](#141-tahapan-implementasi)
  - [14.2 Risiko utama](#142-risiko-utama)
  - [14.3 Indikator pemantauan](#143-indikator-pemantauan)
- [CATATAN HUKUM DAN ASUMSI YURISDIKSI](#catatan-hukum-dan-asumsi-yurisdiksi)
- [LAMPIRAN A — DAFTAR PERIKSA OFFER DAN KONTRAK KERJA](#lampiran-a-daftar-periksa-offer-dan-kontrak-kerja)
- [LAMPIRAN B — FORMULIR DECLARATION OF OUTSIDE BUSINESS](#lampiran-b-formulir-declaration-of-outside-business)
- [LAMPIRAN C — FORMULIR PENGUNDURAN DIRI](#lampiran-c-formulir-pengunduran-diri)
- [LAMPIRAN D — GLOSARIUM](#lampiran-d-glosarium)
- [LAMPIRAN E — SUMBER RESMI DAN REFERENSI](#lampiran-e-sumber-resmi-dan-referensi)
  - [Peta pasal UU 27/2026 yang dirujuk](#peta-pasal-uu-272026-yang-dirujuk)

# KONTROL DOKUMEN

| Elemen | Keterangan |
| --- | --- |
| Nama dokumen | TWENTY 8 — Corporate Workforce & Multiple Income Policy |
| Pemilik desain | Beyond Vigintillion Product / Economic Systems Design |
| Versi | 1.0 |
| Tanggal acuan | 1 Januari 2027 |
| Status | Proposed Canonical Design; belum menjadi aturan operasional sampai disahkan |
| Cakupan | Siklus karyawan, payroll, waktu kerja, cuti, kinerja, bisnis sampingan, restoran, akuntansi, resign, offboarding, dan arsitektur sistem |
| Bahasa otoritatif | Bahasa Indonesia; istilah Inggris dipertahankan jika merupakan nama standar modul atau istilah industri |

CARA MEMBACA DOKUMEN  
Dokumen membedakan tiga lapisan: (1) praktik publik yang dapat diverifikasi dari perusahaan nyata, (2) kewajiban hukum yang berlaku untuk hubungan kerja di Indonesia, dan (3) kebijakan desain yang direkomendasikan untuk TWENTY 8. Ketiganya tidak boleh dicampur.

# RINGKASAN EKSEKUTIF

TWENTY 8 dirancang sebagai perusahaan simulasi dengan hubungan kerja yang memiliki struktur nyata: kontrak, jabatan, jadwal, presensi, cuti, penggajian, evaluasi, promosi, deklarasi kepentingan, dan proses keluar. Pemain tidak hanya menjalankan aktivitas untuk memperoleh hadiah; pemain berpartisipasi dalam sistem ketenagakerjaan dan ekonomi yang konsisten.

Keputusan desain yang menjadi dasar dokumen ini adalah bahwa pekerjaan dan kewirausahaan merupakan dua jalur ekonomi yang dapat berjalan bersamaan. Pemain dapat tetap bekerja di TWENTY 8 sambil memiliki restoran, properti, investasi, atau usaha lain, sepanjang tidak melanggar kewajiban kontrak, kebijakan konflik kepentingan, maupun batas waktu dan keselamatan kerja.

## Keputusan inti yang direkomendasikan

| Area | Baseline rancangan TWENTY 8 |
| --- | --- |
| Waktu kerja standar | 40 jam per minggu; pola default 5 hari × 8 jam kerja efektif; dua hari istirahat mingguan. |
| Model kerja | Role-based: fixed, flexible, hybrid, shift tetap, atau shift rotasi sesuai kebutuhan posisi. |
| Payroll | Bulanan sebagai siklus default; tanggal bayar, cut-off, dan komponen harus tercantum dalam kontrak/kebijakan. |
| Kompensasi | Base salary + tunjangan tetap/variabel + lembur + bonus sesuai program + manfaat; equity hanya untuk posisi/program yang memenuhi syarat. |
| Evaluasi | Check-in kinerja berkelanjutan; review formal triwulanan; review kompensasi sekurang-kurangnya tahunan sebagai kebijakan desain. |
| Cuti | Memenuhi minimum hukum yang berlaku; sistem memisahkan saldo, accrual, pengajuan, persetujuan, dan riwayat. |
| Bisnis pribadi | Diperbolehkan melalui pemeriksaan konflik kepentingan; tidak menghapus komitmen kerja dan tidak mencampur rekening. |
| Resign | Pengajuan dapat dilakukan kapan pun; tanggal efektif dan konsekuensi mengikuti jenis kontrak, notice, dan kesepakatan yang sah. |
| Akuntansi | Gaji dibukukan sebagai beban perusahaan; omzet restoran tetap milik entitas bisnis sampai laba dibagikan secara sah. |

PRINSIP EKONOMI GLOBAL  
Tidak ada uang yang dibuat dari tombol presensi, achievement, atau bonus gameplay. Gaji, bonus, dan distribusi laba harus memiliki sumber dana, otorisasi, dan pencatatan ledger yang sah. Reward kinerja dapat menjadi pemicu penilaian, tetapi bukan mekanisme pencetakan uang.

## Status keputusan

Angka 40 jam/minggu, payroll bulanan, review triwulanan, dan komposisi kompensasi merupakan baseline rancangan yang direkomendasikan, bukan pilihan final yang sudah diratifikasi. Setiap angka gaji, rentang salary band, target bonus, biaya cuti, dan batas promosi perlu ditetapkan dalam parameter ekonomi dan disesuaikan dengan yurisdiksi simulasi.

# 1. BENCHMARK PERUSAHAAN TEKNOLOGI — GOOGLE

Google/Alphabet dipakai sebagai referensi utama karena memiliki materi publik tentang etika kerja, konflik kepentingan, kompensasi, serta lowongan pekerjaan operasional. Benchmark ini bukan klaim bahwa semua kebijakan internal Google terbuka bagi publik, dan bukan salinan Employee Handbook internal.

## 1.1 Etika dan konflik kepentingan

Alphabet Code of Conduct menyatakan bahwa karyawan Alphabet dan entitas yang dikendalikan harus menghindari konflik kepentingan maupun keadaan yang secara wajar menimbulkan kesan konflik. Dokumen tersebut juga menyatakan bahwa Code berlaku bagi kontraktor, konsultan, dan extended workforce ketika menjalankan pekerjaan atau layanan untuk Alphabet. Pekerja pada anak perusahaan diminta mengikuti kode pemberi kerjanya jika tersedia.

- Konflik bukan hanya keadaan ketika kerugian sudah terjadi; persepsi yang wajar bahwa kepentingan pribadi dapat memengaruhi keputusan profesional juga harus dinilai.

- Bisnis sampingan perlu diperiksa berdasarkan hubungan bisnis, kompetisi, penggunaan informasi/alat perusahaan, serta kewenangan karyawan terhadap transaksi yang melibatkan perusahaan.

- Karyawan tidak boleh menggunakan kesempatan bisnis yang diperoleh melalui pekerjaannya untuk kepentingan pribadi tanpa mengikuti aturan dan persetujuan yang berlaku.

Penerapan untuk TWENTY 8: kepemilikan restoran yang tidak bersaing dengan perusahaan tempat pemain bekerja dapat diizinkan. Namun, restoran yang menjadi pemasok, pelanggan, mitra, atau pihak yang dipilih oleh karyawan dalam proses pengadaan memerlukan peninjauan konflik kepentingan.

## 1.2 Kompensasi dan peninjauan gaji

Materi publik Google tentang annual compensation planning menjelaskan bahwa proses tahunan mempertimbangkan salary, bonus, dan equity refresh. Model rekomendasi mempertimbangkan kinerja, lokasi, dan peran; manajer dapat melakukan penyesuaian dengan alasan; penyesuaian ditinjau oleh manajer yang lebih tinggi serta HR/Compensation; dan analisis pay equity dilakukan sebelum keputusan akhir.

| Elemen benchmark | Makna untuk desain TWENTY 8 |
| --- | --- |
| Salary / base pay | Pendapatan dasar yang stabil; ditentukan dengan job family, level, lokasi pasar, kompetensi, dan pengalaman. |
| Performance bonus | Komponen variabel yang mengikuti syarat program dan hasil; bukan hak tanpa syarat kecuali dijanjikan secara kontraktual. |
| Equity / share awards | Instrumen jangka panjang dan non-tunai; hanya jika program, grant, vesting, serta syaratnya berlaku. |
| Review berjenjang | Perubahan gaji memerlukan alasan, pengawasan, dan pemeriksaan kesetaraan. |
| Pay equity | Perusahaan perlu memeriksa kesetaraan upah untuk pekerjaan dengan nilai setara dan menyelidiki perbedaan yang tidak dapat dijelaskan. |

## 1.3 Jam kerja dan posisi operasional

Lowongan Google untuk Data Center Operations Manager – Third Shift di Kansas City, Amerika Serikat, memberi contoh bahwa pekerjaan operasional tertentu dapat mensyaratkan jam nonstandar, malam, akhir pekan, hari libur, dan jadwal shift. Lowongan tersebut mencantumkan shift 23.00–07.30 untuk jabatan itu. Contoh ini hanya berlaku untuk lowongan dan lokasi tersebut; bukan standar seluruh karyawan Google.

Kesimpulan benchmark: jam kerja, gaji, bonus, dan equity harus dibaca berdasarkan jabatan, lokasi, level, serta dokumen penawaran/kontrak spesifik. Jangan menyimpulkan seluruh karyawan Google bekerja 09.00–18.00 atau menerima equity.

PENTING — IDENTIFIKASI PEMBERI KERJA  
Seseorang dapat bekerja di lokasi atau lingkungan Google tetapi secara hukum dipekerjakan oleh vendor, staffing agency, atau perusahaan jasa. Periksa nama entitas pemberi kerja pada offer letter dan kontrak, pihak yang membayar upah, serta pihak yang bertanggung jawab atas HR. Status akses ke kantor Google saja tidak membuktikan hubungan kerja langsung dengan Google.

# 2. TUJUAN, RUANG LINGKUP, DAN PRINSIP KANONIS

## 2.1 Tujuan

- Membangun sistem ketenagakerjaan yang konsisten, transparan, dan dapat diaudit.

- Memberikan kebebasan karier tanpa membuat pemain terperangkap di satu jalur pendapatan.

- Menghubungkan tenaga kerja, operasi perusahaan, kompensasi, dan akuntansi ke ekonomi simulasi yang deterministik.

- Menjadikan perusahaan dalam game memiliki biaya tenaga kerja dan tanggung jawab operasional yang nyata.

## 2.2 Ruang lingkup

Kebijakan ini mencakup seluruh karyawan fiktif TWENTY 8, termasuk pekerja tetap, pekerja kontrak, pekerja shift, tenaga operasional, supervisor, manajer, dan eksekutif. Kebijakan juga mengatur hubungan antara status pekerjaan pemain dan bisnis pribadi yang dimiliki pemain.

Kebijakan ini bukan aturan HR bagi Google atau perusahaan nyata mana pun. Untuk hubungan kerja di Indonesia, rujukan hukum yang digunakan adalah UU Nomor 27 Tahun 2026 tentang Pelindungan Ketenagakerjaan dan peraturan pelaksanaan yang masih berlaku sepanjang tidak bertentangan. Untuk simulasi lintas negara, setiap negara memerlukan aturan yurisdiksi tersendiri.

## 2.3 Prinsip kanonis

| Prinsip | Ketentuan |
| --- | --- |
| Employee First | Pekerja memiliki kontrak, hak, kewajiban, informasi kompensasi, serta akses proses pengaduan. |
| Performance Based | Kinerja dinilai dari hasil, kualitas, keselamatan, kompetensi, kolaborasi, dan perilaku; bukan kehadiran semata. |
| Contract Clarity | Jenis hubungan kerja, job scope, jam kerja, gaji, masa berlaku, notice, dan benefits harus terdokumentasi. |
| Multiple Income | Status karyawan tidak otomatis melarang kepemilikan aset atau bisnis lain. |
| Conflict Control | Konflik aktual, potensial, atau yang tampak nyata wajib dinilai dan ditangani. |
| Financial Separation | Rekening, buku besar, aset, biaya, pajak, pendapatan, dan distribusi setiap entitas harus terpisah. |
| No Reward Minting | Reward gameplay tidak mencetak uang; semua pembayaran harus didukung sumber dana dan ledger. |
| Auditability | Setiap perubahan jadwal, cuti, payroll, promosi, bonus, dan resign memiliki jejak audit. |
| Offline Resilience | Aksi kerja dan cache lokal dapat beroperasi offline; transaksi keuangan otoritatif disinkronkan secara idempoten saat online. |

# 3. ARSITEKTUR HUBUNGAN KERJA DAN SIKLUS KARYAWAN

## 3.1 Jenis hubungan kerja

| Jenis | Karakteristik desain | Kontrol utama |
| --- | --- | --- |
| PKWTT / indefinite | Hubungan kerja tanpa batas waktu tertentu; dapat memiliki masa percobaan sesuai syarat hukum dan kontrak. | Kontrak/letter of appointment, job level, probation, benefits, termination rules. |
| PKWT / fixed-term | Hanya untuk pekerjaan yang memenuhi karakter sementara/tertentu; tidak untuk pekerjaan yang bersifat tetap. | Tanggal mulai/akhir, alasan penggunaan, pencatatan, kompensasi akhir, larangan probation. |
| Vendor / outsourcing | Pekerja memiliki pemberi kerja vendor; pekerjaan dilakukan untuk/di lokasi perusahaan pengguna. | Nama employer, service agreement, pembagian tanggung jawab, akses dan standar perilaku. |
| Temporary / agency | Penempatan untuk kebutuhan terbatas melalui lembaga/perusahaan penyedia. | Durasi, pihak pembayar, status asuransi/benefits, dan jalur pengaduan. |
| Independent contractor | Kontrak jasa/hasil, bukan otomatis hubungan kerja karyawan. | Scope dan deliverables; hindari mengklasifikasi karyawan sebagai kontraktor hanya untuk menghindari hak kerja. |

UU 27/2026 membedakan PKWT dan PKWTT. PKWT hanya dapat digunakan untuk pekerjaan tertentu yang sifatnya sementara/tertentu; PKWT tidak dapat digunakan untuk pekerjaan yang bersifat tetap. PKWT tidak boleh mensyaratkan masa percobaan. Untuk PKWTT, masa percobaan dapat disyaratkan paling lama tiga bulan dan harus dicantumkan; bila tidak dicantumkan, masa percobaan dianggap tidak ada. Lihat Pasal 86–92 UU 27/2026.

## 3.2 Tahapan employee lifecycle

| Tahap | Peristiwa | Output sistem |
| --- | --- | --- |
| Recruitment | Requisition, vacancy, screening, interview, decision. | Candidate ID, job requisition, hiring decision. |
| Offer | Penawaran jabatan dan kompensasi. | Offer, salary components, start date, conditions. |
| Preboarding | Penerimaan offer, verifikasi, dokumen. | Offer ACCEPTED; employee tetap PREHIRE sampai tanggal mulai kerja efektif. |
| Onboarding | Pembuatan profil, akses, jadwal, orientasi. | Employee ID, contract, team, manager, roster. |
| Employment | Presensi, tugas, cuti, payroll, review. | Time records, leave ledger, payslip, performance records. |
| Career movement | Promosi, mutasi, perubahan level/kompensasi. | Effective-dated job and salary history. |
| Separation | Withdrawal sebelum start date, resignation setelah mulai, kontrak berakhir, atau termination. | Exit case, final payroll, asset clearance, access closure. |

# 4. JAM KERJA, JADWAL, SHIFT, PRESENSI, DAN LEMBUR

## 4.1 Baseline jam kerja Indonesia

UU Nomor 27 Tahun 2026 Pasal 115 menetapkan pola waktu kerja normal: 7 jam dalam satu hari dan 40 jam dalam satu minggu untuk enam hari kerja, atau 8 jam dalam satu hari dan 40 jam dalam satu minggu untuk lima hari kerja. Ketentuan untuk sektor/pekerjaan tertentu dapat berbeda dan pelaksanaan jam kerja perusahaan diatur di perjanjian kerja, peraturan perusahaan, atau perjanjian kerja bersama.

| Pola | Batas normal | Istirahat mingguan |
| --- | --- | --- |
| 5 hari kerja | 8 jam kerja per hari; 40 jam per minggu. | 2 hari. |
| 6 hari kerja | 7 jam per hari dan 40 jam per minggu; jadwal harus mengatur total mingguan sesuai undang-undang. | 1 hari. |

Istirahat antara jam kerja minimal 30 menit setelah bekerja empat jam terus-menerus dan tidak dihitung sebagai jam kerja. Contoh desain roster: 09.00–18.00 dengan satu jam istirahat menghasilkan delapan jam kerja efektif. Contoh ini merupakan jadwal simulasi, bukan satu-satunya pola yang sah.

## 4.2 Model waktu kerja per job family

| Job family | Model default | Contoh kontrol |
| --- | --- | --- |
| Corporate / administrative | Fixed atau flexible; dapat hybrid bila job scope memungkinkan. | Core hours, deliverables, meeting windows. |
| Engineering / knowledge work | Flexible atau hybrid sesuai kebijakan tim. | Sprint commitments, incident rota bila dibutuhkan. |
| Data center / critical operations | Shift tetap atau shift rotasi; dapat mencakup malam/akhir pekan/libur. | Roster, handover, fatigue checks, coverage. |
| Customer operations | Shift terjadwal sesuai jam layanan. | Queue coverage, break scheduling, staffing ratio. |
| Field / facilities | Shift atau jadwal berbasis lokasi dan pekerjaan. | Safety briefing, location assignment, travel controls. |

## 4.3 Pola shift dan handover

- Fixed shift: karyawan mengikuti shift yang relatif tetap untuk periode roster.

- Rotating shift: shift berubah mengikuti rotasi yang diumumkan lebih awal dan memperhatikan waktu pemulihan.

- Night shift: memiliki kontrol keselamatan, akses transportasi, penerangan, keamanan, konsumsi, dan pemeriksaan kelelahan.

- Handover: status pekerjaan, insiden terbuka, aset, backlog, dan risiko diserahterimakan dengan catatan digital.

UU 27/2026 juga menetapkan ketentuan perlindungan khusus untuk pekerja perempuan yang bekerja pukul 23.00–07.00, termasuk makanan/minuman bergizi, antar-jemput, serta keamanan dan keselamatan. Aturan lebih rinci mengikuti peraturan pelaksana.

## 4.4 Presensi dan pencatatan waktu

Presensi menjadi alat pencatat waktu dan verifikasi, bukan satu-satunya ukuran kinerja. Data minimum: employee ID, shift ID, planned start/end, actual check-in/out, break records, location/premise where relevant, exception reason, manager approval, and audit trail.

- Keterlambatan, lupa presensi, perjalanan dinas, kerja remote, sakit, dan gangguan sistem memiliki kode pengecualian yang berbeda.

- Karyawan tidak boleh mengubah waktu kerja sendiri tanpa jejak audit; koreksi memerlukan alasan dan otorisasi.

- Presensi offline disimpan lokal dengan idempotency key, lalu disinkronkan ketika koneksi pulih; konflik waktu diselesaikan oleh aturan server yang transparan.

## 4.5 Lembur

UU 27/2026 Pasal 116 mensyaratkan persetujuan pekerja serta perintah pemberi kerja secara tertulis dan/atau digital. Batas umum lembur adalah paling lama empat jam dalam satu hari dan 18 jam dalam satu minggu, dengan pengecualian tertentu untuk sektor/pekerjaan yang diatur khusus. Lembur wajib dibayar.

| Komponen | Aturan umum UU 27/2026 |
| --- | --- |
| Jam lembur pertama | 1,5 × upah sejam. |
| Jam lembur berikutnya | 2 × upah sejam. |
| Dasar upah sejam | (Upah pokok + tunjangan tetap) ÷ 173. |
| Hari istirahat / libur resmi | Gunakan aturan perhitungan tersendiri sesuai pola kerja dan ketentuan hukum; jangan menerapkan tarif hari kerja biasa secara otomatis. |

ATURAN SISTEM  
Overtime Pay merupakan komponen payroll yang wajib didanai perusahaan. Performance Points, streak, presensi tepat waktu, atau achievement tidak menggantikan upah lembur dan tidak boleh membuat klaim bahwa lembur sudah dibayar sebelum transaksi payroll berhasil.

# 5. KOMPENSASI, STRUKTUR GAJI, PAYROLL, DAN MANFAAT

## 5.1 Arsitektur total compensation

| Komponen | Sifat | Aturan desain TWENTY 8 |
| --- | --- | --- |
| Base Salary | Tetap | Mengacu ke job family, level, lokasi ekonomi, kompetensi, dan salary band. |
| Fixed Allowance | Tetap | Ditetapkan dalam kontrak; dibayarkan secara konsisten sesuai syarat. |
| Variable Allowance | Bersyarat | Misalnya shift/night allowance; syarat pemicu, periode, dan besaran harus jelas. |
| Overtime Pay | Berdasarkan waktu lembur | Dihitung dari jam yang disetujui dan aturan yang berlaku. |
| Performance Bonus | Variabel | Mengikuti program, target, evaluasi, dan kondisi pembayaran; tidak otomatis dijamin. |
| Equity / Share Award | Non-tunai / jangka panjang | Hanya untuk posisi/program yang eligible; memerlukan grant, vesting, dan syarat tersendiri. |
| Benefits | Non-gaji / manfaat | Kesehatan, jaminan sosial, pensiun, pembelajaran, kesejahteraan, sesuai yurisdiksi dan program. |

Benchmark Google menunjukkan bahwa salary, bonus, dan equity dapat ditinjau dalam annual pay cycle menggunakan peran, lokasi, dan kinerja, disertai tinjauan manajer, HR/Compensation, serta pay-equity review. TWENTY 8 mengadopsi prinsip tata kelola tersebut, bukan formula rahasia atau angka gaji Google.

## 5.2 Struktur dan skala upah

UU 27/2026 Pasal 146 mewajibkan pengusaha menyusun dan menerapkan struktur dan skala upah dengan mempertimbangkan kemampuan perusahaan, produktivitas, golongan, jabatan, masa kerja, pendidikan, dan kompetensi. Pasal 150 mengatur bahwa jika komponen upah terdiri atas upah pokok dan tunjangan tetap, upah pokok paling sedikit 75% dari jumlah kedua komponen tersebut.

Untuk TWENTY 8, setiap job family memiliki grade dan level. Rentang gaji ditetapkan berdasarkan nilai pekerjaan dan kondisi pasar simulasi; promosi atau perpindahan jabatan memicu peninjauan posisi dalam salary band, bukan kenaikan otomatis tanpa pemeriksaan.

## 5.3 Formula payroll

FORMULA DASAR  
Gross Cash Compensation = Base Salary + Fixed Allowances + Eligible Variable Allowances + Overtime Pay + Earned Bonus/Commission.  
Net Pay = Gross Cash Compensation − statutory deductions − authorized deductions.  
Equity awards dicatat di equity ledger dan tidak dijumlahkan sebagai kas yang masuk ke rekening pemain sebelum vested/settled.

## 5.4 Siklus payroll bulanan

| Langkah | Proses | Output wajib |
| --- | --- | --- |
| 1. Period setup | Tentukan periode upah dan tanggal cut-off. | Payroll calendar. |
| 2. Time validation | Validasi presensi, shift, cuti, overtime, dan exception. | Approved time data. |
| 3. Calculation | Hitung gaji pokok, tunjangan, lembur, bonus, dan potongan. | Payroll calculation result. |
| 4. Review | Pemeriksaan HR, Finance, dan approval berjenjang. | Approved payroll batch. |
| 5. Payment | Pembayaran sesuai tanggal dalam kontrak/kebijakan. | Payment transaction/reference. |
| 6. Payslip | Terbitkan rincian komponen bruto, potongan, dan net pay. | Payslip per employee. |
| 7. Ledger posting | Catat beban gaji, kewajiban, pembayaran, dan rekonsiliasi. | General ledger entries. |

Pembayaran bulanan adalah pilihan desain default TWENTY 8, bukan klaim bahwa semua perusahaan di semua negara membayar bulanan. Frekuensi, tanggal, dan metode pembayaran harus ditetapkan dalam kontrak serta memenuhi hukum lokasi kerja. UU 27/2026 mengharuskan upah dibayar sesuai kesepakatan dan melindungi hak atas upah selama hubungan kerja berlangsung.

## 5.5 Bonus, equity, dan kenaikan gaji

- Bonus dibayar hanya jika kriteria program terpenuhi, disetujui, dan memiliki anggaran yang cukup. Karyawan perlu mengetahui target, formula, periode, dan syarat pembayaran.

- Kenaikan gaji dapat melalui promosi, penyesuaian pasar, penyesuaian performa, atau koreksi pay equity; setiap perubahan harus memiliki effective date dan approval.

- Equity bersifat khusus. Grant tidak dijanjikan kepada semua posisi; vesting, forfeiture, pajak, dan status setelah resign mengikuti dokumen grant.

- THR, jaminan sosial, pajak, dan manfaat wajib lain mengikuti hukum lokasi kerja serta peraturan pelaksanaan yang relevan.

# 6. CUTI, IZIN, KESEJAHTERAAN, DAN KESELAMATAN KERJA

## 6.1 Hak istirahat dan cuti sebagai baseline Indonesia

| Kategori | Ketentuan minimum / prinsip |
| --- | --- |
| Istirahat antarjam | Sekurang-kurangnya 30 menit setelah 4 jam kerja terus-menerus; tidak dihitung sebagai jam kerja. |
| Istirahat mingguan — pola 5 hari | 2 hari per minggu. |
| Istirahat mingguan — pola 6 hari | 1 hari per minggu. |
| Cuti tahunan | Sekurang-kurangnya 12 hari kerja setelah 12 bulan bekerja terus-menerus. |
| Cuti bersama | Jika diterapkan sesuai ketentuan pemerintah, pelaksanaannya tidak mengurangi hak cuti tahunan menurut UU 27/2026. |
| Istirahat panjang | 30 hari kalender setelah bekerja terus-menerus selama 5 tahun atau kelipatannya; perhatikan hubungan dengan cuti tahunan pada tahun berjalan. |

Kategori cuti tambahan dalam TWENTY 8 dapat mencakup sick leave, emergency leave, personal leave, parental/maternity/paternity leave, bereavement leave, unpaid leave, dan izin khusus. Durasi serta hak bayarnya harus mengikuti hukum negara/region dan kebijakan perusahaan. Jangan menganggap daftar kategori ini otomatis memiliki durasi atau kompensasi yang sama di semua negara.

## 6.2 Alur pengajuan cuti

1. Karyawan mengajukan jenis cuti, tanggal, durasi, dan dokumen pendukung bila dipersyaratkan.

2. Sistem memeriksa saldo, kelayakan, jadwal tim, batas staffing, dan konflik jadwal.

3. Atasan/HR memberikan keputusan dengan alasan dan waktu respons yang terdokumentasi.

4. Jika disetujui, leave ledger dan roster diperbarui; payroll menerima data yang sudah disetujui.

5. Pembatalan atau perubahan cuti memiliki audit trail yang sama.

## 6.3 Kesejahteraan dan K3

- Perusahaan wajib mengelola keselamatan kerja, risiko ergonomi, bahaya operasional, dan pelaporan insiden.

- Operasional malam dan fasilitas kritis memerlukan prosedur keselamatan, pelatihan, dan handover yang memadai.

- Program kesehatan mental, employee assistance, fleksibilitas keluarga, dan dukungan pembelajaran dapat menjadi manfaat tambahan.

- Kebijakan anti-pelecehan, anti-diskriminasi, perlindungan pelapor, dan kanal pengaduan harus berlaku untuk semua jabatan.

UU 27/2026 mengatur komite K3 dan kewajiban perlindungan keselamatan. Rincian penyelenggaraan harus mengikuti peraturan pelaksana dan penilaian risiko per sektor.

# 7. MANAJEMEN KINERJA, PROMOSI, DAN PENGEMBANGAN KARIER

## 7.1 Scorecard kinerja

| Dimensi | Pertanyaan evaluasi | Contoh bukti |
| --- | --- | --- |
| Output / delivery | Apakah tanggung jawab inti selesai sesuai target? | Task completion, SLA/SLO, project result. |
| Quality | Apakah hasil memenuhi standar kualitas? | Defect rate, rework, customer feedback. |
| Reliability & safety | Apakah prosedur, keamanan, dan handover dijalankan? | Incident record, checklist, compliance. |
| Collaboration | Apakah karyawan membantu tim dan berkomunikasi dengan baik? | Peer feedback, cross-team work. |
| Competence | Apakah kemampuan teknis dan profesional berkembang? | Skills matrix, certification, training. |
| Values & conduct | Apakah perilaku etis dan kebijakan dipatuhi? | Code compliance, conflict disclosure. |

Attendance merupakan indikator reliabilitas dan pemenuhan jadwal, tetapi tidak boleh menjadi satu-satunya KPI. Untuk pekerjaan berbasis hasil, penilaian harus melihat hasil dan kualitas; untuk pekerjaan operasional berbasis shift, kesiapan, keselamatan, dan handover lebih penting daripada kehadiran tanpa output.

## 7.2 Ritme evaluasi

| Ritme | Fungsi | Keputusan yang dapat dihasilkan |
| --- | --- | --- |
| Weekly / ongoing | Coaching singkat, hambatan, prioritas. | Dukungan dan koreksi segera. |
| Quarterly | Review kinerja formal dan development conversation. | Kinerja, rencana perbaikan, kesiapan promosi. |
| Annual | Review kompensasi dan rencana karier. | Salary adjustment, bonus eligibility, succession plan. |

## 7.3 Jenjang karier

| Level contoh | Peran dan cakupan | Kriteria promosi |
| --- | --- | --- |
| L1 — Associate | Tugas rutin dengan arahan. | Konsistensi, kompetensi dasar, kualitas. |
| L2 — Specialist | Tugas mandiri pada ruang lingkup tertentu. | Kemandirian, pemecahan masalah, akurasi. |
| L3 — Senior Specialist | Tanggung jawab kompleks dan mentoring. | Dampak lintas tugas, knowledge sharing. |
| L4 — Lead / Supervisor | Koordinasi shift atau tim kecil. | Pengelolaan orang, prioritas, risiko, hasil tim. |
| L5 — Manager | Memimpin fungsi atau departemen. | Strategi, anggaran, kapasitas, people leadership. |
| L6 — Director / Executive | Akuntabilitas unit bisnis/korporasi. | Strategi perusahaan, tata kelola, kinerja keuangan. |

Masa kerja dapat menjadi konteks, tetapi bukan satu-satunya alasan promosi. Pemain sebagai karyawan belum otomatis masuk executive profile atau leaderboard pemilik perusahaan; profil eksekutif baru aktif ketika pemain memenuhi syarat kepemilikan/pendirian entitas bisnis sesuai aturan Beyond Vigintillion.

# 8. PEKERJAAN LUAR, KEPEMILIKAN BISNIS, DAN KONFLIK KEPENTINGAN

## 8.1 Kebijakan inti

TWENTY 8 mengizinkan karyawan memiliki sumber pendapatan tambahan, termasuk restoran, toko, properti sewaan, investasi, usaha keluarga, atau aktivitas profesional lain. Izin ini bukan pengecualian terhadap kontrak kerja: karyawan tetap wajib memenuhi jam kerja, target, kerahasiaan, keselamatan, dan kewajiban loyalitas yang sah.

ATURAN KANONIS  
Status Employee dan status Business Owner adalah dua atribut berbeda. Memiliki bisnis tidak otomatis mengakhiri pekerjaan, mengurangi gaji, menghilangkan peluang promosi, atau mengaktifkan Executive Profile. Keputusan resign tetap terpisah dari keputusan memiliki bisnis.

## 8.2 Klasifikasi risiko bisnis sampingan

| Kategori | Contoh | Tindakan |
| --- | --- | --- |
| Green — Low concern | Karyawan memiliki restoran umum yang dikelola manajer; tidak menjual kepada employer dan tidak bersaing. | Deklarasi bila diwajibkan; pemeriksaan dasar dan pembaruan jika fakta berubah. |
| Amber — Review required | Karyawan aktif mengelola restoran pada waktu luang; restoran ingin menjadi vendor; hubungan keluarga dengan supplier; pekerjaan kedua memiliki jadwal yang dapat mengganggu. | Disclosure, conflict assessment, pengaturan mitigasi, persetujuan bila diperlukan. |
| Red — Prohibited / unresolved | Bisnis bersaing langsung; memanfaatkan rahasia/alat perusahaan; menyalahgunakan kewenangan procurement; mengalihkan peluang bisnis yang diperoleh melalui pekerjaan; memalsukan jam kerja. | Hentikan konflik, recusal, perubahan peran/struktur, atau tindakan disipliner sesuai proses. |

## 8.3 Faktor pemeriksaan konflik

- Business overlap: apakah produk atau layanan bisnis pribadi bersaing dengan perusahaan pemberi kerja?

- Role overlap: apakah jabatan karyawan memberi akses atau pengaruh terhadap keputusan yang terkait bisnis tersebut?

- Vendor/customer relationship: apakah bisnis pribadi memasok barang/jasa, menerima kontrak, atau menjadi pelanggan perusahaan?

- Financial interest and control: seberapa besar kepemilikan, kendali, dan kemampuan mengarahkan keputusan bisnis?

- Time and performance: apakah pengelolaan bisnis mengganggu jadwal, kehadiran, fokus, atau kinerja pekerjaan utama?

- Confidentiality and IP: apakah aset, kode, perangkat, data, rahasia dagang, atau waktu perusahaan dipakai untuk bisnis pribadi?

## 8.4 Prosedur disclosure dan review

1. Karyawan mengisi Outside Business Disclosure: entitas, bidang usaha, kepemilikan, jabatan, jam pengelolaan, relasi vendor/pelanggan, dan hubungan dengan employer.

2. Manager/HR melakukan triage; Legal/Ethics/Compliance meninjau kasus amber/red. Reviewer mencatat keputusan, mitigasi, bukti, tanggal review, dan kewajiban melaporkan perubahan material.

## 8.5 Contoh kasus restoran

| Situasi | Keputusan rancangan |
| --- | --- |
| Employee memiliki restoran dan menunjuk general manager. | Dapat diizinkan; pisahkan waktu kerja, akun, data, dan kewajiban. |
| Employee membantu restoran setelah shift kerja. | Dapat diizinkan jika tidak melanggar batas kontrak/hukum, tidak mengganggu waktu pemulihan, dan kinerja pekerjaan utama tetap terpenuhi. |
| Restoran menawarkan katering ke employer dan employee ikut memilih supplier. | Konflik; employee wajib disclosure dan recusal dari keputusan pengadaan. |
| Employee memakai laptop, software berlisensi, data pelanggan, atau rahasia employer untuk restoran. | Dilarang kecuali ada izin tertulis dan penggunaan diperbolehkan. |
| Employee mendirikan bisnis yang menyaingi employer. | Wajib ditinjau sebagai konflik serius; larangan/mitigasi mengikuti code, kontrak, dan hukum yang berlaku. |

Benchmark Alphabet: Code of Conduct publik mewajibkan pencegahan konflik aktual dan situasi yang secara wajar tampak konflik. Untuk TWENTY 8, pendekatan yang diadopsi adalah disclosure berbasis risiko dan pengendalian terdokumentasi, bukan larangan menyeluruh atas semua usaha sampingan.

# 9. MODEL PENDAPATAN GANDA DAN AKUNTANSI RESTORAN

## 9.1 Satu pemain, beberapa entitas ekonomi

Player Economic Profile menjadi agregator informasi tingkat pemain, bukan rekening campuran. Profil dapat menampilkan total kekayaan bersih, pendapatan yang telah diterima, aset, utang, dan kepemilikan. Namun, buku besar tiap entitas tetap terpisah: payroll employer, rekening bisnis restoran, rekening investasi, dan personal wallet/savings.

| Entitas / ledger | Transaksi masuk | Transaksi keluar |
| --- | --- | --- |
| Personal Financial Ledger | Gaji bersih, distribusi laba, dividen, hasil investasi, penghasilan individu lain. | Biaya pribadi, pajak pribadi, pembelian aset pribadi, investasi, modal yang disetor. |
| TWENTY 8 Corporate Ledger | Pendapatan operasi perusahaan, penerimaan pelanggan, pembiayaan yang sah. | Payroll, tunjangan, lembur, sewa, vendor, capex, pajak, biaya operasi. |
| Restaurant Business Ledger | Penjualan makanan/minuman, catering, pendapatan usaha lainnya. | COGS, payroll staf restoran, sewa, utilitas, pemasaran, pajak, pemeliharaan. |
| Investment Ledger | Pembelian instrumen, dividen/bunga, capital gains/losses. | Investasi baru, biaya transaksi, pajak, pencairan. |

## 9.2 Omzet bukan penghasilan pemilik

ATURAN AKUNTANSI WAJIB  
Restaurant Revenue bukan Personal Income. Omzet masuk ke rekening usaha; perusahaan restoran mencatat biaya, kewajiban, pajak, dan kebutuhan kas; laba bersih ditentukan setelah biaya; hanya distribusi laba yang sah yang dapat masuk ke personal ledger. Dilarang menghitung omzet sebagai kas pribadi lalu menghitung laba sebagai penghasilan pribadi untuk kedua kalinya.

## 9.3 Alur keuangan restoran

| Urutan | Pencatatan | Catatan kontrol |
| --- | --- | --- |
| 1. Sales | Debit Cash/Receivable; Credit Restaurant Revenue. | Gunakan transaksi penjualan aktual dan refund. |
| 2. Cost of Goods | Debit COGS; Credit Inventory/Cash/Payable. | Persediaan, waste, dan spoilage harus terlihat. |
| 3. Operating expense | Payroll, sewa, utilitas, platform fee, maintenance. | Jangan campur dengan personal expense. |
| 4. Tax and liabilities | Catat pajak, kewajiban vendor, utang, dan kewajiban pekerja. | Sisihkan kas untuk jatuh tempo. |
| 5. Reserve | Alokasikan working capital, contingency, replacement capex. | Kebijakan reserve ditetapkan perusahaan. |
| 6. Net profit | Revenue − COGS − OPEX − other recognized expenses/taxes. | Hasil periode, bukan cash balance. |
| 7. Distribution | Distribusi kepada pemilik sesuai legal structure/resolution. | Catat sebagai owner distribution/dividend, bukan payroll. |

## 9.4 Pemisahan gaji dan keuntungan restoran

Gaji TWENTY 8 masuk ke Personal Financial Ledger setelah payroll dibayarkan. Keuntungan restoran masuk ke personal ledger hanya pada saat ada distribusi yang sah. Gaji karyawan restoran merupakan beban operasional restoran, bukan pengurang gaji pemain dari TWENTY 8.

## 9.5 Tiga mode operasional restoran

| Mode | Peran pemilik | Konsekuensi simulasi |
| --- | --- | --- |
| Owner-operated | Pemain menjalankan banyak keputusan dan tugas harian. | Kebutuhan waktu pemain lebih tinggi; biaya manajer lebih rendah; risiko ketergantungan pemilik meningkat. |
| Manager-operated | Pemain menunjuk general manager dan menerima laporan. | Ada gaji manajer; waktu pemain berkurang; governance dan delegasi diperlukan. |
| Autonomous business | Struktur manajemen dan staf menjalankan rutinitas dengan batas keputusan. | Biaya overhead dan sistem lebih tinggi; operasional dapat berjalan tanpa input harian pemain. |

Corporate Revenue & Economics Engine tetap berjalan pada level Player Economic Profile sejak awal sesuai arsitektur Beyond Vigintillion. Kepemilikan perusahaan bukan prasyarat untuk memindai dan mengelola aktivitas ekonomi pribadi, tetapi transaksi tiap entitas tetap dicatat pada ledger yang sesuai.

# 10. PENGUNDURAN DIRI, PENGAKHIRAN KONTRAK, DAN OFFBOARDING

## 10.1 Tiga skenario keluar

| Kondisi | Istilah | Penanganan |
| --- | --- | --- |
| Offer diterima, belum masuk tanggal mulai kerja. | Withdrawal of accepted offer. | Kirim pembatalan tertulis; cek ketentuan offer, biaya relokasi, bonus masuk, atau klausul pra-kerja. |
| Hubungan kerja telah dimulai. | Resignation. | Ajukan surat tertulis, periksa jenis kontrak, notice, ikatan dinas, dan hak akhir. |
| Perusahaan dan karyawan menyepakati tanggal akhir lebih awal. | Mutual separation / early release. | Dokumentasikan persetujuan, tanggal efektif, pembayaran, pelepasan klaim yang sah, dan perlakuan kontrak. |

## 10.2 Aturan resign untuk hubungan kerja di Indonesia

UU 27/2026 Pasal 231 huruf i mensyaratkan pengajuan tertulis paling lambat 30 hari sebelum tanggal mulai resign, tidak terikat ikatan dinas, dan tetap menjalankan kewajiban sampai tanggal efektif.

Karena itu, resign pada hari pertama tidak otomatis menjadikan hari itu hari terakhir kerja. Early release atau mutual separation memerlukan kesepakatan tertulis serta pemeriksaan kontrak dan hukum; persetujuan operasional HR tidak otomatis menghapus kewajiban hukum.

## 10.3 Risiko khusus PKWT

UU 27/2026 Pasal 90 mengatur potensi ganti rugi sebesar upah sampai akhir masa PKWT apabila salah satu pihak mengakhiri kontrak sebelum waktunya atau di luar kondisi Pasal 81 ayat (1). Legal harus menilai fakta, alasan, kontrak, dan aturan pelaksana; sistem tidak boleh menghitung penalti secara otomatis.

## 10.4 Hak akhir untuk resign yang memenuhi syarat

UU 27/2026 Pasal 242 memberi pekerja yang memenuhi syarat Pasal 231 huruf i hak atas uang penggantian hak dan uang pisah. Penggantian hak mencakup cuti tahunan yang belum gugur, biaya pulang pekerja/keluarga ke tempat diterima bekerja, serta hak lain dalam PK/PP/PKB. Pasal 233 mengatur uang pisah; bila besarannya tidak diatur perusahaan, undang-undang menyebut paling sedikit satu bulan upah. HR/Legal tetap harus memvalidasi penerapan akhirnya.

## 10.5 Offboarding checklist

- Dokumentasikan surat resign atau mutual separation, validasi notice/ikatan dinas, dan tetapkan tanggal efektif; early release harus disetujui tertulis.

- Selesaikan handover tugas, dokumen, backlog, customer issues, aset, dan akses; cabut akses pada tanggal/jam efektif dan simpan bukti pengembalian.

- Rekonsiliasi gaji, lembur, bonus yang sudah menjadi hak, tunjangan, potongan sah, cuti, dan hak akhir; terbitkan final payslip. Bisnis, restoran, investasi, serta personal ledger tetap aktif.

# 11. TATA KELOLA, PERAN, DAN ALUR OPERASIONAL HR

## 11.1 Peran dan tanggung jawab

| Peran | Tanggung jawab utama |
| --- | --- |
| Employee | Menjalankan tugas, mencatat waktu, melaporkan konflik, mengajukan cuti/resign, menjaga aset/data. |
| Line Manager | Menetapkan tujuan, menyetujui roster/cuti/overtime, memberi feedback, menilai hasil, memulai handover. |
| HR / People Operations | Mengelola kontrak, status, onboarding, cuti, performance cycle, employee relations, dan offboarding. |
| Payroll / Finance | Menghitung dan membayar upah, menerbitkan payslip, merekonsiliasi kewajiban dan ledger. |
| Legal / Ethics / Compliance | Menafsirkan kontrak/hukum, menilai konflik kepentingan, menangani pengaduan dan kasus sensitif. |
| Business Manager (restaurant) | Mengelola operasi restoran, staf, inventaris, penjualan, kualitas, serta laporan entitas restoran. |
| System / Audit | Menjaga hak akses, audit trail, integritas transaksi, idempotency, dan rekonsiliasi. |

## 11.2 Approval matrix ringkas

| Transaksi / keputusan | Pemohon | Pemeriksa | Pemberi persetujuan |
| --- | --- | --- | --- |
| Jadwal / roster | Manager / scheduler | HR / operations | Head of department |
| Overtime | Employee / manager | Payroll / HR | Authorized manager; consent employee tercatat |
| Leave | Employee | Manager / HR | Manager sesuai delegasi |
| Salary change | Manager / HR | Compensation / Finance | Approver level sesuai salary authority |
| Bonus | Manager / system program | HR / Finance | Budget owner / compensation authority |
| Outside business disclosure | Employee | Manager / HR / Ethics | Conflict owner / Legal untuk kasus material |
| Resignation | Employee | Manager / HR / Legal bila perlu | HR menetapkan workflow dan dokumentasi; tanggal efektif mengikuti hukum/kesepakatan |

## 11.3 Kebijakan disiplin dan pengaduan

- Aturan pelanggaran harus tertulis, konsisten, proporsional, dan memberi kesempatan pekerja untuk menjelaskan.

- Kasus pelecehan, diskriminasi, retaliation, fraud, keamanan, dan konflik kepentingan harus memiliki kanal eskalasi terpisah.

- Pelapor beritikad baik harus dilindungi dari pembalasan; investigasi memiliki kerahasiaan, evidence log, dan keputusan terdokumentasi.

- Sanksi harus mempertimbangkan fakta, dampak, tingkat kesengajaan, riwayat, dan hukum yang berlaku.

# 12. ARSITEKTUR SISTEM DAN KONTRAK DATA BEYOND VIGINTILLION

Blueprint ini menjadi kontrak desain untuk modul Workforce Management, Career System, Personal Economic Profile, dan Corporate Revenue & Economics Engine. UI adalah lapisan interaksi; economic logic dan accounting ledger menjadi otoritas atas perubahan state dan saldo.

## 12.1 Batas domain

| Domain | Entitas inti | Batas tanggung jawab |
| --- | --- | --- |
| People & Employment | Employee, Candidate, Offer, Contract, Job, Department, Manager. | Identitas, jenis kontrak, status, tanggal efektif, job assignment. |
| Workforce Scheduling | Shift, Roster, TimeEntry, AttendanceException, OvertimeRequest. | Waktu kerja, coverage, presensi, lembur, handover. |
| Leave & Benefits | LeaveType, LeaveBalance, LeaveRequest, BenefitEnrollment. | Saldo, kelayakan, persetujuan, manfaat. |
| Compensation & Payroll | SalaryBand, SalaryComponent, PayrollRun, Payslip, Deduction, BonusGrant. | Perhitungan, approval, pembayaran, potongan. |
| Performance & Career | Goal, KPI, Review, Skill, PromotionCase, Training. | Evaluasi, kompetensi, promosi, pengembangan. |
| Outside Business & Conflict | BusinessDisclosure, Ownership, ConflictCase, Mitigation. | Deklarasi dan pengendalian risiko konflik. |
| Business Operations | BusinessEntity, Restaurant, Store, Staff, Inventory, Sales, Expense. | Operasional bisnis milik pemain, terpisah dari employment. |
| Accounting & Treasury | LedgerAccount, Journal, Payment, Distribution, TaxLiability. | Posting double-entry, rekonsiliasi, distribusi, treasury. |

## 12.2 Model relasi konseptual

Player 1—N EmploymentRelationship. Player 1—N BusinessOwnership. BusinessOwnership N—1 BusinessEntity. EmploymentRelationship 1—N Contract/JobAssignment/TimeEntry/LeaveRequest/PayrollRun references. Restaurant BusinessEntity 1—N Sales/Expense/Inventory/Payroll/Journal. Personal Financial Ledger menerima posting dari payroll net payment, distribution, dan transaksi pribadi; tidak menerima seluruh omzet bisnis secara langsung.

## 12.3 Prinsip data dan integritas

- Effective dating: kontrak, jabatan, gaji, shift, dan status menyimpan tanggal mulai/akhir serta histori, bukan menimpa keadaan lama.

- Immutable financial journal: transaksi payroll, payment, revenue, expense, dan distribution tidak dihapus; koreksi dilakukan dengan reversal/adjusting entry.

- Idempotency: payroll payment, sales posting, dan sync event memakai idempotency key untuk mencegah duplikasi saat retry.

- Segregation of duties: pembuat transaksi tidak menjadi satu-satunya approver dan tidak dapat mengubah ledger setelah posting.

- RBAC: employee hanya mengakses data dirinya; manager mengakses tim sesuai kewenangan; HR/Finance memiliki scope sesuai fungsi; owner mengakses bisnis miliknya.

- Offline-first: local cache dan outbox menyimpan perubahan non-final; payroll/payment final memerlukan server-authoritative validation dan rekonsiliasi.

- Data minimization: simpan data pribadi hanya yang diperlukan untuk hubungan kerja, payroll, kepatuhan, dan kebutuhan gameplay yang jelas.

## 12.4 State machine utama

| Objek | State contoh | Aturan transisi |
| --- | --- | --- |
| Offer | Draft → Sent → Accepted / Declined / Withdrawn / Expired. | Accepted tidak otomatis membuat employee aktif sebelum start date. |
| Employment | Preboarding → Active → Notice Period → Resigned / Terminated / Contract Ended. | Transisi memakai tanggal efektif dan jenis kontrak. |
| Leave | Draft → Submitted → Approved / Rejected → Taken / Cancelled. | Saldo dipotong hanya sesuai status kebijakan yang berlaku. |
| Payroll | Open → Calculated → Reviewed → Approved → Paid → Reconciled. | Tidak boleh menandai Paid sebelum payment reference berhasil. |
| Conflict Case | Submitted → Triage → Assessment → Mitigation / Cleared / Prohibited → Closed. | Kasus material memerlukan approval dan review date. |
| Business | Planned → Active → Manager-Operated / Autonomous → Suspended / Closed. | Employment status pemain tidak otomatis mengubah business status. |

## 12.5 Kontrak ledger dan sumber uang

Gaji dan bonus berasal dari anggaran dan kas perusahaan. Pengakuan beban gaji tidak sama dengan pembayaran tunai: sistem mencatat expense/accrual, payable, payment, dan rekonsiliasi. Distribusi laba restoran berasal dari laba yang dapat dibagikan dan persetujuan entitas, bukan dari omzet bruto. Equity grant dipisahkan dari cash payroll. Semua penerbitan uang di Beyond Vigintillion tetap tunduk pada otoritas penerbitan moneter dan Monetary Issuance Ledger yang telah ditetapkan; modul HR tidak memiliki kewenangan menciptakan suplai uang.

# 13. SKENARIO UJI END-TO-END DAN KRITERIA PENERIMAAN

## 13.1 Kasus A — Karyawan TWENTY 8 sekaligus pemilik restoran

Pemain diterima sebagai Operations Associate di TWENTY 8. Pemain memiliki 100% restoran pribadi yang dikelola general manager. Restoran menjual kepada pelanggan umum dan tidak memiliki kontrak pemasok dengan TWENTY 8.

| Area | Hasil yang diharapkan |
| --- | --- |
| Employment | Status tetap Active; job, contract, schedule, dan manager tercatat. |
| Outside business | Deklarasi dicatat; assessment dapat berstatus Cleared atau Cleared with Controls. |
| Payroll | Gaji dibayar penuh sesuai kontrak; tidak dikurangi laba restoran. |
| Restaurant | Operasi dan keuangan berjalan melalui Restaurant Business Ledger. |
| Personal profile | Menampilkan salary income dan distribusi laba sebagai sumber terpisah. |
| Performance | Dinilai berdasarkan pekerjaan di TWENTY 8; omzet restoran tidak menjadi KPI karyawan. |

## 13.2 Kasus B — Restoran menjadi pemasok employer

Restoran mengajukan kontrak katering kepada TWENTY 8 dan pemain memiliki wewenang ikut memilih vendor. Sistem harus mengharuskan disclosure, menandai conflict case, membatasi akses/partisipasi pemain pada keputusan vendor, dan meminta keputusan Ethics/Legal sesuai kebijakan. Tanpa mitigasi dan approval, transaksi tidak boleh dilanjutkan.

## 13.3 Kasus C — Resign pada hari pertama

| Status pemain | Proses sistem |
| --- | --- |
| Offer diterima, start date belum tercapai | Withdrawal of accepted offer; tidak membuat employee active. |
| Sudah mulai dengan PKWTT | Resignation request; validasi notice, ikatan dinas, tanggal efektif, hak akhir. |
| Sudah mulai dengan PKWT | Legal review wajib atas terminasi sebelum akhir kontrak dan potensi kewajiban Pasal 90. |
| Meminta keluar hari itu juga | Buat permintaan early release/mutual separation; jangan auto-approve atau menghapus kewajiban tanpa kesepakatan sah. |

## 13.4 Kasus D — Lembur operasional

Supervisor mengeluarkan perintah lembur digital; karyawan menyetujui; sistem memvalidasi batas waktu, menyimpan jam aktual, menghitung upah lembur sesuai hukum, dan memasukkannya dalam payroll. Jika approval atau persetujuan tidak tersedia, sistem menandai exception dan meminta review, bukan mengubahnya menjadi bonus poin.

## 13.5 Kriteria penerimaan sistem

- Karyawan aktif dapat memiliki beberapa sumber pendapatan tanpa mengubah status employment.

- Employee, company, restaurant, investment, dan personal ledgers terpisah; omzet restoran tidak dicatat langsung sebagai pendapatan pribadi.

- Resignation workflow membedakan pre-start withdrawal, PKWTT resignation, PKWT early termination, dan mutual separation.

- Payroll hanya berstatus Paid setelah referensi pembayaran terverifikasi; lembur mengikuti aturan yurisdiksi dan reward gameplay bukan upah.

- Shift, break, rest day, leave, dan overtime tervalidasi terhadap aturan waktu kerja.

- Conflict disclosure menyimpan status, reviewer, mitigasi, bukti, dan tanggal review.

- Transaksi memakai immutable journal, idempotency key, audit trail, serta kontrol akses personal assets setelah resign.

# 14. ROADMAP IMPLEMENTASI, RISIKO, DAN PENGENDALIAN

## 14.1 Tahapan implementasi

| Fase | Pekerjaan | Exit criteria |
| --- | --- | --- |
| Phase 0 — Policy ratification | Setujui job families, contract types, schedule model, pay components, leave categories, conflict rules, and resignation rules. | Policy register disahkan; parameter yurisdiksi disepakati. |
| Phase 1 — HR foundation | Employee, offer, contract, onboarding, job, manager, department, RBAC. | Employee lifecycle dapat berjalan end-to-end. |
| Phase 2 — Workforce operations | Roster, attendance, leave, overtime, exceptions, handover. | Jam kerja dan presensi dapat diaudit; payroll input stabil. |
| Phase 3 — Compensation and payroll | Salary bands, components, payroll run, payslip, approvals, payments, ledger. | Test perhitungan dan rekonsiliasi lulus. |
| Phase 4 — Performance and career | Goals, KPI, reviews, skills, promotion, training, compensation review. | Career progression terhubung ke kinerja. |
| Phase 5 — Outside business and economy | Business disclosure, conflict cases, restaurant ledgers, distributions, consolidated profile. | Multiple income tanpa double counting. |
| Phase 6 — Resignation and offboarding | Notice validation, early-release workflow, PKWT legal review, final payroll, asset return. | Pengakhiran kerja menjaga hak, data, dan ledger. |
| Phase 7 — Certification | Offline/online testing, concurrency, idempotency, security, legal parameter review. | Evidence pack lengkap; release readiness approved. |

## 14.2 Risiko utama

| Risiko | Dampak | Kontrol |
| --- | --- | --- |
| Legal rule hard-coded | Ketentuan negara berubah; payroll/resign salah. | Rule engine per negara, effective date, legal review. |
| Employee/vendor misclassification | Salah employer, salah hak, salah kontrak. | Employer-of-record verification pada onboarding. |
| Double-counting income | Kekayaan pemain dan uang beredar membengkak. | Separate ledgers; revenue ≠ profit ≠ owner distribution. |
| Overwork / unsafe shifts | Kesehatan, keselamatan, dan kepatuhan terganggu. | Roster validation, break/rest checks, fatigue controls. |
| Conflict of interest | Penyalahgunaan wewenang, reputasi, atau fraud. | Disclosure, recusal, approval, audit trail. |
| Payroll duplicate payment | Kerugian finansial dan data ledger tidak konsisten. | Idempotency, dual control, reconciliation. |
| Unapproved bonus issuance | Suntikan uang yang tidak didanai. | Budget reservation; approved source; no gameplay mint. |

## 14.3 Indikator pemantauan

- Payroll accuracy, koreksi setelah pembayaran, rekonsiliasi keuangan, dan duplicate/failed sync events.

- Attendance exceptions, jam lembur, kepatuhan istirahat, shift coverage, dan leave utilization.

- Review/promosi, conflict cases, restaurant margin, cash runway, inventory shrinkage, dan owner-distribution ratio.

# CATATAN HUKUM DAN ASUMSI YURISDIKSI

Rujukan hukum Indonesia dalam dokumen ini ditinjau berdasarkan sumber resmi yang tersedia per 1 Januari 2027. UU Nomor 27 Tahun 2026 tentang Pelindungan Ketenagakerjaan disahkan dan diundangkan pada 28 Oktober 2026 serta berlaku sejak tanggal diundangkan (Pasal 313). Pasal 310 menyatakan peraturan pelaksanaan dari UU 13/2003 dan UU 6/2023 tetap berlaku sepanjang tidak bertentangan dengan UU 27/2026. Pasal 312 memerintahkan peraturan pelaksanaan UU 27/2026 ditetapkan paling lama satu tahun sejak diundangkan.

Dengan demikian, pada tanggal acuan dokumen ini, peraturan pelaksanaan baru masih dapat berada dalam masa transisi. PP Nomor 35 Tahun 2021 tercantum berstatus berlaku di JDIH Kemnaker; penggunaannya harus dibaca bersama Pasal 310 UU 27/2026 dan hanya sejauh tidak bertentangan. Pemeriksaan hukum ulang diperlukan sebelum peluncuran, terutama setelah peraturan pelaksanaan baru diterbitkan.

BATASAN PENTING  
UU 27/2026 menjadi rujukan untuk hubungan kerja di Indonesia. Jika skenario karyawan Google terjadi di Amerika Serikat, Singapura, Malaysia, atau negara lain, ketentuan jam kerja, gaji, cuti, pajak, notice, dan termination harus menggunakan hukum dan kontrak lokasi tersebut. Dokumen ini tidak menetapkan hukum global bagi semua kantor Google.

# LAMPIRAN A — DAFTAR PERIKSA OFFER DAN KONTRAK KERJA

- [ ] Nama badan hukum pemberi kerja (employer of record) dan lokasi kerja.

- [ ] Status direct employee, vendor employee, temporary/agency, atau independent contractor.

- [ ] Jenis kontrak (PKWTT/PKWT atau bentuk lokal lain), tanggal mulai/akhir, dan masa percobaan jika sah.

- [ ] Jabatan, job family, level, department, manager, lokasi, dan deskripsi tugas.

- [ ] Model waktu kerja, jam mingguan, roster, break, rest day, serta kebijakan perubahan shift.

- [ ] Base salary, fixed/variable allowance, overtime, bonus, equity (jika ada), benefits, potongan, dan frekuensi pembayaran.

- [ ] Cuti, hari libur, sickness/parental leave, dan perlindungan sosial sesuai yurisdiksi.

- [ ] Outside employment, outside business, conflict of interest, confidentiality, IP, dan penggunaan perangkat/data.

- [ ] Notice period, service bond/ikatan dinas jika sah, proses resign, dan final settlement.

- [ ] Kanal pengaduan, anti-retaliation, disiplin, K3, dan aturan keamanan.

# LAMPIRAN B — FORMULIR DECLARATION OF OUTSIDE BUSINESS

| Field | Informasi yang wajib diisi |
| --- | --- |
| Nama karyawan / Employee ID | Identitas karyawan yang membuat deklarasi. |
| Nama usaha / legal entity | Nama dagang, badan hukum, negara, dan bidang usaha. |
| Kepemilikan | Persentase saham/ownership, hak suara, dan pemilik manfaat. |
| Peran | Investor pasif, pemilik aktif, direktur, adviser, atau operator. |
| Jam keterlibatan | Perkiraan jam per minggu dan apakah beririsan dengan jadwal kerja. |
| Hubungan dengan employer | Pesaing, vendor, pelanggan, mitra, penerima hibah/kontrak, atau tidak ada. |
| Aset/informasi employer | Apakah ada penggunaan perangkat, data, software, fasilitas, atau IP perusahaan? |
| Mitigasi yang diusulkan | Manager terpisah, recusal, pemisahan akses, disclosure, atau restrukturisasi. |
| Pernyataan dan tanda tangan | Pernyataan benar, tanggal, dan komitmen memperbarui jika berubah. |
| Keputusan reviewer | Cleared / Cleared with Controls / Recusal / Prohibited; approver dan review date. |

# LAMPIRAN C — FORMULIR PENGUNDURAN DIRI

| Field | Isi / instruksi |
| --- | --- |
| Tanggal pengajuan | Tanggal surat diterima HR. |
| Nama / Employee ID | Identitas pekerja. |
| Jenis kontrak | PKWTT / PKWT / vendor / jenis lokal lainnya. |
| Tanggal efektif diminta | Tanggal terakhir yang diminta karyawan. |
| Notice / ikatan dinas | Hasil pemeriksaan kontrak dan hukum. |
| Early release request | Alasan, tanggal yang diminta, dan keputusan tertulis. |
| Final settlement | Upah, lembur, bonus earned, cuti, uang pisah/hak akhir, potongan sah. |
| Handover & assets | Daftar tugas, aset, akses, dokumen, dan tanda terima. |
| Keputusan HR | Resignation approved for processing / request clarification / legal review; bukan pengganti syarat hukum. |

# LAMPIRAN D — GLOSARIUM

| Istilah | Definisi ringkas |
| --- | --- |
| Base Salary | Komponen upah pokok yang ditetapkan untuk jabatan/level. |
| Fixed Allowance | Tunjangan tetap yang dibayar berdasarkan syarat kontrak. |
| Variable Pay | Kompensasi yang bergantung pada kondisi, target, atau kejadian tertentu. |
| Equity Vesting | Jadwal pemenuhan hak atas instrumen ekuitas sesuai perjanjian grant. |
| Gross Pay | Total penghasilan kas sebelum potongan. |
| Net Pay | Jumlah bersih setelah potongan yang sah. |
| PKWTT | Perjanjian Kerja Waktu Tidak Tertentu. |
| PKWT | Perjanjian Kerja Waktu Tertentu. |
| Employer of Record | Entitas yang secara hukum menjadi pemberi kerja dan mengelola kewajiban hubungan kerja. |
| Conflict of Interest | Keadaan ketika kepentingan pribadi/keluarga/usaha dapat memengaruhi atau tampak memengaruhi keputusan profesional. |
| Revenue | Pendapatan/omzet usaha sebelum dikurangi biaya. |
| Net Profit | Laba setelah biaya dan beban yang diakui. |
| Owner Distribution | Pembagian laba kepada pemilik sesuai dasar hukum dan keputusan entitas. |
| Personal Economic Profile | Tampilan agregat posisi ekonomi pemain; bukan rekening campuran. |

# LAMPIRAN E — SUMBER RESMI DAN REFERENSI

Semua sumber berikut diakses atau diperiksa untuk penyusunan versi 1.0 dengan tanggal acuan 1 Januari 2027. Tautan disediakan agar pembaca dapat meninjau teks resmi dan memeriksa perubahan setelah dokumen ini diterbitkan.

[1] Alphabet Inc., Code of Conduct (halaman resmi Board & Governance).. [Buka sumber resmi](https://abc.xyz/investor/board-and-governance/code-of-conduct/) — Prinsip etika, konflik kepentingan, dan cakupan extended workforce.

[2] Google, “Here’s a look at the annual compensation planning process at Google” (PDF resmi).. [Buka sumber resmi](https://services.google.com/fh/files/blogs/pay_equity_info_sheet.pdf) — Salary, bonus, equity refresh, peran/lokasi/kinerja, manager and HR review, pay equity.

[3] Google Careers, Data Center Operations Manager — Third Shift, Kansas City, USA.. [Buka sumber resmi](https://www.google.com/about/careers/applications/jobs/results/131109286813016774-data-center-operations-manager-third-shift?hl=en_US&jlo=en_US&page=29&q=&sort_by=date) — Contoh lowongan dengan jam shift spesifik dan komponen salary/bonus/equity; bukan standar umum.

[4] Undang-Undang Republik Indonesia Nomor 27 Tahun 2026 tentang Pelindungan Ketenagakerjaan — JDIH Kemnaker.. [Buka sumber resmi](https://jdih.kemnaker.go.id/peraturan/baca_digital/3126) — Sumber resmi undang-undang dan status berlaku.

[5] Salinan UU Nomor 27 Tahun 2026 — JDIH Kementerian Sekretariat Negara (PDF).. [Buka sumber resmi](https://jdih.setneg.go.id/api/hukumproduk/pdf?f=Salinan+UU+Nomor+27+Tahun+2026.pdf&fl=P20664&l=uploads) — Teks pasal, tanggal pengundangan 28 Oktober 2026, ketentuan peralihan, dan penutup.

[6] Peraturan Pemerintah Nomor 35 Tahun 2021 — JDIH Kementerian Ketenagakerjaan.. [Buka sumber resmi](https://jdih.kemnaker.go.id/peraturan/detail/1723/peraturan-pemerintah-nomor-35-tahun-2021) — Peraturan pelaksanaan lama; berlaku sepanjang tidak bertentangan dengan UU 27/2026 menurut Pasal 310.

## Peta pasal UU 27/2026 yang dirujuk

| Pasal | Pokok materi dalam dokumen |
| --- | --- |
| Pasal 83–92 | Bentuk perjanjian, PKWT, larangan probation PKWT, dan probation PKWTT. |
| Pasal 115–118 | Waktu kerja, lembur, istirahat mingguan, cuti tahunan, dan istirahat panjang. |
| Pasal 134–150 | Kebijakan pengupahan, upah minimum, struktur/skala upah, peninjauan upah, dan komposisi upah pokok. |
| Pasal 231, 233, 242 | Pengunduran diri, syarat notice, uang pisah, dan hak pekerja yang resign. |
| Pasal 90 | Pengakhiran PKWT sebelum akhir jangka waktu dan potensi ganti rugi. |
| Pasal 310–313 | Ketentuan peralihan, aturan lama yang tetap berlaku jika tidak bertentangan, tenggat peraturan pelaksana, dan tanggal berlaku. |

PENGENDALIAN VERSI  
Sebelum setiap rilis besar modul HR/payroll, tim Legal/Compliance harus memeriksa status peraturan pelaksanaan baru, perubahan upah minimum, kebijakan pajak/jaminan sosial, dan aturan daerah. Jangan mengunci angka atau tarif hukum ke dalam kode sebagai konstanta global.

**— END OF BLUEPRINT —**

# ANALISIS MENDALAM DOKUMEN — CATATAN EDITORIAL TERPISAH

> Bagian ini merupakan analisis tambahan atas naskah sumber. Bagian ini **bukan** bagian dari dokumen Word asli dan tidak mengubah atau menggantikan isi blueprint v1.0.

## 1. Penilaian keseluruhan

Blueprint ini sudah membentuk kerangka enterprise workforce yang relatif lengkap. Isinya tidak berhenti pada tampilan profil karyawan, melainkan menghubungkan siklus hubungan kerja, operasi tenaga kerja, penggajian, kinerja, kepemilikan usaha pribadi, akuntansi, pengunduran diri, dan arsitektur sistem.

Desain sentralnya jelas: **employment dan entrepreneurship dapat berlangsung bersamaan**, sementara tiap entitas ekonomi tetap memiliki rekening, ledger, biaya, kewajiban, dan jejak transaksi sendiri.

Dokumen juga membedakan tiga kelas informasi yang penting untuk tata kelola: praktik publik perusahaan nyata, kewajiban hukum Indonesia, dan kebijakan produk TWENTY 8. Pemisahan ini patut dipertahankan pada seluruh dokumen turunan dan implementasi.

## 2. Kekuatan utama

### 2.1 Cakupan lifecycle menyeluruh

Blueprint mengatur proses dari recruitment, offer, preboarding, onboarding, employment, career movement, sampai separation. Ini mencegah profil karyawan menjadi halaman statis yang tidak terhubung ke kontrak, presensi, payroll, dan riwayat karier.

### 2.2 Pemisahan employee dan business owner

Ini adalah keputusan produk paling penting. Pemain dapat tetap menjadi karyawan sambil memiliki restoran, properti, investasi, atau bisnis lain. Kepemilikan bisnis tidak otomatis mengakhiri pekerjaan, mengurangi gaji, memicu promosi, atau mengaktifkan Executive Profile.

### 2.3 Integritas akuntansi

Dokumen membedakan revenue, net profit, dan owner distribution. Omzet restoran tidak langsung menjadi pendapatan pribadi; hanya distribusi pemilik yang sah masuk ke personal ledger. Ini menghindari double counting dan inflasi kekayaan pemain.

### 2.4 Payroll sebagai proses finansial, bukan reward UI

Urutan period setup, time validation, calculation, review, payment, payslip, dan ledger posting merupakan pemisahan yang sehat. Status payroll tidak boleh berubah menjadi Paid sebelum payment reference terverifikasi.

### 2.5 Kontrol konflik kepentingan berbasis risiko

Klasifikasi Green, Amber, dan Red lebih proporsional dibanding larangan total bisnis sampingan. Faktor konflik juga cukup konkret: business overlap, role overlap, hubungan vendor/customer, kepemilikan dan kontrol, waktu, kerahasiaan, serta penggunaan aset pemberi kerja.

### 2.6 Arsitektur sistem dan data integrity

Blueprint sudah menetapkan domain People & Employment, Scheduling, Leave, Payroll, Performance, Outside Business, Business Operations, serta Accounting & Treasury. Prinsip effective dating, immutable journal, idempotency, segregation of duties, RBAC, offline-first, dan data minimization merupakan fondasi teknis yang tepat.

### 2.7 Skenario uji yang relevan

Empat skenario utama—karyawan sekaligus pemilik restoran, restoran menjadi pemasok employer, resign hari pertama, dan lembur operasional—langsung menguji titik risiko inti sistem. Roadmap juga memiliki exit criteria per fase.

## 3. Area yang perlu diputuskan sebelum implementasi penuh

| Area | Kondisi di blueprint | Keputusan/artefak lanjutan yang diperlukan |
|---|---|---|
| Job architecture | Ada contoh level L1–L6 dan job family | Ratifikasi daftar departemen, job family, grade, job code, reporting line, dan persyaratan tiap level |
| Salary bands | Formula dan prinsip tersedia; nominal belum ditetapkan | Tabel salary band per job family/level/lokasi, mata uang, rentang, effective date, serta approval authority |
| Payroll calendar | Bulanan sebagai default desain | Cut-off, tanggal pembayaran, pay period, arrears/pro-rata, koreksi, reversal, dan aturan final payroll |
| Bonus | Prinsip anggaran dan eligibility tersedia | Formula, target, periode, syarat memperoleh hak, prorata, pembatalan, dan sumber biaya |
| Equity | Disebut sebagai opsi non-tunai | Jenis instrumen, grant, vesting, forfeiture, valuation, dan perlakuan setelah resign—atau nonaktifkan sampai sistem siap |
| Leave | Jenis dan alur tersedia | Accrual, eligibility, carryover, expiry, saldo negatif, bukti, approval delegation, dan settlement saat keluar |
| Scheduling | Beberapa model kerja tersedia | Timezone, kalender libur, aturan pergantian shift, overlap, rest window, shift premium, dan daylight-saving bila lintas negara |
| Performance | Dimensi dan ritme evaluasi tersedia | Bobot KPI per job family, skala penilaian, evidence, calibration, appeal, dan aturan anti-gaming |
| Conflict management | Risk tiers dan disclosure tersedia | SLA review, reviewer independen, mitigation owner, expiry/review date, recusal, dan jalur banding |
| Multiple income | Sumber dan pemisahan ledger tersedia | Taksonomi sumber pendapatan, ownership percentage, beneficial ownership, distribution eligibility, dan tax treatment per yurisdiksi |
| Resignation | Skenario dan hak akhir dijelaskan | Kalkulator notice berbasis kontrak/yurisdiksi, PKWT legal review, final pay, unvested equity, akses, dan business continuity |
| Data governance | RBAC dan minimisasi data disebutkan | Retention schedule, audit-log retention, access review, data export, correction, deletion/anonymization, dan incident response |
| Offline sync | Cache/outbox/idempotency tersedia secara konseptual | Daftar command offline yang boleh, conflict policy, retry/backoff, server authority, dan observability |

## 4. Catatan konsistensi dan klarifikasi

### 4.1 Pola enam hari kerja

Blueprint mengutip pola enam hari kerja dengan 7 jam dalam satu hari dan 40 jam dalam satu minggu. Karena angka harian dan mingguan tersebut tidak boleh dihitung secara mekanis sebagai enam hari × tujuh jam tanpa penyesuaian, scheduler harus menerapkan batas harian dan total mingguan sesuai aturan yang berlaku. Jadwal contoh perlu diuji dan ditinjau oleh Legal sebelum dijadikan konfigurasi hukum.

### 4.2 Formula upah lembur

Tabel blueprint menyebut pengali 1,5 kali untuk jam pertama dan 2 kali untuk jam berikutnya, serta pembagi 173 pada perhitungan upah sejam. Pengali dan persyaratan lembur dirujuk ke UU 27/2026. Akan tetapi, pembagi 173 sebaiknya diberi rujukan eksplisit ke peraturan pelaksanaan yang relevan dan status keberlakuannya, bukan dipresentasikan seolah-olah teks UU 27/2026 menyebut angka tersebut secara langsung. Rule engine perlu menyimpan sumber aturan, tanggal efektif, dan yurisdiksi.

### 4.3 Istirahat panjang

Blueprint telah menyebut istirahat panjang 30 hari kalender setelah lima tahun kerja terus-menerus. Untuk implementasi leave engine, konsekuensi pasal terkait juga perlu dimasukkan: pekerja yang mengambil istirahat panjang tersebut tidak berhak atas cuti tahunan pada tahun berjalan. Aturan ini harus menjadi konfigurasi legal per yurisdiksi, bukan sekadar teks penjelasan.

### 4.4 Pengunduran diri dan PKWT

Pemisahan antara withdrawal sebelum tanggal mulai, resignation setelah hubungan kerja aktif, mutual separation/early release, dan pengakhiran PKWT sebelum waktunya sudah tepat. Namun, alur harus mencegah sistem menganggap persetujuan manajer otomatis meniadakan kewajiban kontraktual atau hukum. Potensi ganti rugi PKWT harus memicu legal review, bukan perhitungan penalti otomatis.

### 4.5 Istilah dan klasifikasi

Dokumen menggunakan beberapa istilah yang perlu didefinisikan secara konsisten dalam model data: `Employee`, `EmploymentRelationship`, `Employer of Record`, `Business Owner`, `Personal Financial Ledger`, `Personal Economic Profile`, `Company Cash`, `Revenue`, `Net Profit`, `Owner Distribution`, `Gross Pay`, dan `Net Pay`. Khususnya, `Player Economic Profile` adalah tampilan agregat, bukan rekening atau ledger baru.

## 5. Kesenjangan teknis yang belum menjadi spesifikasi implementasi

Blueprint adalah baseline desain yang baik, tetapi belum merupakan spesifikasi engineering siap coding tanpa artefak tambahan berikut:

1. **Canonical data dictionary:** definisi field, tipe data, nullability, constraint, ownership, retention, dan relasi setiap entitas.
2. **State transition contract:** event yang sah, precondition, actor, approval, effective timestamp, rollback/reversal, dan idempotency key untuk setiap state machine.
3. **Payroll calculation specification:** contoh angka, prorata, unpaid leave, overtime, fixed/variable allowance, bonus, deductions, rounding, dan rekonsiliasi.
4. **Accounting posting catalog:** chart of accounts, journal templates, debit/credit rules, accrual, payable, settlement, reversal, retained earnings, dan owner distribution.
5. **Authorization matrix teknis:** role, resource, scope, action, row-level ownership, dan pemisahan maker/checker.
6. **Offline command matrix:** aksi yang boleh dilakukan offline, status pending, server validation, conflict resolution, dan larangan mengesahkan pembayaran secara lokal.
7. **Event and observability catalog:** event names, correlation ID, audit payload, metrics, alerts, dan troubleshooting.
8. **Jurisdiction configuration model:** negara/region, currency, effective-dated labor rules, payroll tax, holiday calendar, and rule-source references.
9. **Data lifecycle:** retensi kontrak, payslip, presensi, konflik kepentingan, audit log, dan prosedur koreksi data.
10. **Operational administration:** proses membuka periode payroll, menutup periode, melakukan correction run, menangani failed payment, dan menangani karyawan tanpa manager aktif.

## 6. Pengujian tambahan yang direkomendasikan

Selain skenario A–D dalam sumber, pengujian berikut sebaiknya ditambahkan:

- Payroll dibuka dua kali pada periode yang sama; sistem tidak boleh menggandakan batch atau payment.
- Payment gateway/ledger gagal setelah payroll disetujui; status tidak boleh keliru menjadi Paid.
- Dua admin mencoba menyetujui payroll yang sama secara bersamaan.
- Karyawan pindah jabatan di tengah periode payroll; salary effective date harus dihormati.
- Cuti dan lembur terjadi pada tanggal yang bertumpang tindih.
- Shift melewati tengah malam dan berganti tanggal.
- Karyawan resign sementara restoran memiliki tagihan, pegawai, dan kewajiban yang masih berjalan.
- Pemilik memiliki beberapa restoran dan sebagian laba ditahan sebagai working capital.
- Distribusi laba diminta ketika kas tersedia tetapi laba yang dapat dibagikan tidak mencukupi.
- Transaksi offline dikirim ulang beberapa kali setelah koneksi pulih.
- Conflict case berubah karena restoran menjadi vendor setelah deklarasi awal disetujui.
- Karyawan/vendor/contractor salah klasifikasi saat onboarding dan perlu dikoreksi tanpa menghapus histori.

## 7. Prioritas implementasi

### P0 — Policy ratification dan financial/legal invariants

Sahkan status baseline, parameter yurisdiksi, job architecture, payroll authority, aturan ledger, dan hal-hal yang masih menunggu keputusan. Tidak boleh ada transaksi uang sebelum invariants keuangan dan approval disepakati.

### P1 — Employment foundation

Employee identity, employer-of-record, offer, contract, effective dating, job assignment, department, manager, dan RBAC.

### P2 — Workforce operations

Roster, attendance, leave, exceptions, break, overtime, shift handover, dan offline outbox.

### P3 — Payroll and accounting

Salary bands, compensation components, payroll run, payslip, approval, payment, immutable journal, reversal, dan reconciliation.

### P4 — Performance and career

KPI per job family, review, competency, promotion, training, salary review, dan career history.

### P5 — Outside business and multiple income

Disclosure, conflict case, ownership, restaurant operations, entity ledger, net profit, retained earnings, owner distribution, dan player-level aggregation.

### P6 — Separation and continuity

Withdrawal, resignation, notice, PKWT legal review, mutual separation, final pay, asset clearance, access closure, dan business continuity.

### P7 — Certification and production readiness

E2E, offline, concurrency, security, RLS, financial invariants, legal parameters, regression, production deployment, dan bukti verifikasi.

## 8. Kesimpulan analitis

Dokumen v1.0 sudah kuat sebagai **Product & Governance Blueprint**. Kekuatan utamanya adalah pemisahan employment dari business ownership serta pemisahan pendapatan pribadi dari pendapatan dan laba entitas usaha. Kedua keputusan tersebut melindungi kebebasan pemain sekaligus integritas ekonomi Beyond Vigintillion.

Langkah selanjutnya bukan memperluas UI terlebih dahulu, melainkan meratifikasi parameter yang belum diputuskan, membentuk data dictionary dan accounting posting catalog, lalu mengimplementasikan lifecycle dan transaksi secara bertahap. Dengan urutan tersebut, Junior Employee Profile, TXT Career, Workforce Management, Payroll, Restaurant Operations, dan Player Economic Profile dapat bekerja sebagai satu sistem tanpa menduplikasi identitas atau menciptakan saldo yang tidak sah.

## 9. Referensi verifikasi tambahan untuk catatan analisis

- [JDIH Kemnaker — UU Nomor 27 Tahun 2026 tentang Pelindungan Ketenagakerjaan](https://jdih.kemnaker.go.id/peraturan/detail/3126)
- [JDIH Kemnaker — Buku Digital UU Nomor 27 Tahun 2026](https://jdih.kemnaker.go.id/peraturan/baca_digital/3126)
- [JDIH BPK — UU Nomor 27 Tahun 2026](https://peraturan.bpk.go.id/Details/359755/uu-no-27-tahun-2026-pelindungan-ketenagakerjaan)

> **Batas analisis:** pemeriksaan ini menilai struktur, konsistensi desain, kelengkapan spesifikasi, dan beberapa rujukan hukum dari dokumen. Ini bukan pendapat hukum formal. Sebelum aturan hukum dijadikan parameter produksi, lakukan legal review berdasarkan teks peraturan pelaksanaan yang berlaku dan yurisdiksi yang benar.
