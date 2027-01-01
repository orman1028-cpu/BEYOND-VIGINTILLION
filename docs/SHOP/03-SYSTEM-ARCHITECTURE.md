# System Architecture — Centralized Shop & Distributed Entry Points

## 1. Architecture decision

Adopt **Centralized Shop, Distributed Shopping Experience**.

There is one catalogue, one quote model, one purchase orchestrator, one set of payer adapters, one fulfillment registry, one inventory/entitlement state, and one receipt/history model. Gameplay modules can launch the Shop contextually, but cannot implement independent checkout or financial logic.

## 2. Domain boundaries

### Shop owns

- Category, product, and offer definitions.
- Catalogue search, filtering, ranking, and product comparison.
- Eligibility evaluation and quote generation.
- Purchase intent and idempotency coordination.
- Routing to the selected payer adapter.
- Fulfillment dispatch through typed effect handlers.
- Shop inventory, entitlements, service contracts, and purchase receipts.
- Shop-level lifecycle, renewal, cancellation, and product-use audit.

### Shop does not own

- Personal balances, accounts, holds, or financial journals.
- Corporate cash, capital, procurement, asset registers, or payroll.
- Executive/workforce candidate identity or hiring decisions.
- Research project prerequisites, materials, or research progression.
- Canonical world time or simulation advancement.
- Talent, skills, or business data already owned by another domain.

### Existing domains remain authoritative

| Domain | Authoritative responsibility |
|---|---|
| Financial Core | Personal payment and personal journal posting |
| Corporate accounting | Corporate payment, asset/cost recognition, and company books |
| Organization | Executive candidates, eligibility, appointment, and deployment |
| Workforce Management | Workforce candidate sourcing, hiring, employee records, payroll, and training state |
| R&D | Research projects, prerequisites, resources, and completion |
| Game Engine / World Time | Simulation advancement and all resulting economic effects |
| Save Manager | Canonical serialization, migration, recovery, and persistence |
| Navigation registry | Stable module identity and route resolution |

## 3. Logical component model

| Component | Responsibility | Does not do |
|---|---|---|
| Category Registry | Stable category IDs, titles, ordering, visibility policy | Store products or money |
| Product Registry | Stable product identity, type, version, effect contract, target rules | Define a purchasable price by itself |
| Offer Registry | Availability, price policy, payer policy, sale window, bundle composition | Own the product effect |
| Catalogue Query | Search, filters, sorting, category/product lookup | Mutate game state |
| Recommendation Engine | Rank eligible offers using progression, need, role, and context | Use current balance to set price |
| Eligibility Engine | Evaluate unlocks, prerequisites, ownership, target, quantity, and limits | Bypass source-domain validation |
| Pricing Engine | Generate a deterministic versioned quote | Change prices based on personal wealth |
| Purchase Orchestrator | Validate and coordinate payment + grant + receipt | Maintain a second financial ledger |
| Payer Adapters | Execute personal, corporate, or future sponsorship funding path | Mix payer account domains |
| Fulfillment Registry | Resolve a known typed effect handler and produce result | Execute arbitrary scripts or untrusted payloads |
| Inventory & Entitlement Service | Own purchased item lifecycle and entitlement records | Duplicate company or talent assets |
| Receipt & History Service | Record immutable purchase facts and references | Recompute wallet balances |
| Context Router | Parse and validate origin, target, and return route | Treat a caller-supplied context as authorization |

## 4. Data flow

```mermaid
flowchart TD
  A[Gameplay module or main navigation] --> B[Validated ShopContext]
  B --> C[Central Shop UI]
  C --> D[Catalogue Query]
  D --> E[Product and Offer Registries]
  C --> F[Eligibility Engine]
  F --> G[Pricing Engine]
  G --> H[Purchase Quote and Preview]
  H --> I[Player Confirmation]
  I --> J[Purchase Orchestrator]
  J --> K[Revalidation and Idempotency]
  K --> L{Payer Policy}
  L -->|Personal| M[Financial Core Adapter]
  L -->|Corporate| N[Corporate Accounting Adapter]
  L -->|Founder Sponsorship| O[Explicit Capital/Sponsorship Adapter]
  M --> P[Fulfillment Registry]
  N --> P
  O --> P
  P --> Q[Inventory / Entitlement / Contract]
  Q --> R[Receipt and Purchase History]
  R --> S[Shop Result and Validated Return Route]
```

The diagram describes target architecture. Payer adapters are enabled only after their accounting and recovery contracts pass acceptance.

## 5. Product and offer separation

A product defines *what the player acquires*. An offer defines *how, when, at what price, for which payer, and under which conditions it can be acquired*.

One product can have multiple offers (standard, bundle, renewal, promotional) without duplicating its effect handler. One offer must refer to a valid product definition.

### Product definition contract (conceptual)

```ts
type ShopProductType =
  | 'consumable'
  | 'permanent_entitlement'
  | 'timed_entitlement'
  | 'service_contract'
  | 'capacity_upgrade'
  | 'personal_asset';

type StackPolicy =
  | 'highest_only'
  | 'extend_duration'
  | 'charges'
  | 'non_stackable';

interface ShopProductDefinition {
  id: string;
  version: number;
  categoryId: string;
  name: string;
  description: string;
  productType: ShopProductType;
  effectId: string;
  targetPolicy: 'player' | 'company' | 'business' | 'role' | 'project' | 'none';
  stackPolicy: StackPolicy;
  eligibilityPolicyId: string;
  disclosure: {
    effectSummary: string;
    duration?: string;
    limitations: string[];
    renewalPolicy: 'manual' | 'not_renewable' | 'future_recurring';
  };
}
```

### Offer definition contract (conceptual)

```ts
interface ShopOfferDefinition {
  id: string;
  productId: string;
  version: number;
  pricePolicyId: string;
  payerPolicy: 'personal' | 'corporate' | 'founder_sponsorship';
  quantityLimit?: number;
  availabilityPolicyId: string;
  startsAtWorldSeconds?: number;
  endsAtWorldSeconds?: number;
  bundleProductIds?: string[];
}
```

The catalogue is data-driven, but the effect implementation is code-owned and allowlisted.

## 6. Quote and eligibility pipeline

The quote pipeline must be pure/deterministic for the same state and catalogue versions.

1. Resolve product and offer IDs; reject unknown or retired IDs.
2. Validate product/offer versions and the active catalog version.
3. Validate player progression, prerequisites, ownership, stacking, target, quantity, and availability.
4. Validate that the payer policy is enabled for this product and target.
5. Resolve the selected personal account or approved corporate source.
6. Calculate the fixed quote from versioned pricing inputs.
7. Include price, currency, taxes/fees if any, payer, beneficiary, target, effect, duration, limitations, and quote version.
8. Return a preview. This step must not mutate balances, inventory, target modules, or receipts.

Current v1 personal currency is USD because the existing Personal Finance Core is USD-denominated. Any future currency expansion requires explicit currency/account mapping and cannot rely on implicit FX.

## 7. Purchase lifecycle

```text
DISCOVER
  -> SELECT PRODUCT / OFFER / TARGET
  -> CHECK ELIGIBILITY
  -> CREATE QUOTE
  -> PREVIEW
  -> CONFIRM
  -> REVALIDATE QUOTE + ACCOUNT + TARGET
  -> CLAIM IDEMPOTENCY KEY
  -> POST PAYMENT THROUGH PAYER ADAPTER
  -> GRANT INVENTORY / ENTITLEMENT / SERVICE
  -> CREATE RECEIPT
  -> SAVE CANONICAL STATE
  -> SHOW RESULT
```

### Atomicity rule

For synchronous local effects, payment posting, fulfillment grant, and receipt creation must be one deterministic state transition before the canonical save is committed.

For an effect that requires multiple simulation steps, the player must receive a durable entitlement or service claim as part of the purchase. The service may then be marked `PENDING` and retried by its owning engine. A terminal fulfillment failure must produce an explicit reversal/refund through the original payer adapter. A paid purchase must never silently disappear.

### Idempotency

- Every purchase intent has a stable unique ID.
- The Financial Core idempotency key is derived from that purchase ID.
- Receipt uniqueness is enforced by purchase ID.
- Repeating the same intent returns the original result.
- A new intent requires a new quote and confirmation.
- Double taps, reload, delayed save completion, and concurrent tabs must not post another debit.

## 8. Payer adapters

### Personal payer

- Uses the player's selected account.
- Posts a personal debit through Financial Core.
- Uses the existing available-balance and account-validation rules.
- Records the Financial Core transaction ID on the purchase receipt.
- Never directly changes corporate cash.

### Corporate payer

- Allowed only for offers that explicitly declare a corporate beneficiary and corporate payer.
- Must use existing corporate purchasing, procurement, authority, budget, and journal rules.
- Must not call the personal debit path.
- Until the corporate adapter is implemented and certified, contextual module buttons must continue using the existing corporate purchase UI/path.

### Founder sponsorship

Founder sponsorship is a deliberate transfer or sponsorship of value from the owner to a company or company beneficiary. It requires:
- explicit payer and beneficiary disclosure;
- player approval;
- personal-side posting;
- corresponding corporate-side receipt/journal or a recognized founder contribution;
- idempotent linkage across both books;
- refund/reversal policy if the second leg or fulfillment fails.

Do not classify every personal purchase for a company as `founder-capital`. Use that transaction source only when the operation is genuinely a capital contribution under the existing accounting contract.

## 9. Typed effect adapters

Each `effectId` resolves to a code-owned handler with explicit input schema, target policy, prerequisites, bounds, and tests.

Examples:
- `executive.search_intelligence` — enrich an existing candidate shortlist without creating a second candidate registry.
- `workforce.scout_service` — call `sourceWorkforceCandidates()` for five additional candidates tied to the existing business/role vacancy; candidates enter the canonical Workforce pipeline, while assessment, offer, onboarding, and payroll remain unchanged.
- `research.acceleration` — process 900 seconds of the currently active project through `advanceResearch()`, after rechecking lab, utility, funding, and project state; charge actual laboratory operating cost to Corporate Cash and post a balanced journal.
- `automation.capacity_license` — temporarily reduce the eligible executive review interval from 21,600 to 10,800 simulation seconds while preserving deployment, autonomy, authority, budget, and governance checks.
- `strategy.market_report` — generate a versioned snapshot from the canonical strategy/economy state.
- `training.program` — call existing workforce training operations.
- `time.chrono_advance` — request exactly 60 simulation seconds through thirty normal two-second `advanceTick()` calls; never edit the world clock directly.
- `founder.cosmetic_asset` — add an owned cosmetic record without affecting accounting or company statistics.


### Phase 3 shipped execution contracts

| Product | Canonical adapter | Limits and financial treatment |
|---|---|---|
| Chrono Boost | `activateShopInventoryItem()` → `advanceTick()` | One-use 60-second voucher; each step is a normal two-second engine tick. No positive-only time skip or direct world-time mutation. |
| R&D Acceleration | `activateShopInventoryItem()` → `advanceResearch()` | Active project only; 900 lab seconds; prerequisites/materials remain governed by the project-start path; lab operating cost is charged from Corporate Cash at activation and journaled. |
| Automation Capacity License | `advanceOrganizationSimulation()` | Seven simulation days; eligible review interval is 10,800 seconds instead of 21,600. Does not appoint executives or alter autonomy/delegation rights. |
| Workforce Scout Service | `sourceWorkforceCandidates()` | Five sourced candidates for an owned business role with an active vacancy; purchase reference is stored on each candidate for replay protection; no automatic hiring. |

The four products remain personal purchases through Financial Core. R&D laboratory operating cost is a separate corporate expense at service activation. Workforce Scout and Chrono do not debit corporate cash; Automation Capacity is a temporary entitlement and never grants authority.

A handler must reject unknown target IDs, stale product versions, duplicate fulfillment, out-of-range multipliers, unsupported stack policies, and invalid source-state combinations.

## 10. Catalogue extensibility

New product and offer definitions that use an existing effect handler may be added declaratively to the local catalogue. A product that requires a new gameplay effect must add a typed handler, validation rules, balance limits, migration considerations, and tests.

Current offline-first behaviour means that shipping new catalogue definitions or new handlers requires a code release. A remote metadata-only catalogue may be explored later, but server-provided effect IDs must still map to a local allowlist. Remote executable behaviour is prohibited.

## 11. Time and offline progression

- Simulation expiries use canonical game time, not arbitrary browser wall-clock time.
- Chrono/Time products call the normal engine advancement pathway.
- Advancing time must include revenue, payroll, operating expenses, inventory, market state, research, workforce, executive decisions, interest, maintenance, and every other normal tick effect.
- Apply configured maximum acceleration and offline caps.
- No direct mutation of `worldTime.elapsedSeconds` as a shortcut.
- The same deterministic result must be preserved across reloads and offline progression.

## 12. Failure handling and recovery

| Failure point | Required outcome |
|---|---|
| Invalid product/offer | Reject before quote; no state mutation |
| Eligibility or target changed | Reject stale quote; no debit |
| Insufficient available funds | Reject with amount/account explanation; no fulfillment |
| Duplicate intent | Return prior receipt/result; no second debit |
| Payment rejection | No inventory grant or receipt marked complete |
| Fulfillment transient failure | Preserve entitlement/service claim as pending and retry safely |
| Fulfillment terminal failure | Explicit payer reversal/refund and failed receipt state |
| Save interruption | Recover from canonical save/backup and use journal/receipt idempotency |
| Unknown retired product | Preserve historic receipt; mark current use unavailable or migrated |
| Cross-tab conflict | Serialize, reject stale state, or reconcile deterministically; no duplicate purchase |

## 13. Security and trust boundaries

The game is currently client-side/offline-first. Therefore:
- Validate every purchase command inside the engine, not only in UI.
- Treat UI context, selected target, product IDs, and quote objects as untrusted inputs.
- Never trust a caller-supplied price, balance, discount, effect payload, or beneficiary.
- Recompute the quote at confirmation.
- Allowlist effect IDs and target types.
- Bound product quantities, multipliers, charges, durations, and capacity.
- Validate serialized Shop state during load.
- Keep arbitrary network payloads out of executable effect logic.
- If competitive multiplayer or server-authoritative commerce is introduced, move quote/payment/effect authority to a trusted server before enabling cross-player value or remote catalog mutations.
