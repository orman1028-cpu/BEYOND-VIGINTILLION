# Data Model & Financial Integration — Shop

## 1. Ownership model

Shop owns purchase lifecycle metadata and acquired-value lifecycle. The existing finance, career, corporate, workforce, research, and game simulation domains remain authoritative for their own facts.

| Data | Owner | Shop reference |
|---|---|---|
| Product/offer/category definitions | Versioned local catalogue | Stable IDs and versions |
| Player balance/account | Financial Core | Account code and posted transaction ID |
| Corporate cash and journals | Corporate accounting | Corporate transaction/journal reference |
| Purchase receipt | Shop | Purchase ID plus payer reference |
| Consumable inventory | Shop | Item ID, charges, quantity, lifecycle |
| Permanent/timed entitlement | Shop | Product ID, version, activation/expiry |
| Service contract | Shop lifecycle + source-domain engine | Contract ID and domain target |
| Candidate/workforce record | Organization/Workforce | Stable existing target ID |
| Research project | R&D | Existing project ID |
| World-time state | World Time engine | Canonical simulation-time reference |

A purchase record must not become a shadow finance transaction. The Shop's financial data is a reference to the authoritative source posting.

## 2. Proposed Shop state

The following conceptual model describes the intended separation. The implementation remains a compact `GameState.shop` inventory/receipt state with typed service records, normalized during save restore.

```ts
interface ShopState {
  schemaVersion: 1;
  catalogueVersion: string;
  inventory: ShopInventoryEntry[];
  entitlements: ShopEntitlement[];
  serviceContracts: ShopServiceContract[];
  receipts: ShopPurchaseReceipt[];
  favorites: string[];
  consumedPurchaseIntentIds: string[];
}

interface ShopInventoryEntry {
  id: string;
  productId: string;
  productVersion: number;
  quantity: number;
  chargesRemaining?: number;
  acquiredAtWorldSeconds: number;
  purchaseId: string;
  status: 'AVAILABLE' | 'ACTIVE' | 'CONSUMED' | 'EXPIRED' | 'CANCELLED';
  target?: ShopTargetReference;
  expiresAtWorldSeconds?: number;
}

interface ShopEntitlement {
  id: string;
  productId: string;
  productVersion: number;
  effectId: string;
  status: 'OWNED' | 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'REVOKED';
  acquiredAtWorldSeconds: number;
  activatedAtWorldSeconds?: number;
  expiresAtWorldSeconds?: number;
  target?: ShopTargetReference;
  purchaseId: string;
}

interface ShopServiceContract {
  id: string;
  productId: string;
  productVersion: number;
  effectId: string;
  target: ShopTargetReference;
  status: 'PENDING' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'FAILED';
  startedAtWorldSeconds?: number;
  endsAtWorldSeconds?: number;
  renewalPolicy: 'MANUAL' | 'NOT_RENEWABLE' | 'FUTURE_RECURRING';
  purchaseId: string;
}

interface ShopTargetReference {
  type: 'PLAYER' | 'COMPANY' | 'BUSINESS' | 'ROLE' | 'WORKFORCE_ROLE' | 'PROJECT';
  id: string;
}

interface ShopPurchaseReceipt {
  purchaseId: string;
  idempotencyKey: string;
  offerId: string;
  offerVersion: number;
  productId: string;
  productVersion: number;
  quantity: number;
  unitPrice: SerializedBigNum;
  totalAmount: SerializedBigNum;
  currency: 'USD';
  payerType: 'PERSONAL' | 'CORPORATE' | 'FOUNDER_SPONSORSHIP';
  payerAccountCode?: string;
  beneficiaryType: 'PLAYER' | 'COMPANY' | 'BUSINESS';
  beneficiaryId?: string;
  target?: ShopTargetReference;
  paymentTransactionId: string;
  purchasedAtWorldSeconds: number;
  fulfillmentStatus: 'GRANTED' | 'PENDING' | 'REVERSED' | 'FAILED';
}
```

Types may be refined against current `GameState` and serialization patterns during implementation. Keep the data model minimal; derived labels, current balances, computed prices, and display-only cards should not be persisted.

### Phase 3 service-record extensions

The persisted `ShopServiceRecord` union contains typed records for `chrono_boost`, `research_acceleration`, `automation_capacity`, and `workforce_sourcing` in addition to existing training and resilience records. Each service record retains the original Shop purchase ID through its inventory item. Chrono and R&D vouchers transition from `AVAILABLE` to `COMPLETED`; the automation license is `ACTIVE` until its simulation-time expiry; Workforce Scout is `COMPLETED` once its candidate IDs are recorded in the canonical Workforce candidate registry. The R&D record retains the quoted and fulfilled Corporate Cash operating cost, and the Workforce candidate retains an optional `sourcePurchaseId` for replay recovery.

## 3. Catalogue persistence

Product/category/offer definitions should remain code-owned and versioned in the local catalogue. Do not serialize the full executable product definition into the save.

Persist stable references and snapshots necessary for audit:
- product ID and version;
- offer ID and version;
- paid unit and total price;
- currency and payer type;
- target and beneficiary;
- purchase ID and finance transaction reference;
- effect/version metadata needed to interpret existing entitlement;
- game-time acquisition/expiry and lifecycle status.

When a product is removed or revised:
- preserve the old receipt unchanged;
- do not silently reinterpret a purchased entitlement;
- map compatible old versions through an explicit migration;
- mark an unsupported retired entitlement unavailable with a clear reason;
- never delete financial journals to clean up catalogue history.

## 4. Proposed save integration

Current implementation baseline: `SAVE_SCHEMA_VERSION = 30` in `src/engine/saveManager.ts`. Shop has its own nested state version; version 1 is accepted and normalized to version 2 for permanent player entitlement grants. No new parallel save store is introduced.

Migration requirements:
1. Old saves with no `shop` field must load into an empty valid Shop state.
2. Existing personal balances, accounts, journals, holds, bank products, corporate cash, career data, and company state must remain byte-for-byte equivalent in meaning.
3. Migration must not create opening balances, purchases, receipts, or inventory out of thin air.
4. Serialization and deserialization must be stable and deterministic.
5. Corrupt/unknown Shop records must be quarantined or normalized without discarding valid finance history.
6. Primary/backup save recovery must preserve the same purchase idempotency facts.
7. Repeating migration must not duplicate Shop state or Financial Core entries.
8. A save written by the new version must have a documented downgrade/forward-compatibility policy.

A schema bump is permitted only after fixtures for the current schema and all supported legacy versions pass migration and round-trip tests.

## 5. Personal payment integration

The inspected Financial Core currently defines:
- `PersonalFinanceSourceType`;
- `PersonalDebitPostingInput`;
- `postPersonalDebit()`;
- `getPersonalAccountAvailableBalance()` and aggregate available-balance helpers;
- double-entry journals and idempotency;
- deserialization allowlists and reconciliation rules.

The initial Shop implementation adds the `shop-purchase` source type. Any future source-type change must update every contract consistently:
1. `PersonalFinanceSourceType` union.
2. `PersonalDebitPostingInput` allowed source types.
3. Serialized/deserialized source allowlist.
4. Reconciliation and validation logic.
5. Source labels in `src/components/BankingView.tsx`.
6. Tests for valid debit, invalid account, invalid amount, insufficient funds, duplicate idempotency key, serialization, and reconciliation.

A personal debit command should use:
- stable `purchaseId` in the idempotency key;
- receipt ID as source reference;
- the exact selected `personalAccountCode`;
- positive `BigNum` amount;
- a clear Shop purchase description;
- an existing valid counter-account mapping supported by the Financial Core.

Do not use a display-only account balance or `CareerState.personalSavings` to authorize payment. Revalidate against the actual selected account and available balance at confirmation time.

## 6. Accounting separation and payer policy

### PERSONAL

- Debit one selected personal account through Financial Core.
- Record the finance transaction ID in the Shop receipt.
- Do not change `GameState.cash`, corporate revenue, corporate profit, or company asset records unless a separate explicit sponsorship operation exists.

### CORPORATE

- Corporate cash is not the player's personal wealth.
- A corporate offer must identify the owning company and have a corporate purchase/authority policy.
- Payment must call the existing corporate procurement/accounting path.
- Corporate purchase must create the expected corporate journal, cost/asset classification, and company-level audit record.
- Do not route a corporate product through `postPersonalDebit()`.

### FOUNDER SPONSORSHIP

This is a separate, explicit transaction class. Personal money is contributed or sponsored for a named company/beneficiary. The flow must link personal-side posting, corporate-side receipt/contribution, and the purchased service or asset. It must be idempotent across both books and support explicit reversal if the operation fails.

Do not silently convert a direct personal expense into corporate revenue or capital. Do not reuse `founder-capital` for a purchase that is not actually a capital contribution under the accounting rules.

### v1 payer gate

The first Shop release should enable only payer adapters that have complete payment, journal, reversal, and reconciliation support. If corporate or sponsorship adapters are not certified, those offers remain unavailable in the central Shop and the existing corporate purchase path continues unchanged.

## 7. Purchase invariants

For every completed purchase:

- exactly one purchase receipt exists for the purchase ID;
- exactly one payment posting exists for the purchase ID;
- the payer and account match the preview the player confirmed;
- the product, offer, and target were valid at confirmation;
- the amount and currency match the accepted quote;
- one fulfillment grant or an explicit pending service claim exists;
- inventory/entitlement cannot be duplicated by replay;
- all journals reconcile;
- the purchased value cannot be applied outside its target policy.

For every rejected purchase:
- no debit is posted;
- no item, entitlement, or service is granted;
- no completed receipt is recorded;
- an explainable rejection result is returned.

For every terminal fulfillment failure after payment:
- the original transaction remains immutable;
- a reversal/refund transaction is recorded;
- the receipt references the reversal;
- the original purchase is never silently deleted.

## 8. Inventory and entitlement lifecycle

- Consumables carry quantity/charges and can be consumed only after validation.
- Permanent entitlements remain owned until a valid revocation/migration rule applies.
- Timed entitlements use canonical simulation time and explicit expiry.
- Capacity upgrades have explicit stacking and maximum capacity.
- Service contracts support pending/active/paused/completed/cancelled/expired/failed states as permitted by product policy.
- Cancellation must not retroactively refund a completed service unless the product's refund policy explicitly allows it.
- Manual renewal is the v1 default. Automatic recurring debit is deferred until offline billing, notice, cancellation, grace, insufficient-funds handling, and recovery have full test coverage.

## 9. Transaction history and journal growth

The current Financial Core defines a maximum of 10,000 personal transactions and 10,000 authorization holds. Shop introduces a potentially recurring personal spending path and therefore makes long-term journal growth an explicit launch risk.

Do not:
- delete old journals;
- truncate transaction history without preserving reconciliation;
- reset idempotency keys;
- archive only receipts while losing source journals;
- block purchases silently when the cap is reached.

Before high-volume Shop rollout, define and test an archive/retention model that preserves immutable journal evidence, idempotency lookup, balance reconstruction, and full reconciliation. If archival is not implemented, the release must have a safe explicit capacity guard and a documented limit; no silent failure is acceptable.

## 10. Reconciliation requirements

A Shop reconciliation report should verify:
- receipt uniqueness and valid product/offer versions;
- payment transaction existence;
- matching payer, account, amount, currency, and source reference;
- fulfillment record existence and target validity;
- no duplicate inventory/entitlement grants;
- correct reversal linkage for failed purchases;
- active timed entitlements have valid game-time windows;
- service contracts point to existing target entities;
- no personal Shop debit unexpectedly changes corporate treasury;
- no corporate Shop payment unexpectedly changes personal funds.

Shop reconciliation supplements Financial Core reconciliation; it does not replace it.


## 11. Implemented browser persistence backend

The game save schema remains v29. The storage backend is versioned independently: IndexedDB database `beyond-vigintillion-save`, database version 1. IndexedDB now stores the primary snapshot, previous valid backup, bounded corrupt archives, migration metadata, and writer lease. Existing localStorage primary/backup keys remain as a compatibility mirror and migration source; the migration does not delete them after the first successful startup.

All normal IndexedDB checkpoints use a single readwrite transaction. The same transaction validates/rotates snapshots, archives corrupt bytes, writes the new primary, and advances the revision. If a mutation throws, the transaction is explicitly aborted. The previous valid checkpoint is selected from both IndexedDB and the localStorage mirror so a successful retry can recover a newer mirror after a transient IndexedDB failure.

The browser writer uses Web Locks when available. If unavailable, it uses an IndexedDB lease with a bounded expiry and heartbeat. A non-owner tab is read-only and must reload after the current writer exits. Corrupt primary/backup history is bounded to five unique raw payloads per slot, rotating out the oldest entry. Recovery and browser-level multi-tab acceptance are defined in [Save Persistence & Recovery Architecture](../SAVE_PERSISTENCE_ARCHITECTURE.md).
