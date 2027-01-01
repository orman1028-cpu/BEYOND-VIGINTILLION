# Phase 3 — Digital Banking, ATM & Card Infrastructure

> Status: **ACCEPTED BY PROJECT OWNER — MERGED TO MAIN; AUTOMATED CI PASS; PHYSICAL-DEVICE PWA SMOKE TEST ACCEPTED AS A RESIDUAL RISK**
>
> Implementation branch: `main` (delivered through `phase-3-digital-banking-atm-cards`)
> Pull request: [#27 — Phase 3: Digital debit cards, authorization holds and ATM infrastructure](https://github.com/orman1028-cpu/Beyond-Vigintillion/pull/27) — **MERGED**
> Merge commit: `45cd02d5622cb1fa1a467a45edb7cdfcfee6c7d9`
> Save schema target: v25 (backward-compatible migration from v24)
> Scope: in-game simulation only; no real bank, card, cash or payment network integration.

## 1. Delivery status

Phase 3 was explicitly accepted by the project owner on 2026-12-27 and merged to `main` through PR #27 at merge commit `45cd02d5622cb1fa1a467a45edb7cdfcfee6c7d9`. The accepted application remains simulation-only.

The current implementation contains a backend and player-facing vertical slice for simulated debit cards, card authorization, capture, reversal/expiry, ATM inventory, cash withdrawal/deposit, and denomination-level player cash tracking.

**Acceptance evidence:** GitHub Actions CI run #430 (`52077463750`) passed on the final PR revision before merge; CI run #431 (`52077800193`) also passed on the post-merge `main` revision. Both covered TypeScript, 424/424 unit tests, production build, PWA verification and browser acceptance. The browser suite covered card authorization/capture, ATM withdrawal/deposit, denomination-to-ledger reconciliation, desktop/mobile layouts, online/offline reload and replay, backup export/import and corrupt-primary recovery. The 393×873 Android-style mobile touch emulation also passed. This is automated browser/device emulation evidence; it is not a physical-phone installation test.

## 2. Financial Core contract

The Financial Core remains the only authoritative personal-money ledger.

- Posted balance is rebuilt from immutable journal entries.
- Available balance is derived as posted balance less all active authorization holds.
- Creating or releasing a hold does not post a journal and does not change player wealth.
- Capture posts one debit journal through the Financial Core and marks the hold captured. A partial capture releases the unused reserved amount.
- Reversal and expiry resolve a hold exactly once. Capture at or after expiry is rejected and the hold is released as expired.
- Debit, internal transfer and reversal checks use available funds, so an active authorization cannot be spent again.
- Idempotency keys reject a changed payload and return the original result for an identical replay.

The personal finance state was incremented from schema v1 to v2 to serialize authorization holds. Existing v1 personal finance data migrates with an empty hold collection. A v2 payload that omits the hold collection is rejected rather than silently dropping reservations.

## 3. Card infrastructure

Implemented domain capabilities:

- Game-only debit-card identity linked to a player-owned bank account, issuer and simulated scheme.
- Virtual and physical-simulation card types, issue/expiry dates, single-purchase and daily limits.
- Active, frozen, expired and closed lifecycle.
- Simulated PIN verification with failure counter and temporary lock.
- Authorization decisions with stable decline reason codes, capture, reversal and deterministic expiry.
- Duplicate authorization/capture/reversal protection and financial reconciliation.
- Card closure is blocked while an authorization is still active; the player must settle, reverse or wait for expiry first.

No real PAN, CVV, magnetic-stripe payload, banking credential or reusable real PIN is collected or stored. The simulated PIN verifier is a local game mechanism, not cryptographic authentication and not suitable for a real payment system.

## 4. ATM and cash infrastructure

The digital banking registry includes simulated ATM terminals with operator, supported schemes, operational state, deposit/withdrawal availability, fee and configurable single/daily limits.

ATM cash is represented as bounded counts per denomination. The player also has a denomination-level physical cash inventory. The exact cash-note selector uses bounded coin-change logic so a valid denomination combination is not rejected by a greedy selection.

Withdrawal:
1. Validates terminal, card, account, card status, simulated PIN, limits, denomination inventory and available account funds.
2. Creates a non-posted authorization hold for the principal plus any disclosed fee on the player's deposit account, then captures it as a Financial Core transfer from the deposit sub-ledger to `PLAYER.CASH_ON_HAND`.
3. Decreases terminal notes and increases the player's physical notes by the same denomination breakdown.
4. Records the receipt/transaction reference; any configured fee is separately posted as a personal expense.

Deposit:
1. Validates terminal, card, account, PIN, limits and denomination breakdown.
2. Requires the player to own those exact physical notes and have the matching cash-on-hand ledger value.
3. Reserves the player's available cash-on-hand as a non-posted hold, then captures it as a Financial Core transfer into the selected bank deposit sub-ledger.
4. Increases terminal notes and decreases the player's notes by the same denomination breakdown.

ATM restocking is an operator/network-vault inventory event. It does not credit player wealth or corporate `GameState.cash`.

## 5. Wealth conservation and source-of-truth boundaries

`PLAYER.CASH_ON_HAND` is a personal Financial Core ledger account, not an independent spendable balance. Its denomination inventory is a non-spendable physical representation and must reconcile exactly to the ledger value.

The reconciliation invariant is:

`sum(player bank deposits) + player cash-on-hand = total personal posted wealth`

The terminal inventory invariant is derived from opening denomination inventory, idempotent restock events, completed deposits and completed withdrawals.

Corporate `GameState.cash`, corporate journals, freelance escrow and unclaimed Creator Economy revenue remain separate. No Phase 3 command posts player cash to corporate treasury.

## 6. Save compatibility

The application save schema target is v25.

- v24 saves load with the existing account registry and a fresh, empty digital-banking registry.
- Existing personal ledger journals, bank accounts, statements, career/payroll history and all unrelated progress remain unchanged.
- Existing authorization holds are not synthesized for old saves.
- v25 saves persist cards, authorization lifecycle metadata, ATM terminal inventory, restock and transaction history, player cash denominations and Financial Core holds.
- Load/restore runs Financial Core, bank-account and digital-banking reconciliation before accepting the state.

The branch includes v24 migration and v25 round-trip tests for account, card, active hold, ATM withdrawal, physical cash and total wealth conservation.

## 7. Automated verification

Tests added cover authorization reserve/replay, available-vs-posted balance, capture, partial capture, reversal, expiry, duplicate capture, card issue/PIN/status, frozen/expired card decline, account linkage, ATM withdrawal/deposit, cash denomination conservation, non-greedy note selection, empty/out-of-service ATM declines, PIN failure, ATM restock replay, daily limits and v24/v25 save migration/round-trip.

Latest full verification: application/acceptance commit `e5d7727b240599587b3f09566431dc411b7967d4`, CI run #424 (`52074584256`):

| Check | Result |
|---|---|
| TypeScript typecheck | PASS |
| Unit tests | 424/424 PASS |
| Production build | PASS |
| PWA manifest/offline-shell verification | PASS |
| Browser acceptance (Chromium) | PASS |
| Android-style 393px touch profile and tap interaction | PASS (emulated) |
| Desktop 1440px / mobile 390px overflow check | PASS |
| Online reload and save persistence | PASS |
| Offline ATM operation and offline reload/replay | PASS |
| Backup-code import and corrupt-primary recovery | PASS |

The v24 migration and v25 round-trip unit tests pass. The v25 round-trip test verifies that the ATM withdrawal hold remains `CAPTURED`, the card authorization hold remains `ACTIVE`, total personal wealth and available balance are preserved, and replaying the same ATM withdrawal does not post a second transaction. The browser acceptance test additionally verifies real UI interactions and persisted state for card authorization/capture, ATM withdrawal/deposit, denomination-to-ledger reconciliation, offline operation, reload, reconnection and backup recovery.

The latest branch validation on PR tip `42eb2c1bb837edc53e20d3274af62bc19bc5f068` is GitHub Actions CI run #429 (`52077248586`), which completed successfully for both the main regression/build job and the dedicated browser-acceptance job. Its unit-test log confirms 424/424 passing and zero failures. The dedicated browser run also passed the Android-style touch-profile smoke check.

**Accepted residual risk (owner waiver, 2026-12-27):** the physical-device Android/iOS installed-PWA smoke test and real-device offline/online cycle were not performed in this acceptance cycle. The project owner explicitly accepted this unverified item to proceed. It is not represented as a passed test. GitHub Pages publication was skipped because the deployment credential was not configured; no production release is claimed.

## 8. Open risks and deferred scope

- PIN verification is deliberately a local simulation, not a security boundary.
- Local browser saves remain user-controlled and cannot provide server-side anti-tamper guarantees.
- Interbank transfer was deferred to Phase 4 and is now implemented on Draft PR #28; wallet/QR, merchant acquiring, credit cards, real payment-provider integration and real-money settlement remain out of scope.
- ATM operator cash is a simulated external inventory pool; a later network-settlement phase may model operator vault funding in greater depth.
- The current implementation uses USD simulation amounts and game-only terminal/card/merchant identifiers.

## 9. Phase 3 exit-gate decision

**ACCEPTED BY PROJECT OWNER — 2026-12-27.** PR #27 was merged to `main` at `45cd02d5622cb1fa1a467a45edb7cdfcfee6c7d9`. CI #430 (`52077463750`) and post-merge CI #431 (`52077800193`) passed all automated checks, including 424/424 unit tests and browser acceptance. The physical-device PWA test was not performed; the owner explicitly accepted this as a residual risk. This waiver records the delivery decision and does not alter test evidence.

Phase 4 is authorized and is being implemented on Draft PR #28. Phase 7 SOLID certification remains a separate future gate.
