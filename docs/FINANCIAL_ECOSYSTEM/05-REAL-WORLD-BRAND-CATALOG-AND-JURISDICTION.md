# Real-World Brand Catalog & Jurisdiction Policy

## 1. Product direction

Beyond Vigintillion should use realistic real-world financial institutions, products, payment methods, and network concepts as its principal reference model. The game is free to play and uses simulated game funds only.

Using real provider names as references does not mean that the game has a real account integration, partnership, sponsorship, endorsement, or permission to use protected artwork. Free/non-commercial distribution does not automatically remove trademark, copyright, passing-off, or platform-policy considerations.

## 2. Brand registry model

Brand data must be a catalog, not hardcoded into UI components.

Conceptual provider types:

- `BANK`
- `DIGITAL_BANK`
- `ISLAMIC_BANK`
- `E_MONEY_ISSUER`
- `DIGITAL_WALLET`
- `CARD_SCHEME`
- `PAYMENT_SWITCH`
- `QR_STANDARD`
- `REMITTANCE_PROVIDER`
- `FINANCIAL_MESSAGING_NETWORK`

Each catalog entry should contain:
- Stable internal ID.
- Display name.
- Provider type.
- Home jurisdiction.
- Operating markets, when verified.
- Supported product/rail references.
- Source URLs and verification date.
- Data confidence/status.
- Brand asset status: text-only, approved official asset, licensed asset, or custom neutral asset.
- Legal review status.
- Fictional simulation notes and no-affiliation notice.

The provider catalog is distinct from the game institution instance. Several simulated products may reference one brand entry, while player accounts refer to an institution/product instance.

## 3. Initial Indonesia reference catalog

This is an initial research shortlist, not a complete list or an assertion that every service is offered by every named institution.

### Banks

| Category | Reference names |
|---|---|
| Large commercial banks | Bank Central Asia (BCA), Bank Rakyat Indonesia (BRI), Bank Mandiri, Bank Negara Indonesia (BNI), Bank Tabungan Negara (BTN) |
| Islamic banking | Bank Syariah Indonesia (BSI) |
| Other domestic/regional banks | CIMB Niaga, Bank Danamon, PermataBank, OCBC Indonesia, UOB Indonesia |
| Digital-first references | Bank Jago, blu by BCA Digital, SeaBank, Jenius, neobank — product/legal entity mapping must be verified before catalog activation |

The OJK Banking Directory is the starting point for institution/legal-entity verification. The current product name, legal entity, authorization, operating scope, and status must be checked before publishing a playable catalog entry.

### Wallet and payment service references

- DANA.
- GoPay.
- OVO.
- ShopeePay.
- LinkAja.
- PayPal as an international digital-wallet/payment-service reference; do not assume it is the same type of Indonesian domestic e-money issuer as every local wallet.

### Card and payment-network references

- Visa.
- Mastercard.
- GPN (Gerbang Pembayaran Nasional).
- JCB and American Express as additional international scheme references only when their roles and markets are verified.

### Domestic rail/standard references

- QRIS — QR payment standard.
- BI-FAST — national retail fast-payment infrastructure.
- GPN — national payment gateway architecture.
- ATM Bersama and PRIMA — shared-network references; confirm current operator/participant details before attaching product behavior.
- SKNBI and BI-RTGS — settlement-system references for advanced simulation only.

### Global reference candidates

- PayPal.
- Visa.
- Mastercard.
- SWIFT as a financial messaging network, not a bank or direct cash account.
- Selected banks by country, only after jurisdiction-level verification.

## 4. Catalog inclusion rules

A provider is eligible for inclusion when:
1. Its legal identity and provider type can be verified from an official source.
2. The country/market is recorded.
3. Product claims have an official source and verification date.
4. Its in-game service mapping does not misstate the real-world role.
5. Its name/logo asset status is explicit.
6. The game can clearly explain that all funds and transactions are fictional.

A provider is not eligible solely because a search result, social post, or third-party blog mentions it.

## 5. Brand names, logos, UI and affiliation

Use a tiered policy:

### Tier A — Textual reference

A provider name may be used as a factual/reference label in a context that does not mislead users, subject to legal review of the actual presentation. Descriptive use is not a blanket permission.

### Tier B — Official logo/brand assets

Use official logos, colors, typography, card marks, ATM decals, app screenshots, and brand fonts only after checking the rights-holder's asset terms and obtaining any required permission/license. Record the asset URL, terms, acquisition date, allowed uses, and attribution requirements.

### Tier C — Recreated UI/product presentation

Do not copy an institution's app screen, proprietary illustrations, detailed iconography, or trade dress. Build an original interface that represents the general function (account list, transfer flow, ATM menu) without impersonating the real service.

### Tier D — Affiliation and APIs

Do not use wording such as "official partner", "powered by", "connected to", or "authorized by" unless a real documented agreement supports it. No real bank APIs, merchant APIs, card tokenization, live QR payloads, or payment credentials are integrated in this project scope.

### Required game notice

Recommended wording:

> Beyond Vigintillion is an independent fictional simulation. Financial institutions, payment networks, and service names may be referenced for educational/gameplay realism. All accounts, balances, cards, transactions, merchants, fees, and financial events in the game are simulated. The game is not affiliated with, endorsed by, or connected to the named providers unless explicitly stated under a documented agreement.

The notice helps clarify the fictional nature of the simulation but is not a substitute for legal permission where permission is required.

## 6. Jurisdiction model

A provider's home country is not the same as every country where the provider operates. The catalog must record jurisdiction and market separately.

Each jurisdiction record should include:
- ISO country code.
- Display currency and code.
- Locale and number formatting.
- Simulation day/time zone policy.
- Banking and payment reference sources.
- Deposit/product terminology.
- Available payment rails.
- FX source/policy if multi-currency is enabled.
- Tax/fee conventions only when explicitly modeled and sourced.
- Last verification date.

Start with Indonesia-first domestic banking. Expand to other countries only after the domestic account, card, wallet, and settlement flows are stable.

## 7. Currency policy

The game must retain its existing canonical game currency in Phase 1. The existing Economic Unit design document refers to CRD as the native in-game unit; verify the active formatter and save model during implementation before display/migration.

Real-world names do not force the game to carry real IDR, USD, EUR, JPY, or SGD balances from day one.

Multi-currency requires:
- Explicit currency code per account.
- Dated FX quote.
- Quote validity/expiry.
- Source and confidence.
- Spread/fee.
- Rounding rules.
- Separate ledger legs in each currency.
- Explicit realized FX gain/loss, where modeled.

Never add amounts with different currency codes or silently reinterpret CRD as USD/IDR.

## 8. Research references

The following official sources establish key role distinctions and provide a starting point for future provider catalog verification. Re-check them before implementation because product and regulatory details can change.

- [Bank Indonesia — QRIS](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/default.aspx): QRIS is a standardized QR payment method; it supports different source instruments and merchant/customer-presented modes.
- [Bank Indonesia — Retail payment infrastructure](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/infrastruktur/default.aspx): BI-FAST and GPN infrastructure roles.
- [Bank Indonesia — Retail payment services](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/default.aspx): e-wallet definition and payment-service context.
- [OJK — Indonesian Banking Directory](https://ojk.go.id/id/kanal/perbankan/data-dan-statistik/direktori-perbankan-indonesia/default.aspx): starting point for checking bank legal entities.
- [PayPal Indonesia — Digital Wallet](https://www.paypal.com/id/digital-wallet?locale.x=id_ID): international wallet/payment-service description.
- [Visa Brand Center](https://corporate.visa.com/en/about-visa/brand.html): official brand assets and product-brand standards.
- [Mastercard Brand Center](https://www.mastercard.com/global/en/brand-center.html): official brand guidance and asset terms; verify the current destination and terms before use.

## 9. Governance

- Keep provider metadata separate from product/fee balancing.
- Every changed provider claim records `sourceUrl`, `verifiedAt`, and `verificationStatus`.
- Do not present missing product data as a zero fee, unsupported market, or unavailable service.
- Remove/deactivate a brand entry when legal status or provider status becomes uncertain; preserve historical transaction labels for saved games.
- Do not auto-download official logo assets into production without a recorded rights decision.
