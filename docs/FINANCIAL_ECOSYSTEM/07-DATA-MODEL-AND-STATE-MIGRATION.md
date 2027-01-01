# Data Model & Existing Save Migration

## 1. Design rule

The following is a conceptual domain model. It is not an instruction to create every table/entity verbatim. Before implementation, map each concept to existing TypeScript types and save-state structures. Reuse existing primitives where possible.

The personal Financial Core is now the sole authority for player-personal funds. `CareerState.personalSavings` remains only as a compatibility projection derived from the ledger; `GameState.cash` remains the separate corporate/business treasury.

## 2. Conceptual entity catalog

| Entity | Key fields | Owner/source |
|---|---|---|
| FinancialInstitution | id, brandRef, type, jurisdiction, status | Provider catalog |
| FinancialProduct | id, institutionId, productType, currency, feePolicyId, limitsPolicyId | Institution |
| FinancialCustomer | id, playerId/entityId, fictionalCustomerRef, status | Player/business |
| FinancialAccount | id, ownerType, ownerId, institutionId, productId, currency, status | Financial Core |
| FinancialJournal | id, transactionId, book, institutionId, currency, postedAt, reversalOf | Financial Core |
| FinancialLedgerEntry | id, journalId, accountId, side, amount | Financial Core |
| FinancialTransaction | id, idempotencyKey, type, status, sourceModule, sourceReference, fee, amount | Transaction engine |
| FinancialHold | id, accountId, transactionId, amount, expiresAt, status | Transaction engine |
| PaymentInstrument | id, issuerId, schemeId, linkedAccountId, type, status, limitsPolicyId | Card/ATM |
| WalletAccount | id, providerId, ownerId, currency, linkedFundingOptions, status | Wallet provider |
| PaymentRail | id, type, operatorRef, jurisdiction, availabilityPolicyId | Payment network |
| ATMTerminal | id, ownerId, locationId, railIds, terminalStatus, cashInventory | ATM network |
| ATMInventoryEntry | terminalId, denomination, quantity, reservedQuantity | ATM network |
| MerchantAccount | id, merchantId, acquirerId, settlementAccountId, feePolicyId | Merchant acquiring |
| SettlementBatch | id, railId, participantIds, totals, status, createdAt, settledAt | Clearing/settlement |
| FeePolicy | id, institutionId, railId, productId, effectiveFrom, rules | Configuration |
| FXQuote | id, fromCurrency, toCurrency, rate, spread, source, quotedAt, expiresAt | FX engine |
| Budget | id, playerId, period, currency, categoryIds | PFM |
| BudgetCategory | id, budgetId, label, limit, rolloverPolicy | PFM |
| SavingsGoal | id, playerId, target, allocatedAmount, fundingAccountIds, status | PFM |
| MigrationMarker | id, migrationName, sourceVersion, appliedAt, sourceHash | Save migration |

## 3. Ownership model

Every account must specify the owner:
- `PLAYER`
- `BUSINESS`
- `NPC`
- `BANK`
- `WALLET_PROVIDER`
- `MERCHANT`
- `NETWORK`

A player account must not be reused as a business account merely because the player owns the business.

Business ownership and executive profile do not change the owner ID of existing personal accounts.

## 4. Balance projections

Posted ledger entries are authoritative. A balance projection can be persisted for efficient UI access, but:
- It is rebuilt from the ledger when needed.
- It is checked by reconciliation tests.
- It is updated in the same state transition as the posting event.
- It is never independently edited by UI code.

If the initial save format requires a compact state rather than a full event store, use bounded transaction history plus aggregate ledger checkpoints. Checkpoints must record the preceding sequence/hash and remain verifiable against retained entries.

## 5. Repository baseline and current sources

Verified against `main` during this document pass:

- `SAVE_SCHEMA_VERSION` is **24** in `src/engine/saveManager.ts`.
- `GameState.personalFinance` contains the authoritative personal transaction/journal state; its posted-balance cache is derived in memory from journals.
- `CareerState.personalSavings` is retained as a legacy-compatible projection from the personal ledger.
- `GameState.cash` remains the separate business/corporate treasury value.
- Freelance state contains contract escrow, marketplace liquidity reserve and payout history; successful new settlements now credit the personal Financial Core once.
- TWENTY 8 payroll and Creator Economy payout claims use the same personal-payment adapter and store transaction references.
- Corporate journals remain in the regulatory accounting engine and are not repurposed as the personal ledger.

The TWENTY 8 career document refers to save schema version 16; that passage is historical and outdated relative to current code. The implementation must use the actual current code constant and migration chain, not that old note.

## 6. Personal-savings migration

### Target

Move the legacy personal-savings value into the authoritative personal-funds ledger exactly once. Phase 2 will map that aggregate personal balance into a selected commercial-bank account without duplicating wealth.

### Required migration behavior

1. Detect whether the new banking state and personal-opening migration marker already exist.
2. If no marker exists, read the legacy `career.personalSavings` value.
3. Create the deterministic aggregate player-personal ledger state (the Phase 1 implementation uses `PLAYER.PERSONAL_FUNDS`; bank institution/account selection belongs to Phase 2).
4. Create one opening-balance journal/ledger reference for that exact legacy amount.
5. Mark the migration as completed with source save version and deterministic migration ID.
6. Expose the new account balance as the compatibility projection for old career/UI consumers during transition.
7. Do not leave a second independently spendable `career.personalSavings` value.
8. Run reconciliation: migrated opening balance must equal legacy amount, and total pre/post personal liquidity must match.

If the legacy amount is zero, create the account if product onboarding requires it, but do not create a fictitious deposit or income entry.

### Compatibility strategy

During staged cutover:
- Keep legacy serialization/read compatibility.
- Make the new account ledger the authoritative balance after migration.
- Replace all write paths that mutate `career.personalSavings` with a Financial Core credit/debit adapter.
- If a compatibility field remains, derive it from the designated personal account and never treat it as another source of funds.
- Remove the compatibility field only in a later explicit schema migration after all consumers have moved.

Migration must be idempotent. Loading and saving the same v22 save repeatedly must not recreate the opening balance.

## 7. Payroll and freelance migration

### TWENTY 8

Career payroll remains responsible for salary calculation, deductions, and employment history. It sends a settlement command to Financial Core. The posted account transaction ID is stored on the payroll history entry. If historical entries lack a bank transaction ID, preserve them as historical evidence; do not fabricate an opening deposit for every old payroll entry.

### Freelancer

Freelance Marketplace retains contracts, escrow, commission calculation, quality, deadlines, and payout records. Settlement calls the personal-payment adapter and stores the resulting finance transaction reference. The Marketplace must not also add the net payout to the legacy savings field after the adapter has credited the new bank account.

### Corporate treasury

`GameState.cash` and the corporate accounting registry remain business-owned. A future business bank-account integration must choose a single authority and reconcile:
- Existing treasury cash.
- Corporate journal accounts.
- Business bank deposit assets.
- Payroll and accounts payable.
- Merchant settlement.

Do not create a spendable mirror of the same corporate cash.

## 8. Save migration and recovery

- Advance `SAVE_SCHEMA_VERSION` only with a tested migration.
- Preserve the existing primary/backup save behavior.
- Keep corrupt-save recovery behavior intact.
- New fields must have safe defaults for legacy saves.
- Migration failure must not partially commit the save; validate a candidate migrated state before replacing the persisted save.
- Maintain a migration report for diagnostics without exposing internal errors to the player.
- Test from representative old save fixtures, including no career, active career, resigned career, active freelance contract, and business owner.

## 9. Save size and history

The game currently uses local serialized state. Do not turn every tiny UI event into a permanent financial journal entry.

Keep:
- Every posted financial transaction required to explain balances.
- Bounded UI notifications and derived summaries.
- Optional statement pagination/checkpoints for long play sessions.
- Compact provider/catalog references by stable IDs rather than copying full provider metadata into every transaction.

Do not delete financial evidence required to reconcile balances.


## 10. Phase 1 migration result and implementation boundary

The v22-to-v23 migration is implemented in `src/engine/saveManager.ts` and `src/engine/finance/core.ts`. A positive legacy `career.personalSavings` value creates one opening-balance journal with a deterministic idempotency key and a persisted migration marker. A zero balance records completion without creating a deposit. The loaded `career.personalSavings` field is then derived from the personal ledger balance.

The persisted finance state stores transactions, journals and migration metadata. The `postedBalance` projection is **not** serialized; it is recomputed from journal lines during restore and verified by reconciliation. This avoids a second persisted balance source.

The first ledger release does not create commercial bank accounts. The personal-funds aggregate must be connected to a selected account in Phase 2 by a tested, value-conserving mapping/transfer. Never copy the aggregate into a bank account while keeping the aggregate independently spendable.

See [Phase 1 Implementation Report](./11-PHASE-1-IMPLEMENTATION-REPORT.md) for exact source paths, acceptance evidence and deferred scope.


### Migration marker replay integrity

An already-applied legacy migration is not blindly acknowledged as a duplicate. The source schema and original legacy amount must match the stored marker. A positive opening marker must point to the expected legacy opening transaction; a zero-balance marker must have no opening transaction. Reusing the migration API with a different source amount or schema is rejected and leaves the original state unchanged.

These mismatch cases are covered in `src/engine/finance/core.test.ts` and passed in the final main-branch suite.


## 11. Phase 2 — Commercial banking state and v23-to-v24 migration

The Phase 2 implementation adds GameState.banking and advances the save schema to v24. This is a metadata and routing state, not another money store.

### BankingState fields

- customerId: the fictional player customer reference.
- accounts[]: account ID, owner, institution/product references and display snapshots, product type, unique Financial Core ledger account code, fictional BV-xxxxxx identifier, currency, status, idempotency key and open/close timestamps.
- primaryReceivingAccountId: the account to receive eligible personal income.
- nextAccountSequence: stable local account numbering sequence.
- legacyFundsMigration: one-time status, target account, transaction reference, exact source amount and application timestamp.

A bank account has no balance or postedBalance property. Read balances through getPersonalAccountBalance(personalFinance, account.ledgerAccountCode). Total player wealth continues to use getPersonalFundsBalance(personalFinance).

### Migration behavior

1. A v22 save completes the existing v22-to-v23 personal-ledger migration first.
2. A v23 save receives an empty v24 BankingState; its legacy personal-funds ledger remains intact and spendable during the compatibility window.
3. v24 saves with a missing banking state are rejected rather than silently creating a second migration candidate.
4. On first account opening, the complete balance of PLAYER.PERSONAL_FUNDS is transferred to the first PLAYER.DEPOSIT.* account in one balanced, idempotent journal.
5. A zero aggregate balance records the migration marker without creating a fictitious deposit.
6. After migration, the legacy aggregate account is zero; account balances sum to total personal wealth and are checked during reconciliation.
7. Save restore validates both Financial Core and BankingState. The v24 round-trip test checks two accounts, a transfer, account balances, primary account, migration marker and statement consistency.

### Currency and ownership boundary

All simulated personal deposit accounts remain USD-only. No implicit CRD/GLD conversion is performed. The current provider registry uses real institution names as simulation references, while product names, fees/limits, BV account identifiers and transactions are fictional. No live API, KYC or real banking credential is requested.
