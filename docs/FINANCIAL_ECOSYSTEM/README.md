# Financial Ecosystem — Documentation Index

> Status: **Phase 0–3 accepted; Phase 4 accepted and merged; Phase 5 automated acceptance PASS on Draft PR #29 (owner acceptance pending)**
>
> Version: 1.6
> Prepared: 2026-12-27
> Phase 4 main merge commit: b7cf81aa0c3048867fffd6d7c30956fb5d73f734
> Scope: simulated banking, payment infrastructure and Personal Financial Management (PFM) for Beyond Vigintillion.

## Purpose

The Financial Ecosystem defines how money is held, transferred, paid, settled, reported and managed in Beyond Vigintillion. It deliberately separates:

1. **Financial Core** — authoritative accounting, balances, transaction processing and reconciliation.
2. **Banking & Payments Ecosystem (BPE)** — banks, accounts, branches, ATMs, cards, wallet providers, payment rails, merchants and settlement.
3. **Personal Financial Management (PFM)** — the player's consolidated personal-finance workspace, budgets, savings goals and financial intelligence.

The modules depend on one Financial Core. They must not create independent, competing cash balances.

## Current repository facts audited

- The application is a Vite + React + TypeScript game.
- GameState.cash remains business/corporate treasury; it is not a player's personal bank deposit.
- GameState.personalFinance is the only authoritative personal-money ledger. CareerState.personalSavings remains a compatibility projection of total personal ledger wealth, never a second spendable source.
- GameState.banking stores provider/account identities, status, product snapshots, receiving-account selection and migration metadata. It contains no independent account-balance field.
- Bank deposits, physical cash-on-hand and wallet balances are read from Financial Core journal sub-accounts. `postedBalance` remains total player personal wealth across legacy aggregate, deposits, cash and registered wallet sub-ledgers.
- First-account opening transfers the complete legacy aggregate into the first deposit sub-ledger through one balanced, idempotent journal. Wealth before and after migration is identical.
- TWENTY 8 payroll, Freelance Marketplace settlement and Creator Economy payout claims post to the selected active primary receiving account; each flow retains its Financial Core transaction reference.
- Founder-capital contribution debits the selected personal receiving account and remains linked to the existing corporate journal transition.
- Freelance contract escrow and unclaimed Creator Economy revenue remain outside player-spendable deposits.
- Eight real-world institution names are used only as simulated provider references. Products, account identifiers, fee policy and transactions are fictional; no external bank integration or real identity/credential collection exists.
- Phase 3 was accepted by the project owner on 2026-12-27 and merged through PR #27 at `45cd02d5622cb1fa1a467a45edb7cdfcfee6c7d9`. CI #430 pre-merge and #431 post-merge passed typecheck, 424/424 tests, production build, PWA and browser acceptance. A physical-device installed-PWA test was not performed; the owner accepted this as a residual risk, not as a passing test.
- USD is the only supported bank-account currency. There is no implicit CRD/GLD conversion or FX.
- Phase 3 digital banking/cards/ATM and Phase 4 interbank switching/clearing/settlement are merged on `main`; Phase 4 merge commit is `b7cf81aa0c3048867fffd6d7c30956fb5d73f734`. Phase 5 wallet/QR/merchant payments have passed CI #480 (440/440 tests, TypeScript, production build, PWA and browser acceptance) on Draft PR #29; explicit owner acceptance and merge are pending. PFM remains deferred. Merchant settlement is currently a net-payable projection; actual merchant treasury payout remains deferred.
- Corporate accounting in src/engine/regulatory/accounting.ts remains separate and unchanged.
- worldTime remains the canonical simulation clock.
- The accepted Phase 4 `main` baseline uses SAVE_SCHEMA_VERSION 26. Phase 5 advances its branch to v27: v26 saves retain Financial Core, banks, cards, ATM, interbank holds/history and all other progress while receiving an empty wallet/payment state. Wallet value is introduced only as a zero-balance registered Financial Core sub-account. Earlier v22–v25 compatibility paths remain covered by migration tests.

Phase 0 findings are in [00](./00-PHASE-0-REPOSITORY-AUDIT.md). Delivery evidence for Phase 1–5 is in [11](./11-PHASE-1-IMPLEMENTATION-REPORT.md), [12](./12-PHASE-2-IMPLEMENTATION-REPORT.md), [13](./13-PHASE-3-IMPLEMENTATION-REPORT.md), [14](./14-PHASE-4-IMPLEMENTATION-REPORT.md) and [15](./15-PHASE-5-IMPLEMENTATION-REPORT.md). Phase 3 and Phase 4 are accepted and merged; Phase 5 has passed automated acceptance on Draft PR #29 and awaits project-owner acceptance.

## Document map

| Document | Purpose |
|---|---|
| [00 — Phase 0 Repository Audit](./00-PHASE-0-REPOSITORY-AUDIT.md) | Verified current source-of-truth map, gaps and Phase 1 entry contract |
| [01 — Master Architecture](./01-BPE-MASTER-ARCHITECTURE.md) | System boundaries, layers, principles and dependency graph |
| [02 — Financial Core & Ledger](./02-FINANCIAL-CORE-LEDGER.md) | Double-entry accounting, transaction lifecycle, balance rules and settlement |
| [03 — Banks, Accounts & Products](./03-BANKS-ACCOUNTS-AND-PRODUCTS.md) | Financial institutions, account types, banking products and customer lifecycle |
| [04 — Payment Rails, ATM, Cards & Wallets](./04-PAYMENT-RAILS-ATM-CARDS-AND-WALLETS.md) | Payment networks, ATM operations, cards, QR payments and digital wallets |
| [05 — Real-World Brand Catalog & Jurisdictions](./05-REAL-WORLD-BRAND-CATALOG-AND-JURISDICTION.md) | Brand registry, country coverage, legal/asset-use controls and data provenance |
| [06 — Personal Financial Management](./06-PERSONAL-FINANCIAL-MANAGEMENT.md) | PFM screens, account aggregation, budgets, goals and financial intelligence |
| [07 — Data Model & State Migration](./07-DATA-MODEL-AND-STATE-MIGRATION.md) | Domain entities, persistence, save compatibility and existing-balance migration |
| [08 — Economy, Gameplay & Progression](./08-ECONOMY-GAMEPLAY-AND-PROGRESSION.md) | Player loops, fees, rewards, progression and anti-grind policy |
| [09 — Integration & Delivery Roadmap](./09-INTEGRATION-AND-DELIVERY-ROADMAP.md) | Eight core phases, Phase 8 expansion, integration contracts and release gates |
| [10 — Security, Offline & Acceptance Tests](./10-SECURITY-OFFLINE-AND-ACCEPTANCE-TESTS.md) | Invariants, exploit prevention, offline behavior and QA matrix |
| [11 — Phase 1 Implementation Report](./11-PHASE-1-IMPLEMENTATION-REPORT.md) | Merged implementation, verified CI evidence, deferrals and Phase 2 handoff |
| [12 — Phase 2 Implementation Report](./12-PHASE-2-IMPLEMENTATION-REPORT.md) | Commercial bank accounts, migration, income routing, statements, acceptance and Phase 3 handoff |
| [13 — Phase 3 Implementation Report](./13-PHASE-3-IMPLEMENTATION-REPORT.md) | Accepted Phase 3 scope, invariants, migration, merge evidence and residual risk |
| [14 — Phase 4 Implementation Report](./14-PHASE-4-IMPLEMENTATION-REPORT.md) | Interbank switching, clearing/settlement, shared ATM networks, schema v26 and current acceptance gates |
| [15 — Phase 5 Implementation Report](./15-PHASE-5-IMPLEMENTATION-REPORT.md) | Wallet subledger, QR MPM, merchant acquiring/settlement, refunds, save v27 and CI #480 acceptance evidence |

## Binding architectural decisions

1. The game uses one canonical in-game monetary unit. Existing game currency and formatting remain authoritative; no module may silently introduce a second base currency.
2. Financial brands may be represented as simulated providers where appropriate, but the game does not connect to real bank accounts, payment rails, cards or real-money settlement.
3. A bank is the issuer/servicer of a bank account. An ATM is an access terminal. A card is a payment/access instrument. A wallet provider manages a simulated stored-value balance. A QR standard or card scheme is a network/standard, not a bank or wallet.
4. Financial Core owns posted personal transaction truth. UI and gameplay modules submit commands; they do not write balances directly.
5. Personal money, corporate treasury, corporate journals, freelance escrow and unclaimed creator revenue remain distinct.
6. Transfers change the location or form of money; they do not create wealth. Fees, rewards, refunds and reversals must have explicit journal legs.
7. Budgets and savings goals are allocations/labels against existing funds, not additional assets.
8. Legacy personal savings are migrated exactly once. A compatibility field may remain only as a derived projection, never as a second spendable balance.
9. Phase 1 and Phase 2 personal balances and bank accounts are explicitly denominated in USD to match the existing TWENTY 8 personal-savings/founder-capital policy. CRD/GLD display preferences do not imply an exchange rate; any future FX must use explicit rates and journaled counter-entries in a later approved phase.
10. PFM follows bank accounts, payment instruments and settlement; it is not built on placeholder balances.
11. Domestic SOLID certification is Phase 7. Global multi-currency and cross-border capabilities are Phase 8, after Phase 7 has passed.
12. Each bank account is a ledger sub-account, not a second balance. Internal transfers and initial migration must conserve total player wealth.
13. Personal accounts in the current banking release are USD-only. Native CRD/GLD display preferences are not exchange rates and must never silently relabel or convert personal deposits.

## Roadmap

**Phase 0 Audit → Phase 1 Financial Core → Phase 2 Commercial Banking → Phase 3 Digital Banking/ATM/Cards → Phase 4 Interbank Settlement → Phase 5 Wallet/QR/Merchant → Phase 6 PFM → Phase 7 SOLID Certification → Phase 8 Global Expansion.**

Do not advance past a phase with unresolved financial-integrity acceptance failures. The full exit criteria are in [09 — Integration & Delivery Roadmap](./09-INTEGRATION-AND-DELIVERY-ROADMAP.md).
