# Security, Offline Behavior & Acceptance Tests

## 1. Security scope

All financial activity is simulated in-game. There are no real customer funds or external payment credentials. Even so, the game must protect save integrity, player progression, and transaction correctness.

The system must not request or store:
- Real bank login credentials.
- Real card number/PAN or CVV.
- Real banking PIN.
- Government identity numbers or identity-document scans.
- Real QRIS payment payloads.
- Payment API keys or banking credentials.

Virtual account identifiers, card tokens, and payment references must be clearly game-only.

## 2. Command security

- Only engine/domain commands can move money.
- UI controls pass intent, not arbitrary target balance.
- Amount, owner, account status, rail, fee, limit, and source are validated in the engine.
- A player cannot credit their own account by editing a UI state field.
- Every command uses idempotency.
- A transaction cannot spend another player's, NPC's, company's, or institution's funds unless a valid game rule authorizes it.
- Business accounts use business ownership and role checks, not the player's personal account permission.
- Merchant refunds must reference a captured transaction.

## 3. Save integrity and local tampering

A single-player local save can be inspected or modified by a determined user. Do not claim it provides bank-grade security or server-verified funds.

Mitigations:
- Recalculate or validate balances from the ledger/checkpoints on load.
- Reject malformed, unbalanced, or impossible state transitions.
- Clamp identifiers/strings and validate enum/status values.
- Keep a recoverable backup before migration.
- Do not derive rewards solely from editable display fields.
- Maintain deterministic audit records for high-impact transactions.
- Treat client-side obfuscation as friction, not security.
- If multiplayer/leaderboard integrity becomes competitive, move authoritative reward/transaction validation to a trusted server before exposing competitive payouts.

## 4. Offline-first behavior

Current game state is local-save oriented. Phase 1 must preserve single-player offline behavior.

Offline rules:
- A valid local bank operation uses the same domain command and validation as online play.
- Pending UI state is not a posted transaction.
- Every committed offline transaction is assigned a stable ID and simulation timestamp.
- Reloading the same save cannot replay the transaction.
- Offline gameplay must not call real banking/payment services.
- A deterministic save replay produces the same balances and transaction status.

If cloud save or multi-device sync is introduced later:
- Use a versioned command log or equivalent conflict-safe protocol.
- Reject duplicate idempotency keys.
- Detect stale account versions before posting.
- Never use last-write-wins for money balances.
- Reconcile conflicting commands before applying them.
- Do not merge two divergent account histories by simply adding balances.

## 5. Required invariants

1. No source of funds, no credit.
2. Transfers do not create value.
3. Fees are explicit and posted once.
4. Payroll is credited once per payroll event.
5. Freelance net payout is credited once per settled contract.
6. An accepted freelance contract/escrow is not player spendable balance.
7. Card authorization is a hold, not a completed purchase.
8. ATM withdrawal requires sufficient account funds and sufficient terminal cash.
9. Wallet top-up debits bank and credits wallet with no duplicate total.
10. QR payment credits merchant settlement according to the rail lifecycle.
11. Refunds/reversals reference original transactions and are bounded.
12. Personal and corporate balances never overlap.
13. Savings goals and budget allocations do not create additional assets.
14. Every journal balances.
15. Different currencies are never added without an FX transaction.

## 6. Automated acceptance test matrix

### Financial Core

- Post a two-entry balanced journal.
- Reject an unbalanced journal.
- Reject zero/negative payment amount.
- Reject currency mismatch without FX.
- Replaying an idempotency key returns the original result.
- Reusing an idempotency key with changed amount/source is rejected.
- Reversal restores the correct amount and references the original.
- Partial refund cannot exceed captured amount.

### Bank accounts

- Open a personal account without creating money.
- Account belongs to one player and one institution.
- Closed/frozen account cannot make prohibited outgoing transactions.
- Account statement matches ledger entries.
- Materialized balance equals ledger-derived balance.

### Payroll and Freelancer

- One TWENTY 8 payroll event creates exactly one bank credit.
- Deductions remain as computed by Career; bank receives net salary.
- One freelance contract settles exactly once.
- Freelance payout history references the bank transaction.
- Marketplace escrow does not appear in player liquid assets.
- Legacy savings migration creates exactly one opening-balance entry.

### ATM and cards

- Valid debit card can access its linked account.
- Frozen/expired/unissued card is rejected.
- Insufficient account balance is rejected.
- Empty/out-of-service ATM declines without a debit.
- Successful ATM withdrawal reduces bank deposit, ATM inventory, and increases cash-on-hand by the same amount before fees.
- ATM/network fee is separately recorded.
- Duplicate authorization/capture cannot debit twice.

### Wallet and QR

- Wallet top-up reduces bank balance and increases wallet balance by the same amount before fees.
- Cash-out reverses the direction.
- QR payment with an unsupported source is rejected.
- Merchant receives net settlement and fee is recorded.
- QR payment with duplicate request ID is processed once.
- Failed QR payment leaves posted balances unchanged.

### PFM

- Aggregated balance equals eligible personal liquid assets.
- Internal transfers do not appear as new income or expense.
- Savings goal allocation does not inflate total assets.
- Refunds reverse expense categorization.
- Budget warning uses posted transactions and configured period.
- PFM remains visible and retains history after career transition.

### Save and offline

- v22 fixture migrates successfully to the new schema.
- A v22 save with zero personal savings creates no fictitious opening deposit.
- A v22 save with non-zero personal savings preserves the exact value.
- Repeated load/save does not repeat migration.
- Active/resigned/legacy-exempt career saves remain valid.
- Active freelance contract and escrow remain unchanged during personal-balance migration.
- Corporate treasury and corporate journals remain unchanged by personal migration.
- Offline transfer, reload, and replay do not duplicate movement.
- Backup recovery works if a migration candidate fails validation.

## 7. Manual QA scenarios (future integration phases; not Phase 1/2 automated acceptance evidence)

- Open Banking & Payments on a narrow Android viewport.
- Open first account and inspect statement.
- Receive one payroll credit.
- Transfer funds between own accounts.
- Withdraw from ATM and verify cash inventory.
- Top up a wallet and pay a merchant by game QR.
- Check PFM total and compare to account balances.
- Resign from TWENTY 8 or enter business ownership; verify personal accounts and history persist.
- Disable network/reload; confirm the local save remains coherent.
- Verify fees, errors, confirmations, and transaction statuses are understandable without exposing engine jargon.

## 8. Release exit criteria

No phase is complete until its automated tests, save fixtures, reconciliation checks, and responsive smoke tests pass. A successful TypeScript build alone is insufficient evidence of financial correctness.


## 9. Phase 1 verified acceptance evidence

Phase 1 test coverage is implemented in `src/engine/finance/core.test.ts` and registered in `npm test`. The final main-branch CI run `52057121499` reported **385 tests, 385 passed, 0 failed**. The same workflow passed TypeScript typecheck, production build and PWA verification.

Additional Phase 1 assertions cover:
- Balanced personal credit journals and correct posted/available projection.
- Replay of identical idempotency requests and rejection of changed amount/timestamp.
- Rejection of insufficient debits without partial state mutation.
- Full reversal, linked source, identical replay and rejection of changed reversal payload.
- One-time v22 migration for positive and zero legacy balances.
- v23 missing-ledger rejection and round-trip save restoration.
- Tampered transaction amounts, journal direction, migration markers and cache/ledger mismatch.
- 250 sequential postings with balance equality and rebuild-on-deserialization.
- Exact legacy migration replay succeeds; changed source amount/version is rejected without mutating state.

These Phase 1 tests do not imply that Phase 3 card/ATM, Phase 4 interbank, Phase 5 wallet/QR or Phase 6 PFM acceptance is complete. Phase 2 bank-account acceptance is documented separately in Section 10 below.

The local save remains client-controlled. The personal ledger protects against accidental duplicate/malformed state transitions and reconciles against its journal, but it is not a trusted server-side banking system or anti-cheat boundary.


## 10. Phase 2 commercial banking acceptance evidence

The Phase 2 banking acceptance suite covers:

- First-account opening migrates the exact aggregate personal balance with a balanced, idempotent journal and unchanged total wealth.
- Zero-balance account opening does not create fictitious income/deposit.
- Additional accounts start at zero; a same-bank internal transfer debits the source and credits the destination without changing aggregate wealth.
- Same-key transfer replay returns the original posting and does not append another journal.
- Primary receiving-account selection routes future eligible payroll/payout credits to the selected ledger sub-account.
- TWENTY 8 payroll, Freelance Marketplace net payout, and Creator Economy payout each have an integration test proving the posted transaction's account code matches the selected bank account.
- Frozen/closed status and primary-account restrictions, zero-balance closure, and one-active-account guard are checked in the banking domain suite.
- Product single-transaction and daily transfer limits are checked in the command layer; interbank transfers are explicitly rejected in Phase 2.
- Statements are reconstructed from posted journal lines and reconcile with account balances.
- v23 save migration keeps the legacy balance untouched until first account opening.
- v24 full save round-trip restores two accounts, primary account, migration marker, account balances, journal reconciliation and statement closing balance.
- The 398-test main/PR suite passes after these additions.

The provider/account UI is a presentation layer over these commands. It displays a total personal balance from Financial Core and does not persist a separate UI balance. All bank actions use the same local/offline domain commands.
