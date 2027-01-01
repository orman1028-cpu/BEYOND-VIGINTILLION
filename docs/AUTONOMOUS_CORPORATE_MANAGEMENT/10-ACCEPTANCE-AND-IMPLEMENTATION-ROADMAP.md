# Acceptance Criteria & Implementation Roadmap

## 1. Prinsip release

Implementasi dilakukan bertahap tanpa mengganti economy, workforce, accounting, world clock atau persistence engine. Setiap fase harus memiliki unit/integration tests serta pembuktian bahwa save lama dan progres pemain tetap utuh.

Dokumen ini tidak menyatakan bahwa fase mana pun telah selesai.

## 2. Roadmap

### Phase 0 — Contract and regression baseline
- Konfirmasi role catalogue 101 seat dan seluruh prerequisite.
- Dokumentasikan sumber state kanonis per domain.
- Tambah test snapshot untuk candidate, appointment, payroll, succession dan offline clock.
- Tetapkan event/action contracts dan idempotency policy.

**Exit:** baseline test lolos dan tidak ada domain ownership ambigu.

### Phase 1 — Shared Talent Tier System
- Tambahkan 8-tier shared registry dan color tokens.
- Tambahkan tier ke executive dan workforce candidates.
- Implementasikan deterministic tier assignment/backfill untuk save lama.
- Hubungkan tier dengan stat profile, salary expectation dan recruitment odds.
- Tampilkan tier di recruitment, hierarchy dan profile.

**Exit:** tier tampil konsisten, rarity tidak seragam, dan save lama tidak berubah identitas/progres.

### Phase 2 — Recruitment and Deployment Lifecycle
- Lengkapi marketplace untuk semua seat dan kebutuhan employee.
- Implementasikan candidate assessment, compare, offer dan contract cost.
- Implementasikan deployment readiness/status.
- Setelah appointment valid, auto-deploy ke Autonomous secara default sesuai global policy.
- Sediakan owner override Assisted/Manual.
- Validasi payroll, authority, dependency dan approval sebelum aktivasi.

**Exit:** posisi yang valid aktif otomatis; posisi kosong/locked/pending tidak memberi efek atau menjalankan tindakan.

### Phase 3 — Executive Domain Execution
Implementasikan tindakan per jabatan dalam urutan risiko rendah ke tinggi:
1. COO dan CHRO: workforce/operations planning yang lebih lengkap.
2. CFO: forecast, budget control dan bounded treasury actions.
3. CMO/CCO: demand, sales, commercial dan campaign lifecycle.
4. CTO/CAIO/CRIO: reliability, analytics, automation dan research priorities.
5. CSO/CRO/CLO/CIO/CSO Sustainability: strategy, risk, legal, infrastructure dan sustainability.
6. CEO/Board: orchestration, approval dan strategic review.
7. Sector/subsidiary/director/manager/supervisor: deployment sampai unit/frontline.

**Exit:** semua role aktif memiliki minimal satu tindakan domain yang nyata, teruji dan terukur; tidak ada bonus-only role.

### Phase 4 — Cross-Department Coordination
- Buat workflow request/resource allocation/approval.
- Konflik anggaran dan kapasitas diputuskan melalui authority chain.
- Tambahkan event yang dipicu metrik aktual.
- Tambahkan escalation ke CEO/Owner/Board.

**Exit:** skenario sebab-akibat lintas minimal tiga modul dapat berjalan end-to-end dengan outcome tercatat.

### Phase 5 — Balancing, UX and resilience
- Kalibrasi rarity weights, compensation, KPI, cooldown dan budget.
- Audit runaway growth, payroll burden, automation loops dan deadlock.
- Verifikasi online/offline deterministic progression.
- Verifikasi reload, save restore dan migration.
- Audit mobile ergonomics dan accessibility.

**Exit:** tidak ada duplikasi transaksi, tidak ada infinite loop, dan hasil simulasi konsisten.

## 3. Acceptance criteria fungsional

- [ ] Seluruh role catalogue dapat ditemukan melalui Organization/Recruitment.
- [ ] Setiap role menampilkan prerequisite dan alasan locked yang akurat.
- [ ] Setiap role eligible dapat menghasilkan shortlist kandidat yang stabil dan berbeda.
- [ ] Candidate tier tersedia pada Board, C-Suite, middle management, supervisor dan workforce recruitment.
- [ ] Warna tier mengikuti delapan token yang disepakati.
- [ ] Tier tertinggi lebih langka dan secara statistik memiliki potensi kinerja lebih tinggi.
- [ ] Role fit tetap memengaruhi hasil; tier tinggi bukan jaminan sukses.
- [ ] Kandidat yang direkrut tidak dapat direkrut ulang.
- [ ] Appointment valid otomatis berpindah ke deployed autonomous kecuali override pemilik.
- [ ] Posisi locked, vacant atau pending deployment tidak mengeksekusi tugas.
- [ ] Setiap jabatan aktif memiliki minimal satu domain action yang benar-benar mengubah state domain.
- [ ] Tindakan membutuhkan budget/resource yang tersedia dan tidak melampaui authority.
- [ ] Approval Board/Owner dijalankan bila policy mewajibkan.
- [ ] Semua keputusan memiliki reason, input, status, outcome dan transaction references.
- [ ] Hiring workforce menggunakan canonical employee/contract/payroll ledger.
- [ ] Tidak ada duplicate revenue, expense, cash, debt atau payroll.
- [ ] Pengunduran diri/dismissal menghasilkan vacancy, histori dan succession flow yang aman.

## 4. Acceptance criteria determinism and persistence

- [ ] Candidate generation untuk seed/generation yang sama menghasilkan shortlist sama.
- [ ] Tier backfill pada save lama stabil setelah serialize/deserialize.
- [ ] Online tick dan offline catch-up dengan durasi sama menghasilkan state sama.
- [ ] Retry action tidak menggandakan transaksi.
- [ ] Reload tidak menghentikan autonomous management.
- [ ] Kegagalan journal membatalkan seluruh mutasi terkait.
- [ ] Save lama mempertahankan cash, assets, companies, workforce, appointments, former executives dan decision history.
- [ ] Simulation engine tidak melakukan heavy work pada setiap render.

## 5. Acceptance criteria balancing

- [ ] Total compensation sesuai skala role dan tier.
- [ ] Platinum/Mythic langka tetapi secara wajar dapat ditemukan.
- [ ] Payroll tidak dapat tumbuh tanpa batas karena autonomous recruitment.
- [ ] Recruitment hanya berjalan jika kebutuhan dan budget tervalidasi.
- [ ] Manfaat tier tinggi sebanding dengan salary/retention cost.
- [ ] Perusahaan dengan tim yang kompeten memiliki keunggulan, tetapi masih dapat gagal karena kondisi pasar, kekurangan modal, risiko dan keputusan buruk.
- [ ] Event tidak muncul tanpa trigger domain yang dapat dijelaskan.

## 6. Required tests

- Role catalogue integrity dan jumlah seat.
- Eligibility parent/sector/business/income.
- Recruitment generation, rarity distribution dan seed determinism.
- Tier migration/backfill dan serialization round-trip.
- Appointment, deployment, suspend, dismissal dan succession.
- Authority limits, payroll cap, cash reserve dan Board approval.
- CFO/COO/CHRO action integration.
- Setiap C-Suite action dan setiap layer sektor.
- Cross-department causal scenarios (CMO → COO → CHRO → CFO/CCO).
- Accounting atomicity dan idempotency.
- Offline progression dan reload continuity.
- Extreme BigNum values.
- Performance untuk 101 seat dan kandidat pool besar.
- UI responsive, keyboard, screen reader dan contrast.

## 7. Definition of Done

Sebuah jabatan tidak dianggap selesai hanya karena kartu UI, badge tier atau candidate generator tersedia. Jabatan dinyatakan selesai jika recruitment, appointment, deployment, authority, autonomous action, domain integration, KPI, biaya, consequences, history, save migration dan tests telah dibuktikan.
