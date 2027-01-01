# Banking & Payments Ecosystem (BPE) — Master Architecture

## 1. Vision

BPE introduces a realistic, simulated financial-services world to Beyond Vigintillion. The player can choose a bank, open accounts, receive employment or freelance income, use cards, withdraw cash at ATMs, transfer between banks, hold wallet balances, pay merchants through QR, and later access international payment services.

The experience is a game simulation. It does not open real accounts, perform KYC, connect to banking APIs, issue usable payment cards, transfer real money, or represent an endorsement or partnership with any real institution.

## 2. System architecture

The architecture has six layers. The boundaries are important because similarly named products often perform different jobs.

| Layer | System | Responsibility |
|---|---|---|
| 0 | Game Economy & World State | Native game currency, simulation time, player career, merchants, NPC economy |
| 1 | Financial Core | Ledger, account balances, transaction engine, holds, reversals, reconciliation |
| 2 | Financial Institutions | Banks, wallet issuers/providers, merchant acquirers, institutional products |
| 3 | Payment Networks | Interbank rails, ATM switching, card schemes, QR standards, international messaging/settlement adapters |
| 4 | Financial Channels | Branches, ATMs, mobile/internet banking, debit cards, virtual cards, wallets, POS and QR |
| 5 | Player Finance | PFM dashboard, budgets, savings goals, statements, financial intelligence |

The architecture must not collapse these layers into one generic wallet.

### 2.1 Financial Core

The Financial Core is the only authoritative service for money movement. It validates commands, creates balanced journal entries, updates materialized balance projections, manages holds, and emits domain events.

It is not a bank brand and does not appear as a bank in the player's world.

### 2.2 Institutions

Institutions own or provide products and services:

- Commercial banks issue and service bank deposit accounts.
- Digital banks are banks with primarily digital service channels; they are not merely wallet skins.
- E-money or digital-wallet providers issue/manage wallet products under their applicable model.
- Acquirers onboard merchants and receive merchant settlement.
- Correspondent institutions support modeled international transfer corridors.

An institution may use shared networks. A network is not automatically an institution.

### 2.3 Payment networks

Networks route or standardize transactions:

- Interbank transfer rails.
- ATM and debit switching.
- Card schemes such as Visa or Mastercard.
- QR payment standards such as QRIS in Indonesia.
- International financial messaging and correspondent settlement paths.

A standard, a switch, a card scheme, and a bank must have distinct registry types.

## 3. Core system boundaries

### Player personal funds

Personal funds belong to the player profile and can be held as bank deposits, wallet balances, physical cash, or other explicitly modeled personal assets.

### Business funds

Business operating cash, capital, payroll liabilities, corporate receivables, and corporate journals remain within the existing business/corporate accounting domain. A player's business ownership does not turn the full business bank balance into personal cash.

### Freelance Marketplace

Freelance Marketplace continues to own contract offers, clients, contract workflow, escrow funding, commissions, and payout history. At settlement it must call a personal-payment adapter that credits the player's selected receiving bank account. The marketplace must not directly mutate an independent duplicate savings balance after cutover.

### TWENTY 8 Career

TWENTY 8 continues to own employment status, shift workflow, XP, gross-to-net payroll calculations, and payroll history. Payroll settlement becomes an instruction to credit a personal bank account. Career history remains the record of the employment event; it is not a second cash account.

### Personal Financial Management

PFM reads from the canonical financial accounts and their transactions. It can create budgets and savings goals, but cannot mint, hold, or directly change money outside Financial Core commands.

## 4. End-to-end dependency graph

```mermaid
flowchart TD
  E[Game Economy and World Time] --> FC[Financial Core and Ledger]
  TXT[TWENTY 8 Payroll] --> FC
  FM[Freelance Settlement] --> FC
  BIZ[Business Accounting Adapter] --> FC
  FC --> BANK[Bank Accounts and Institutions]
  FC --> WALLET[Wallet Providers]
  FC --> ATM[ATM and Card Processing]
  BANK --> RAILS[Payment Rails and Settlement]
  WALLET --> RAILS
  ATM --> RAILS
  RAILS --> MERCHANT[Merchant Settlement]
  BANK --> PFM[Personal Financial Management]
  WALLET --> PFM
  ATM --> PFM
  FC --> PFM
```

The diagram expresses domain dependencies, not a requirement to deploy separate network services. The initial implementation can remain a modular monolith in the existing game engine.

## 5. Architectural invariants

1. Every posted movement has a stable transaction ID and balanced journal.
2. Every debit has a corresponding credit in the relevant institutional books.
3. A transfer between two player accounts does not change the player's total liquid wealth, except for an explicitly booked fee.
4. A bank deposit is a player asset and a bank liability in the simulated accounting model.
5. A wallet balance is an e-money-like player asset and a wallet-provider liability; it is not also counted as a bank deposit in the player's PFM.
6. ATM cash is inventory of the ATM operator/bank. Cash withdrawn becomes player cash-on-hand; it is not new money.
7. Card authorization holds reduce available funds but do not count as a settled purchase.
8. A QR code is a payment instruction/address, not a stored-value account.
9. Bank accounts, payment instruments, and merchant accounts have independent lifecycle/status.
10. All price, fee, rate, limits, and availability policies are configurable data, not constants embedded in UI.
11. No real external network or account is called.
12. Offline and online outcomes must be deterministic for the same valid command and saved state.

## 6. Institution and product selection

The player should have meaningful choices, not a list of identical brands. Institution profiles can vary by:

- Customer segment and supported account products.
- Branch and ATM footprint in the game world.
- Domestic/international coverage.
- Transfer and ATM fee schedules.
- Monthly account fees and waiver conditions.
- Transaction limits.
- Service availability and digital-channel quality.
- Supported card schemes and wallet rails.
- Merchant acceptance.
- Product perks and non-cash progression.

These parameters are game-balancing values, not statements about actual current bank fees or service quality. Real-world product details must be sourced, dated, and maintained separately from game tuning.

## 7. Scope boundaries

### Included in the simulation

- Fictional player identity and simulated customer relationship.
- Real-world institution/brand reference catalog with appropriate usage controls.
- Simulated accounts, cards, wallets, ATM terminals, QR payments, merchants, fees, limits, and settlement.
- Single-player local save compatibility.
- A staged path to online/offline command synchronization if cloud saves are later introduced.

### Explicitly excluded

- Real bank onboarding, KYC/AML checks, real personal identifiers, account numbers, card numbers, PINs or CVVs.
- Real money, deposits, withdrawals, loans, interest obligations, or payment execution.
- Bank API integrations, payment gateway credentials, or real QRIS payloads.
- Claims that a named institution sponsors, endorses, or operates a game feature.
- User-to-user cash-out or conversion of game currency into fiat currency.

## 8. Non-functional targets

- Deterministic simulation.
- No floating-point arithmetic for money.
- Immutable posted journal entries; corrections use reversals.
- Idempotent commands and event consumers.
- Bounded save growth with safe history pagination/archiving.
- Backward-compatible save migrations.
- Responsive mobile-first UI consistent with the existing design system.
- Testable domain engines separated from UI components.
