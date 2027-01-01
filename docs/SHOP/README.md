# Founder Marketplace & Personal Commerce — Documentation Index

**Project:** Beyond Vigintillion  
**Domain:** Founder Marketplace / Shop / Personal Commerce  
**Status:** Phase 1–3 Shop implementation delivered to `main`; Vercel Production auto-deployment is the release verification path  
**Baseline:** Phase 3 source release on `main` (see the Vercel deployment for its exact commit)  
**Specification date:** 29 December 2026

## Decision summary

Beyond Vigintillion will use **Centralized Shop, Distributed Shopping Experience**.

There is one canonical product catalogue and one commerce orchestration flow. The Shop is the primary discovery and checkout destination, while gameplay modules may open it contextually with a selected category, product, offer, target, and safe return route. Contextual entry points do not create independent catalogues, checkouts, inventories, or financial ledgers.

Shop extends the existing game economy. It does not introduce a second currency, a duplicate personal balance, a parallel talent registry, or a second corporate accounting system.

## Documents

| Document | Purpose |
|---|---|
| [01 — Product Requirements](./01-PRODUCT-REQUIREMENTS.md) | Vision, actors, scope, user journeys, functional and non-functional requirements |
| [02 — Repository Baseline & Gap Analysis](./02-REPOSITORY-BASELINE-AND-GAP-ANALYSIS.md) | Existing code and data ownership, integration points, constraints, and gaps |
| [03 — System Architecture](./03-SYSTEM-ARCHITECTURE.md) | Domain boundaries, services, purchase lifecycle, extension contracts, and failure handling |
| [04 — Data Model & Financial Integration](./04-DATA-MODEL-AND-FINANCIAL-INTEGRATION.md) | Proposed state model, save migration, ledgers, payer policies, idempotency, and reconciliation |
| [05 — UI/UX & Contextual Integration](./05-UI-UX-AND-CONTEXTUAL-INTEGRATION.md) | Shop screens, navigation, contextual launch contracts, module integration, and accessibility |
| [06 — Initial Catalogue & Balancing](./06-INITIAL-CATALOGUE-AND-BALANCING.md) | Extensible categories, product examples, effect policies, pricing and balance metrics |
| [07 — Roadmap & Acceptance](./07-IMPLEMENTATION-ROADMAP-AND-ACCEPTANCE.md) | Delivery phases, test strategy, acceptance gates, release constraints, and definition of done |
| [12 — Corporate Revenue & Economics Engine](./12-CORPORATE-REVENUE-ENGINE-PREMIUM-MODULE.md) | Product decision, permanent player entitlement, Personal Savings payer restriction, runtime engine, and release boundary |
| [13 — Shop Pricing Engine](./13-SHOP-PRICING-ENGINE.md) | Versioned need/benefit/urgency pricing policy, item price ladder, price governance, and balancing telemetry |

## Non-negotiable domain rules

1. `GameState.personalFinance` remains the authoritative player-personal ledger. `CareerState.personalSavings` is a compatibility projection, not another wallet.
2. `GameState.cash` remains corporate/business treasury. Personal wealth and corporate money must never be merged.
3. A personal purchase posts through the existing Financial Core. Shop receipts and inventory are commerce records, not a substitute ledger.
4. Corporate procurement remains on the existing corporate purchasing and accounting path unless a dedicated, tested Shop payer adapter is introduced.
5. Founder sponsorship is an explicit funding transaction with matching accounting treatment. It is not a hidden personal debit that silently creates corporate assets.
6. Core executive autonomy, ordinary recruitment access, and essential gameplay progression are not paywalled.
7. Product effects must use typed, allowlisted adapters. No dynamic code execution, arbitrary effect payloads, or unbounded multipliers.
8. The offline-first game uses versioned local catalogue definitions. Adding new effect logic requires a code release; live server catalogue updates are a future architecture, not a current capability.
9. Time acceleration must advance the normal simulation engine and include all relevant costs and outputs. It must never directly skip the world clock.
10. A committed purchase must be idempotent, explainable, recoverable, and reconcilable.

## Scope statement

Dokumen ini menetapkan kontrak produk dan engineering Shop. Implementasi Phase 1–3 di `main` mencakup katalog dan checkout terpusat, snapshot laporan, layanan workforce training, resilience contract, founder cosmetic, Chrono Boost, R&D Acceleration, Automation Capacity License, Workforce Scout, inventory, receipt, dan service lifecycle yang kompatibel dengan save v29. Corporate payer, founder sponsorship, recurring billing, dan remote catalogue tetap di luar cakupan implementasi ini.

## Save persistence requirement

Shop receipts and inventory are persisted inside the existing versioned save envelope. Browser persistence now uses IndexedDB as the authoritative primary store, retains localStorage as a compatibility mirror, coordinates one writer per origin, and keeps a bounded rotating corrupt-snapshot archive. See [Save Persistence & Recovery Architecture](../SAVE_PERSISTENCE_ARCHITECTURE.md) for migration, transaction, multi-tab, and recovery behavior.

## Checkout confirmation implementation note

See [10 — Checkout Confirmation Dialog](./10-CHECKOUT-CONFIRMATION-DIALOG.md) for the Shop purchase-confirmation overlay behavior and acceptance checks.

## Checkout and product-detail dialogs

The product detail and purchase confirmation steps use separate blocking dialogs in the shared overlay stack. See 10 — Checkout Confirmation Dialog and 11 — Offer Details Dialog.

## Related repository specifications

- [Information Architecture](../INFORMATION_ARCHITECTURE.md)
- [Unified UI System](../UNIFIED_UI_SYSTEM.md)
- [Financial Core & Ledger](../FINANCIAL_ECOSYSTEM/02-FINANCIAL-CORE-LEDGER.md)
- [Banking & Payments Ecosystem](../FINANCIAL_ECOSYSTEM/01-BPE-MASTER-ARCHITECTURE.md)
- [Autonomous Corporate Management](../AUTONOMOUS_CORPORATE_MANAGEMENT/01-PRODUCT-REQUIREMENTS.md)
- [Talent Recruitment & Rarity Tiers](../AUTONOMOUS_CORPORATE_MANAGEMENT/04-TALENT-RECRUITMENT-AND-RARITY-TIERS.md)
- [Freelance Marketplace](../FREELANCE_MARKETPLACE_ARCHITECTURE.md)
- [TWENTY 8 Career System](../TWENTY_8_CAREER_SYSTEM.md)
