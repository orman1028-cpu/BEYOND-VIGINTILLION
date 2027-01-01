# Banks, Accounts & Banking Products

## 1. Institutional model

A bank is a financial institution that owns and services deposit products. A bank is not the same as its mobile application, card network, ATM terminal, or payment switch.

### Institution types

| Type | Role | Typical services |
|---|---|---|
| Commercial bank | Deposit-taking and general banking | Savings/current accounts, debit cards, transfers, business accounts |
| Digital bank | Bank with digital-first delivery | Digital onboarding simulation, mobile accounts, virtual debit |
| Islamic bank | Sharia-oriented banking model | Wadiah/mudharabah-inspired simulated products, profit-sharing policy where modeled |
| Business/merchant banking provider | Corporate and merchant services | Business accounts, payroll, acquiring, settlement |
| International bank | Cross-border and foreign-currency services | Multi-currency accounts and international transfer corridors |
| E-money/wallet provider | Digital stored-value/payment service | Wallet balance, top-up, cash-out, payment acceptance |

The game should not assume every institution offers every product.

## 2. Player customer lifecycle

1. Player opens the banking directory.
2. Player compares institution, available product, branch/ATM access, fees, limits, and payment acceptance.
3. Player selects an institution and account product.
4. The simulation creates a customer relationship and account with a stable virtual identifier.
5. Player completes the game's fictional identity/consent flow. No real identity document, government number, or real KYC data is requested.
6. Account becomes `ACTIVE` and receives an opening-balance record only if the player has money to deposit or a valid legacy migration.
7. The player can add cards or digital access according to the product rules.
8. Account can be frozen, closed, or archived with explicit rules. A closed account cannot receive new activity except permitted reversals/refunds.

Opening an account must not grant free money. Any welcome bonus is a separate, funded, auditable reward.

## 3. Account product types

| Product | Intended use | Restrictions |
|---|---|---|
| Basic savings | Main personal savings/deposit account | Configurable limits and fees |
| Transaction/current account | Frequent income and payment flow | May have higher transaction allowance |
| Goal savings | Savings with target/lock rules | Still backed by an existing deposit balance |
| Business operating account | Company income and expenses | Owned by business legal entity, never the player personally |
| Foreign-currency account | Hold approved simulated foreign currency | Requires explicit FX support and currency-specific ledger |
| Joint account | Optional future NPC/family gameplay | Not part of initial release |
| Term deposit | Optional future time-locked savings | Requires clear maturity and early-break policy |

The initial release only needs a personal transaction/savings account. Do not ship seven account types with identical mechanics.

## 4. Account ownership and identifiers

- Every account has one explicit owner type: `PLAYER`, `BUSINESS`, `NPC`, or `INSTITUTION`.
- Every account has an owning entity ID, institution ID, product ID, currency, status, open/close timestamps, and stable account identifier.
- Account identifiers are virtual game identifiers. They must not accidentally be valid real bank account numbers or be used to route real payments.
- Displayed account numbers are masked by default; full details require an intentional reveal interaction.
- Account status is explicit: `PENDING`, `ACTIVE`, `FROZEN`, `DORMANT`, `CLOSING`, `CLOSED`.
- Ownership transfer is not permitted through an ordinary transfer command.

## 5. Account balances

The ledger is the authoritative source. A stored balance field, if used for performance, is a materialized projection and must be reconcilable.

- Ledger balance: all posted amounts.
- Available balance: ledger balance less holds and reservations.
- Pending incoming: disclosed but not yet available.
- Reserved savings: a labeled allocation inside an existing account balance, not a new cash balance.

A player can own multiple accounts, potentially at different institutions. PFM aggregates them while preserving each institution's account identity and statement.

## 6. Bank service and pricing model

Every product is data-driven. Suggested configurable fields:

- Monthly administration fee.
- Minimum opening/average balance (if used).
- Transfer fee by rail and destination.
- ATM fee by ownership/network.
- Cash deposit/withdrawal limits.
- Daily/monthly transaction limit.
- Interest/profit-sharing simulation, if ever enabled.
- Card issuance/replacement fee.
- Digital channel availability.
- Branch and ATM coverage.
- Service quality/reliability profile.

Fees must be surfaced before confirmation. A player must not discover a fee only after the transaction has posted.

Do not hardcode real bank fee schedules from memory. Real-world details change and are not game-balance defaults. The actual in-game values are simulation policy, with source/version metadata where they are intended to imitate a specific public product.

## 7. Branches and customer service

A branch is a location/service endpoint belonging to an institution. It can support:

- Account opening/maintenance.
- Card collection or replacement.
- Cash deposit/withdrawal at teller.
- Account service requests.
- Merchant/business banking services.

Branch visits should be optional. All essential services should also be available through a bank's supported digital channel so the player is not blocked by travel or real-world waiting.

Branch coverage can be a world-map property and a gameplay convenience, not a source of arbitrary financial penalties.

## 8. Institution differentiation

Institution profiles should be meaningfully different without making any named real-world provider appear objectively inferior.

Game differentiation can use neutral, configurable traits:

- Digital-first vs branch-heavy service.
- Low-fee vs premium-fee product.
- Domestic vs international coverage.
- Savings features.
- Merchant acceptance footprint.
- Card/network options.
- ATM access options.
- UI/service convenience.

If a profile is based on a real institution, distinguish dated public facts from fictional game balance values. Avoid unsubstantiated claims about actual service reliability, fees, fraud, or solvency.

## 9. Business accounts

A business account belongs to the business entity, not to the player. It may support:

- Customer revenue and merchant settlements.
- Payroll funding.
- Operating expense payments.
- Supplier payments.
- Tax/fee reserves when modeled.
- Capital investment transfers.

Integration with the existing corporate accounting system must be staged. Before business accounts are spendable, reconcile the existing business cash representation and corporate journal so the same cash is not available in both places.

## 10. Initial release boundary

Required:
- Provider directory.
- One personal transaction account product and one savings product.
- Account opening and closure.
- Internal transfers.
- Transaction/statement history.
- Payroll and freelance receiving account selection.

Deferred:
- Joint accounts.
- Term deposits.
- Loans and overdrafts.
- Credit scoring.
- Multi-owner accounts.
- Complex Islamic-finance contract simulation.
- Real KYC/identity integrations.
- Real account APIs.


## 11. Phase 2 implemented release boundary

The initial commercial-banking release is implemented as a local simulation using eight provider references (BCA, BRI, Mandiri, BNI, BTN, CIMB Niaga, Danamon and BSI) with generic fictional savings/transaction product templates. It does not reproduce live product terms, actual account numbers, fees, minimums, service quality or API behavior of the named institutions. A game-only BV-xxxxxx identifier is generated for display.

The player can open up to eight simulated accounts (with a per-institution active-account cap), select a primary receiving account, freeze/reactivate non-primary accounts, close an eligible zero-balance non-primary account, make same-bank own-account transfers and inspect journal-derived statements. All current product policies are USD, zero-opening/monthly fees, zero minimum, and configured same-bank transfer limits; policy values are read by the UI from the registry rather than copied into a second client policy store.

Personal income routes currently supported are TWENTY 8 payroll, Freelance Marketplace net payouts and Creator Economy claims. The account selection is resolved by the Financial Core adapter. Personal savings in Career, Freelance, Creator Economy and Executive/Personal Profile views is formatted in USD regardless of the separate game-wide CRD/GLD display preference. No currency conversion is implied.

Deferred capabilities: real financial integrations, KYC, multi-currency/FX, interbank transfer, ATM/card issuance and authorization, wallet/QR/merchant settlement, business bank accounts and PFM. These remain future-phase work and are not represented as implemented.
