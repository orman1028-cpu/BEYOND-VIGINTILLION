# 07 — Visual QA & Acceptance Criteria

## 1. Tujuan

Pekerjaan UI/gameplay Beyond Vigintillion hanya dapat dinyatakan selesai setelah fungsi, state, komposisi visual, ergonomi, dan regresi diperiksa. Build yang berhasil atau komponen yang dapat dirender belum membuktikan kualitas pengalaman bermain.

## 2. Global Interaction Acceptance Gate

Setiap modul yang berubah harus membuktikan:
- [ ] Feedback sukses hanya muncul setelah state engine berhasil berubah.
- [ ] Pending, blocked, rejected, completed, dan stale/offline dapat dibedakan.
- [ ] Aksi primer memiliki hit area target minimal 44–48 CSS px dan mudah dijangkau pada mobile.
- [ ] Repeated tap tidak menggandakan action, transaksi, reward, atau pengajuan.
- [ ] Aksi permanen/material menampilkan konsekuensi dan konfirmasi sebelum eksekusi.
- [ ] Biaya, manfaat, risiko, saldo setelah aksi, dan prasyarat tersedia sebelum keputusan.
- [ ] Keyboard focus, screen-reader name, contrast, dan reduced-motion diperiksa.
- [ ] UI membedakan actual, estimate, projection, assumption, dan recommendation.

## 3. Acceptance gates

| Gate | Bukti yang diperlukan | Kriteria |
|---|---|---|
| Gameplay integrity | engine tests / state-transition tests | aturan, reward, saldo, dan progression tetap benar |
| State fidelity | screenshot per state | state visual sesuai state domain; tidak ada state palsu |
| Contextual design | route review | focal point dan environment relevan dengan aktivitas |
| Interaction | keyboard/touch tests | aksi dapat dijalankan, diblokir, atau ditolak dengan benar |
| Ergonomics | viewport and touch review | target sentuh, jarak, keterbacaan, dan reach zone layak |
| Accessibility | contrast / keyboard / semantics | standar yang disepakati terpenuhi |
| Responsive | mobile/tablet/desktop captures | tidak ada overflow, clipping, overlap, atau hidden CTA |
| Persistence | reload / resume / offline tests | state tersimpan dan kembali konsisten |
| Performance | asset and runtime checks | tidak ada scene asset yang memblokir critical controls |
| Regression | route and feature comparison | fitur, label, navigasi, save, dan deep link tetap utuh |

## 4. Screenshot matrix

Minimum capture matrix untuk setiap modul yang mengalami perubahan:

- Mobile: 390 × 844.
- Desktop: 1440 × 960.
- Tablet: ukuran representatif antara mobile dan desktop bila layout memiliki mode tablet tersendiri.
- Themes: semua theme mode yang didukung route tersebut, termasuk AMOLED dan mode lain yang disetujui.
- States: minimal ready, active, completed, blocked/empty, dan error/offline jika relevan.
- Interaction overlays: dialog, drawer, tooltip, action menu, dan confirmation state jika digunakan.

Gunakan save fixture yang valid dan dapat direproduksi. Jangan mengarang state atau saldo hanya untuk membuat screenshot terlihat bagus.

## 5. Career-specific test matrix

| Scenario | Expected result |
|---|---|
| New save with offer pending | employment letter / offer flow tampil |
| Offer accepted | active employee identity dan career route tampil |
| Before clock-in | ready scene, jadwal, briefing, dan Clock In action tampil |
| Valid clock-in | action berhasil sekali, shift aktif, timer dari world time |
| Duplicate clock-in | engine menolak / UI menjelaskan; tidak ada reward ganda |
| Standard active | progress stage standard berjalan |
| Standard complete | overtime menjadi pilihan; tidak otomatis dimulai |
| Overtime active | timer overtime terpisah dan status aktif |
| Overtime complete | settlement tersedia sesuai aturan |
| Payroll settled | Personal Savings bertambah dan payroll record tersimpan |
| Offline elapsed | elapsed shift mengikuti world time; tidak ada auto-settlement bila rule mensyaratkan aksi pemain |
| Resigned | career record tetap ada; employee actions tidak muncul sebagai aktif |

## 6. Cross-module review checklist

### Visual hierarchy
- [ ] Ada satu fokus utama yang sesuai dengan aktivitas.
- [ ] Environment punya hubungan semantik dengan modul.
- [ ] Panel konteks menjelaskan situasi dan pilihan.
- [ ] Primary action jelas dan tidak bersaing dengan tindakan sekunder.
- [ ] Tidak semua konten dibungkus menjadi kartu seragam.
- [ ] Background tidak mengganggu pembacaan.

### Gameplay and data
- [ ] Setiap nilai berasal dari state atau calculation yang benar.
- [ ] Feedback muncul setelah aksi berhasil.
- [ ] State ready/active/complete/blocked/error dibedakan.
- [ ] Tidak ada duplikasi ledger atau save state.
- [ ] Tidak ada reward, NPC, atau aktivitas yang diklaim tanpa dukungan engine.
- [ ] Domain rules dan navigation IDs tetap terjaga.

### Responsive and accessibility
- [ ] Tidak ada horizontal overflow.
- [ ] Fixed/floating UI tidak menutupi konten.
- [ ] Primary actions dapat dijangkau pada mobile.
- [ ] Text contrast diuji pada hasil render.
- [ ] Semua aksi penting dapat digunakan dengan keyboard.
- [ ] Status tidak mengandalkan warna saja.
- [ ] Reduced-motion bekerja sesuai preferensi.
- [ ] Angka besar tidak terpotong dan tidak membuat layout bergeser.

### Engineering
- [ ] Komponen menggunakan shared UI/IVX primitives yang sesuai.
- [ ] UI tidak mengandung economic formulas atau ledger mutation.
- [ ] Time-based display memakai canonical world time.
- [ ] Existing callbacks, save, offline, and deep links tetap kompatibel.
- [ ] Typecheck, unit tests, build, PWA tests, and browser captures berhasil.
- [ ] Screenshot setelah perubahan diperiksa, bukan hanya dibuat.

## 7. Visual review scoring

Beri nilai 0–2 per dimensi:
- 0 = gagal / tidak ada;
- 1 = sebagian terpenuhi / masih ada defect;
- 2 = terpenuhi dan dibuktikan.

Dimensi:
1. Gameplay context.
2. Focal point.
3. Environment relevance.
4. State fidelity.
5. Action clarity.
6. Feedback quality.
7. Mobile ergonomics.
8. Typography and data readability.
9. Accessibility.
10. Consistency with shared system.

Acceptance internal yang disarankan: tidak ada skor 0 pada dimensi kritis (state fidelity, action clarity, data integrity, responsive, accessibility) dan total minimal 17/20. Skor bukan pengganti bug triage; defect kritis tetap memblokir penerimaan.

## 8. Implementation sequence

1. Audit route, domain state, existing components, and navigation constraints.
2. Select the correct environment asset and focal composition.
3. Create static composition with real state props.
4. Connect existing command handlers; do not recreate domain rules.
5. Implement all relevant state variants.
6. Inspect mobile and desktop screenshots.
7. Correct visual defects and rerun state/visual tests.
8. Run typecheck, test suite, production build, and PWA checks.
9. Verify save and navigation regressions.
10. Record screenshots and acceptance status.

## 9. Definition of Done

A module is accepted only when:
- its gameplay context is recognizable;
- its visuals reflect real domain state;
- primary interaction and all relevant outcomes are represented;
- financial and progression data remain accurate;
- mobile and desktop layouts are verified;
- accessibility and ergonomic checks are completed;
- existing features and data remain intact;
- test and screenshot evidence is recorded.

**A polished mockup without working state is not a complete gameplay interface. A working button inside a generic dashboard is also not a complete gameplay interface.**
