# Decision Register

Dokumen ini memisahkan keputusan desain yang sudah disepakati dari angka/aturan yang masih harus diuji. Perubahan keputusan harus diperbarui di sini agar PRD, architecture, UI dan balancing tidak saling bertentangan.

## 1. Locked decisions

| ID | Keputusan | Status |
|---|---|---|
| D-001 | Organization & Leadership harus menjadi corporate management system yang berfungsi, bukan daftar jabatan kosmetik | LOCKED |
| D-002 | Jabatan yang memenuhi prasyarat, direkrut, dan valid di-deploy harus mengelola domainnya otomatis | LOCKED |
| D-003 | Autonomous adalah default target setelah deployment valid; pemilik dapat memilih Assisted atau Manual | LOCKED |
| D-004 | Pemain tetap Owner/Board Chair dan memiliki strategi, governance, reserved decisions serta override | LOCKED |
| D-005 | Semua posisi dari Board sampai frontline staffing harus memiliki jalur recruitment | LOCKED |
| D-006 | Delapan tier rarity berlaku lintas executive, management dan workforce | LOCKED |
| D-007 | Urutan tier: Basic, Standard, Skilled, Professional, Senior, Elite, Mythic, Platinum | LOCKED |
| D-008 | Warna rarity: Gray, White, Green, Blue, Purple, Orange, Red Amber, Pink Platinum | LOCKED |
| D-009 | Tier lebih tinggi memberi potensi kinerja lebih baik dan biaya/ekspektasi lebih tinggi, tetapi tidak menjamin keberhasilan | LOCKED |
| D-010 | Semua keputusan harus menghasilkan sebab-akibat nyata pada modul terkait | LOCKED |
| D-011 | Tidak boleh ada ekonomi, payroll, workforce atau accounting paralel | LOCKED |
| D-012 | Jam simulasi, offline catch-up dan persistence mengikuti sistem game yang sudah ada | LOCKED |
| D-013 | Posisi kosong/locked/pending tidak boleh memberi efek seolah-olah sudah aktif | LOCKED |
| D-014 | Semua tindakan material harus mematuhi budget, authority, risk dan approval rules | LOCKED |

## 2. Provisional values — require balancing

| Parameter | Baseline/arah awal | Cara menetapkan nilai final |
|---|---|---|
| Tier rarity weights | Basic paling umum; Platinum paling langka | Monte Carlo candidate generation dan playtest |
| Tier stat profile | Distribusi potensi atribut meningkat bersama tier | Simulasi role-fit dan outcome, hindari tier overlap ekstrem |
| Salary/compensation factors | Naik sesuai tier, seniority, scarcity dan role | Payroll burden, retention dan unit economics |
| Recruitment refresh cadence | Kandidat deterministik per generation | Candidate supply, exploit risk dan market diversity |
| Autonomous review cadence | Organization baseline 6 game-hours | Profil biaya CPU dan responsivitas tiap domain |
| KPI weights | Kombinasi kualitas individu dan hasil domain | Uji agar KPI tidak bisa dimanipulasi oleh satu metrik |
| Delegated budget/approval limits | Menggunakan governance controls existing | Risk simulation dan progression curve |
| Employee promotion/tier reassessment | Training dan experience meningkatkan skill; rarity reclassification terpisah | Definisikan syarat dan biaya jika fitur diputuskan |

Tidak ada nilai provisional yang boleh tersebar sebagai hardcode di banyak komponen. Simpan parameter yang harus dapat disetel dalam satu domain configuration dengan versi.

## 3. Questions for later balance/design review

1. Apakah Board approval menggunakan mayoritas dari kursi aktif atau quorum tetap dari tiga kursi?
2. Apakah tiap kandidat dapat memiliki beberapa spesialisasi/role alternatif atau hanya satu target role pada awalnya?
3. Apakah re-tiering mungkin terjadi melalui career development, atau rarity selalu tetap setelah direkrut?
4. Apakah global talent search membuka pasar lintas wilayah/negara dalam fase awal atau fase lanjutan?
5. Bagaimana kompensasi variable/bonus dihitung tanpa mendorong eksploitasi KPI?
6. Bagaimana batas jumlah direct reports dan span of control untuk masing-masing executive/manager?

## 4. Change control

Perubahan terhadap keputusan LOCKED memerlukan persetujuan desain eksplisit. Penyesuaian angka balancing tidak mengubah prinsip product contract. Jika kode dan dokumen berbeda, perbarui dokumen dan test yang relevan pada perubahan implementasi yang sama.
