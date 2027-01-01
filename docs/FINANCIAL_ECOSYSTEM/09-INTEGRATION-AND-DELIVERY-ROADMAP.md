# Integration Contracts & Delivery Roadmap

## 1. Delivery rule

This roadmap has eight core phases (0–7) and one optional global expansion phase (8). Each phase has a separate acceptance gate. Do not begin the next phase while the current gate is open.

The ecosystem is documentation-first. A menu, screen, demo balance or successful production build is not evidence of a working financial system. The system is complete only when transactions, balances, integration, persistence, recovery and user workflows pass together.

The repository already has an economy, save model, navigation registry, TWENTY 8 player career, freelance settlement, Creator Economy, corporate accounting, world clock and UI system. Extend these systems. Do not introduce competing balance stores or replace existing corporate accounting.

## 2. Frozen source-of-truth map

| Existing system | Current responsibility | Required future contract |
|---|---|---|
| GameState.cash | Business/corporate treasury | Remains separate from player personal funds; business account adapter is a future separate book |
| CareerState.personalSavings | Legacy compatibility projection of total personal ledger wealth | Never an independent spendable balance; derive from Financial Core |
| Career payroll / payrollHistory | TWENTY 8 payroll calculation and history | Net salary posts through primary receiving-account resolver; store finance transaction reference |
| Freelance escrow / payout ledger | Client funding, contract workflow, fee and net payout | Preserve escrow and project history; net payout posts once to the selected bank ledger account |
| Creator pending payouts / payout history | Simulated unclaimed income and claim history | Pending revenue is not spendable; successful claim posts once to the selected bank ledger account |
| Corporate registry/accounting | Company journals, assets, payables and corporate accounting | Preserve the existing corporate book; explicitly reconcile any future company deposit account |
| worldTime | Canonical simulation clock | Source of effective financial date/time |
| saveManager.ts | Local persistence, checksum, backup, recovery and normalization | Versioned, atomic and idempotent personal finance migration |
| navigation/registry.ts | Canonical UI route registry | Add menu routes only when their first end-to-end acceptance flow is ready |
| Existing UI system | Responsive shell and shared visual conventions | Reuse; avoid a parallel design system |

### Personal flow migration matrix

| Source / flow | Current behavior | Target |
|---|---|---|
| TWENTY 8 payroll | Directly credits personalSavings | Idempotent payroll settlement credit |
| Freelancer settlement | Directly credits personalSavings | Idempotent freelance payout credit |
| Creator payout claim | Clears pending revenue and credits personalSavings | Idempotent creator payout credit |
| Founder capital | Debits personalSavings and posts corporate cash/equity | Atomic personal-to-company transfer with two-sided evidence |
| Restaurant acquisition | Uses founder contribution then business acquisition | Preserve value and commit safely; no duplicate source of funds |

Personal savings migration must not include GameState.cash, corporate journal balances, freelance escrow or unclaimed Creator Economy revenue.

## 3. Command and journal contracts

All financial operations must pass through typed domain commands. UI submits intent, not arbitrary balances.

The command set may include:

- Account lifecycle: open, close, freeze, reactivate, select primary receiving account.
- Money movement: deposit, withdrawal, internal transfer, interbank transfer, fee, refund, reversal.
- Income adapters: TWENTY 8 payroll, freelance payout, creator payout, employer payroll payment.
- Instrument processing: card issue/freeze, authorization, capture, reversal and ATM operation.
- Wallet and merchant: top-up, cash-out, wallet transfer, QR payment, merchant capture and settlement.
- PFM: budget creation, category allocation, savings-goal allocation and account aggregation.

Every successful posting must return a stable transaction reference, source reference, posted state and player-readable result. Rejected commands must return a stable reason code. Duplicate requests with the same idempotency key and same payload return the original outcome; the same key with a different payload is rejected.

Posted journals are immutable. A reversal references its original transaction and cannot exceed the remaining reversible amount. Pending authorization/clearing states are not posted settlement.

## 4. Suggested implementation boundaries

Keep a modular monolith in the existing TypeScript game engine.

Suggested domain boundary:

```
src/engine/finance/
  index.ts
  types.ts
  institutions.ts
  accounts.ts
  ledger.ts
  transactions.ts
  reconciliation.ts
  incomeAdapters.ts
  cards.ts
  atm.ts
  paymentRails.ts
  wallets.ts
  merchants.ts
  pfm.ts
  finance.test.ts
src/engine/finance/data/
  institutions.ts
  products.ts
  feePolicies.ts
  rails.ts
```

These paths are a proposed boundary, not a requirement to create empty files. Implement only the modules required by the active phase. Reuse BigNum and the repository's established validation/test patterns. Preserve src/engine/regulatory/accounting.ts for the current corporate accounting domain; do not silently turn it into a universal personal bank ledger.

## 5. Core delivery phases

### PHASE 0 — Repository Audit & Architecture Freeze

**Scope**
- Inspect Financial Core/accounting, GameState/CareerState, personal savings, TWENTY 8 payroll, freelance settlement, Creator Economy payout, corporate accounting, save migration/recovery, offline execution, navigation and test coverage.
- Inventory every write/read path for personal and corporate balances.
- Identify canonical money representation, timestamp source and current persistence behavior.
- Freeze ownership boundaries and integration contracts.
- Create old-save fixtures and phase acceptance matrix.

**Exit gate**
- All spendable balance owners and write paths are mapped.
- No unexplained second spendable balance remains in the design.
- Every personal income/outflow source has a migration/adapter contract.
- Corporate accounting and personal money boundaries are explicit.

Audit record: [00 — Phase 0 Repository Audit](./00-PHASE-0-REPOSITORY-AUDIT.md).

### PHASE 1 — Financial Core & Central Ledger

**Status: IMPLEMENTED — AUTOMATED ACCEPTANCE PASS**

Implementation report: [11 — Phase 1 Implementation Report](./11-PHASE-1-IMPLEMENTATION-REPORT.md). Merged to `main` in PR #20, PR #21 and PR #22; schema v23; final main-branch CI: 385/385 tests passed, typecheck/build/PWA passed.

**Implemented scope**: personal ledger/journals, idempotent credit/debit commands, full reversals, indexed reconciliation and derived balance projection, v22 migration, TWENTY 8/freelancer/Creator payout adapters, and founder-capital personal debit linked to corporate accounting.

**Deferred from this phase**: commercial bank account identities, holds/available-vs-posted distinction, authorization lifecycle, multi-currency/FX and partial reversals. These must be added only in their declared downstream phases.

**Scope**
- Player personal-finance state and the Phase 1 currency contract (USD); per-institution account identity is Phase 2.
- Balanced double-entry journal and authoritative account balances.
- Derived posted-balance projection and reconciliation against journal-derived balance. Authorization holds, pending credits and separate available-balance calculation are deferred to Phase 3 when card/payment authorization exists.
- Transaction command lifecycle, validation and stable idempotency keys.
- Settlement, reversal, reconciliation and immutable audit trail.
- Deterministic transaction IDs, source references and canonical simulation timestamps.
- One-time v22-to-v23 migration of legacy personalSavings into `PLAYER.PERSONAL_FUNDS`.
- Shared personal-payment adapter for TWENTY 8 payroll, Freelance Marketplace and Creator Economy.
- Explicit personal-to-company founder-capital debit linked to the existing corporate journal.
- Full reversal, idempotency, indexed reconciliation, and an in-memory posted-balance projection rebuilt on load.

**Exit gate**
- Every posted journal balances.
- Replaying a command cannot duplicate a credit/debit.
- Same-key/different-payload commands are rejected.
- Personal debits cannot exceed the posted balance; rejected commands leave the financial state unchanged.
- v22-to-v23 migration preserves exact personal liquidity and cannot run twice.
- All three personal income sources credit the same authoritative account path.
- Corporate cash, corporate books, freelance escrow and creator pending payouts remain unchanged unless a valid transfer/settlement command acts on them.
- Final main-branch CI (run `52057121499`): 385/385 tests PASS, zero failures; typecheck, production build and PWA verification PASS.

### PHASE 2 — Commercial Banking System

**Status: IMPLEMENTED — PHASE 2 ACCEPTANCE PASS**

Implementation evidence: [12 — Phase 2 Implementation Report](./12-PHASE-2-IMPLEMENTATION-REPORT.md). Merged through PR #23, #24 and #25. Backend merge: 71ce6b89b7297a47023d0b13d4cadecbd4416ebd; player-facing merge: 55ca7b985efcd5e869c8391dd1a006f9adaa1df5; full save-round-trip test merge: 99b0ea2279227cee147360341cf9130e398f1675. Final acceptance suite: 398/398 tests passed, zero failed; typecheck, production build and PWA verification passed. GitHub Pages publish workflow passed for the merged application revision.

**Implemented scope**
- Simulated financial institution registry with eight provider references and generic fictional savings/transaction products.
- Player-owned account identity, deterministic game-only account number, ownership, status lifecycle and configured product/account limits.
- First-account migration from the Phase 1 aggregate account into a deposit sub-ledger using a balanced, idempotent transfer. Total wealth remains constant; zero legacy balance creates no fictitious deposit.
- Additional account opening, primary receiving-account selection, freeze/reactivate and guarded closure.
- Same-bank internal account transfers with per-product single/daily limits; transfers do not alter total wealth.
- Statement generation from posted Financial Core journals, not UI-only history.
- Primary receiving-account routing for TWENTY 8 payroll, Freelance Marketplace payout and Creator Economy claim.
- Personal Banking navigation/workspace; balances read from ledger, no independent spendable balance in UI.
- Save schema v24. v22/v23 saves remain loadable with a pending empty bank registry; migration to the first selected account happens only when the player opens an account.
- USD-only policy and explicit simulation-only disclosure.

**Deliberate Phase 2 limits**
- No real bank connection, KYC, real customer data, account credentials or real-money settlement.
- No CRD/GLD conversion or FX.
- No interbank transfers, ATM, debit/virtual card, wallet, QR/merchant acquiring or PFM.
- No authorization holds, available-vs-posted lifecycle, overdraft or partial reversals.
- No claim of Phase 7 SOLID certification.

**Exit gate**
- Player can open and manage a personal simulated bank account.
- Every implemented eligible personal income source credits the selected active receiving account exactly once.
- Account statements reconcile to posted ledger entries.
- Account status, ownership and transfer limits are enforced by domain commands.
- First-account migration, internal transfers and save/reload preserve exact total personal wealth.
- Legacy v22/v23 saves retain existing personal funds without duplicate migration.

**Evidence**
- PR #23 backend: 394/394 tests, typecheck, build and PWA PASS; merge commit 71ce6b89b7297a47023d0b13d4cadecbd4416ebd.
- PR #24 player UI/income routing: 397/397 tests, typecheck, build and PWA PASS; merge commit 55ca7b985efcd5e869c8391dd1a006f9adaa1df5.
- PR #25 v24 full save round-trip acceptance: 398/398 tests, typecheck, build and PWA PASS; merge commit 99b0ea2279227cee147360341cf9130e398f1675.
- Main CI for commit 55ca7b9: run 52061733818 PASS. Main GitHub Pages deployment: run 52061733785 PASS.
- Vercel preview check for the UI PR was rate-limited (build-rate-limit). This was not a source-build failure; configured GitHub Pages publish workflow passed.

### PHASE 3 — Digital Banking, ATM & Card Infrastructure

**Status: ACCEPTED BY PROJECT OWNER — MERGED TO MAIN**

PR #27 merged at `45cd02d5622cb1fa1a467a45edb7cdfcfee6c7d9`. CI #430 and post-merge CI #431 passed typecheck, 424/424 tests, production build, PWA and browser acceptance. The physical-device installed-PWA test was not performed; the project owner explicitly accepted that remaining item as a residual risk on 2026-12-27. It is not counted as a passed test.

**Scope**
- Mobile/digital banking account controls.
- Debit and virtual debit card issuance, lifecycle, PIN simulation and controls.
- Card authorization, capture, reversal, expiration and freeze.
- ATM registry, operator, availability and cash inventory by denomination.
- Cash withdrawal and cash deposit.
- Receipts and account statement linkage.

**Exit gate**
- Card and ATM activity uses account authorization and central transactions.
- Withdrawal requires sufficient account balance and ATM cash inventory.
- Deposit requires valid cash-in inventory/terminal rules.
- Bank deposit, physical cash and ATM inventory reconcile exactly.
- Holds, declined operations and duplicate captures cannot create or destroy funds.

### PHASE 4 — Interbank Network & Settlement

**Status: ACCEPTED — MERGED PR #28**

Implementation report: [14 — Phase 4 Implementation Report](./14-PHASE-4-IMPLEMENTATION-REPORT.md). The project owner accepted Phase 4 on 2026-12-27; PR #28 was merged into `main` at `b7cf81aa0c3048867fffd6d7c30956fb5d73f734`. CI #450 passed 434/434 tests, TypeScript, production build, PWA and browser acceptance. CI #452 revalidated the documentation tip. The release boundary remains a simulation between player-owned accounts at different institutions; it is not a real interbank switch or funded settlement engine.

**Scope**
- Multiple commercial banks and participant accounts.
- Interbank payment switching and routing.
- Clearing records, settlement batches and participant obligations.
- Transfer fees, limits and availability policies.
- Shared ATM access and network fee handling.
- Transaction monitoring, exception queue and reconciliation reports.

**Exit gate**
- Interbank payments have deterministic lifecycle and participant references.
- Clearing obligations equal final settlement.
- All bank and network books reconcile.
- Duplicate, delayed, reversed and failed messages cannot post twice or leave unexplained balances.

### PHASE 5 — Digital Wallet, QR & Merchant Payments

**Status: AUTOMATED ACCEPTANCE PASS — DRAFT PR #29; PROJECT-OWNER ACCEPTANCE PENDING; NOT MERGED**

Implementation report: [15 — Phase 5 Implementation Report](./15-PHASE-5-IMPLEMENTATION-REPORT.md). CI #480 (`52088435168`) passed TypeScript, **440/440 unit tests**, production build, PWA verification and browser acceptance. Browser evidence includes wallet top-up/cash-out, QR merchant capture, merchant net settlement, bounded refunds, save v27 online/offline persistence and backup recovery. Physical-device PWA installation was not performed; browser/touch emulation is not represented as a device test. PR #29 awaits explicit owner acceptance.

**Scope**
- Simulated digital-wallet providers and wallet accounts.
- Wallet top-up, cash-out and wallet-to-wallet transfer.
- QR payment instruction/standard simulation; no real QR payloads.
- Merchant onboarding, acquiring and settlement accounts.
- Payment authorization/capture, merchant settlement batches.
- Merchant net-payable projection; transfer into a withdrawable merchant/corporate treasury is deferred.
- Refunds, fees, reversals and optional cashback as a separately funded reward.

**Exit gate**
- Bank, wallet, network, player and merchant balances reconcile.
- Top-up/cash-out moves existing funds instead of minting value.
- Merchant receives exactly the posted net settlement.
- Refunds are bounded by original captured transactions.
- QR replay and duplicate settlement are idempotent.

### PHASE 6 — Personal Financial Management

**Scope**
- Consolidated player financial dashboard.
- Multi-bank deposit and wallet aggregation.
- Cash-on-hand and eligible liquid asset view.
- Transaction categorization and cash-flow analytics.
- Budget and category allocation.
- Savings goals as earmarks, never additional assets.
- Financial Coach, contextual intelligence and explainable insights.
- Financial achievements and progression integration.

**Exit gate**
- PFM totals reconcile to eligible Financial Core account balances.
- Internal transfers are not counted as income or expense.
- Escrow, pending payouts, business treasury and unavailable funds are excluded or explicitly labelled.
- Budgets and savings goals do not inflate net worth.
- PFM survives career resignation, business ownership, save/reload and offline use.

### PHASE 7 — SOLID Certification & Production Hardening

**Scope**
- End-to-end financial transaction audit from every source to every destination.
- Cross-module and corporate/personal boundary reconciliation.
- Old-save migration, repeated load/save, corrupt-primary recovery and backup restore regression.
- Offline/reload determinism and duplicate event replay.
- Property-based or invariant tests for double-entry, conservation, idempotency and reversals.
- Security review of command validation, ownership, limits, malformed saves and local tampering.
- Mobile/desktop responsive tests, accessibility and transaction feedback.
- Performance profiling, bounded ledger history/checkpoints and save-size controls.
- Production build, PWA checks, deployment and post-deploy smoke verification.

**Five SOLID standards**
1. Financial Integrity — no duplicate money, unbalanced journals or unexplained value creation/destruction.
2. Functional Completeness — all phase features work end-to-end, including failure and reversal paths.
3. Integration Integrity — all modules use the same financial source of truth and explicit adapters.
4. Reliability — save, reload, backup, migration and offline outcomes remain deterministic.
5. UX & Performance — responsive, accessible, comprehensible and performant on mobile and desktop.

**Exit gate**
- All mandatory automated, regression and acceptance tests PASS.
- No open critical/high financial-integrity issue.
- Reconciliation reports show zero unexplained difference.
- Old-save fixtures and recovery tests pass.
- Production build/deployment and real-device smoke tests are verified.
- A build/deployment success alone does not award SOLID certification.

## 6. PHASE 8 — Global Financial Ecosystem (post-SOLID expansion)

Phase 8 is not part of domestic SOLID certification. It may begin only after Phase 7 is certified.

**Scope**
- International bank institutions and correspondent banking.
- Global wallet simulation.
- Visa/Mastercard-style global card-network simulation.
- Multi-currency accounts and currency-specific balance books.
- FX quotes, spread, conversion and realized FX gain/loss.
- International remittance and corridor availability.
- Cross-border clearing and settlement.
- International card purchase and merchant settlement.

**Exit gate**
- Every currency journal balances independently.
- FX conversion uses explicit source and destination currency legs with a captured quote.
- No arithmetic addition of unlike currencies.
- Remittance and correspondent settlement reconcile across every participant.
- Fees, spread, refunds and chargebacks are traceable.

## 7. Dependency chain and sequencing

```
PHASE 0: Repository Audit & Architecture Freeze
                  |
PHASE 1: Financial Core & Central Ledger
                  |
PHASE 2: Commercial Banking System
                  |
PHASE 3: Digital Banking, ATM & Cards
                  |
PHASE 4: Interbank Network & Settlement
                  |
PHASE 5: Wallet, QR & Merchant Payments
                  |
PHASE 6: Personal Financial Management
                  |
PHASE 7: SOLID Certification & Production Hardening
                  |
          SOLID DOMESTIC CORE
                  |
PHASE 8: Global Financial Ecosystem
```

Do not build PFM against imaginary providers. Do not build card/ATM settlement before account balances and holds exist. Do not add international FX before domestic ledger and payment settlement are certified.

## 8. Release and compatibility rules

- Each phase is a small, independently testable implementation increment.
- Do not bundle unrelated UI redesigns or economy balancing into financial-ledger changes.
- Preserve player progression, payroll history, freelancer contracts/escrow/payout history, creator pending revenue/history and corporate journals.
- Use candidate-state migration and retain recoverable save backups.
- Keep legacy personalSavings serialization/read compatibility only as a derived projection during cutover; never allow old and new balances to be independently spendable.
- Use shadow reconciliation before deleting compatibility paths.
- Do not publish incomplete Banking/PFM routes.
- Keep all bank, provider, account, product, ATM, card, fee, limit and availability parameters in data/configuration, not hard-coded UI logic.
- No real bank credential, real card data, real QR payload, payment API or real-money settlement is used by this simulation.

## 9. SOLID production release gate

A phase cannot be marked complete without:
- TypeScript typecheck.
- Full configured unit test suite.
- Phase-specific financial tests.
- Save migration and recovery fixtures.
- Production build.
- PWA verification.
- Reconciliation/invariant diagnostic.
- Manual responsive mobile and desktop checks.
- Verified deployment and post-deploy smoke test where that phase is released.

The phase owner must report evidence, failed tests and accepted residual risks. A checklist is not complete merely because a UI is present.


## 10. Phase status and current handoff

| Phase | Status | Evidence / condition |
|---|---|---|
| 0 — Repository Audit & Architecture Freeze | PASS | Audit report in `00-PHASE-0-REPOSITORY-AUDIT.md` |
| 1 — Financial Core & Central Ledger | PASS — engine scope | Merged PR #20/#21/#22; schema v23; 385/385 tests PASS; see Phase 1 report |
| 2 — Commercial Banking System | PASS | PR #23/#24/#25 merged; schema v24; 398/398 tests; typecheck/build/PWA and GitHub Pages PASS; see Phase 2 report |
| 3 — Digital Banking, ATM & Cards | ACCEPTED — MERGED PR #27 | CI #430 pre-merge and #431 post-merge passed 424/424 tests, typecheck, build, PWA and browser acceptance. Physical-device PWA smoke test was not run; owner accepted this as a residual risk on 2026-12-27. |
| 4 — Interbank Network & Settlement | ACCEPTED — MERGED PR #28 | Owner accepted 2026-12-27. Merge `b7cf81aa0c3048867fffd6d7c30956fb5d73f734`; CI #450 and documentation-tip CI #452 passed. |
| 5 — Digital Wallet, QR & Merchant Payments | AUTOMATED ACCEPTANCE PASS — DRAFT PR #29 | CI #480: TypeScript, 440/440 tests, production build, PWA and browser acceptance PASS. Project-owner acceptance and merge pending. |
| 6 — Personal Financial Management | NOT STARTED | Depends on accepted Phase 5 wallet/merchant accounting and reconciliation |
| 7 — SOLID Certification | NOT STARTED | Requires full domestic ecosystem and manual/recovery/security/performance acceptance |
| 8 — Global Financial Ecosystem | DEFERRED | Only after Phase 7 SOLID |

Phase 3 was accepted and merged through PR #27 at `45cd02d5622cb1fa1a467a45edb7cdfcfee6c7d9`; its physical-device PWA test remains an explicitly accepted residual risk. Phase 4 was accepted and merged through PR #28 at `b7cf81aa0c3048867fffd6d7c30956fb5d73f734`. Phase 5 implementation and automated acceptance pass on Draft PR #29; explicit owner acceptance and merge remain pending. See [13](./13-PHASE-3-IMPLEMENTATION-REPORT.md), [14](./14-PHASE-4-IMPLEMENTATION-REPORT.md) and [15](./15-PHASE-5-IMPLEMENTATION-REPORT.md).
