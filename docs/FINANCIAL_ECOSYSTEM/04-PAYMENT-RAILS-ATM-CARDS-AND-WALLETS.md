# Payment Rails, ATM, Cards & Digital Wallets

## 1. Correct domain distinctions

| Object | What it is | What it is not |
|---|---|---|
| ATM | Physical/virtual terminal that accesses supported account and cash services | A bank or a new source of money |
| Debit card | Instrument linked to a deposit account | A separate account balance |
| Credit card | Credit instrument and repayment obligation | A debit card or free funds |
| Prepaid card | Instrument linked to a prepaid balance | A deposit account by default |
| Card scheme/network | Rules, routing, and acceptance network | Issuer bank |
| Digital wallet | Wallet/e-money/payment service provider and wallet account | Automatically a bank |
| QR payment | Payment method/standard and transaction instruction | A wallet or account |
| Payment switch | Routes payment messages between participants | Settlement asset itself |
| Clearing | Calculates/organizes obligations between participants | Final settlement by itself |
| Settlement | Discharges the calculated financial obligations | An authorization message |

## 2. ATM network

### ATM terminal state

Each ATM has:
- Terminal ID and owner/operator.
- Location and accessibility state.
- Supported card networks and account services.
- Cash cassettes by denomination.
- Total available cash and reserved cash.
- Daily withdrawal/deposit limits.
- Service/maintenance status.
- Last restock and operational events.

### ATM gameplay

Supported actions:
- Balance inquiry.
- Cash withdrawal.
- Cash deposit if the terminal supports deposit.
- Internal transfer if enabled.
- Interbank transfer if the network supports it.
- PIN change/unlock simulation.

Cash withdrawal sequence:
1. Player selects account/card and amount.
2. ATM validates terminal, account, card status, daily limit, and cash availability.
3. Bank authorizes funds and fee.
4. Financial Core posts debit to bank deposit and credit to player cash-on-hand; ATM inventory decreases.
5. A receipt and transaction statement are generated.

If the ATM is out of cash, the transaction is declined without debiting the account. If a network fee applies, it is disclosed before confirmation.

### Shared networks

A shared ATM network allows a cardholder to use a terminal outside the issuing bank's own network according to simulated participation and pricing rules. The ATM owner/operator, card issuer, network, and settlement participants must remain separate entities.

The game may reference Indonesian examples such as ATM Bersama and PRIMA, but their current participant, service, and fee details must be researched from official sources before being encoded. Avoid presenting either network as a bank.

## 3. Cards

### Card types

| Type | Funding source | Initial implementation |
|---|---|---|
| Debit | Linked bank deposit account | Phase 2 |
| Virtual debit | Linked deposit account; online usage | Phase 2/3 |
| Prepaid | Explicit prepaid stored balance | Later, if wallet/card use requires it |
| Credit | Issuer credit line and repayment | Deferred |
| Business debit | Business operating account | After corporate-account reconciliation |

### Card lifecycle

`REQUESTED → ISSUED → ACTIVE → FROZEN → REPLACED/CLOSED`

A card record contains a virtual card token, issuer, linked account, scheme, expiry simulation, status, limit profile, and transaction controls.

Never persist real PAN, CVV, magnetic-stripe data, or reusable real-world credentials. A simulated card identifier must not be usable on real payment networks.

### Authorization

- Card purchase creates an authorization hold.
- Capture posts the actual cleared amount.
- Capture may differ from authorization only within explicit configured tolerances.
- Reversal releases the hold.
- Refund references the captured purchase.
- Offline card acceptance is disabled by default unless a dedicated risk policy is explicitly implemented.

A card does not create a new cash balance. It provides access to the linked account or credit product.

## 4. Card schemes and networks

Visa and Mastercard are payment network/scheme references, not the player's deposit-taking bank. The card issuer is still the bank or approved simulated issuer.

The registry must separate:
- Issuer.
- Acquirer.
- Scheme/network.
- Processor/switch.
- Merchant.
- Settlement participant.

Domestic card-network simulations may also use GPN as a reference to Indonesia's National Payment Gateway architecture. Do not use GPN as a bank or confuse it with an individual card issuer.

## 5. Digital wallets

A wallet account is maintained by a wallet provider or e-money issuer. The wallet may be topped up from a bank, receive a refund, or receive eligible simulated payments.

Wallet balance lifecycle:
- Created.
- Active.
- Restricted.
- Frozen.
- Closed.

Wallet operations:
- Top up from eligible bank account.
- Cash out to eligible bank account.
- Wallet-to-wallet transfer when enabled.
- QR merchant payment.
- Refund.
- Statement and balance history.

A wallet provider may have a bank partner/settlement bank in the simulation. The player still sees the wallet provider as the front-end service. The model must not double-count the same balance as both bank deposit and wallet balance.

## 6. QR payments

For an Indonesian-first simulation, QRIS is the correct conceptual reference for interoperable QR payments. It is a national QR payment standard; it is not a bank, an ATM network, or a wallet provider.

Model these modes separately:
- Merchant-presented static QR.
- Merchant-presented dynamic QR with a prefilled amount.
- Customer-presented QR, where supported by the selected simulated rail.

A payment app (bank app or supported wallet) scans/presents the QR. The source of funds is chosen from eligible bank deposits or wallet balance. The merchant's acquirer/provider routes and settles the payment.

Do not generate real, scannable QRIS payloads. Use game-only QR identifiers and visual codes.

## 7. Domestic payment rails

The Indonesian reference architecture can model these roles:

- **BI-FAST** — national retail fast-payment infrastructure reference for interbank transfer.
- **GPN** — national payment gateway architecture consisting of standards, switching, and services.
- **QRIS** — national QR payment standard.
- **ATM Bersama / PRIMA** — shared ATM/interbank network references, subject to verified operator data.
- **SKNBI / BI-RTGS** — deferred/large-value settlement references, only if the game later needs distinct timing and eligibility mechanics.

Rail parameters must be data-driven: availability, processing window, settlement timing, limits, fees, supported currencies, participants, and failure modes. Do not hardcode current regulatory thresholds into generic transaction logic.

## 8. International payments

The global layer can simulate:
- Card-scheme cross-border purchases.
- Bank-to-bank remittance corridors.
- Correspondent-bank settlement.
- International wallet transfers.
- Currency conversion.

SWIFT should be modeled as a financial messaging network/reference, not as a bank account or an FX engine. Message delivery, correspondent accounts, FX quote, compliance simulation, and final settlement are distinct events.

No actual SWIFT messages, real remittances, or payment-provider APIs are executed.

## 9. Merchant settlement

A merchant has:
- Merchant ID and owner.
- Operating jurisdiction.
- Acquirer/payment-provider relationship.
- Accepted payment methods.
- Settlement account.
- Fee schedule.
- Settlement calendar.
- Refund/chargeback policy if enabled.

Player purchase, merchant authorization, capture, clearing, and merchant settlement must be separately traceable. A merchant may show "paid" only when the payment is captured according to its rail, not merely because a QR scan occurred.

## 10. Fees and limits

Fees are configuration, not UI constants. They can depend on:
- Issuer.
- Acquirer.
- Rail.
- Domestic vs cross-border.
- Same-bank vs interbank.
- ATM owner.
- Card product.
- Merchant type.
- Transaction amount and period.

Show total cost before confirmation. For game balance, use transparent schedules and avoid hidden fees.

## 11. Initial release scope

1. Internal bank transfer.
2. Simulated debit card.
3. One ATM network and a small number of terminals.
4. Cash withdrawal/deposit with inventory constraints.
5. One digital wallet provider.
6. Wallet top-up/cash-out.
7. Static and dynamic game QR merchant payments.

Defer card credit, chargebacks, multi-network card acquiring, international remittance, SWIFT-style workflows, and multi-currency until the domestic flow reconciles correctly.
