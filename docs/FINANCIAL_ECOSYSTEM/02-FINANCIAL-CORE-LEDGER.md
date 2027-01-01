# Financial Core & Ledger Specification

## 1. Purpose

The Financial Core is the source of truth for every simulated money movement. Banks, wallets, cards, ATM terminals, payment rails, TWENTY 8 payroll, Freelancer settlement, merchants, and PFM must submit validated commands to this core or to a domain adapter that ultimately posts through it.

The Financial Core must extend compatible accounting primitives already in the repository. It must not create a competing corporate accounting system.

## 2. Existing accounting boundary

The current repository already has corporate journal logic under `src/engine/regulatory/accounting.ts`, corporate registry persistence, and business transactions that post corporate journals. That subsystem remains authoritative for the corporate accounting domain.

The current player-personal domain is different:

- `GameState.personalFinance` is now the authoritative personal-funds ledger.
- `CareerState.personalSavings` remains a derived compatibility projection for existing career/profile consumers; it is not an independent balance authority.
- TWENTY 8 payroll history records income/deductions and stores the posted Financial Core transaction reference for new settlements.
- Freelance Marketplace retains escrow/payout history and stores the Financial Core transaction reference for each new net payout.
- Creator Economy pending revenue remains source-domain state until its claim posts a central personal credit.

The new ledger must therefore be introduced with a controlled personal-financial migration and explicit corporate adapters. It must not reinterpret `GameState.cash` as a personal bank balance.

## 3. Monetary representation

- Use the repository's existing `BigNum` utilities for amounts.
- Do not use JavaScript floating-point values for posted money arithmetic.
- Phase 1 personal Financial Core uses **USD** because the current TWENTY 8 personal-savings and founder-capital contract is USD-denominated. This does not convert or redefine the game's native CRD/GLD economy. Phase 2 must specify an explicit currency/account mapping before introducing further account products; FX is never implicit.
- Every account is denominated in one currency. A transaction between different currencies is rejected unless it passes through an explicit FX quote and conversion command.
- No implicit conversion, rounding, or currency fallback is permitted.

Amount validation:

- Amount must be strictly positive for normal payment commands.
- Negative values are represented by debit/credit direction, not negative transaction amounts.
- Precision and rounding policy are defined per currency configuration.
- Zero-value entries are allowed only for explicitly modeled non-monetary events and must not move balances.

## 4. Ledger model

Use double-entry accounting. Each posted journal contains at least two entries and the sum of debits equals the sum of credits in the same currency and book.

### Core account classes

| Class | Examples |
|---|---|
| Assets | Bank reserves, ATM cash, settlement receivable, player cash-on-hand, player bank deposits, wallet value |
| Liabilities | Customer deposits, wallet float/e-money payable, merchant settlement payable, payroll payable |
| Equity | Institutional capital, retained earnings, player equity only where explicitly modeled |
| Income | Account fees, transfer fees, interchange/merchant fees, FX spread, other simulated service income |
| Expense | ATM replenishment cost, network expense, operating expense, promotions/cashback |

The player-facing account is a balance projection over ledger entries. A bank deposit is recorded as a player asset and as a liability of the bank. A wallet balance is recorded as a player asset and as a liability of the wallet provider. Do not count the same economic value twice.

### Journal entry shape (conceptual)

```ts
type FinancialBook = 'PLAYER' | 'BANK' | 'WALLET_PROVIDER' | 'MERCHANT' | 'NETWORK' | 'CORPORATE';

interface FinancialJournal {
  id: string;
  transactionId: string;
  book: FinancialBook;
  institutionId?: string;
  currency: string;
  effectiveAt: number;
  postedAt: number;
  memo: string;
  reversalOf?: string;
  entries: Array<{
    accountId: string;
    side: 'DEBIT' | 'CREDIT';
    amount: BigNum;
  }>;
}
```

This is a contract sketch, not a requirement to copy these exact interfaces without inspecting current types and naming conventions.

## 5. Balances and holds

Each account exposes:

- `postedBalance`: sum of posted ledger movements.
- `pendingDebitHolds`: authorized but not yet settled outgoing amounts.
- `pendingCredit`: incoming amounts not yet final/available.
- `availableBalance`: posted balance less active debit holds and other applicable reservations.
- `overdraftLimit`: zero by default. No overdraft is implied by a debit card.

A hold is not a posted debit. Capture converts the authorized amount into a posted transaction. Expiration or reversal releases the hold. A second capture for the same authorization must be rejected or treated as an idempotent replay.

## 6. Transaction lifecycle

Recommended lifecycle:

`CREATED → VALIDATED → AUTHORIZED → POSTED → SETTLED`

Alternative terminal/exception statuses:

- `DECLINED`
- `FAILED`
- `CANCELLED`
- `EXPIRED`
- `REVERSED`
- `PARTIALLY_REVERSED`

Not every transaction uses every state. Internal immediate transfers may validate and post in one deterministic state transition. Cross-bank or card/merchant payments may retain separate authorization and settlement states to support gameplay.

Posted entries are immutable. A correction creates a reversal journal referencing the original transaction, followed by a new valid transaction if required.

## 7. Idempotency and transaction identity

Every money-moving command carries:

- Stable `transactionId`.
- Stable `idempotencyKey`.
- `sourceModule` and `sourceReference`.
- `playerId` or owning business ID.
- `createdAt`/effective simulation timestamp.
- A policy/configuration version captured at acceptance.

A duplicate command with the same idempotency key returns the original result and does not post a second journal. Reusing the key with different material parameters is rejected.

External source events such as payroll and freelance settlement must be idempotent by their source IDs, not by a UI click counter.

## 8. Essential posting flows

### Salary credit

1. TWENTY 8 calculates gross pay and deductions using its existing policy.
2. Career payroll creates a unique payroll settlement instruction with the net amount.
3. Financial Core credits the player's designated receiving bank account.
4. The career payroll record stores the receiving transaction ID.
5. PFM categorizes the result as employment income.

No second credit is made to a legacy savings balance after migration.

### Freelance payout

1. Marketplace validates completed work, client escrow, fee, and net payout.
2. Existing freelance payout entry remains the marketplace audit record.
3. A personal-payment adapter credits the designated bank account exactly once.
4. The freelance payout records the Financial Core transaction ID.
5. Escrow release/refund and bank-credit posting are part of one validated domain transition or a recoverable idempotent workflow.

Marketplace escrow is not an account balance available for the player to spend.

### Internal bank transfer

- Debit the source customer-deposit liability in the bank's book and credit the destination customer-deposit liability in the relevant bank/account book.
- For same-bank transfer, post the two customer-account legs atomically.
- For interbank transfer, create due-to/due-from or clearing entries and a settlement event. The game may simulate instantaneous settlement or a short status lifecycle, but it must preserve balanced institutional positions.

### Bank-to-wallet top-up

- Debit the player's bank deposit account.
- Credit the wallet value/account.
- Record the corresponding wallet-provider float liability and inter-institution settlement.
- The player's total liquid assets remain unchanged before fees.

### QR merchant payment

- Validate the merchant, amount, payer source, and rail.
- Authorize/hold funds if the rail uses authorization.
- Capture payer funds.
- Credit merchant settlement payable/receivable according to the simulated acquirer model.
- Pay the merchant net settlement and book an explicit merchant fee if configured.

### ATM withdrawal

- Verify card/account status, PIN-unlock state, ATM availability, cash cassette inventory, withdrawal limit, and available balance.
- Debit bank deposit account.
- Decrease ATM cash inventory.
- Increase player's cash-on-hand.
- Book ATM/network fees explicitly.
- Reject the withdrawal without partial balance mutation if the terminal cannot dispense the requested denomination.

### Refund and reversal

- Refund references the original capture and cannot exceed the refundable amount.
- Reverse the original fee only according to the captured fee policy.
- Reversal transactions are separate immutable records.

## 9. Reconciliation invariants

Required automated assertions:

1. Every journal is balanced per book and currency.
2. Sum of player bank deposit assets reconciles to the corresponding bank customer deposit liabilities.
3. Sum of player wallet balances reconciles to the corresponding wallet provider liabilities.
4. Clearing accounts net to zero after completed settlement batches.
5. ATM cash ledger equals modeled physical cash in cassettes plus any explicitly modeled in-transit cash.
6. A transfer changes the location/form of liquid funds, not their total, except for explicit fees.
7. No pending/failed/declined transaction changes posted balance.
8. No transaction can be captured/refunded more than its permitted amount.
9. No budget envelope or savings goal is counted as a second balance.
10. Corporate cash, corporate bank deposits, payroll payable, and personal funds reconcile without duplication.

## 10. Reconciliation and diagnostics

A diagnostic snapshot should expose, for each institution and currency:

- Total customer deposit liability.
- Total wallet/e-money liability.
- Total clearing receivable/payable.
- ATM cash inventory.
- Journal count and unbalanced journal count.
- Pending authorization count.
- Oldest unsettled transaction age.
- Reconciliation status and differences.

Diagnostics are developer/admin-facing. The player receives clear transaction status, not internal accounting jargon.

## 11. Prohibited shortcuts

- Mutating balances in React components.
- Treating a transfer as income.
- Creating money from cashback without a funded campaign/reward budget.
- Crediting salary to both `career.personalSavings` and a bank account.
- Treating an ATM as a bank.
- Treating QRIS as a wallet.
- Treating Visa/Mastercard as the bank that holds customer deposits.
- Allowing negative account balances by accident.
- Deleting posted transaction history to fix a bug.


## 12. Phase 1 implementation status (2026-12-27)

**Implemented and merged:** `src/engine/finance/core.ts` provides the personal transaction/journal model, two-line balanced posting, stable idempotency, full linked reversal, reconciliation, a derived in-memory posted-balance projection and v22-to-v23 migration support.

The current runtime is intentionally a single aggregate personal-funds ledger account (`PLAYER.PERSONAL_FUNDS`), not a commercial-bank account or institution ledger. Payroll, freelancer and Creator Economy payout adapters post into this same authority. Founder capital is recorded as a personal debit and linked to the existing corporate journal; corporate accounting remains a separate subsystem.

The in-memory `postedBalance` is updated with the state transition, rebuilt from journals during deserialization and checked by reconciliation. It is not serialized. Reconciliation uses prebuilt transaction/journal/reversal indexes and checks the cache against journal-derived balance.

**Phase 1 limits:** no separate bank accounts/products, authorization holds, pending credits, overdraft, partial reversals, clearing/settlement batches, ATM/cards, wallets/QR, merchant acquiring or PFM. `availableBalance` currently equals posted balance. Full details and CI evidence: [Phase 1 Implementation Report](./11-PHASE-1-IMPLEMENTATION-REPORT.md).


### Phase 1 migration-marker replay guard

A migration marker already marked `applied` is accepted as an idempotent replay only when the supplied legacy source schema version and amount match the stored marker. For a positive amount, the referenced opening transaction must also match the `legacy-opening-balance` source, legacy source reference, direction and amount. A zero-balance migration is valid only when it has no opening transaction. Changed source amount/version is rejected without mutating the finance state.

This guard and its regression tests were merged in PR #22. The final main-branch automated suite passed 385/385 tests; see [Phase 1 Implementation Report](./11-PHASE-1-IMPLEMENTATION-REPORT.md).


## 13. Phase 2 account sub-ledgers

The commercial-banking layer reuses the Phase 1 personal journal engine. A simulated bank deposit account is represented by a player-owned ledger account code such as PLAYER.DEPOSIT.000001; institution/product/account metadata lives in BankingState. The bank account object deliberately has no balance field.

Personal credit/debit commands accept an optional personal ledger account code and default to PLAYER.PERSONAL_FUNDS for legacy saves before the first bank account exists. The primary receiving-account resolver routes new payroll and payout postings to the selected active account. A debit command checks the chosen sub-ledger balance, while postedBalance continues to represent total personal wealth across all player deposit sub-ledgers.

An internal transfer posts a balanced two-line journal between two player-owned account codes and does not change total posted wealth. The Phase 2 UI reads balances and statements from those same journal records. Bank account metadata and statement screens are projections, never independent money owners.

Phase 2 remains USD-only. Currency conversion, interbank clearing, authorization holds and instrument-specific settlement belong to later phases and must introduce explicit counter-entries/state transitions before becoming spendable.
