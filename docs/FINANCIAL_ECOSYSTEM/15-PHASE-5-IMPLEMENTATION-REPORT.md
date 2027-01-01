# Phase 5 — Digital Wallet, QR & Merchant Payments

> Status: **AUTOMATED ACCEPTANCE PASS — DRAFT PR #29; PROJECT-OWNER ACCEPTANCE PENDING; NOT MERGED OR RELEASED**
>
> Branch: `phase-5-digital-wallet-qr-merchant-payments`
> Base: Phase 4 merge `b7cf81aa0c3048867fffd6d7c30956fb5d73f734`
> Main save schema: v26; Phase 5 branch save schema: v27
> Currency: USD simulation only

## 1. Objective

Add one simulated digital-wallet provider, player wallet storage, wallet top-up/cash-out, wallet-to-wallet payments to saved simulated contacts, game-only static/dynamic QR merchant payments, merchant acquiring/onboarding, merchant settlement batches, refunds and explicit fee accounting.

The release is a modular-monolith game simulation. It does not connect to DANA, QRIS, BI, banks, wallet APIs, card networks or real payment rails. The DANA name is a provider reference for realistic game context only; no endorsement, partnership, data exchange, real wallet identity or live account is implied.

## 2. Real-world reference boundary

- DANA's official product material describes a digital-wallet product with stored balance, transfers and QRIS payment capabilities: https://www.dana.id/personal/digital-wallet
- Bank Indonesia identifies QRIS as the national QR payment standard and distinguishes Merchant Presented Mode (static and dynamic) from Customer Presented Mode: https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/default.aspx
- Game QR identifiers are private `BVQR` references and do not encode a real QRIS payload, merchant ID, bank account, QRIS string or payment-provider credential.
- Initial QR scope is MPM-static and MPM-dynamic. CPM and other acceptance modes are deferred.
- Public real-world fees and limits are not reused as game economy settings. Simulation schedules carry explicit policy versions.

## 3. Financial source of truth

### Player wallet balance

A player wallet is a player-owned liquid asset represented by a Financial Core personal sub-account with a `PLAYER.WALLET.*` account code. The wallet balance is always derived from posted Financial Core journals. It is not an independent balance field in payment state.

Top-up:
- debit the player's existing bank deposit sub-account;
- credit the player's wallet sub-account;
- preserve total player wealth before fees.

Cash-out:
- debit the player's wallet sub-account;
- credit the player's existing bank deposit sub-account;
- preserve total player wealth before fees.

Wallet-to-wallet transfer:
- reserves the player's wallet amount plus fee;
- captures once through Financial Core;
- records the destination as a game-only simulated recipient contact;
- decreases player wealth by the outgoing amount/fee as funds leave the player's ownership.

### Merchant funds

Merchant/acquirer settlement balances are non-player counterparty projections, not player assets and not spendable personal balances. Payment capture debits the player's selected bank or wallet sub-account and posts a balanced counter-entry to the merchant acquiring payable account. Settlement batches distribute captured gross into merchant net proceeds and acquirer fees. These merchant settlement projections are reconciled against the captured/settled payment records and never added to `getPersonalFundsBalance`. **Important boundary:** a settled batch records the merchant's net payable and settlement status as an acquiring-domain projection. It does not yet credit a withdrawable merchant wallet, bank deposit, or corporate cash ledger. Actual merchant treasury payout/integration is deferred; corporate accounting remains unchanged.

Corporate `GameState.cash`, business journals, freelance escrow and unclaimed creator revenue remain unchanged.

## 4. Initial simulation participants

### Wallet provider
- Provider ID: `dana-sim`.
- Display name: DANA Simulation.
- Currency: USD.
- One player wallet account in the initial release.
- Configurable wallet status, top-up/cash-out limits and transfer fee policy.
- A wallet account is frozen/restricted/closed independently from the source bank account.

### Merchants
Initial NPC merchants are seeded as active simulated acquirers, with static game QR codes and per-merchant fee schedules. Player-created merchant applications begin in `PENDING_REVIEW`; approval creates an acquiring relationship and merchant settlement account reference. No real KYC or real merchant onboarding is performed.

Each merchant record has:
- stable merchant ID and display/category snapshot;
- acquirer provider and simulated settlement account code;
- onboarding/acquiring status;
- QR profiles;
- fee schedule (basis points, fixed fee and policy version);
- supported payment modes;
- timestamps and audit references.

## 5. QR and payment lifecycle

QR profiles:
- MPM static: reusable merchant address; customer enters amount.
- MPM dynamic: amount and expiry are prefilled; one successful authorization/capture consumes the code.
- CPM is deferred.

Payment lifecycle:
`CREATED → AUTHORIZED → CAPTURED → SETTLED`

Terminal states:
- `CANCELLED`
- `EXPIRED`
- `DECLINED`
- `PARTIALLY_REFUNDED`
- `REFUNDED`
- `EXCEPTION`

A QR scan or instruction creation is not proof of payment. A merchant is paid only when a captured payment has been included in a successfully settled merchant batch.

Authorization:
1. validate QR status, expiry, merchant/acquirer status and payment amount;
2. validate that the source is an active player bank deposit or active player wallet sub-account;
3. reserve the amount using a Financial Core hold;
4. keep posted balance unchanged.

Capture:
1. validate the original active hold and instruction;
2. post one Financial Core debit from the source player account to the merchant-acquiring payable counter-account;
3. record the capture transaction reference;
4. mark dynamic QR consumed;
5. make duplicate captures idempotent.

Merchant settlement:
1. group captured payments by merchant and settlement window;
2. calculate gross, merchant fee and net merchant proceeds using the fee snapshot stored on each payment;
3. require `gross = merchantNet + acquirerFee`;
4. settle all instructions atomically or record an exception without partial state transition;
5. replay of a settled batch cannot pay twice.

Refund:
- must reference an original captured/settled payment;
- cumulative refunds cannot exceed the original captured amount;
- credit returns to the same original player bank/wallet account unless that account is closed, in which case a supported active receiving account must be explicitly selected;
- refund uses a new Financial Core journal; the original payment is never deleted or overwritten.

## 6. Fee and limit policy

Fees/limits are versioned data, not UI constants:
- wallet top-up fee;
- wallet cash-out fee;
- wallet contact-transfer fee;
- merchant acquiring fee (basis points plus fixed amount);
- per-transaction and per-day wallet/payment limits;
- merchant-specific acquiring fee schedule.

The initial game policy may use zero top-up/cash-out fee and small explicit game-only transfer/acquiring fees. Any player-paid fee must be quoted and reserved before confirmation. Merchant discount rate is borne by the merchant and deducted from gross settlement, not secretly added to the player's payment total.

All amount arithmetic is USD/BigNum and cent-precision. No implicit conversion to CRD/GLD or IDR is allowed.

## 7. Persistence

- Target application save schema v27.
- v26 migration adds an empty wallet/payment registry with seeded provider, merchant directory, QR profiles and contacts; no balance is created.
- Existing bank deposits, ATM cash, card/interbank holds, interbank history and all other game progress remain unchanged.
- Wallet account codes are introduced as additional player-owned Financial Core sub-accounts and counted exactly once in total personal wealth.
- Payment state serializes instructions, wallet transfers, QR profiles, settlement batches, refunds and merchant onboarding.
- Deserialization rejects malformed or inconsistent financial state; it never silently drops an active hold or captured/settled payment.
- Round-trip save/load, corrupt-primary recovery and offline duplicate replay must preserve wallet balances and merchant lifecycle references.

## 8. SOLID boundaries

- `core.ts`: only Financial Core posts/debits/credits/holds and calculates authoritative player balances.
- `walletPayments.ts`: wallet/provider, contacts, QR, merchant acquiring instructions, merchant settlement projections and policy reconciliation.
- `WalletPaymentsPanel.tsx`: user-facing wallet/QR/merchant operations; no direct balance mutation.
- `App.tsx`: validates finance, banking, digital banking, interbank and wallet-payment reconciliation before save.
- Merchant/business operating cash remains owned by the corporate accounting domain; Phase 5 does not retrofit corporate banking.

## 9. Required automated tests

- top-up and cash-out conserve personal wealth and post once;
- wallet balance is derived from Financial Core and is included once in total personal wealth;
- wallet account frozen/closed and insufficient available funds are rejected;
- wallet contact transfer reserves, captures and charges fee once;
- static QR supports multiple independent payments; dynamic QR has fixed amount, expiry and one-time redemption;
- QR payment source works from bank and wallet account;
- capture is idempotent; duplicate QR/payment instructions cannot post twice;
- merchant acquiring fee math is cent-accurate and gross equals net plus fee;
- merchant settlement is atomic, replay-safe and tied to exact captured payment IDs;
- partial/full refund stays within original captured amount and credits original source account;
- wallet, merchant, bank and Financial Core projections reconcile;
- v26 → v27 migration preserves all existing personal wealth and v27 round-trip preserves open holds, instructions and batches;
- browser acceptance covers desktop/mobile UI, top-up, cash-out, QR bank/wallet payment, settlement, refund, reload and offline duplicate protection.

## 10. Automated acceptance evidence

**Latest complete automated acceptance: PASS.** GitHub Actions CI #480 (`52088435168`) completed successfully on the Phase 5 implementation:
- TypeScript typecheck: PASS.
- Unit tests: **440/440 PASS**, zero failures.
- Production build: PASS.
- PWA manifest/offline-shell verification: PASS.
- Browser acceptance: PASS.

Browser evidence:
- Android-style 393×873 touch emulation accepted onboarding and rendered Banking without overflow.
- Banking UI rendered on desktop and mobile without horizontal overflow.
- Debit card authorization/capture posted exactly once.
- ATM withdrawal/deposit preserved Financial Core cash ledger and denomination inventory.
- Interbank switching, clearing, settlement and network fee posted exactly once through Financial Core.
- Wallet top-up, QR capture, merchant net settlement and bounded refund reconciled through Financial Core.
- Save v27 survived online reload, offline operation, offline reload and reconnection.
- Backup export/import and corrupt-primary recovery preserved reconciled financial state.

Browser/Android-style emulation is not a physical-device installed-PWA test. A physical Android/iOS installation and real-device offline/online cycle were not performed for Phase 5; this remains an explicitly unverified device-level item, not a passing test.

## 11. Phase 5 exit gate

The automated gates above passed. Phase 5 remains pending explicit project-owner acceptance and review of the stated simulation boundaries.
- lint/typecheck, all unit tests, production build and PWA checks pass on the final PR head;
- all player wallet balances reconcile to Financial Core;
- no bank/wallet top-up or cash-out mints or destroys value (except disclosed fees);
- no merchant is marked paid before capture and settlement;
- merchant net payout plus acquiring fee equals captured gross exactly;
- refunds never exceed original captured amounts;
- QR and payment idempotency are proven across retries/reloads/offline use;
- v26 save migration and v27 round-trip preserve all Phase 3/4 history and balances;
- desktop/mobile browser acceptance shows no overflow/runtime errors;
- remaining device-level risks and all simulation-only boundaries are documented.

Phase 5 implementation and automated acceptance are complete on Draft PR #29. The PR remains unmerged pending project-owner acceptance. No production release or GitHub Pages publication is claimed.
