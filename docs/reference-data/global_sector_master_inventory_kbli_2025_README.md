# Global Sector Master Inventory — KBLI 2025

## Purpose
Reference-data expansion for Beyond Vigintillion. It maps the five-digit KBLI activity catalogue to the game's **existing 15 SectorId values**. It does not add, rename, remove, or reorder sectors and does not modify runtime logic. The prebuilt-world model is preserved: activities/assets exist in the world before player entry; eligible market activities can be progressively unlocked, worked, bought/acquired, upgraded, maintained, expanded, and sold.

## Direct download

A production-hosted copy is available at:

https://beyond-vigintillion.vercel.app/downloads/global_sector_master_inventory_kbli_2025.csv

The source-of-truth file remains `docs/reference-data/global_sector_master_inventory_kbli_2025.csv`. The `public/downloads/` copy is an identical static download artifact for users who cannot preview large files in GitHub.

## Dataset
- Rows and unique five-digit codes: **1,559**
- Categories: **22 (A–V)**
- Existing game sectors mapped: **15**
- Snapshot date: **2026-12-30**
- Sector registry: `src/engine/data/industries.ts`
- Sector ID type: `src/engine/types.ts`

### Source count reconciliation
The current BPS classification portal displays **1,559** five-digit groups, and the pinned reference snapshot contains 1,559 unique codes. BPS's original December 2025 release announcement reported **1,560**. This difference is intentionally recorded; this file is a 1,559-code reference snapshot, not a legal master export. Reconcile it with a BPS-issued downloadable master before legal use.

## Sources
1. BPS, *Klasifikasi Baku Lapangan Usaha Indonesia (KBLI) 2025*, Volume 2, 2025: https://ppid.bps.go.id/upload/doc/Klasifikasi_Baku_Lapangan_Usaha_Indonesia_2025_1769138593.pdf
2. BPS KBLI portal: https://klasifikasi.web.bps.go.id/app/kbli
3. Peraturan BPS No. 7 Tahun 2025 as amended by Peraturan BPS No. 6 Tahun 2026: https://peraturan.bpk.go.id/Download/422292/no-6-tahun-2026.pdf
4. Pinned machine-readable snapshot mirror: https://github.com/naufalzaidanell/SAKU-apps/blob/4d346ade76a6f1a33a1c474790a631c4443ed55b/reference-data/kbli2025.json
5. International framework: UN ISIC Revision 5. KBLI 2025 follows ISIC Rev. 5 through four digits; the five-digit layer is adapted to Indonesian activity.

## 2026 amendment
The amended appendix wording is applied to:
- `27201`: `INDUSTRI BATERAI`
- `27203`: `INDUSTRI BATERAI KENDARAAN DAN BATTERY ENERGY STORAGE SYSTEM (BESS) KAPASITAS BESAR`

The appendix body lists `68121 PENGELOLAAN KAWASAN PARIWISATA` and `68122 PENGELOLAAN KAWASAN INDUSTRI`. The regulation abstract's short summary appears inconsistent about 68122. The CSV follows the appendix body title and does not reproduce full legal scope paragraphs; verify the current BPS portal before licensing/legal use.

## Existing 15 game sectors preserved
| Sector ID | Display name |
|---|---|
| `food` | Food & Beverage |
| `retail` | Retail & Commerce |
| `services` | Admin, BPO & Services |
| `professional` | Professional & Advisory |
| `manufacturing` | Manufacturing & Industrial |
| `education_media` | Education, Media & Culture |
| `realestate` | Real Estate & Construction |
| `logistics` | Logistics & Transportation |
| `finance` | Finance & Investment |
| `energy` | Energy & Resources |
| `utilities` | Water, Waste & Circularity |
| `tech` | Technology & AI |
| `healthcare` | Healthcare & Medical Services |
| `aerospace` | Aerospace & Space |
| `frontier_biotech` | Frontier Biotechnology & Space Medicine |

No new SectorId is introduced. Every KBLI activity has one primary sector; secondary tags are cross-sector links, not duplicate activities.

## Field guide
- `activity_code_5_digit`: KBLI code stored as text, preserving leading zeros.
- `division_code_2_digit`, `group_code_3_digit`, `subgroup_code_4_digit`: parent-code lineage derived from code prefixes.
- `activity_title_official_id`: Indonesian activity title from the pinned reference snapshot, amended where confirmed.
- `game_primary_sector_id`: one of the 15 existing game sectors; secondary IDs are tags only.
- `existing_business_archetype_ids`: valid IDs from the current game's business catalog; blank where no direct archetype exists.
- Enterprise, professions, outputs, inputs, facilities, buildings, physical assets, infrastructure, and unlock data are curated game mappings—not official BPS fields.
- `unlock_path_template` references the current sector gate. Activity-level numeric unlock thresholds are not invented here.
- Public, household nonmarket, and international institutional rows are explicitly marked as non-player-acquirable by default.
- Multi-value cells use semicolons. All cells are quoted CSV strings, UTF-8 encoding.

## Limits / next stage
KBLI classifies economic activities; it does not provide the full count of enterprises, asset units, buildings, floors, capacities, physical BOM, prices, CAPEX, OPEX, market valuations, or numeric player unlock thresholds. This file deliberately does not invent them. Those belong to subsequent deterministic world asset, physical inventory, engineering cost, and progression registries. Existing sector-level unlock rules remain authoritative until separately reviewed.

Official KBLI titles are source data. Sector mapping and all game descriptors are curated proposals requiring design review before runtime integration. `frontier_biotech` remains an existing sector and is the primary mapping for KBLI `72104` (biotechnology R&D), with `professional` and `healthcare` as secondary links. Related pharmaceutical and life-sciences activities may also link to it secondarily where appropriate.

## Validation
- 1,559 rows and 1,559 unique five-digit codes.
- 22 categories A–V represented.
- Every primary sector ID exists in the current 15-sector registry.
- Every referenced existing business archetype ID exists in the current business catalog.
- Every record has exactly 40 columns with consistently quoted CSV cells.
- No runtime code, prices, unlock thresholds, save schema, or gameplay mechanics changed.
