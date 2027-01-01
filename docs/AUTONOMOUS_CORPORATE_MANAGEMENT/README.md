# Autonomous Corporate Management

**Dokumentasi spesifikasi untuk Beyond Vigintillion**  
Status: *Product and technical specification — implementation is incremental*  
Repository baseline: `main` pada commit `db2f1b98db560142701e532292a2ccabc3fdaeea` (29 Desember 2026).

## Tujuan

Dokumen ini menetapkan arah pengembangan Organization & Leadership menjadi sistem manajemen korporasi yang otonom. Pemain membangun perusahaan, memilih orang yang tepat, menetapkan strategi dan batas kewenangan. Eksekutif, manajer, supervisor, dan tenaga kerja menjalankan tugas sesuai jabatan secara otomatis setelah persyaratan dan deployment terpenuhi.

Sistem harus menghasilkan aktivitas bisnis yang dapat ditelusuri dan berdampak pada modul serta ekonomi utama game. Jabatan tidak boleh menjadi dekorasi, bonus persentase tanpa mekanisme, atau event acak tanpa hubungan sebab-akibat.

## Dokumen dalam paket

| Dokumen | Ruang lingkup |
|---|---|
| [01 — Product Requirements](./01-PRODUCT-REQUIREMENTS.md) | Tujuan produk, prinsip, aktor, kebutuhan fungsional dan nonfungsional |
| [02 — Repository Baseline & Gap Analysis](./02-REPOSITORY-BASELINE-AND-GAP-ANALYSIS.md) | Kondisi kode yang ditemukan dan kesenjangan terhadap target |
| [03 — Organization & Role Catalog](./03-ORGANIZATION-AND-ROLE-CATALOG.md) | Semua lapisan jabatan, kewenangan, reporting line dan prasyarat |
| [04 — Talent Recruitment & Rarity Tiers](./04-TALENT-RECRUITMENT-AND-RARITY-TIERS.md) | Talent Marketplace, delapan tier, warna, kandidat, kompensasi |
| [05 — Autonomous Management Engine](./05-AUTONOMOUS-MANAGEMENT-ENGINE.md) | Deployment, autonomy lifecycle, decision/execution loop |
| [06 — Cross-Module Integration & Causality](./06-CROSS-MODULE-INTEGRATION-AND-CAUSALITY.md) | Hubungan jabatan, modul, dependensi dan konsekuensi |
| [07 — Economy, Accounting & Governance](./07-ECONOMY-ACCOUNTING-AND-GOVERNANCE.md) | Payroll, anggaran, ledger, kontrol risiko dan tata kelola |
| [08 — Data Model & Persistence](./08-DATA-MODEL-AND-PERSISTENCE.md) | Kontrak data target, kompatibilitas save dan migrasi |
| [09 — UI/UX Specification](./09-UI-UX-SPECIFICATION.md) | Struktur layar, status, interaksi, rarity color dan aksesibilitas |
| [10 — Acceptance & Implementation Roadmap](./10-ACCEPTANCE-AND-IMPLEMENTATION-ROADMAP.md) | Tahapan pengembangan, kriteria penerimaan dan pengujian |
| [11 — Decision Register](./11-DECISION-REGISTER.md) | Keputusan yang telah ditetapkan dan parameter yang masih perlu dikalibrasi |

## Fondasi repository yang wajib digunakan kembali

Dokumentasi ini disusun dengan mempertahankan arsitektur yang telah ada:

- `src/engine/organization.ts` — role catalogue, kandidat eksekutif, appointment, governance, KPI, succession dan simulasi organisasi.
- `src/engine/types.ts` — `GameState`, `OrganizationState`, tipe kandidat/appointment dan tipe workforce.
- `src/components/ExecutiveWorkspace.tsx` — UI Organization & Leadership.
- `src/engine/workforce*` — workforce planning, recruitment, employment, payroll, attendance dan leave.
- `src/engine/gameEngine.ts` — tick game dan orkestrasi simulasi.
- `src/engine/economy.ts` — perhitungan ekonomi bisnis milik pemain.
- `GameState.worldTime` — satu-satunya jam simulasi game.
- Corporate/accounting state yang sudah ada — sumber transaksi dan catatan keuangan.

Dokumen terkait yang tetap menjadi rujukan: [Global Corporate Universe](../GLOBAL_CORPORATE_UNIVERSE.md), [Business Reality Engine](../BUSINESS_REALITY_ENGINE.md), [Unified Information Architecture](../INFORMATION_ARCHITECTURE.md), dan [State Rendering Architecture](../GAMEPLAY_VISUAL_EXPERIENCE/05_STATE_RENDERING_ARCHITECTURE.md).

## Kontrak desain yang tidak boleh dilanggar

1. **Autonomy by deployment:** setelah posisi lolos prasyarat, kandidat direkrut, appointment tervalidasi, dan deployment aktif, eksekutif mengelola domainnya secara otomatis. Mode manual/assisted tetap tersedia sebagai override pemilik.
2. **No cosmetic seats:** setiap jabatan aktif memiliki tanggung jawab, kewenangan, input, output, KPI, biaya, serta dampak lintas modul.
3. **One canonical economy:** tidak boleh ada pendapatan, payroll, aset, utang, atau transaksi paralel yang menggandakan nilai ekonomi.
4. **One canonical workforce:** rekrutmen pegawai harus berakhir pada ledger/record workforce yang sudah ada; tidak boleh membuat database karyawan kedua.
5. **Causal simulation:** keputusan harus dipicu kondisi game yang nyata, dapat dijelaskan, dan mempunyai konsekuensi terukur.
6. **Deterministic persistence:** simulasi memakai `worldTime`, tetap konsisten pada reload/offline catch-up, dan tidak bergantung pada frekuensi render UI.
7. **Player remains owner:** pemain tetap memiliki kontrol strategis, reserved decisions, kebijakan dan hak override.
8. **No destructive migration:** save lama, saldo, aset, bisnis, appointment, histori, dan progres harus dipertahankan.

## Status implementasi

Paket ini adalah spesifikasi pengembangan dan audit baseline. Menyimpan dokumen tidak berarti seluruh kapabilitas otonom telah diimplementasikan. Status setiap fitur harus dibuktikan melalui perubahan kode dan pengujian tersendiri.
