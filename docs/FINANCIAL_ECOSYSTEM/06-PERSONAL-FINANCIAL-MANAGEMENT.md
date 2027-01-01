# Personal Financial Management (PFM)

## 1. Purpose

PFM is the player's personal financial control center. It aggregates accounts and money held through the banking ecosystem, explains cash flow, provides budgets and savings goals, and supports long-term financial progression.

PFM is not a bank, wallet issuer, payment rail, or independent source of funds. It reads the Financial Core and sends approved commands to banking/payment services.

## 2. Position in navigation

The existing navigation architecture uses a single canonical registry. PFM should be introduced as one stable player-facing module after the banking foundation is available.

Recommended labels:
- Navigation: **Personal Finance** or **Keuangan Pribadi**.
- Module title: **Personal Financial Management**.
- Banking module: **Banking & Payments**.

Keep personal-finance navigation stable across career changes. An employee, freelancer, resigned player, and business owner retain the same PFM identity. The profile label may change with career; PFM must not.

Do not add every account feature as a top-level navigation entry. Banking, cards, wallets, statements, and transfers should be subviews within the Banking & Payments experience.

## 3. Core screens

### Overview

- Total personal liquid assets.
- Total personal net worth, only when all included assets/liabilities have clear valuation.
- Account and wallet summary.
- Cash-on-hand.
- Income and expense summary by selected period.
- Savings progress.
- Upcoming recurring payments.
- Financial health insights.

The dashboard must distinguish "liquid balance", "allocated savings", and "net worth". Do not add a savings goal amount to account balances as a second asset.

### Accounts

- List of banks and accounts.
- Institution/provider badge.
- Masked account identifier.
- Account product and status.
- Posted and available balance.
- Latest transaction.
- Open/manage/close actions according to lifecycle.

### Wallets and cards

- Linked wallet providers.
- Wallet balance and top-up/cash-out actions.
- Active/frozen card list.
- Card limits and payment controls.
- No real card number, CVV, or real credential display.

### Transactions

- Search/filter by date, account, category, provider, rail, status, and source module.
- Clear distinction between pending, posted, settled, reversed, failed, and refunded.
- Transaction details include amount, fee, counterparty, source account, destination, source module, timestamp, and reference.
- Export statement is a later convenience; transaction history must remain available even when offline.

### Budget & Allocation

Categories can be configured by the player. Example starter categories:
- Living and daily needs.
- Transport.
- Housing/maintenance (if the game models it).
- Digital services.
- Entertainment.
- Learning and equipment.
- Savings allocation.
- Other/discretionary.

Each budget has an amount, period, category, rollover policy, warning threshold, and optional linked account.

Budget categories are analytical classifications. They must not block essential gameplay by default.

### Savings Goals

A savings goal is a virtual envelope backed by one or more actual account balances. It is not an independent account balance unless a real separate deposit account is opened.

Fields:
- Goal name and icon.
- Target amount and currency.
- Allocated amount.
- Target date (optional).
- Contribution schedule (optional).
- Funding account.
- Locked/unlocked status.
- Milestone history.

Allocation moves funds between envelopes or tags. It changes available-to-spend allocations, not total wealth. Moving funds to a separate bank savings account is a real transfer and must create a ledger transaction.

### Financial Intelligence

Show understandable indicators:
- Monthly net cash flow.
- Savings contribution rate.
- Emergency reserve coverage.
- Budget utilization.
- Income source mix.
- Recurring commitments.
- Personal debt obligations, only if credit products are later implemented.

A single "financial health score" is optional. If shown, it must disclose its factors, normalize across player income levels, avoid wealth-only scoring, and never penalize inactivity.

## 4. Personal asset model

`Personal liquid assets = bank deposit balances + wallet balances + cash-on-hand + other explicitly recognized liquid assets`

`Personal net worth = recognized personal assets - recognized personal liabilities`

Do not include:
- Corporate cash as player's personal cash.
- Freelance escrow as player's available money.
- Pending salary not yet credited.
- Savings-goal allocations as additional assets.
- A card as an asset in addition to its funding account.
- A QR code as money.
- Business revenue as a personal asset.

Business equity can be shown as an optional separate ownership/wealth measure only after a reliable valuation and corporate-debt model exists. Do not add gross business assets directly to personal liquidity.

## 5. PFM calculations

### Net cash flow

`Net cash flow = categorized personal income posted in period - categorized personal expenses posted in period`

Internal transfers between a player's own accounts are excluded from income and expense totals. Fees are expenses. Refunds reverse the original expense category or are reported as refunds, not as new employment income.

### Savings contribution rate

`Savings contribution rate = eligible net savings contributions / eligible personal income × 100`

Avoid counting a bank-to-bank transfer as a new contribution if it was already allocated from another personal account. A goal allocation is not a cash flow by itself.

### Emergency reserve coverage

`Reserve coverage = eligible emergency reserve balance / average essential expense per simulation period`

If essential expense history is unavailable, display "insufficient history" rather than inventing a value.

## 6. Automation

Optional player-controlled rules:
- Deposit a percentage/fixed amount of new payroll into a selected savings account.
- Allocate a percentage of verified freelance payout to a savings goal.
- Warn when an account or budget reaches a threshold.
- Remind about an upcoming simulated bill.

Automation is opt-in, previewable, pausable, and reversible. Every automated money movement creates the same ledger event as a manual transfer. The user can see the rule and resulting transaction.

## 7. BV Financial Coach

The coach is an educational/gameplay insight layer, not an agent with control of money.

Allowed:
- Explain cash flow and budget status.
- Highlight progress toward a selected goal.
- Suggest a lower-cost in-game payment route when data supports it.
- Explain a fee before confirmation.
- Identify unusual repeated transactions as a warning.

Not allowed:
- Move funds without direct player confirmation.
- Change a budget or savings rule silently.
- Invent a fee, exchange rate, or financial return.
- Claim real investment, tax, or credit advice.
- Use shame, scarcity pressure, or punitive streak-loss messaging.

## 8. Gameplay and progression

PFM progression rewards financial literacy and consistent use of available tools, not account count or raw wealth.

Possible achievements:
- First Bank Account.
- First Savings Transfer.
- First Budget Created.
- First Statement Review.
- Emergency Reserve Milestone.
- First Savings Goal Completed.
- Multi-Account Organizer.
- Global Payment Ready (when that phase exists).

Achievements must be based on valid source transactions and be awarded once. Moving the same money repeatedly cannot generate repeated rewards.

## 9. Responsive and accessibility rules

- Mobile-first, one-hand operation for common actions.
- Important actions: receive, transfer, top-up, pay, statement.
- Confirm screens show source, destination, amount, fee, and post-transaction balance.
- Use stable navigation labels.
- Avoid dense accounting terminology in player-facing UI.
- Support keyboard access, screen readers, focus management, reduced motion, and adequate touch targets.
- Hide sensitive identifiers by default.
