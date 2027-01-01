# 04 — Module Experience Blueprints

## 1. Tujuan

Setiap modul harus mempunyai identitas pengalaman berdasarkan aktivitas utamanya. Kesamaan global berasal dari HUD, navigation, typography, semantic colors, controls, dan shared components—bukan dari memaksa semua modul memakai layout atau hero yang sama.

Blueprint ini bersifat visual dan interaksional. ID navigasi, label, visibility, deep link, fitur, dan game rules tetap mengikuti registry dan domain rules yang sudah ada.

![Module experience map](assets/module-experience-map.svg)

## 2. Career — TWENTY 8

**Fantasy/context:** pemain menjalani kehidupan kerja dalam perusahaan fiktif TWENTY 8.  
**Environment:** operations floor, corporate office, briefing area, workstation, atau ruang pelatihan yang sesuai dengan aktivitas.  
**Focal point:** shift state dan briefing yang sedang relevan.  
**Primary interactions:** employment acceptance, clock-in, melihat active shift, menyelesaikan shift, overtime opsional, settlement, daily assignment, dan career review.  
**Key information:** jabatan, waktu dunia, shift window, timer, punctuality eligibility, XP, performance points, personal savings, dan Restaurant capital readiness.  
**Feedback:** clock-in success, shift progress, standard completion, overtime start/completion, payroll settlement, promotion, dan daily assignment result.

Jangan menjadikan halaman Career hanya kumpulan KPI. Gunakan satu scene utama dan section rinci sebagai panel sekunder.

## 3. Freelance Market

**Fantasy/context:** pemain menjalankan pekerjaan independen di marketplace simulasi.  
**Environment:** freelance workspace, client desk, project board, atau digital studio. Environment bersifat kontekstual; tidak perlu memaksakan kantor TWENTY 8.  
**Focal point:** kontrak yang dipilih atau sedang dikerjakan.  
**Primary interactions:** browse offers, filter/search catalogue, preview quote, accept funded contract, complete work stages, submit for review, pause/resume/cancel sesuai aturan, dan menerima settlement.  
**Key information:** client, sector, deliverable, scope, difficulty, workload, gross/net reward, escrow funding source, deadline, reputation, skill, active slots, dan project progress.  
**Feedback:** quote refreshed, acceptance funded, work stage completed, contract submitted, review outcome, escrow release/refund, and net payout.

**Domain boundary:** Freelance Marketplace memiliki kontrak, reputasi, skills, project progress, dan payout history sendiri. Net payout masuk ke Personal Savings. Ia tidak mengubah TXT payroll, Company Revenue, GameState cash, lifetimeEarned, atau business profit.

## 4. Core — Personal Finance

**Fantasy/context:** personal wealth workspace dan keputusan keuangan pribadi.  
**Environment:** private banking/wealth management workspace, desk, digital portfolio room, atau visual aset pribadi.  
**Focal point:** kondisi keuangan pemain dan keputusan berikutnya.  
**Primary interactions:** memeriksa saldo, aset, kewajiban, investasi, dan rencana modal sesuai fitur yang tersedia.  
**Key information:** Personal Savings, assets, liabilities, net worth, capital readiness, transactions, and historical records.

**Domain boundary:** personal wallet dan company treasury harus tetap terpisah. Jangan memasukkan saldo corporate atau pendapatan perusahaan sebagai personal wealth.

## 5. Empire — Business Ownership and Corporate Universe

**Fantasy/context:** pemain bertindak sebagai pemilik dan pengelola perusahaan.  
**Environment:** headquarters, company portfolio, business campus, industrial district, city/country map, atau sector-specific environment.  
**Focal point:** bisnis yang dipilih, portfolio perusahaan, atau peluang ekspansi.  
**Primary interactions:** inspect owned business, allocate capital, manage strategy, expand operations, acquire assets, and review company performance, sesuai domain yang tersedia.  
**Key information:** owned entities, sector, scale, operating performance, assets, liabilities, valuation, organization, market position, and dependencies.

**Domain boundary:** perusahaan global dalam katalog dunia adalah perusahaan fiktif dan bukan otomatis menjadi milik pemain. Kepemilikan player hanya berasal dari state ownership yang valid. Real-world companies remain research references, not in-game identities.

## 6. Operations

**Fantasy/context:** pemain memahami aliran operasi dan mengelola bottleneck.  
**Environment:** logistics hub, warehouse, manufacturing line, distribution network, retail/service operations.  
**Focal point:** pipeline atau stage yang sedang dipilih.  
**Primary interactions:** inspect stage, review input/output, adjust existing operations controls, and respond to bottleneck states.  
**Key information:** inventory, capacity, production, distribution, staffing, procurement, sales, cost, throughput, and stage constraints—hanya bila tersedia dari model.

**Visual grammar:** pipeline, facility schematic, process stage, inventory status, flow and bottleneck diagram. Jangan membuat animasi barang bergerak bila engine tidak memodelkan movement tersebut.

## 7. Banking and Corporate Finance

**Fantasy/context:** pengelolaan produk finansial, treasury, utang, pembiayaan, dan transaksi perusahaan.  
**Environment:** private-bank office, relationship manager workspace, treasury room, or corporate finance desk.  
**Focal point:** hubungan finansial atau keputusan yang sedang ditinjau.  
**Primary interactions:** inspect product, review repayment, credit availability, facilities, debt, investment, cash movement, or statements based on current module capability.  
**Key information:** outstanding amount, next payment, APR, available credit, risk label, repayment history, and accounting entries.

**Visual grammar:** contextual banker/desk artwork may provide an immersive anchor, while numbers, terms, and transaction state remain precise and auditable. A character image is decorative unless a supported entity/profile gives it an actual role.

## 8. Capital Markets

**Fantasy/context:** trading and capital allocation within a simulated market.  
**Environment:** exchange floor, market terminal, issuer research desk, or institutional investment workspace.  
**Focal point:** selected instrument, quote, order book, or pending order.  
**Primary interactions:** inspect listing, review market depth, create/modify/cancel orders, review settlement, and examine portfolio impact where implemented.  
**Key information:** fictional instrument identity, price provenance, order state, market depth, fees, holdings, and risks.

**Visual grammar:** charts and data tables are appropriate primary visuals because the gameplay itself is about financial market information. Do not place decorative city backgrounds behind dense order-book data.

## 9. Workforce and Organization

**Fantasy/context:** operating a player-owned company as an employer and executive.  
**Environment:** operations office, people operations workspace, leadership boardroom, or organizational chart.  
**Focal point:** staffing state, schedule, organization, or governance decision.  
**Primary interactions:** recruitment, schedule, attendance, leave/absence, payroll, appointment, succession, and governance, subject to company ownership gates and existing rules.

**Visual grammar:** human-centered rows, organizational tree, workforce capacity, schedule boards, and decision panels. Do not create employee identity or attendance records that do not exist.

## 10. Research, Industries, Infrastructure, World Map

| Module | Primary visual representation | Interaction priority |
|---|---|---|
| Research & Development | technology tree, research facility, branch/node inspector | inspect prerequisites, cost, materials, effects |
| Industries / Strategy Lab | sector network, dependency graph, unit-economics models | compare sectors, dependencies, margins, constraints |
| Essential Infrastructure | service network, capacity map, facility status | inspect service capacity, budget, constraints |
| World Map | geographic map/globe, nodes, corridors, selected-region panel | select and inspect supported geographic entities |
| Upgrades / Expansion | upgrade path, facility/expansion preview, requirements | evaluate cost, prerequisites, and impact |
| Achievements / Prestige | milestone progression, tiers, legacy history | understand conditions, unlocks, and rewards |
| Statistics / Leaderboard | analytical charts and ranked comparison | compare metrics and rival state |
| Settings | calm, low-distraction control workspace | manage preference, accessibility, save, and backup |

## 11. Cross-module rules

1. Shared shell and shared components remain consistent.
2. Scene art, focal point, interaction model, and detail panel must be module-specific.
3. Deep links and module IDs must use the canonical navigation registry.
4. Company-gated modules must preserve existing access rules.
5. Every visualized value must trace back to state, calculation, or an explicitly labeled assumption.
6. A module is not complete because its banner looks good; its action and feedback states must also be designed.
