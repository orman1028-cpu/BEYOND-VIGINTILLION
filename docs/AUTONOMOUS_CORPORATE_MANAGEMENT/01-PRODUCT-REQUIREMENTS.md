# Product Requirements — Autonomous Corporate Management

## 1. Visi produk

Beyond Vigintillion berkembang dari simulasi kepemilikan aset menjadi **Global Corporate Universe dan Global Economy Simulation** yang mempunyai organisasi hidup. Pemain mendirikan serta mengembangkan grup perusahaan; organisasi yang direkrut mengelola operasional sesuai kewenangan dan kapasitasnya.

Pemain tidak diwajibkan menjalankan setiap tugas harian secara manual. Peran normal pemain adalah pemilik, Board Chair, penentu arah, pemberi mandat, pengawas dan pengambil keputusan strategis. Eksekutif dan manajer menjalankan pekerjaan rutin secara otonom setelah deployment memenuhi persyaratan.

## 2. Masalah yang diselesaikan

Daftar jabatan tidak cukup apabila hanya menampilkan nama, kandidat, dan bonus statistik. Jabatan harus menghasilkan aktivitas yang benar-benar menggunakan modul terkait. Jika COO memutuskan mengubah kapasitas, perubahan harus terjadi di Operations/Industry. Jika CHRO merekrut tenaga kerja, pegawai harus masuk ke workforce ledger. Jika CFO mengelola kas, efeknya harus tercatat pada sistem keuangan yang sudah ada.

## 3. Prinsip produk

- **Autonomous by default after valid deployment.** Deployment yang valid mengaktifkan pengelolaan otomatis. Pemilik dapat mengubah mandat menjadi assisted atau manual.
- **Role specialization.** Setiap orang bekerja sesuai spesialisasi, jabatan, pengalaman, tier, dan batas kewenangan.
- **Integrated causality.** Satu keputusan dapat memengaruhi beberapa modul melalui dependensi yang nyata.
- **Economic integrity.** Semua manfaat dan biaya masuk ke sumber data ekonomi/akuntansi kanonis.
- **Explainability.** Pemain dapat mengetahui apa yang dilakukan, mengapa dilakukan, siapa yang menyetujui, biaya, hasil, dan dampaknya.
- **Bounded autonomy.** Eksekutif tidak boleh melampaui anggaran, otoritas, cadangan kas, kebijakan, atau approval yang berlaku.
- **Persistent world.** Simulasi berjalan menggunakan jam game dan mendukung reload/offline progression.
- **No meaningless interaction.** Pemain tidak perlu melakukan tap berulang untuk menggerakkan tugas rutin yang sudah didelegasikan.

## 4. Aktor dan hak kendali

| Aktor | Tanggung jawab |
|---|---|
| Pemain / Owner / Board Chair | Kepemilikan, strategi, kebijakan, anggaran grup, appointment, reserved decisions dan override |
| Board of Directors | Oversight, komite, persetujuan keputusan material, evaluasi CEO dan governance |
| Group CEO | Koordinasi eksekutif, sasaran grup, prioritas portofolio dan eksekusi strategi pemilik |
| C-Suite | Pengelolaan domain fungsional sesuai mandat |
| Sector President / Subsidiary CEO | Pengelolaan portofolio sektor dan anak usaha |
| Director / General Manager | Pengelolaan divisi dan business unit |
| Operations Manager / Supervisor | Eksekusi harian, shift, kapasitas, inventori, kualitas dan tim |
| Workforce employee | Menjalankan pekerjaan sesuai jabatan, kontrak, jadwal dan kompetensi |

Jika Group CEO belum diangkat, pemain tetap menjadi Acting CEO sebagaimana pola Organization & Leadership yang sudah ada.

## 5. Kebutuhan fungsional

### FR-01 — Complete role coverage
Semua posisi yang terdaftar pada role catalogue harus dapat dilihat, memiliki persyaratan yang transparan, dan menyediakan jalur rekrutmen ketika eligible. Cakupan meliputi Board, Group CEO, C-Suite, seluruh posisi sektoral, manajemen, supervisor dan pegawai operasional.

### FR-02 — Talent Marketplace
Pemain dapat mencari, memfilter, membandingkan, menilai, merekrut, menolak dan menyimpan kandidat sebagai successor. Kandidat mempunyai tier, spesialisasi, kompetensi, pengalaman, karakter, ekspektasi kompensasi dan kecocokan jabatan.

### FR-03 — Appointment and deployment
Perekrutan tidak boleh melewati validasi jabatan. Setelah appointment, sistem memvalidasi prasyarat posisi, reporting line, kontrak, anggaran payroll, sumber daya, kebijakan global dan otoritas. Appointment valid masuk deployment aktif secara otomatis dalam mode autonomous, kecuali pemilik memilih override lain.

### FR-04 — Autonomous domain operations
Setiap posisi aktif memiliki tugas otonom yang mengubah data domain yang menjadi tanggung jawabnya. Sistem tidak boleh berhenti pada efek bonus umum.

### FR-05 — Workforce lifecycle
CHRO dan manajemen terkait dapat membuat kebutuhan tenaga kerja, menyaring kandidat, melakukan hiring, menempatkan pegawai, mengelola jadwal, retensi, pelatihan dan succession melalui sistem workforce kanonis.

### FR-06 — Executive governance
Sistem menerapkan pembagian kewenangan, limit anggaran, limit modal, quorum/approval Board, risk appetite, reserved decisions dan audit trail.

### FR-07 — Interdepartmental coordination
Eksekutif dapat mengajukan kebutuhan lintas departemen, menyampaikan konflik, menegosiasikan alokasi sumber daya, dan meminta keputusan CEO/Board jika ruang kewenangan bertabrakan.

### FR-08 — Causal events
Peristiwa korporasi muncul dari data dan ambang kondisi yang nyata: kekurangan tenaga kerja, permintaan melebihi kapasitas, masalah likuiditas, downtime, keterlambatan pasokan, churn pelanggan, risiko utang dan peluang ekspansi.

### FR-09 — Performance and succession
Setiap jabatan mempunyai KPI sesuai domain. Kinerja memengaruhi promosi, pelatihan, kompensasi, retensi, succession dan risiko pergantian pejabat.

### FR-10 — Reporting and observability
Pemain melihat aktivitas, keputusan, status deployment, biaya, dampak, KPI, risiko, serta tindakan yang gagal atau menunggu persetujuan.

## 6. Kebutuhan nonfungsional

- Deterministik untuk keadaan game dan `worldTime` yang sama.
- Bounded CPU: keputusan terjadwal, bukan kalkulasi berat setiap render.
- Idempotent: tick ulang tidak boleh menggandakan hiring, payroll, transfer, atau journal.
- Backward compatible: save lama dinormalisasi tanpa reset progres.
- Offline consistent: pemrosesan offline setara dengan pemrosesan online pada rentang waktu yang sama.
- Observable: setiap mutasi otonom memiliki alasan dan referensi transaksi.
- Accessible: warna bukan satu-satunya penanda tier/status; keyboard, touch target dan kontras harus memadai.
- Tunable: tier odds, salary, KPI weight, cooldown, budget, dan thresholds disimpan sebagai konfigurasi terpusat, bukan tersebar sebagai hardcode.

## 7. Definisi status

- **Locked:** prasyarat jabatan belum terpenuhi.
- **Vacant / Eligible:** jabatan terbuka untuk rekrutmen.
- **Recruiting:** shortlist kandidat tersedia.
- **Appointed:** kandidat telah dipilih dan kontrak/biaya awal berhasil.
- **Pending deployment:** ada prasyarat operasional yang belum terpenuhi.
- **Active — Autonomous:** eksekusi otomatis berjalan sesuai kebijakan.
- **Active — Assisted:** sistem menyiapkan rekomendasi dan hanya mengeksekusi tindakan yang telah didelegasikan.
- **Manual:** tidak ada tindakan otomatis pada jabatan tersebut.
- **Suspended:** aktivitas dihentikan sementara oleh kondisi keselamatan, anggaran atau governance.
- **Former:** pejabat keluar dan dipindahkan ke histori.

## 8. Kriteria nilai produk

Sistem dianggap berhasil apabila pemain dapat membiarkan perusahaan beroperasi tanpa menjalankan tugas rutin satu per satu; operasi tetap mempunyai konsekuensi realistis; status dan aktivitas dapat diaudit; dan organisasi yang lebih kompeten menghasilkan kemampuan manajemen yang lebih baik tanpa menjamin keberhasilan mutlak.
