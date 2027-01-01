# HANDOFF — NPC Population & Talent Management Expansion (500 Unique Profiles)

**Terakhir diperbarui:** 2026-12-31  
**Proyek:** Beyond Vigintillion  
**Tema Kanonikal:** AMOLED True Black × Obsidian × Luxury Gold  
**Unit Ekonomi:** Whole USD Only (Corporate Cash terpisah penuh dari Personal Savings)  
**Status Git Workspace:** `NO_GIT` (workspace container ini tidak memiliki repository `.git`)

---

## 1. Tujuan & Konteks Arsitektur

Dokumen ini menyimpan seluruh konteks pekerjaan yang **sudah selesai** dan yang **belum selesai** untuk:
1. **NPC Population & Social Relationship System** (`500` profil NPC: `NPC-0001`–`NPC-0500`)
2. **Talent Management Expansion** (`500` Talent unik: `TAL-0001`–`TAL-0500`, dipetakan **1-to-1** ke `NPC_POPULATION`, **memperluas modul existing** `WorkforceManagementView` tab `recruitment` — **bukan** modul paralel dan **bukan** duplikasi populasi NPC).

---

## 2. Pekerjaan yang Sudah Selesai & Terverifikasi

### A. Engine & Data Talent Management (`src/engine/talent/`)
- `src/engine/talent/talentTypes.ts` — Tipe kanonikal untuk 8 Talent Tier, 16 Capabilities, 32 Traits, 8 Reputation dimensions, Gacha Banners, Pity State, Draw Ledger, Offers, Contracts, Transactions, Development History, Outbox, dan Filters.
- `src/engine/talent/traitLibrary.ts` — Tepat **32 trait** (**20 Personality Traits** + **12 Professional Traits**) lengkap dengan modifier deterministik terbatas, trade-off, compatible capabilities, dan incompatibility pairs.
- `src/engine/talent/talentCatalog.ts` — Katalog deterministik **500 Talent (`TAL-0001`–`TAL-0500`)** terhubung 1-to-1 ke `NPC_POPULATION` (`NPC-0001`–`NPC-0500`), spesialisasi 16 atribut `0–100` (spesialis Tier III dapat mengungguli generalis Tier V di bidang intinya), dan 8 dimensi reputasi independen.
- `src/engine/talent/talentEngine.ts`:
  - `createInitialTalentAcquisitionState`, `normalizeTalentAcquisitionState`
  - Offline cache: `saveTalentOfflineCache` / `loadTalentOfflineCache` (`beyond_vigintillion_talent_v1`)
  - `computeBannerOdds` & `executeTalentGachaDraw` (`TALENT-GACHA-V1` deterministik FNV-1a + Mulberry32, **Single `$5,000` / 10× `$45,000`**, 3 banner: Standard / Professional / Executive, soft pity mulai draw **76** `+1pp/miss`, hard pity draw **100**, exhausted-pool fallback, 10-pull uniqueness, full idempotency)
  - `computeOfferAcceptanceProbability`, `submitRecruitmentOffer`, `confirmTalentHire`, `trainTalentCapability`, `terminateTalentContract`, `toggleTalentShortlist`, `filterTalentCatalog`
- `src/engine/talent/talentEngine.test.ts` — Unit test menyeluruh untuk seluruh invariant di atas.
- Legacy `src/engine/talent.ts` (`TALENT_TIER_REGISTRY`) **dipertahankan utuh** untuk backward compatibility dengan `organization.ts` & `workforceEnterprise.ts`.

#### Distribusi Kanonikal 8-Tier "Talent Tier" (Total = 500)
| Tier | Nama | Jumlah | Probabilitas Dasar | Recruitment Fee |
|------|------|--------|--------------------|-----------------|
| I | Emerging | 180 | 36% | $2,500 |
| II | Skilled | 120 | 24% | $7,500 |
| III | Professional | 80 | 16% | $20,000 |
| IV | Senior | 55 | 11% | $55,000 |
| V | Expert | 32 | 6.4% | $150,000 |
| VI | Distinguished | 18 | 3.6% | $400,000 |
| VII | Elite | 10 | 2% | $1,000,000 |
| VIII | Luminary | 5 | 1% | $2,500,000 |
| **TOTAL** | | **500** | **100%** | |

### B. Integrasi State, Akuntansi & UI Existing
- `src/engine/types.ts`, `src/engine/saveManager.ts`, `src/engine/gameEngine.ts` — `talentAcquisition?: TalentAcquisitionState` dinormalisasi, di-seed di `createInitialState`, dan disimpan di save envelope (ukuran state awal `talentAcquisition` < 1.2 KB).
- `src/App.tsx` — `postTalentJournal` memposting jurnal seimbang lewat `postSimpleJournal` (`sourceType: 'workforce_payroll'`, `debitAccount: '6120'`, `creditAccount: '1010'`, `currency: 'USD'`). Seluruh transaksi memotong **Corporate Cash (whole USD)**, tidak pernah menyentuh Personal Savings.
- `src/components/talent/TalentAcquisitionHub.tsx` — Sub-tab di dalam `WorkforceManagementView` (`section === 'recruitment'`):
  - `Talent Pool (500)`
  - `Talent Gacha`
  - `Contracts`
  - `Tiers & Traits`
  - `Requisitions` (mempertahankan form `Open Job Requisition`, `Recruitment Pipeline`, dan `CandidateMarketplacePanel` legacy)
- `src/components/talent/TalentProfileModal.tsx` — Modal dossier lengkap (portrait square borderless via `NpcPortrait`, 16 capabilities dengan highlight emas pada core specialty, trait intelligence & trade-offs, 8 dimensi reputasi, form negosiasi offer & kontrak, training/termination).
- `src/components/talent/TalentGachaPanel.tsx` — 3 banner, tabel probabilitas transparan (Base vs Live Odds vs Remaining), pity counter `X / 100`, tombol Single `$5,000` & 10× `$45,000`, grid kartu hasil tarikan terbaru, dan ledger audit deterministik.
- `src/components/WorkforceManagementView.tsx` — Membungkus `section === 'recruitment'` dengan `TalentAcquisitionHub` via prop opsional `talentHandlers`.

### C. Aset Portrait NPC (`public/assets/npc-portraits/`)
- **Total terverifikasi di disk saat ini: `208 / 500` file `.jpg` unik borderless** (`NPC-0001.jpg`–`NPC-0208.jpg`).
- **Batch yang sudah selesai:**
  1. `executives` (`NPC-0001`–`NPC-0016`)
  2. `workforce` (`NPC-0017`–`NPC-0032`)
  3. `finance` (`NPC-0033`–`NPC-0048`)
  4. `citizens` (`NPC-0049`–`NPC-0064`)
  5. `specialists` (`NPC-0065`–`NPC-0080`)
  6. `creators` (`NPC-0081`–`NPC-0096`)
  7. `reference-sheet-inner-crop` (`NPC-0097`–`NPC-0112`)
  8. `global-batch-8` (`NPC-0113`–`NPC-0128`)
  9. `global-batch-9` (`NPC-0129`–`NPC-0144`)
  10. `global-batch-10` (`NPC-0145`–`NPC-0160`)
  11. `global-batch-11` (`NPC-0161`–`NPC-0176`)
  12. `global-batch-12` (`NPC-0177`–`NPC-0192`)
  13. `global-batch-13` (`NPC-0193`–`NPC-0208`)
- Manifest tersinkronisasi di `public/assets/npc-portraits/manifest.json` (`verifiedPortraitCount: 208`, `pendingPortraitCount: 292`) dan `src/engine/npc/portraitManifest.ts`.
- File sheet mentah di `src/assets/images/` dan folder sementara `.playwright-cli/` sudah dibersihkan.

### D. Verifikasi Terakhir yang Lulus
- **Unit Tests:** `72 / 72` lulus (`talentEngine.test.ts`, `socialEngine.test.ts`, `organization.test.ts`, `workforceEnterprise.test.ts`, `workforcePayroll.test.ts`, `financialIntegrity.test.ts`).
- **Typecheck (`lint_applet` / `tsc --noEmit`):** 0 error.
- **Production Build (`compile_applet`):** Sukses.
- **Live Browser Verification (Playwright headless Chromium, 0 console error/warning):**
  - Desktop `1440×900`: `Talent Pool (500)` (`208 / 500 Verified Portraits`, portrait borderless bersih), `Talent Profile Modal` (`Sofia Cho`, `TAL-0007`), `Talent Gacha` 10× pull (`$500.4K` → `$455,484`, exact debit `$45,000`, pity `10 / 100`, 10 kartu unik + `AUDITABLE SEARCH LEDGER`), `Tiers & Traits` (`180/120/80/55/32/18/10/5` + 32 traits), dan tab `Requisitions` legacy tetap utuh.
  - Mobile `390×844`: `scrollW: 390`, `innerW: 390`, `hasOverflow: false`.

---

## 3. Pekerjaan yang BELUM Selesai (Prioritas Berikutnya)

### Prioritas 1 — Generate 292 Portrait NPC Borderless yang Tersisa (`NPC-0209`–`NPC-0500`)
Saat ini `292` NPC masih `status: 'pending'` (ditampilkan sebagai monogram fallback di UI).

- **Sisa target:** **292 portrait** = **18 sheet grid 4×4 (16 wajah)** + **1 sheet/batch akhir 4 wajah**.
- **Rencana penamaan batch:**
  - `global-batch-14` (`NPC-0209`–`NPC-0224`) s.d. `global-batch-31` (`NPC-0481`–`NPC-0496`) → `18 × 16 = 288`
  - `global-batch-32` (`NPC-0497`–`NPC-0500`) → `4` portrait terakhir (total `500`)
- **Spesifikasi visual wajib (STRICT BORDER EXCLUSION):**
  - Square 1:1, head-and-shoulders, wajah di tengah, ruang aman untuk circular crop di masa depan.
  - Semi-realistic digital portrait, dark charcoal neutral background, pencahayaan studio premium.
  - **DILARANG:** circular gold frame, double ring, border, nameplate, text overlay, watermark, badge, atau ornamen apa pun.
  - Keberagaman global realistis (usia dewasa, gender, struktur wajah, kulit, rambut, pakaian profesional, ekspresi). Jangan duplikasi wajah dengan ganti warna rambut/baju.
- **Standar output slicing:**
  - Simpan di `public/assets/npc-portraits/NPC-XXXX.jpg`
  - Ukuran `256×256`, progressive stripped JPEG (via ImageMagick)
  - Hapus sheet mentah dari `src/assets/images/` setelah selesai dipotong & diinspeksi visual.
- **File wajib diperbarui setiap selesai satu gelombang batch:**
  1. `public/assets/npc-portraits/manifest.json` (`verifiedPortraitCount`, `pendingPortraitCount`, daftar entry)
  2. `src/engine/npc/portraitManifest.ts` (`VERIFIED_PORTRAIT_COUNT`, tambah range ke `VERIFIED_PORTRAIT_BATCHES`)
  3. `src/engine/npc/population.ts` (perpanjang `VERIFIED_PORTRAIT_HINTS` agar nama/gender/hint selaras dengan wajah aktual hasil generate, dan naikkan batas loop dari `208` ke count terbaru)
  4. `src/engine/npc/socialEngine.test.ts` (perbarui angka expected verified portrait count)
  5. `src/ivx/sceneRegistry.ts` (perbarui catatan `dataGaps` agar selalu akurat terhadap jumlah verified vs pending di disk)

### Prioritas 2 — Verifikasi E2E Interaktif Alur Kontrak & Penawaran (Playwright)
Alur berikut **sudah lulus unit test** di `talentEngine.test.ts`, tetapi **belum** diklik penuh ujung-ke-ujung di browser live:
- Membuka modal profil Talent → scroll ke bagian **8 Reputation Dimensions** & **Offer Negotiation** → ubah gaji/penawaran → lihat perubahan live acceptance probability → submit offer.
- Konfirmasi **Hiring & Signing Fee** (pakai save uji dengan corporate cash ≥ `$2,500,000` jika menguji Luminary, atau Tier I `$2,500`) → pastikan kontrak muncul di tab **Contracts**, corporate cash terpotong whole USD tepat, dan jurnal seimbang tercatat.
- Uji **Train Capability** & **Terminate Contract** di tab **Contracts** / modal profil.
- Uji **Filters drawer** (filter tier, core specialty, status verified portrait, shortlist, sort order) dan pagination di `Talent Pool (500)`.

### Prioritas 3 — Sinkronisasi Backend Supabase (`talentAcquisition.outbox`)
- `talentAcquisition.outbox` sudah disiapkan di state lokal untuk sinkronisasi offline-first.
- Saat backend Supabase disambungkan ke modul Workforce/NPC, hubungkan drain/reconcile `outbox` tanpa membuat database paralel atau identitas NPC kedua.

### Prioritas 4 — Catatan Polish UI Minor (Opsional / Pre-existing)
Ditemukan saat audit visual Playwright (bukan bug dari ekspansi Talent baru):
- **Legacy `CandidateMarketplacePanel`:** Kartu `Selective Hiring` saat dipilih (background emas) memiliki kontras subteks yang rendah (`Balanced · Q+8 · L+6` abu-abu terang di atas emas).
- **Global Desktop Topbar (`1440px`):** Breadcrumb `Dashboard > Empire Man... > Workforce Ma...` agak rapat dengan badge `Chrono` saat toast notifikasi muncul di atas.
- **Opsional UX Talent Pool:** Pada sort default `Tier High→Low`, Page 1 menampilkan campuran 3 monogram pending (`EK`, `IS`, `KT`) dan 3 portrait terverifikasi (`Sofia Cho`, `Stefan Iyer`, `Alistair Patel`). Ini jujur terhadap status 208/500, tetapi bisa diperkaya dengan filter cepat "Verified Portraits Only" atau tie-break bila diinginkan setelah 500 portrait belum lengkap.

### Prioritas 5 — Git Commit, Merge & Vercel Production Release
- Workspace container saat ini **tidak memiliki `.git` (`NO_GIT`)**.
- Setelah perubahan berada di repository Git proyek utama:
  1. Commit perubahan terverifikasi
  2. Push & merge ke `main`
  3. Pastikan deployment Vercel Production berstatus `READY`
  4. Verifikasi SHA deployment cocok dengan `main` dan uji URL produksi aktual.

---

## 4. Aturan & Guardrails yang Wajib Dijaga

1. **Jangan buat modul paralel / database kedua** untuk Talent atau NPC. Semua tetap satu sumber: `NPC_POPULATION` → `TALENT_CATALOG` → `WorkforceManagementView` (`recruitment`).
2. **Jangan gunakan istilah "HR Maturity Tier"** untuk sistem 500 Talent ini; gunakan **"Talent Tier"**.
3. **Jangan klaim 500 portrait sudah ada** sebelum file `NPC-0001.jpg`–`NPC-0500.jpg` benar-benar diverifikasi di disk (saat ini **208 verified / 292 pending**).
4. **Zero frame/border** pada asset gambar portrait maupun komponen `NpcPortrait`.
5. **Integritas moneter:** Seluruh biaya Gacha, Recruitment Fee, dan Training wajib whole USD dari **Corporate Cash**, terpisah dari Personal Savings, dan melewati pencatatan jurnal seimbang.
6. **Pertahankan sistem legacy:** `src/engine/talent.ts` (`TALENT_TIER_REGISTRY`), `Open Job Requisition`, `Recruitment Pipeline`, dan `CandidateMarketplacePanel`.

---

## 5. Perintah Verifikasi Saat Melanjutkan

```bash
# Cek jumlah portrait terverifikasi di disk
ls -1 public/assets/npc-portraits/*.jpg | wc -l

# Jalankan seluruh test suite terkait
npx --yes tsx --test \
  src/engine/talent/talentEngine.test.ts \
  src/engine/npc/socialEngine.test.ts \
  src/engine/organization.test.ts \
  src/engine/workforceEnterprise.test.ts \
  src/engine/workforcePayroll.test.ts \
  src/engine/financialIntegrity.test.ts

# Typecheck & Build (jalankan via tool lint_applet + compile_applet di lingkungan AI Studio)
```

---

## 6. Daftar File Utama Terkait

- **Engine Talent:** `src/engine/talent/talentTypes.ts`, `src/engine/talent/traitLibrary.ts`, `src/engine/talent/talentCatalog.ts`, `src/engine/talent/talentEngine.ts`, `src/engine/talent/talentEngine.test.ts`
- **Engine NPC & Manifest:** `src/engine/npc/portraitManifest.ts`, `src/engine/npc/population.ts`, `src/engine/npc/socialEngine.test.ts`, `public/assets/npc-portraits/manifest.json`
- **UI Talent:** `src/components/talent/TalentAcquisitionHub.tsx`, `src/components/talent/TalentGachaPanel.tsx`, `src/components/talent/TalentProfileModal.tsx`, `src/components/WorkforceManagementView.tsx`
- **Integrasi & State:** `src/engine/types.ts`, `src/engine/saveManager.ts`, `src/engine/gameEngine.ts`, `src/App.tsx`, `src/ivx/sceneRegistry.ts`
