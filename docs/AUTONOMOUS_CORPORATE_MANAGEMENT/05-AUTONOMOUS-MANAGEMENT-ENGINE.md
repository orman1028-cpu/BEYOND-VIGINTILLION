# Autonomous Management Engine

## 1. Prinsip operasi

Autonomy bukan tombol bonus. Autonomy adalah siklus keputusan dan pelaksanaan pekerjaan yang memakai data perusahaan saat ini. Setelah appointment dan deployment tervalidasi, jabatan menjalankan tugas domain secara otomatis tanpa meminta pemain menekan tombol untuk setiap pekerjaan rutin.

Pemilik tetap mengatur mandat, risk appetite, batas anggaran, reserved decisions dan override.

## 2. Lifecycle jabatan

```text
LOCKED
  -> ELIGIBLE / VACANT
  -> CANDIDATE SHORTLIST
  -> RECRUITED / APPOINTED
  -> DEPLOYMENT VALIDATION
  -> ACTIVE — AUTONOMOUS (default target)
       |-> ACTIVE — ASSISTED (owner override)
       |-> MANUAL (owner override)
       |-> SUSPENDED (safety/governance/budget failure)
  -> SUCCESSION / REPLACEMENT
  -> FORMER APPOINTMENT
```

Deployment validation minimal memeriksa role eligibility, reporting line, appointment tunggal, kontrak, payroll affordability, budget authority, global autonomy policy, domain dependencies dan approval yang dibutuhkan.

Appointment yang valid dan lolos deployment harus otomatis aktif dalam mode Autonomous sebagai default target. Pemilik dapat mengganti mode ke Assisted atau Manual. Jabatan lain tidak perlu terisi agar suatu jabatan yang sudah siap dapat bekerja; kekosongan departemen lain hanya membatasi kemampuan koordinasi/kapasitasnya.

## 3. Mode delegasi

| Mode | Perilaku |
|---|---|
| Autonomous | Boleh menjalankan tindakan rutin dan tindakan yang telah didelegasikan, selama dalam limit/kebijakan |
| Assisted | Membuat analisis dan proposal; tindakan sensitif/berdampak material menunggu persetujuan sesuai policy |
| Manual | Tidak mengeksekusi tindakan domain secara otomatis; tetap menyediakan laporan dan KPI |

Global `autonomyEnabled` adalah kill switch. Jika dimatikan, tidak ada tindakan otonom yang dieksekusi meskipun appointment perorangan berstatus Autonomous.

## 4. Siklus autonomous decision

Setiap scheduled review menjalankan langkah berikut:

1. **Observe:** baca snapshot `GameState`, business/economic summary dan domain metrics terbaru.
2. **Diagnose:** deteksi gap terhadap target, threshold, kapasitas, risiko dan kebijakan.
3. **Plan:** susun tindakan yang relevan dengan role, spesialisasi dan kewenangannya.
4. **Validate:** validasi anggaran, modal, workforce, dependency, cooldown, risk limit dan approval.
5. **Coordinate:** ajukan permintaan ke departemen lain bila tindakan membutuhkan sumber daya lintas modul.
6. **Approve:** eskalasi ke CEO, Owner atau Board jika melewati delegasi.
7. **Execute:** panggil domain engine yang memiliki state tersebut; jangan melakukan mutasi lintas domain secara bebas.
8. **Reconcile:** hitung ulang metrik ekonomi dan domain.
9. **Record:** simpan keputusan, alasan, input, approval, transaksi dan hasil.
10. **Learn/review:** evaluasi KPI dan perbarui prioritas pada siklus berikutnya.

Tindakan yang gagal validasi harus menghasilkan status rejected/deferred dengan alasan yang jelas; state dan ledger tidak boleh berubah sebagian.

## 5. Scheduling dan determinism

- `GameState.worldTime` adalah satu-satunya sumber waktu simulasi.
- Baseline organisasi saat ini meninjau autonomous operation setiap 21.600 detik game (enam jam). Perluasan dapat memakai cadence domain berbeda, tetapi semuanya harus berasal dari world clock yang sama.
- Jangan menjalankan decision engine setiap render atau berdasarkan wall-clock UI.
- Online tick dan offline catch-up untuk rentang waktu yang sama harus menghasilkan outcome identik.
- Proses catch-up dalam chunk terbatas; hindari loop tanpa batas saat offline duration besar.
- Setiap tindakan memiliki idempotency key yang diturunkan dari role/appointment, action type, target entity dan simulation period.

## 6. Kewenangan dan keselamatan

- Tindakan rutin boleh otomatis bila berada dalam delegated authority.
- Tindakan yang melampaui budget/capital limit harus dieskalasikan.
- Pengeluaran tidak boleh melewati available cash dan required reserve.
- Investasi besar, akuisisi, utang baru, merger, divestasi, perubahan ownership dan keputusan irreversible memerlukan approval sesuai governance.
- Board approval harus memeriksa quorum/majority dan kualitas integritas/kompetensi sesuai policy.
- Tidak ada eksekutif yang boleh mengubah salary, KPI atau authority miliknya sendiri tanpa governance control.
- Tidak boleh ada rekrutmen/hiring tanpa kapasitas anggaran, slot kebutuhan dan kualifikasi tenaga kerja.
- Jika modul sumber gagal melakukan commit/journal, batalkan seluruh tindakan dan jangan mencatat seolah berhasil.

## 7. Role execution responsibilities

- CEO: group planning, koordinasi, target, prioritas dan eskalasi.
- Board: oversight, approval, risk/finance review dan CEO accountability.
- C-Suite: keputusan domain sesuai dokumen integrasi.
- Sector President dan Subsidiary CEO: menerjemahkan target grup ke portfolio plan.
- Director dan General Manager: mengalokasikan sumber daya antar unit sesuai mandat.
- Operations Manager dan Supervisor: menjalankan jadwal, staffing, kapasitas, inventory, quality dan frontline response.
- CHRO/workforce leadership: rekrutmen dan siklus pekerja melalui workforce engine.

## 8. Konflik lintas departemen

Jika dua jabatan meminta sumber daya yang sama atau memberikan rekomendasi yang bertentangan:
1. Kedua permintaan dicatat dengan prioritas, biaya, dampak dan deadline.
2. Policy dan reserved authority diperiksa.
3. CEO menentukan trade-off dalam mandatnya.
4. Owner/Board menerima eskalasi jika keputusan material atau melampaui mandat CEO.
5. Keputusan final dan dissenting recommendation disimpan di history.

Tidak boleh menyelesaikan konflik dengan memilih angka acak. Hasil keputusan bergantung pada mandat, prioritas strategi, cash, risiko, KPI dan kondisi pasar.

## 9. Logging dan observability

Setiap keputusan mencatat:
- Actor, appointment ID, role ID dan deployment mode.
- Simulation timestamp dan period.
- Domain dan target entity.
- Kondisi pemicu serta metrik input.
- Alternatif yang dipertimbangkan.
- Tindakan dan jumlah/biaya.
- Budget authority dan approval chain.
- Status: proposed, approved, executed, rejected, deferred atau rolled back.
- Referensi transaksi/journal.
- Dampak aktual dan hasil KPI.

Decision log untuk UI tidak menggantikan transaction ledger. Satu tindakan keuangan harus merujuk ke transaksi kanonis.

## 10. Failure behavior

Jika data tidak lengkap, modul dependency tidak tersedia, cash reserve tidak cukup, approval tidak ada, atau journal gagal:
- jangan menjalankan tindakan secara parsial;
- catat alasan deferred/rejected;
- tampilkan alert yang dapat ditindaklanjuti;
- biarkan eksekutif mencoba kembali pada cadence berikutnya setelah kondisi berubah;
- jangan menggandakan transaksi saat retry.
