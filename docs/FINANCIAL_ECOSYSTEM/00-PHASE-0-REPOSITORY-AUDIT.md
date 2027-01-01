# Phase 0 — Repository Audit & Architecture Freeze

> Status: **Audit and source-of-truth mapping complete; implementation freeze remains active**
>
> Audit date: 2026-12-27
> Repository: orman1028-cpu/Beyond-Vigintillion
> Audited branch: main
> Baseline commit: cf9c1e1fdf2e6934a85e2165bd4ec26f9cc44fb8
> Save schema baseline: 22
> Scope: player-personal money, corporate treasury/accounting, income and payout adapters, persistence, navigation, tests, and banking/PFM readiness.

## 1. Executive result

The repository already contains a substantial Banking & Financial Ecosystem architecture specification, but it does not yet contain an implemented personal Financial Core, bank-account engine, payment rails, or PFM banking module.

The current spendable personal-money authority is CareerState.personalSavings. The business/corporate treasury is GameState.cash and is a separate domain. Corporate journal posting exists under src/engine/regulatory/accounting.ts and the corporate registry. The existing corporate book must be preserved; it is not a ready-made personal bank ledger and must not be duplicated or repurposed without explicit ownership and reconciliation rules.

The Phase 0 objective is met for source discovery: every personalSavings reference across the 193 TypeScript/TSX source files was scanned, and the active direct credit/debit paths identified below. The implementation freeze remains active until Phase 1 contracts and fixtures are implemented and reviewed.

## 2. Repository and application baseline

- Repository: orman1028-cpu/Beyond-Vigintillion
- Default branch: main
- Project: Vite + React + TypeScript; the application uses a modular in-repository engine.
- Latest audited main commit: cf9c1e1fdf2e6934a85e2165bd4ec26f9cc44fb8.
- Save schema: SAVE_SCHEMA_VERSION = 22 in src/engine/saveManager.ts.
- Canonical simulation clock: src/engine/worldTime.ts.
- Personal monetary representation: BigNum in CareerState and the existing corporate journal model.
- Creator Economy pending revenue currently uses JavaScript number values and converts to BigNum only when claimed. Phase 1 must remove this split at the Financial Core boundary and specify deterministic minor-unit rounding.
- Local persistence: versioned save envelope, checksum, primary/backup slots, corrupt-payload archive and backup recovery in src/engine/saveManager.ts.

The financial documentation is present under docs/FINANCIAL_ECOSYSTEM/ (README plus documents 01–10). These files are architecture specifications, not proof that the corresponding modules have already been implemented.

## 3. Confirmed money ownership and authority

| State / subsystem | Existing meaning | Phase 1 treatment |
|---|---|---|
| GameState.cash | Game business/corporate treasury | Keep outside player personal deposit; reconcile with corporate books |
| CareerState.personalSavings | Current spendable personal balance | Legacy source; migrate once to a player deposit account |
| CareerState.payrollHistory | TWENTY 8 employment/payroll evidence | Preserve as history; add finance transaction reference for new settlements |
| Freelance contract escrow | Funds reserved for accepted contracts | Not player spendable money |
| Freelance payout ledger | Gross, fee, net and completed-contract payout evidence | Preserve; reference central finance transaction |
| Creator pendingPayoutUsd | Unclaimed creator revenue held by the simulation | Not player spendable deposit until claimed |
| Creator payout history | Record of successful claims | Preserve; reference central finance transaction |
| corporateRegistry journalEntries | Corporate/legal-entity accounting | Preserve as the corporate book; do not silently mirror personal deposits here |

A player-owned company does not make its treasury the player's personal money. Transfers from personal savings to founder capital must remain an explicit movement between ownership domains.

## 4. Personal-money write-path inventory

The following direct personal balance mutations were identified in src:

| Flow | Source | Current behavior | Required Financial Core contract |
|---|---|---|---|
| TWENTY 8 payroll/rewards | src/engine/career.ts — recordCareerReward | Computes gross deductions and directly adds netAmount to personalSavings | Post exactly one payroll credit; retain payroll calculation and add finance transaction reference |
| Freelancer settlement | src/engine/freelanceMarketplace.ts — submitFreelanceContract | Marks contract paid, releases escrow and directly adds netAmount to personalSavings | Post one net payout credit using contract/payout ID as stable source reference |
| Creator payout | src/engine/creatorEconomy.ts — claimCreatorPayout | Clears pending provider payouts and directly adds the rounded aggregate to personalSavings | Post one payout credit; preserve provider attribution and payout history; use deterministic amount rounding |
| Founder capital contribution | src/engine/career.ts — contributeTxtSavings | Directly subtracts personalSavings and posts a corporate journal / increases GameState.cash | One explicit inter-domain transfer: debit player deposit, credit company cash/equity; commit both sides atomically |
| First restaurant purchase | src/engine/gameEngine.ts — resignAndBuyFirstRestaurant | Checks personalSavings, calls founder contribution, then acquires the business | Keep the current gameplay flow, but use a single validated, recoverable transaction chain; do not mint or mirror capital |

The direct balance scan found no additional personalSavings mutations in the remaining source files. Additional references are read-side consumers and tests, including CareerView, ExecutiveWorkspace, FreelanceMarketplaceView, the employment modal, and career progression/restaurant eligibility logic.

### 4.1 Existing replay protection is not central-ledger idempotency

- Career payroll has a deterministic event/day ID and checks payrollHistory before adding a reward.
- Freelancer payout uses a contract-derived payout ID and changes contract status to paid.
- Creator payout uses a day/history-derived record ID and clears pending balances during claim.

These are useful source-domain guards, but none currently posts through a shared player Financial Core or records a canonical account transaction ID. Phase 1 must preserve the source guards and add central idempotency keys. Replaying the same source event must return the original posting result; a reused key with changed payload must be rejected.

### 4.2 Amount precision

Career and corporate journals use BigNum. Creator Economy tracks revenue and pending payouts using JavaScript numbers, rounds to two decimal places and then converts the total to BigNum at claim time. The Financial Core must establish one explicit currency/minor-unit policy, validate all incoming amounts, and avoid floating-point arithmetic during posting, balance projection and reconciliation.

## 5. Corporate accounting boundary

Existing corporate accounting is implemented in:

- src/engine/regulatory/accounting.ts
- src/engine/regulatory/registry.ts
- src/engine/regulatory/types.ts

The accounting engine already supports balanced journal posting, duplicate transaction-ID rejection, trial balance, income statement, balance sheet and journal-integrity checks. Its journals are tied to corporate entities and corporate account codes.

Decision:

1. Preserve the corporate accounting subsystem and its current business workflows.
2. Do not use GameState.cash as the opening balance of the player's bank deposit.
3. Do not post the same cash into both a corporate treasury balance and an independently spendable business-bank mirror.
4. Define a business-bank adapter and reconciliation contract only when company bank accounts are introduced.
5. For founder capital, post a personal-side debit and company-side capital/cash credit as one state transition with rollback/failure safety.

The corporate workforce payroll engine in src/engine/workforcePayroll.ts is also distinct from TWENTY 8 player employment income. It must remain in the employer/corporate payroll domain. The personal bank account may later receive an employee's net pay through an explicitly modelled payroll payment, not by treating corporate payroll payable as personal savings automatically.

## 6. Save, migration and recovery findings

Current save implementation:

- SAVE_SCHEMA_VERSION is 22.
- serializeState persists CareerState, FreelanceMarketState, CreatorEconomyState and CorporateRegistryState.
- GameState / SerializedGameState do not currently declare a player banking/financial-core state.
- No personal-balance migration marker or personal opening-balance journal exists.
- deserializeAndMigrateState normalizes legacy data into the current state shape; it creates a corporate opening journal when corporateRegistry is absent, funded from GameState.cash. That corporate migration is not a personal savings migration.
- CareerState.personalSavings remains serialized and spendable after load.
- saveGameToStorage preserves primary/backup behavior and archives unreadable payloads. loadGameFromStorage attempts primary then backup and reports corruption if recovery fails.

Required v23+ migration contract (exact version to be chosen when implementation begins):

1. Read and validate the v22 personalSavings value.
2. Create or identify exactly one default/selected personal deposit account.
3. Create a deterministic opening-balance entry only for the legacy personal amount; zero must not create income or fictitious funds.
4. Record a migration marker containing migration ID, source schema, source amount/hash and completion status.
5. Reconcile pre-migration personal liquidity to post-migration available + held personal funds.
6. Convert personalSavings into a derived, read-only compatibility projection while old consumers are migrated; it must not remain an independently spendable value.
7. Preserve payroll history, freelance contracts/escrow/payout records, creator pending payouts/history, company cash, corporate registry and save timestamps.
8. Build and validate a candidate migrated state before replacing the persisted state. A failed migration must leave the previous save and backup recoverable.
9. Re-loading and saving the same v22 payload repeatedly must never create another opening deposit.

Required migration fixtures: v22 with zero savings; non-zero savings; no career; active career; resigned career; legacy-exempt career; active freelance contract/escrow; unpaid creator pending revenue; previous creator payouts; business owner with corporate journals; malformed or checksum-invalid primary with a valid backup.

## 7. Offline and transaction consistency

The current persistence model is local-save oriented and supports offline gameplay. The audited code does not establish a cloud banking backend or a multi-device financial synchronization protocol.

Phase 1 must use the same pure domain commands and validations regardless of browser connectivity. A local committed transaction must be stored once, carry a stable ID and canonical simulation timestamp, survive reload, and not replay when the same source event is delivered again.

Do not implement network-dependent banking calls. If cloud saves or multiplayer are introduced later, money synchronization requires versioned commands and conflict detection; last-write-wins balance merging is prohibited.

worldTime remains the canonical simulation clock. Do not substitute device wall-clock timestamps for simulation-effective financial dates.

## 8. Existing tests and CI evidence

Relevant current tests include:

- src/engine/financialIntegrity.test.ts — business cash, supply-chain and corporate balance-sheet invariants plus general save migration.
- src/engine/career.test.ts — TWENTY 8 rewards, savings and career progression.
- src/engine/freelanceMarketplace.test.ts — freelance escrow, payout and personal savings behavior.
- src/engine/creatorEconomy.test.ts — pending revenue, payout claims and business-cash separation.
- src/engine/regulatory/regulatory.test.ts — corporate accounting/regulatory behavior.
- src/engine/workforcePayroll.test.ts — corporate workforce payroll.

No dedicated player-bank, central personal ledger, card authorization/capture, ATM inventory, interbank settlement, wallet, QR merchant settlement or PFM acceptance suite exists yet.

The current GitHub Actions CI run for baseline commit cf9c1e1fdf2e6934a85e2165bd4ec26f9cc44fb8 completed successfully. Its workflow runs TypeScript checking, the configured test suite, production build and PWA verification. This is baseline CI evidence only; it is not evidence that the not-yet-implemented banking flows pass.

## 9. UI and navigation findings

src/navigation/registry.ts is the canonical navigation registry for desktop/mobile navigation, breadcrumbs, command-palette destinations and deep links.

There are current views for Career, Freelance Marketplace, Creator Economy and Corporate finance. The existing Corporate view is not a player banking module. No Banking & Payments, ATM, Cards, Wallet or personal PFM route is registered.

Decision: do not expose incomplete banking/PFM menu entries. Add routes only when the corresponding first end-to-end flow is implemented, validated and covered by acceptance tests.

Reuse the existing navigation registry, responsive shell and visual system. Do not create a parallel UI system or change unrelated modules during the financial-core cutover.

## 10. Phase 0 findings register

| ID | Finding | Severity | Required treatment |
|---|---|---|---|
| P0-01 | personalSavings is still the spendable personal-money authority | Critical | One-time migration and compatibility cutover in Phase 1 |
| P0-02 | Three income sources directly mutate personalSavings | Critical | Payroll, freelancer and creator payout adapters |
| P0-03 | No player Financial Core/banking state in GameState | Critical | Add typed personal finance state and central commands |
| P0-04 | Source-domain deduplication is not central ledger idempotency | High | Stable idempotency keys and payload conflict rejection |
| P0-05 | Creator pending payout uses JavaScript floating point | High | Define currency precision and deterministic amount conversion |
| P0-06 | Founder capital crosses personal/corporate domains | Critical | Atomic cross-domain transfer and reconciliation |
| P0-07 | Corporate journal cannot be treated as personal bank ledger | Critical | Preserve separate books and explicit ownership |
| P0-08 | Save schema v22 has no personal-bank migration marker | Critical | Candidate-state migration, backup safety and fixtures |
| P0-09 | No bank/ATM/card/wallet/QR/PFM UI or domain modules | High | Implement in dependency order; delay navigation |
| P0-10 | Existing tests do not cover the proposed banking acceptance matrix | High | Add domain-level test suites per phase |

## 11. Architecture freeze decisions

The following decisions are binding for Phase 1 onward:

1. One authoritative player Financial Core owns personal account transactions and posted balances.
2. All income, transfers, withdrawals, fees, refunds and capital contributions are commands; UI and feature modules never set target balances directly.
3. Each posted journal balances, uses stable transaction identity and is immutable. Corrections use linked reversals.
4. Career payroll, freelance settlement and creator payout remain responsible for their own eligibility/calculation/history, then call the same personal-payment adapter.
5. Corporate treasury, company accounting, freelance escrow and creator pending revenue are not player spendable bank deposits.
6. Transfers conserve value except explicitly posted fees or legitimate source income/expense.
7. Personal account migration is one-time, deterministic and recoverable.
8. The implementation remains a modular monolith in the existing TypeScript engine unless a real requirement proves otherwise.
9. Banking routes remain hidden until a working end-to-end flow is acceptance-tested.
10. No unrelated economy balancing, career redesign or broad UI refactor is bundled into ledger changes.

## 12. Phase 0 exit decision

**PASS — repository source discovery and architecture freeze.** All personal balance write paths discovered in the application source have been mapped; the personal/corporate ownership boundary and legacy save behavior are documented; and the Phase 1 integration contracts are defined.

**Not certified:** no application code has been changed by this audit, no personal bank has been implemented, and no new banking acceptance tests have been run. Phase 1 is authorized to begin only against this frozen contract, with the v22 migration fixtures and transaction invariants treated as mandatory work.

## 13. Phase 1 entry checklist

- [ ] Introduce typed personal financial state and account identifiers.
- [ ] Implement the central journal/transaction command model with BigNum/minor-unit precision.
- [ ] Implement balanced posting, available/ledger balance, holds, reversal, idempotency and reconciliation.
- [ ] Add deterministic v22 opening-balance migration and compatibility projection.
- [ ] Route TWENTY 8 payroll, freelance payout and creator payout through the same adapter.
- [ ] Convert founder capital contribution into an explicit personal-to-company transfer.
- [ ] Add old-save migration, duplicate settlement, rollback, reload and offline replay tests.
- [ ] Keep current UI and routes unchanged until the first bank account flow is ready.
