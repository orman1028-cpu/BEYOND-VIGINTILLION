# Talent Recruitment & Rarity Tiers

## 1. Tujuan

Talent Marketplace menjadi jalur rekrutmen seluruh orang dalam perusahaan: Board, Group CEO, C-Suite, sector leadership, middle management, supervisor dan pegawai operasional. Semua kategori memakai taxonomy rarity yang sama agar identitas tier konsisten di seluruh game.

Recruitment domain tetap berbeda sesuai data dan lifecycle masing-masing. Kandidat eksekutif tetap menjadi kandidat organisasi; kandidat pegawai tetap diproses melalui workforce recruitment. Satu taxonomy tier bukan alasan untuk membuat database karyawan kedua.

## 2. Delapan tier kanonis

Urutan dari paling umum ke paling langka:

| Rank | Tier | Nama warna | Hex token |
|---:|---|---|---|
| 1 | BASIC | Common Gray | `#A3AAB5` |
| 2 | STANDARD | Common White | `#E5E7EB` |
| 3 | SKILLED | Uncommon Green | `#4ADE80` |
| 4 | PROFESSIONAL | Rare Blue | `#60A5FA` |
| 5 | SENIOR | Epic Purple | `#C084FC` |
| 6 | ELITE | Legendary Orange | `#FB923C` |
| 7 | MYTHIC | Red Amber | `#FF625A` |
| 8 | PLATINUM | Pink Platinum | `#F4A8DA` |

Tier 8 Platinum adalah kualitas tertinggi. Mythic berada tepat di bawahnya. Tier color harus konsisten pada kandidat, profil, recruitment, Organization Hierarchy, employee management, succession dan perbandingan kandidat.

## 3. Visual token policy

- Warna tier dipakai untuk badge, outline, accent avatar, indicator dan rarity frame.
- Tema dasar Beyond Vigintillion tetap AMOLED black/Obsidian dengan identitas champagne-gold.
- Warna rarity tidak mengganti warna brand, background, atau semantic status.
- Status seperti Locked, Pending, Active, Failed dan Warning tetap memakai semantic status token tersendiri.
- Setiap tier menampilkan teks nama dan nomor tier. Warna tidak boleh menjadi satu-satunya penanda.
- Platinum boleh memakai efek rose-platinum metallic/highlight yang halus; Mythic menggunakan red-amber accent; hindari glow/animasi yang menurunkan readability.

## 4. Makna tier di gameplay

Tier menunjukkan kelas kelangkaan dan potensi kualitas talenta, bukan jaminan keberhasilan. Tier lebih tinggi harus meningkatkan ekspektasi kompetensi, kualitas keputusan, pengalaman, kepemimpinan atau kemampuan spesialisasi sesuai role.

Evaluasi efektif tetap mempertimbangkan:
- Kompetensi inti dan kecocokan terhadap jabatan.
- Pengalaman dan track record.
- Leadership, integrity, loyalty dan adaptability.
- Decision quality dan risk profile.
- Ketersediaan modal, anggaran, tenaga kerja dan teknologi.
- Job satisfaction, fatigue, trust dan kondisi pasar.

Kandidat Platinum yang tidak cocok pada role tidak otomatis lebih baik daripada kandidat Senior yang memiliki role fit tinggi.

## 5. Candidate profile

Minimum data kandidat:

| Field | Kegunaan |
|---|---|
| Candidate ID | Identitas stabil dan unik |
| Full name | Tampilan kandidat |
| Candidate domain | Executive / Board / Workforce |
| Target role ID | Posisi yang dapat diisi |
| Tier ID | BASIC sampai PLATINUM |
| Specialization / role fit | Kesesuaian kompetensi dengan kebutuhan jabatan |
| Experience | Lama dan relevansi pengalaman |
| Core attributes | Kompetensi, leadership, integrity, loyalty, adaptability, productivity dan atribut khusus role |
| Decision quality | Kualitas keputusan di domain terkait |
| Personality / risk appetite | Preferensi, toleransi risiko dan pola kerja |
| Salary expectation | Ekspektasi kompensasi |
| Recruitment source | Executive search, selective, bulk, graduate, internal promotion atau global talent |
| Candidate stage | Sourced, assessed, interviewed, offered, hired, rejected atau poached |
| Availability | Waktu/status kandidat tersedia |
| Assessment history | Hasil screening dan interview |

Model eksekutif saat ini telah memiliki tujuh trait dasar. Model Workforce Candidate telah memiliki atribut pendidikan, technical skills, experience, leadership, adaptability, productivity, loyalty, salary expectation dan ambition. Tier ditambahkan sebagai klasifikasi bersama, bukan pengganti atribut domain.

## 6. Recruitment experience

Talent Marketplace menyediakan:
1. Filter berdasarkan jabatan, sektor, spesialisasi, tier, pengalaman, role fit, gaji dan sumber perekrutan.
2. Shortlist beberapa kandidat dengan perbedaan yang bermakna.
3. Candidate comparison untuk biaya, kompetensi, risk profile, tier dan expected contribution.
4. Candidate detail berisi riwayat dan assessment.
5. Recruitment offer dengan signing cost, gaji, tunjangan, kontrak, probation dan retensi.
6. Appointment/deployment validation.
7. Successor reservation dan internal promotion.
8. Histori kandidat yang diterima, ditolak, hired, poached dan keluar.

Pemain harus mengetahui total biaya sebelum mengonfirmasi perekrutan.

## 7. Candidate generation dan rarity distribution

Kandidat tier tinggi harus lebih langka daripada tier rendah. Distribusi tidak boleh seragam. Peluang muncul dikonfigurasi menurut:
- Layer jabatan dan tingkat senioritas.
- Recruitment channel.
- Skala perusahaan dan jumlah sektor aktif.
- Kondisi pasar tenaga kerja dan reputasi employer.
- Ketersediaan spesialisasi.
- Progression/era game.

Platinum harus sangat langka; Mythic langka; Elite dan Senior tidak umum; Basic hingga Professional menjadi mayoritas. Angka peluang final belum dikunci dan harus dikalibrasi melalui simulasi serta playtest. Simpan weight di registry konfigurasi terpusat, bukan hardcode pada komponen UI.

Candidate generation harus deterministik dari seed game/role/generation agar refresh, reload dan offline catch-up tidak menghasilkan kandidat acak yang berubah tanpa alasan. Refresh shortlist dapat memiliki cooldown/biaya apabila desain final menghendaki.

## 8. Kompensasi dan konsekuensi tier

Tier tinggi meningkatkan salary expectation, signing cost, benefit expectation dan biaya retensi. Rumus kompensasi harus menggabungkan baseline role, tier, spesialisasi, pengalaman, kelangkaan pasar dan negosiasi. Nilai final harus masuk ke payroll/financial ledger yang sudah ada.

Biaya yang perlu ditampilkan:
- Recruitment/search cost.
- Signing bonus.
- Base salary dan fixed allowance.
- Variable compensation/bonus.
- Training, relocation atau benefit jika berlaku.
- Severance/contract settlement jika keluar.
- Retention cost dan replacement cost.

## 9. Tier versus progression

Tier adalah kelas rarity kandidat pada saat ditemukan/direkrut. Training, pengalaman dan promosi meningkatkan kemampuan/karier, tetapi tidak otomatis mengganti label rarity tanpa aturan progression terpisah. Re-tiering, bila kelak diperlukan, harus berbasis review dan tidak boleh menjadi jalan pintas untuk mengubah kandidat menjadi Platinum tanpa biaya/risiko.

## 10. Legacy compatibility

Kandidat dan appointment dari save lama belum memiliki tier. Backfill harus deterministik dari trait/experience yang sudah tersimpan menggunakan mapping versi migrasi. Backfill tidak boleh mengacak ulang nama, atribut, gaji, role atau histori. Jika profil tidak cukup untuk menentukan rarity secara aman, gunakan fallback Standard dan simpan hasilnya agar tidak berubah pada reload.
