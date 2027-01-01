# Implementation Roadmap, Test Plan & Acceptance Criteria

## 1. Delivery status

The Phase 1 commerce foundation and Phase 2 domain adapters are delivered on `main`. Phase 3 simulation-sensitive adapters are now implemented in the same catalogue and checkout:
- **Chrono Boost:** a one-use 60-second voucher processed through thirty standard two-second `advanceTick()` calls, preserving the full simulation pipeline rather than advancing the clock directly.
- **R&D Acceleration:** a 900-second activation for the currently active project through `advanceResearch()`. It preserves the project/material/prerequisite model, rechecks positive funded research output, debits the actual lab operating cost from Corporate Cash at activation, and posts a balanced corporate journal.
- **Automation Capacity License:** a seven-simulation-day entitlement that changes eligible executive review cadence from 21,600 to 10,800 simulation seconds. It does not change appointment, deployment, autonomy, role authority, delegation, budget, or governance policy.
- **Workforce Scout Service:** sources five candidates for an owned business role with a current approved vacancy, using `sourceWorkforceCandidates()` and the existing Workforce candidate registry. It never hires candidates or bypasses onboarding/payroll checks.

Catalogue version is `1.2.0`. All four personal purchase fees use Financial Core. R&D activation is the only Phase 3 product that separately incurs a company-side cost, and that cost is posted to corporate accounting. The service records preserve activation, expiry, fulfilled cost, target, and replay references while keeping save schema v29.

Four Phase 3 domain tests were added to `src/engine/shop.test.ts` for Chrono parity against ordinary ticks, R&D cost/journal fulfillment, automation cadence/expiry, and Workforce candidate generation/replay/save recovery. These tests are implemented but have not yet been executed in a local runner.


## 2. Phased roadmap

### Phase 0 — Specification freeze and repository revalidation

- Review this document set against the latest `main`.
- Confirm current Finance Core APIs, account types, save schema, navigation registry, and effect owners.
- Confirm exact payer adapters allowed in v1.
- Select the first set of products and price policy versions.
- Approve Shop module placement and mobile navigation behavior.
- Finalize transaction archival/retention design or a safe capacity guard.
- Record architecture decisions and any changes from this baseline.

**Gate:** no code begins while personal/corporate/sponsorship ownership or purchase atomicity is ambiguous.

### Phase 1 — Commerce domain foundation

- Add category, product, offer, price, eligibility, and typed effect contracts.
- Implement catalogue query and deterministic recommendation layer.
- Implement quote generation and quote revalidation.
- Implement purchase intent/idempotency model.
- Implement personal payer adapter through Financial Core.
- Add `shop-purchase` source type and update all typing, deserialization, reconciliation, and transaction labels.
- Implement receipt, inventory, entitlement, and basic purchase history.
- Add Shop serialization, normalization, and save migration.
- Add a central Shop route and minimal discover/detail/preview/result screens.

**Gate:** personal purchase is balanced, idempotent, recoverable, and works offline after reload.

### Phase 2 — Initial effect adapters

**Delivered in this release:**
- **Candidate dossier/search intelligence:** role-targeted snapshot of the existing shortlist; no candidate generation, duplicate candidate records, or bypass of appointment eligibility.
- **Sector intelligence report:** sector-targeted immutable snapshot sourced from canonical `computeEconomy()` metrics.
- **Training program:** invokes the canonical Workforce Corporate Academy investment, records its purchase reference, and exposes the separate personal Shop fee and company cash investment before confirmation.
- **Bounded resilience service:** one active protocol per sector, only with enabled essential-services simulation, owned sector and a real continuity gap; +5 percentage points maximum for three simulation days, capped at 100%.
- **Founder cosmetic:** Signature Crest can be equipped as the executive profile emblem and unequipped to restore the previous emblem.

The adapters share the central quote/checkout, Personal Finance posting, receipt, inventory and save pipeline. Optional service and cosmetic fields preserve existing Shop v1 state and save schema v29. Domain tests cover target validation, snapshots, separate funding, replay protection, continuity expiry and cosmetic restore.

**Gate:** products use their canonical domain owner; no duplicate domain data, personal-to-corporate transfer, company-valuation multiplier, or unbounded service effect is introduced.

### Phase 3 — Simulation-sensitive products

**Delivered in catalogue v1.2.0:**
- Chrono Boost: 60 seconds through 30 normal two-second engine ticks with full side effects.
- R&D Acceleration: 900 seconds through the canonical research engine; lab operating costs are revalidated, company-funded and journaled at activation.
- Automation Capacity License: 7 simulation days with a bounded 3-hour executive review interval; existing governance checks remain authoritative.
- Workforce Scout: five candidate records in the existing pipeline for a valid owned-business vacancy; no auto-hire.

**Gate:** four Phase 3 domain tests are added. Final execution and production verification are reported separately from test definition; no positive-only time skip, duplicated candidate registry, or authority bypass is introduced.

### Phase 4 — Contextual entry points and lifecycle

**Implemented on the Phase 4 branch:**
- Contextual entry points resolve module-appropriate offers from Organization & Leadership, Workforce Management, R&D, Global Strategy Lab, Operations, Business Empire, Profile, Industries, and Global Corporate Universe.
- Valid canonical targets are preselected for candidate dossiers, Workforce Scout, R&D Acceleration, resilience protocols, and sector reports. Shop still revalidates the target and quote at confirmation.
- Shop exposes a dedicated Active Services view with simulation-time remaining, affected target, and current effect description.
- Timed resilience and automation services can be stopped immediately. Cancellation preserves the receipt and posted debit; it is explicitly non-refundable.
- Expired or cancelled timed services can be renewed by reopening their original offer in the central Shop; the player receives a fresh quote and must complete normal confirmation and checkout.
- Inventory displays lifecycle state and renewal/re-purchase actions. History links each receipt to its persisted item lifecycle, payment transaction, payer, amount, purchase ID, and simulation timestamp.
- No save schema bump is required. The new CANCELLED lifecycle value is backward-compatible with existing saves.

Corporate payer and founder sponsorship remain deferred until their separate accounting and paired-book reversal gates are certified.

**Gate:** all module entry points use the same central Shop and do not contain local checkout logic. Renewal and cancellation cannot bypass quote validation, payment, receipt, or canonical domain effects.

### Phase 5 — Expansion and optional remote catalogue study

- Add more category definitions and product offers through stable registries.
- Add bundles, seeded rotations, and product comparison.
- Analyze balance metrics and adjust versioned price policies.
- Evaluate a metadata-only server catalogue only if there is a real product requirement for live catalogue updates.
- Design server authority before enabling multiplayer, cross-player assets, or remote effect changes.

**Gate:** the local offline-first path remains authoritative and works without the remote service.

## 3. Test strategy

### Domain/unit tests

- Stable ID validation and catalogue integrity.
- Product/offer relationship and version compatibility.
- Price policy determinism and forbidden balance-based pricing.
- Eligibility, prerequisite, target, quantity, and stack policy.
- Quote expiry and confirmation revalidation.
- Idempotency for purchase, fulfillment, consume, activate, renew, cancel, and refund.
- Unknown/retired product handling.
- All effect handler bounds and invalid input cases.
- Recommendation ranking with no balance-based price manipulation.

### Financial tests

- Exact account debit and correct selected account.
- Available-balance checks include applicable holds.
- No floating-point posted money arithmetic.
- Balanced double-entry journals.
- Duplicate idempotency key returns the original transaction.
- No personal-to-corporate or corporate-to-personal leakage.
- Refund/reversal creates linked immutable journal entries.
- Shop receipt references the correct finance transaction.
- Financial Core reconciliation succeeds after every test path.
- Transaction cap and archival/capacity behavior is safe.

### Save and migration tests

- Current schema 28 fixture migrates to new Shop schema with an empty Shop state.
- Every supported legacy save version remains loadable.
- Existing personal/corporate balances are unchanged by migration.
- Repeated migration does not duplicate state or journals.
- Serialization/deserialization round trip preserves receipts, inventory, entitlements, contracts, and idempotency.
- Primary-save corruption and backup recovery do not duplicate a purchase.
- Unknown catalog definitions preserve historic receipts and do not crash load.
- Offline reload retains active entitlements and pending service claims.

### Integration tests

- Personal purchase from main Shop.
- Personal purchase from a contextual module link.
- Target-specific purchase with valid and invalid target.
- Locked product and insufficient funds.
- Stale quote after price/eligibility/offer revision.
- Purchase retry after reload.
- Double tap and two-tab concurrent purchase attempt.
- Pending fulfillment recovery and terminal reversal.
- Product activation/consumption/expiry.
- Service pause, manual renewal, and cancellation.
- Corporate payer and founder sponsorship only when those adapters are included.

### Simulation tests

- Chrono advancement has the same full economic side effects as normal ticks for the same simulated interval.
- No bypass of payroll, maintenance, inventory, interest, market, research, or workforce effects.
- No world-time direct mutation outside the engine advancement contract.
- Automation Capacity cannot alter executive appointment, deployment, autonomy, delegation, or governance permissions.
- R&D acceleration cannot bypass project, facility, utility, material, or funding gates; company operating costs are debited and journaled at activation.
- Training uses canonical workforce training state.
- Workforce Scout adds sourced candidates only; hiring and onboarding remain separate canonical actions.
- Existing game progression works with no Shop purchase.

### UI/E2E tests

- Main navigation and deep link open Shop.
- Contextual launch preselects correct offer and target.
- Invalid context falls back safely.
- Return route works with Browser Back/Forward and reload where supported.
- Mobile checkout shows payer, account, total, benefit, and confirm action.
- Keyboard and screen-reader navigation work.
- Success/failure UI reflects engine result.
- No local module checkout path is present.

## 4. Acceptance criteria

### Commerce

- [ ] All purchase entry points use the central purchase orchestrator.
- [ ] Quote previews are non-mutating and confirmation revalidates.
- [ ] Every completed purchase has one receipt, one payment reference, and one grant/claim.
- [ ] Duplicate commands cannot double-debit or double-grant.
- [ ] Failed purchases do not leave a debit or item behind.
- [ ] Terminal post-payment failures are explicitly reversed.

### Finance

- [ ] Personal funds use the selected Financial Core account and journal.
- [ ] Corporate treasury remains separate.
- [ ] Founder sponsorship, if enabled, produces linked and balanced entries in both relevant books.
- [ ] No personal or corporate balance is derived from a Shop receipt.
- [ ] Reconciliation passes, including after migrations and reversals.

### Gameplay integrity

- [ ] All core executive autonomy remains available without Shop payment.
- [ ] Recruitment and hiring retain existing eligibility and operating costs.
- [ ] R&D retains resource/facility/prerequisite validation.
- [ ] Training updates canonical workforce state.
- [ ] Chrono products run all normal simulation costs and outputs.
- [ ] Product stacking and capacity limits are enforced.

### Persistence and offline

- [ ] Old saves load safely.
- [ ] Shop state survives refresh, close/reopen, and offline operation.
- [ ] Concurrent writes cannot duplicate a purchase.
- [ ] Backup recovery cannot duplicate a financial posting.
- [ ] Catalogue version changes preserve historical receipts and existing entitlements.

### UX

- [ ] Main Shop is discoverable through one stable navigation destination.
- [ ] Contextual module buttons open the same Shop with validated context.
- [ ] The user sees price, payer, target, effect, duration, limits, and renewal before confirmation.
- [ ] Product status, receipt, and return route match engine state.
- [ ] Mobile and accessibility acceptance passes.

## 5. Release gates

1. **Design gate:** product, price policy, effect, payer, target, and lifecycle are defined.
2. **Domain gate:** unit tests and type checks pass.
3. **Finance gate:** journal and Shop reconciliation pass.
4. **Migration gate:** all supported save fixtures pass.
5. **Gameplay gate:** no regressions to core game, corporate autonomy, R&D, workforce, time, or personal finance.
6. **UX gate:** responsive, accessible, and contextual flows pass.
7. **Production gate:** commit, push/merge, production deployment, and post-deploy smoke verification are independently confirmed.

A successful local build is not evidence of a production release. A merged commit is not proof that the production deployment is healthy. Report each gate separately.

## 6. Definition of done

Shop is complete only when:
- the central catalogue and checkout work end-to-end;
- all supported payer routes are financially correct;
- products are fulfilled and recoverable;
- receipts, inventory, entitlements, contracts, and history persist correctly;
- contextual links from gameplay modules use the central Shop;
- all save-schema and storage-backend migrations, corruption rotation, interrupted-transaction rollback, same-origin multi-tab locking, idempotency, reconciliation, offline, and gameplay tests pass;
- the release is confirmed in the intended production environment.

## 7. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Duplicate debit or grant | One purchase ID, idempotency in Financial Core, atomic state transition, replay tests |
| Personal/corporate money leakage | Separate payer adapters, separate journals, cross-domain reconciliation |
| Shop becomes a paywall for core gameplay | Product policy explicitly protects core autonomy and essential progression |
| Time product mints revenue | Reuse full normal simulation advancement, compare costs and outputs |
| Catalogue expansion breaks old saves | Stable IDs, product versions, migration and retired-product handling |
| Ledger limit blocks future purchases | Immutable journal retention and tested archive/capacity plan |
| Per-module store fragmentation | One Shop route and central orchestration enforced by integration tests |
| Remote catalogue executes untrusted behavior | Metadata-only allowlist; no arbitrary executable payload |
| Balance inflation | Versioned bounded policies, progression metrics, stack constraints |
| UI implies a benefit not delivered | Effect status derived from committed engine result and receipt |

## 8. Save storage acceptance

The save backend is not complete until the browser-level Chromium harness proves legacy localStorage migration without deleting source bytes, atomic IndexedDB primary/backup updates, corrupt-primary recovery, bounded archive rotation, write rollback after an injected failure, mirror catch-up after a transient IndexedDB failure, and one-writer behavior across two tabs. These cases are part of the repository CI workflow.

See [Save Persistence & Recovery Architecture](../SAVE_PERSISTENCE_ARCHITECTURE.md) for implementation details and failure policy.

## 9. Final implementation instruction

Before coding, fetch the latest `main`, inspect all affected source files, and compare against this baseline. Preserve existing gameplay and save compatibility. Do not claim implementation or production completion based only on this specification.
