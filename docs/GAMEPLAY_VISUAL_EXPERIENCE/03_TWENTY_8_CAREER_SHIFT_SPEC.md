# 03 — TWENTY 8 Career & Shift Experience Specification

## 1. Tujuan

Dokumen ini menetapkan presentasi gameplay untuk TWENTY 8 Career berdasarkan domain rules yang sudah ada dan pola visual pada referensi Career Shift yang diberikan. Dua tampilan utama—sebelum clock-in dan saat standard shift berjalan—adalah **dua state dari satu scene Career**, bukan dua halaman terpisah.

![Career shift states](assets/career-shift-states.svg)

## 2. Domain rules yang menjadi baseline

Aturan berikut dirujuk dari [TWENTY 8 Career System](../TWENTY_8_CAREER_SYSTEM.md). Dokumen ini tidak mengubah aturan tersebut.

- New save memulai employment offer pada status OFFER_PENDING.
- Letter of Appointment ditampilkan satu kali; acceptance mengaktifkan posisi Junior Employee.
- Standard workday berisi delapan jam kerja simulasi.
- Istirahat 30 menit berjalan otomatis setelah empat jam kerja berkelanjutan.
- Optional overtime berlangsung maksimal satu jam simulasi dan memerlukan persetujuan pemain; reward dihitung proporsional jika diakhiri lebih awal.
- Clock-in hanya tersedia satu kali per world day.
- Punctuality bonus berlaku untuk clock-in pukul 07:00–09:00 dalam local offset yang tersimpan.
- Clock-in yang terlambat tidak menghilangkan hak base salary.
- Clock-out tetap terkunci sampai delapan jam kerja dan istirahat otomatis 30 menit selesai.
- Setelah standard shift selesai, pemain dapat melakukan payroll settlement atau menerima overtime opsional.
- Jika overtime dimulai, pemain dapat menyelesaikan satu jam atau mengakhirinya lebih awal; reward mengikuti waktu aktual.
- Daily assignments tersedia setelah shift selesai dan reward-nya idempotent untuk shift day tersebut.
- Semua kompensasi TXT dikreditkan ke career.personalSavings, bukan GameState.cash, lifetimeEarned, atau business profit.
- Offline progression menggunakan world clock yang sama. Shift aktif dapat menyelesaikan durasinya saat aplikasi offline, tetapi salary tidak diposting otomatis; pemain harus melakukan clock-out/settlement secara eksplisit.
- Reward rates adalah game-balancing parameters yang ditautkan ke Restaurant reference price, bukan benchmark upah dunia nyata.

## 3. Presentation states

State di bawah adalah **state tampilan yang diturunkan dari CareerState dan shift state yang sudah ada**, bukan instruksi menambah enum atau save fields baru.

| Presentation state | Kondisi yang harus dibaca dari domain | Judul / briefing | Primary action |
|---|---|---|---|
| Offer pending | Employment belum diterima | Employment offer | Review / Accept offer |
| Ready to clock in | Employment aktif, belum ada shift hari ini, jadwal mengizinkan | Start Today’s TXT Shift | Clock In Now |
| Standard shift active | Shift aktif, standard belum selesai | Standard Shift in Progress | View Active Shift / Continue shift |
| Automatic rest break | Empat jam pertama selesai dan break 30 menit berjalan | Scheduled Rest Break | View Active Shift |
| Standard complete | Delapan jam kerja dan break selesai | Standard Shift Complete | Settle Payroll atau Accept Optional Overtime |
| Overtime active | Overtime dimulai dan belum selesai | Optional Overtime in Progress | View Active Shift |
| Settlement ready | Semua segmen yang dipilih telah selesai dan settlement tersedia | Payroll Ready | Clock Out / Settle Payroll |
| Shift settled | Payroll telah diposting dan shift hari itu ditutup | Shift Completed | Review Payroll / View Career |
| Resigned | Career tenure selesai / resigned | Employment Record | View Personal Savings / Business transition |

State di atas adalah presentation model, bukan perintah menyimpan enum baru. Jika sebagian kondisi belum dapat dibedakan oleh current domain state, UI harus menampilkan keadaan yang benar-benar dapat dibuktikan saja. Jangan menyimpulkan settlement atau overtime hanya dari flag boolean yang terlalu umum.

## 4. Scene composition

### 4.1 Environment

Scene menampilkan identitas TWENTY 8 Operations Floor. Pilih artwork yang benar-benar mendukung lingkungan kantor dan gunakan dark scrim untuk mengunci keterbacaan. Pada mobile, background dapat menempati sebagian besar area scene, sementara header waktu dan shift menjadi overlay yang ringkas.

### 4.2 Identity

Tampilkan:
- TWENTY 8 · OPERATIONS FLOOR.
- Jabatan aktif pemain, misalnya Junior Employee.
- Department atau work location jika tersedia.
- Identitas supervisor hanya jika ada entitas/asset yang telah disetujui.

Jangan membuat supervisor seolah-olah entitas gameplay dengan dialog dinamis jika sistem belum memiliki model atau data tersebut. Briefing statis yang terikat pada shift state harus diberi perlakuan sebagai briefing UI, bukan klaim bahwa NPC melakukan simulasi percakapan.

### 4.3 Supervisor briefing

Briefing harus menjelaskan keadaan saat ini, pekerjaan/tahapan berikutnya, persyaratan reward, dan tindakan pemain.

Copy visual yang dapat digunakan sesuai state:
- Ready: “Window open (07:00–09:00). Clock in now to qualify for the on-time bonus.”
- Active: “Complete 8 working hours. A 30-minute rest break is scheduled automatically.”
- Rest: “Your scheduled rest break is running automatically. Work resumes when it ends.”
- Standard complete: “Workday complete. Settle payroll now or accept optional overtime.”
- Overtime active: “Optional overtime is running. End early for a proportional reward or complete the full hour.”

Copy harus mengikuti waktu dan state aktual, tidak boleh mengklaim bonus tersedia ketika window telah lewat.

## 5. Stage indicator

Empat tahap visual: Clock in, Standard Work, Automatic Rest Break, dan Optional Overtime.

- Clock in selesai hanya setelah aksi clock-in berhasil.
- Standard aktif hanya saat timer standard benar-benar berjalan.
- Standard selesai ditandai complete setelah durasi selesai menurut world time.
- Overtime adalah optional. Sebelum dimulai, tahap ini tampil neutral/upcoming, bukan sebagai bagian yang sudah selesai.
- Overtime aktif ditandai in progress.
- Overtime complete hanya setelah satu jam overtime terpenuhi; jika pemain mengakhirinya lebih awal, waktu yang telah dijalankan tetap dihitung secara proporsional.
- Settlement adalah transaksi terpisah dari visual progress stage. Jangan menampilkan payroll selesai hanya karena timer mencapai nol.

## 6. Primary action mapping

CTA adalah turunan state. Tombol tidak boleh sekadar berganti label tanpa memperbarui action semantics.

| State | CTA | Guard |
|---|---|---|
| Ready to clock in | Clock In Now | Waktu dan aturan clock-in valid; belum clock-in hari ini |
| Standard shift active | View Active Shift | Shift aktif |
| Standard complete | Start Optional Overtime / Settle Payroll | Pilihan tersedia dan valid |
| Overtime active | View Active Shift | Overtime aktif |
| Settlement ready | Settle Payroll / Clock Out | Segmen shift yang dipilih selesai |
| Shift settled | Review Payroll | Settlement tersimpan |
| Resigned | View Career Record | Status resigned |

CTA yang diblokir harus menjelaskan alasan yang benar, misalnya di luar jadwal, sudah clock-in hari ini, shift belum selesai, atau prasyarat belum terpenuhi. UI tidak boleh mengubah hasil validasi engine.

## 7. Personal Savings progression

Personal Savings adalah saldo pribadi pemain. Komponen progression menuju first Restaurant dapat menampilkan saldo personal savings aktual, harga Restaurant reference yang digunakan oleh acquisition rule, persentase kesiapan modal, dan selisih modal yang masih diperlukan.

Persentase harus dihitung dari nilai domain aktual. Gunakan batas tampilan 0–100% untuk progress bar, tetapi pertahankan nilai nominal yang tepat di label atau detail.

DILARANG menampilkan Corp Cash sebagai Personal Savings, menambahkan reward hanya melalui animasi, menganggap persentase progress sebagai bukti pembelian telah terjadi, atau menampilkan saldo masa depan sebagai saldo saat ini.

## 8. Relationship with other Career components

Scene Career adalah pintu masuk utama, bukan pengganti informasi rinci yang sudah tersedia. Section lanjutan tetap dapat mencakup career level, XP, promotion record, daily assignments, performance points, gross/net reward estimates, payroll history, overtime record, jurisdiction profile, deductions, personal savings gap, serta resignation and restaurant transition.

Pindahkan informasi hanya jika tidak menghilangkan kemampuan, rekam historis, atau tindakan yang telah tersedia. Detail payroll tidak boleh disembunyikan hanya agar scene lebih ringkas.

## 9. Acceptance examples

- Pemain baru melihat employment letter, bukan tombol clock-in sebelum menerima offer.
- Pemain yang sudah clock-in melihat Active Shift, bukan CTA clock-in kedua.
- Timer standard berasal dari elapsed world time dan tidak melompat berdasarkan animasi.
- Standard selesai tidak otomatis memulai overtime.
- Overtime tidak muncul sebagai complete sebelum dipilih dan satu jam tercapai; waktu overtime yang diakhiri lebih awal tetap tercatat sebagai sebagian reward.
- Offline elapsed time tidak memposting salary tanpa tindakan settlement yang diwajibkan.
- Hasil settlement muncul sebagai personal savings ledger entry dan tidak menambah corporate cash.
- Setelah resign, data career tetap tersedia sebagai historical record.
