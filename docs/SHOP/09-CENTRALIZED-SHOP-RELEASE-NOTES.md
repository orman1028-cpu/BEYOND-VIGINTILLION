# Centralized Shop & Save Persistence — Release Notes

**Release baseline:** 2026-12-29  
**Repository:** `orman1028-cpu/Beyond-Vigintillion`  
**Merged pull request:** #56  
**Source tree:** `0f3810cb497ea5dbf27ab0169926da35aa5a01bf`  
**Game save schema:** v29  
**IndexedDB database:** `beyond-vigintillion-save`, version 1

## Centralized Shop

The game now has one central Shop catalogue and checkout. Gameplay modules can open the same Shop with a contextual category, offer, target and return route. Purchases use the selected Personal Finance account, the Financial Core journal, a purchase receipt and persisted inventory. Corporate Treasury remains separate from personal wealth.

Initial catalogue products include founder intelligence reports and a permanent founder asset. The category/product/offer registries are versioned and designed for future expansion. Adding a new gameplay effect still requires a typed engine adapter and tests; catalogue metadata is not executable code.

## Browser save persistence

IndexedDB is the authoritative browser save store where supported. The database persists current and previous snapshots, bounded corrupt-save archives, metadata/revision and fallback writer leases. Startup migrates valid localStorage primary/backup snapshots without deleting the old bytes; localStorage remains a compatibility mirror.

Save writes are serialized and checkpoint updates use one IndexedDB readwrite transaction. Web Locks coordinate one active writer across tabs, with an IndexedDB lease fallback. A second tab remains read-only while another tab owns the writer lock. The existing five-second gameplay autosave cadence is retained. Manual Save waits for the queued IndexedDB operation before displaying a committed-save acknowledgement. Reset only clears old recovery history after the replacement primary has been durably committed.

## Release and verification record

- PR #56 was merged to `main` on 2026-12-29.
- The Vercel preview build for the exact source tree above reached `READY`; its generated Shop bundle was present.
- A full `lint + unit + build + PWA` verification deployment was attempted. The first run exposed strict TypeScript errors, which were corrected in the merged source. The follow-up full-verification deployment was rejected by the Vercel Hobby API deployment limit.
- GitHub Actions jobs for this release head failed before runner assignment (`runner_id: 0`, zero steps). No passing unit-test or Chromium acceptance result is claimed in this record.
- Production deployment remains dependent on a Vercel deployment targeted to `production`; a READY preview deployment is not itself a production release.

This file is a release record, not a substitute for post-deployment smoke verification.

## Phase 4 — Contextual entry points and lifecycle

The Phase 4 implementation adds context-aware Shop launches to Organization & Leadership, Workforce Management, Research & Development, Global Strategy Lab, Operations, Business Empire, Profile, Industries, and Global Corporate Universe. Eligible role, workforce vacancy, project, sector, and company targets are resolved from canonical game state. Context is only a navigation hint; the central quote engine still rechecks eligibility and the selected target before payment.

Shop now includes a dedicated Active Services screen. Timed resilience and automation services show their target and remaining simulation time. These cancellable services can be stopped immediately; stopping does not refund the prepaid personal debit, alter the receipt, or delete history. The canonical infrastructure and executive engines both honor the cancelled state.

Expired or cancelled timed services can be renewed from Inventory by reopening the original offer. Renewal is a new ordinary purchase with a fresh quote, selected personal account, confirmation, financial posting and receipt. Active, unexpired service duplication remains blocked by the engine.

Inventory exposes current lifecycle status. History shows the matching item state and continues to reference the immutable Personal Finance transaction. The save schema remains v29; legacy inventory statuses are unchanged and the new CANCELLED status is backward-compatible.

Phase 4 verification must still be reported separately for typecheck, Shop domain tests, full unit tests, production deployment, and browser-level interaction smoke testing.


## Phase 2 — Initial effect adapters

The Phase 2 extension uses the same Shop catalogue, quote, Personal Finance debit, receipt, inventory and history path.

- **Executive Candidate Dossier** (`$32`): target a role with an existing candidate shortlist. The product creates an immutable snapshot of the existing candidates; it does not call candidate generation or alter appointment eligibility.
- **Sector Outlook Report** (`$28`): target a catalogued sector. The saved report reads ownership, units, industry level, revenue, expense, net income, assets and valuation from `computeEconomy()`.
- **Workforce Development Program** (`$25` personal coordination fee): targets an owned business and invokes the existing Corporate Academy training engine. The selected company separately pays the canonical training investment from Corporate Cash (initial program level price is determined by the workforce engine, currently `$15,000`). Both funding legs are visible before confirmation. The training record carries the Shop purchase ID for replay protection. No personal funds are transferred into Corporate Cash.
- **Operational Resilience Protocol** (`$80`): only eligible when essential-services simulation is enabled, the player owns a company in the target sector and canonical continuity is below 100%. One active protocol per sector; it adds at most five percentage points to `EssentialServicesMetrics.businessContinuity` for three simulation days, capped at 100%. It does not create a company asset, change facility capacity, or debit Corporate Cash.
- **Founder Signature Asset** (`$60`): the collectible now equips `Signature Crest` as the executive profile emblem. Unequipping restores the previously selected emblem. Cosmetic state is personal and has no company output or valuation multiplier.

### Compatibility and verification

- Shop inventory service details, target metadata, equipped cosmetic and previous emblem are optional fields. Existing v1 Shop state and save schema v29 remain readable.
- Workforce training records gain an optional Shop source purchase reference; legacy training records remain valid.
- Added domain tests for candidate dossier, sector report, separate training funding and replay idempotency, resilience continuity and simulation-time expiry, and cosmetic equip/restore.
- GitHub Actions is not a release gate for this project when runner availability is constrained by the GitHub Free plan. The production gate is the commit on `main`, Vercel's Git deployment status, the production alias and application smoke verification.

## Phase 3 — Simulation-sensitive products

The Phase 3 catalogue is version `1.2.0` and introduces four services using the same central Shop purchase, Personal Finance debit, receipt, inventory, and save pipeline.

- **Chrono Boost** (`$35`): one-use 60-second voucher. Activation runs thirty `advanceTick(state, 2)` calls; the player receives no positive-only time skip and all standard simulation costs and outputs remain active. The voucher is marked completed only after all thirty ticks advance successfully.
- **R&D Acceleration** (`$55`): targets only the currently active research project and processes 900 lab seconds through `advanceResearch()`. Funded laboratory capacity and utilities must be active. The additional lab operating cost is shown in the quote, rechecked at activation, debited from Corporate Cash, and recorded in a balanced corporate journal. The service record stores the actual fulfilled company cost.
- **Automation Capacity License** (`$125`): seven simulation days of incremental capacity. It reduces the eligible executive review interval from six to three in-game hours. It does not grant executive appointments, autonomy, role authority, delegation or budget permissions and is available only when a deployed non-manual executive exists and governance autonomy is enabled.
- **Workforce Scout Service** (`$60`): sources five candidates for an owned business role with an open staffing vacancy. Candidate records are added to the existing Workforce pipeline and retain a Shop purchase ID for replay idempotency. It does not hire automatically or bypass assessment, offer, onboarding, role capacity or payroll checks.

### Phase 3 compatibility and verification notes

- The save schema remains v29. New Shop service variants and optional `WorkforceCandidate.sourcePurchaseId` metadata are backward-compatible with existing saves.
- The Shop deserializer validates every new service variant, expiry range, target type, and candidate ID list.
- Four domain tests are added for Chrono simulation parity, R&D operating-cost and journal integrity, Automation Capacity cadence/expiry, and Workforce sourcing/replay/save recovery.
- The tests have been authored but are not claimed as executed. Production status is established only by the exact `main` commit and Vercel Production deployment result; a successful build does not replace browser-level interaction smoke testing.
