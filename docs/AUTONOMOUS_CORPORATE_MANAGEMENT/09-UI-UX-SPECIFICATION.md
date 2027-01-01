# UI/UX Specification — Corporate & Talent Experience

## 1. Identitas visual

- Primary environment: AMOLED black / Obsidian.
- Brand accent: champagne gold / warm metallic gold.
- Typography: mengikuti design token dan typography yang sudah dipakai aplikasi.
- Talent rarity: delapan warna tier resmi dalam [Talent Recruitment & Rarity Tiers](./04-TALENT-RECRUITMENT-AND-RARITY-TIERS.md).
- Rarity color hanya accent, bukan pengganti brand palette atau semantic state color.

Jangan mengganti navigation ID `organization` atau `workforce`. Pertahankan arsitektur navigation registry yang menjadi single source of truth.

## 2. Information architecture

### Organization & Leadership
1. Overview — corporate hierarchy, seat status, executive health, payroll exposure, pending decisions.
2. Recruitment — talent marketplace, shortlist, filters, comparison dan offers.
3. Leadership — Board, Group CEO, C-Suite dan active appointments.
4. Sector Management — sector presidents, subsidiaries, directors, general managers.
5. Operations Management — operations managers dan supervisors.
6. Governance — autonomy policy, approval limits, risk appetite, budget delegation dan reserved decisions.
7. Activity & Decisions — decision log, transactions, approvals, deferred tasks dan consequences.
8. Succession — successor pool, readiness, vacancy risk dan transition plan.

### Workforce Management
Pertahankan modul existing untuk employee recruitment, staffing, schedule, attendance, leave, training, contract dan payroll. Hubungkan employee tier ke shared tier registry tanpa membuat menu atau employee DB yang duplikatif.

## 3. Corporate hierarchy screen

Setiap seat menampilkan:
- Nama jabatan dan department.
- Nama pejabat atau status Vacancy/Locked/Pending deployment.
- Tier badge jika terisi.
- Autonomy mode.
- Deployment status.
- KPI/health indicator.
- Reporting line.
- Lock reason atau deployment blocker.
- Action yang relevan: Recruit, Open profile, Change delegation, Review, Promote, Plan successor.

Board menampilkan 3 kursi terpisah, bukan satu angka agregat yang tidak menjelaskan kursi kosong. Group CEO tetap 1 posisi. C-Suite serta lapisan per sektor dapat dilipat untuk mencegah halaman terlalu panjang.

## 4. Talent Marketplace

Filter:
- Role/department/sector.
- Candidate layer.
- Tier range.
- Role fit dan specialization.
- Experience.
- Competency/leadership/integrity.
- Salary expectation.
- Recruitment channel.
- Availability.

Candidate card minimal menampilkan nama, jabatan target, tier dan warna, role fit, pengalaman, tiga atribut paling relevan, salary expectation dan estimated hiring cost.

Candidate detail menampilkan seluruh atribut, personality/risk profile, assessment history, compensation, contract terms dan potential successor fit.

Candidate compare harus menyetarakan metrik, bukan membandingkan skor yang berbeda skala.

## 5. Tier treatment

| Tier | Treatment |
|---|---|
| Basic | Gray badge dan neutral border |
| Standard | White badge, subtle light border |
| Skilled | Green accent |
| Professional | Blue accent |
| Senior | Purple accent |
| Elite | Orange accent |
| Mythic | Red-amber accent |
| Platinum | Pink-platinum metallic accent, restrained highlight |

Setiap badge memuat label tier dan rank. Pastikan contrast foreground/background memenuhi WCAG AA untuk teks normal. Tier tetap terbaca dalam grayscale/high-contrast mode dengan label/ikon, bukan hanya hue.

## 6. Executive profile

Halaman profil menampilkan:
- Identity, portrait/avatar dan role.
- Tier, experience dan specialization.
- Trait radar/meters.
- Role fit.
- KPI score, target dan tren.
- Salary, allowances dan total compensation.
- Delegation/autonomy mode.
- Deployment health.
- Budget authority dan usage.
- Decision history dan outcomes.
- Retention risk, job satisfaction dan succession readiness.

Jangan menyamakan Executive Profile dengan personal/player profile. Executive Profile adalah profil NPC/pejabat korporasi.

## 7. Autonomous activity center

Sediakan daftar aktivitas dengan filter:
- Executed.
- Awaiting approval.
- Deferred.
- Rejected.
- Rolled back.
- Risk alerts.

Setiap item mempunyai: actor, trigger, action, reason, amount/resource, affected modules, approval, status, timestamp game dan outcome.

Gunakan label actual, forecast dan scenario secara jelas. Jangan menampilkan angka proyeksi sebagai actual.

## 8. Interaction and mobile ergonomics

- Action utama mudah dijangkau ibu jari pada layout mobile.
- Recruitment filter dapat disederhanakan dalam drawer/bottom sheet.
- Candidate comparison tetap dapat dibaca pada layar sempit.
- Tombol penting tidak terlalu rapat.
- Tidak ada tap berulang untuk menjalankan tugas otonom.
- Konfirmasi diwajibkan pada tindakan sulit dibatalkan: dismiss, terminate, merger, major capital action dan perubahan policy material.
- Status, progress, cost, benefit dan risk selalu terlihat sebelum keputusan.
- Feedback aksi harus langsung merefleksikan hasil engine, bukan optimistic success yang belum tersimpan.
- Loading, empty, locked, pending dan error states harus dirancang.

## 9. Accessibility

- Kontras teks normal minimal WCAG AA.
- Tier dan status tidak boleh diwakili warna saja.
- Gunakan heading hierarchy, label kontrol, aria-live untuk hasil mutasi dan keyboard navigation.
- Respect reduced motion.
- Focus state terlihat.
- Candidate cards dan action menus harus dapat diakses screen reader.
- Chart KPI menyediakan angka/ringkasan tekstual.
