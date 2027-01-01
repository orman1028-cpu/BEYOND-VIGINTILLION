# Phase 4 — Interbank Network, Clearing & Settlement

> Status: **AUTOMATED ACCEPTANCE PASS — DRAFT PR #28; PROJECT-OWNER ACCEPTANCE PENDING; NOT MERGED OR RELEASED**
>
> Branch: `phase-4-interbank-network-settlement`
> Pull request: [#28 — Phase 4: Interbank Network, Clearing & Settlement](https://github.com/orman1028-cpu/Beyond-Vigintillion/pull/28)
> Base: Phase 3 merge `45cd02d5622cb1fa1a467a45edb7cdfcfee6c7d9`
> Save schema: v26 (backward-compatible from v25 and earlier supported versions)
> Currency: USD simulation only

## 1. Objective and boundary

Phase 4 adds an in-game interbank instruction lifecycle, switching, clearing positions, settlement processing, shared-ATM network metadata and issuer/acquirer-aware withdrawal fees.

This implementation is deliberately bounded to **transfers between active deposit accounts owned by the same player at different simulated institutions**. It does not claim to implement a real interbank switch, real central-bank settlement account, external bank APIs, NPC/merchant remittance, payment-network certification or real-money movement. The BI-FAST and SKNBI labels identify game simulation profiles only. Their fees, limits and timing values are versioned gameplay parameters, not official tariffs, service guarantees or specifications of the named real-world services.

The project owner accepted Phase 3 on 2026-12-27 and authorized Phase 4. The known Phase 3 physical-device PWA smoke-test gap remains a recorded residual risk; it is not a Phase 4 test result.

## 2. Source-of-truth and accounting invariants

- `PersonalFinanceState` and its Financial Core journals remain the only authoritative personal posted-balance source.
- Bank account balances are derived from their Financial Core ledger account codes.
- Interbank state stores participant metadata, instructions, messages, clearing batches, net positions and exceptions only. It does not store funds or a spendable settlement balance.
- A submitted transfer reserves principal plus disclosed network fee through an authorization hold. A hold changes available funds only; it does not create a posted transaction or change posted wealth.
- At settlement, transfer principal is captured as a two-account Financial Core transfer between the player's source and destination deposit ledgers. The network fee is a separate Financial Core debit to the interbank-fee expense counter-account.
- The source and destination accounts must be active, owned by the player, USD deposit sub-accounts and belong to different simulated institutions.
- Corporate `GameState.cash`, corporate journals, freelance escrow and unclaimed Creator Economy revenue remain outside this flow.
- Batch clearing positions are derived from the batch's transfer instructions. The sum of participant net positions must equal zero before settlement.
- Settlement stages all postings in immutable temporary state. It commits only when the whole batch and related ledgers reconcile. A failed posting records an exception and leaves the original finance state unchanged.
- Duplicate instruction, cancellation, settlement and return attempts use deterministic idempotency references so replay cannot create a second journal posting.
- A transfer return is a new reverse transfer instruction. The original instruction and its journal reference remain in the audit history.

## 3. Rail and participant simulation

### BI-FAST Simulation
- Processing mode: real-time simulation.
- Default simulation fee: USD 0.25 per instruction.
- Maximum single transfer: USD 10,000.
- Maximum daily transfer: USD 25,000.
- Settlement delay: zero in the game simulation.

### SKNBI Batch Simulation
- Processing mode: deferred batch simulation.
- Default simulation fee: USD 0.10 per instruction.
- Maximum single transfer: USD 10,000.
- Maximum daily transfer: USD 25,000.
- Settlement delay: one simulated 24-hour period.

The values above are game-policy defaults under simulation policy version 1. They must not be described as real-world tariffs or limits. Each of the eight existing simulated bank institutions receives a game-only network participant reference and routing code. Participant state is not a liquidity ledger.

## 4. Transfer lifecycle

1. **Submit** validates account ownership/status, institution separation, product/rail single and daily limits, amount precision and available funds.
2. **Reserve** creates a Financial Core authorization hold for principal plus fee. The posted bank balance does not change.
3. **Switch/route** records the routing lifecycle and a deduplicated network message.
4. **Clear** creates a batch, derives participant gross debits, gross credits and net positions, then verifies exact net-zero.
5. **Settle** captures each hold into one Financial Core transfer and posts the fee separately. The batch commits atomically only after full reconciliation.
6. **Cancel** is allowed only before clearing and releases the hold without posting a transfer.
7. **Return** creates a new reverse instruction against the two owned deposit accounts, with fee waived for this simulation return flow. It does not delete or rewrite the original posted transaction.
8. **Exception/retry** records a failed settlement reason. A retriable batch can be attempted again after the precondition is corrected; failed staging never partially posts.

The user-facing Banking workspace provides source/destination account selection, rail selection, amount/fee/held quote, processing action, clearing participant positions, settlement action, cancellation, return and an exception queue.

## 5. Shared ATM access

Digital Banking schema v2 adds the ATM network identity, acquirer institution and shared-network fee to terminal metadata. Two simulation terminals have been added:
- ATM Bersama Network — Central; simulated acquirer Mandiri; default off-us fee USD 0.50.
- PRIMA Network — Harbour; simulated acquirer BRI; default off-us fee USD 0.75.

An off-us fee is applied only when a successful withdrawal uses a shared network terminal whose acquirer institution differs from the card's issuing bank. An own-bank withdrawal has no shared-network surcharge. Declined operations have no network fee or Financial Core debit. Cash remains conserved between the player's cash-on-hand ledger/inventory and the terminal's denomination inventory.

These are fictional game terminals and fictional game-fee policies. Their network names are labels for a simulation, not claims of real membership, interoperability or operational access.

## 6. Persistence and migration

- Application save schema advanced from v25 to v26.
- A v25 save receives an initial empty interbank state with the eight simulated participants; existing account balances, card/ATM history, authorization holds, physical cash denominations and unrelated game progress are preserved.
- Digital Banking state schema advanced from v1 to v2.
- Existing v1 terminals receive own-bank defaults; shared ATM terminals are appended once by deterministic terminal IDs.
- A v26 payload missing its interbank state is rejected rather than silently discarding network instructions or settlement history.
- Serialized BigNum fields are restored and validated before the save is accepted.

## 7. Automated acceptance coverage

Unit-test coverage added for:
- hold reservation and idempotent replay;
- exact net-zero participant clearing positions;
- immediate and deferred rail lifecycle;
- one-time settlement posting and network fee journals;
- real-time settlement clock boundary;
- cancellation before switching;
- atomic failure, exception and successful retry;
- return instruction, return replay, cancellation of return and retry;
- interbank state serialization with active holds;
- Phase 3 v25 to v26 save migration;
- shared ATM off-us fee, own-bank fee behavior, decline/no-fee behavior and ledger/cash reconciliation.

Browser acceptance was extended to create BCA and BRI simulated accounts, use the player-facing interbank panel to submit and process a transfer, assert that a hold does not change posted wealth, verify one transfer posting and one fee posting after settlement, check the account balances, and validate persisted network state through reload/offline/backup operations. Existing Phase 3 browser coverage remains included.

**Latest complete automated acceptance: PASS.** GitHub Actions CI run #450 (`52081926586`) passed on branch head `ef7ed9995731f2c95334346e2c71b099b73fe7ff`:
- TypeScript typecheck: PASS.
- Unit tests: **434/434 PASS**, including the newly registered interbank domain tests and full v26 settled-save round-trip.
- Production bundle: PASS.
- PWA manifest/offline-shell verification: PASS.
- Browser acceptance: PASS.
- Browser logs confirm desktop/mobile layout without horizontal overflow, Android-style touch onboarding, card authorization/capture, ATM withdrawal/deposit with cash-ledger reconciliation, interbank switching/clearing/settlement and exactly-once fee posting, online reload, offline operation/reload/reconnection, and backup import/corrupt-primary recovery.
 
The CI run validates browser emulation; it is not a physical-device installed-PWA test. Phase 4 remains a Draft PR pending project-owner review and explicit acceptance. No merge or production release is claimed.

## 8. Known limits and follow-up scope

- No NPC, merchant, business or third-party beneficiary transfers.
- No interbank liquidity accounts, central-bank reserve account or settlement funding engine. Participant positions are clearing calculations only; actual player-account movement occurs through Financial Core.
- No external switch connectivity, ISO 8583 implementation, real GPN/ATM Bersama/PRIMA membership, real BI-FAST/SKNBI connectivity, KYC, real PAN/CVV/PIN, bank credentials or real payment settlement.
- No foreign currency, FX conversion, cross-border routing, wallet, QR, merchant acquiring or PFM; these remain later-phase scope.
- Fee/limit configuration is presently a versioned in-code simulation policy. A later tuning layer may make those policies configurable without changing ledger semantics.

## 9. Phase 4 exit gate

Phase 4 must not be accepted until all of the following are evidenced:
- TypeScript, lint, all unit tests, production build and PWA checks pass on the final PR head.
- Browser acceptance verifies both rail paths, hold/available-vs-posted behavior, shared ATM pricing, settlement, reload and duplicate protection.
- Clearing participant obligations reconcile to zero and all posted transfers/fees reconcile to Financial Core.
- Settlement failure is atomic; retry, cancellation and returns cannot duplicate or destroy funds.
- v25 and earlier supported saves remain loadable and preserve total personal wealth, with v26 round-trip preserving every open instruction and batch.
- Desktop and mobile UI have no horizontal overflow and no runtime page errors.
- Remaining limitations and device-level risks are explicitly recorded.

All automated exit gates above passed on CI #450. The remaining delivery gate is explicit project-owner acceptance and review of the known simulation boundaries. PR #28 remains Draft and unmerged; no production release is claimed.
