# Financial Economy, Gameplay & Progression

## 1. Design objective

Banking should make the game world more believable and give the player useful choices without turning a relaxing economic simulation into a daily administrative obligation.

The player should experience a clear loop:

`Earn → Receive → Allocate → Pay/Transfer → Save → Review → Progress`

The financial ecosystem is a facilitator of gameplay, not a punishment system.

## 2. Income sources

Personal income can include:
- TWENTY 8 net payroll.
- Freelancer net contract payouts.
- Validated game achievements/rewards.
- Business owner salary/dividend distributions when explicitly posted.
- Other game sources added through a source-module contract.

Every income source must state whether it belongs to the player, business, marketplace reserve, or NPC. Company revenue is not personal income. Freelance contract gross reward is not the player's net payout until fee and escrow settlement complete.

## 3. Player payment choices

The player may select:
- A primary receiving bank.
- A separate savings bank/account.
- A daily-spending wallet.
- A debit card linked to a chosen account.
- A preferred payment app/rail for eligible merchants.

These are preferences, not mandatory chores. A player can complete core game progression with one bank account and no wallet/card setup.

## 4. Bank choice gameplay

Institution choice may affect:
- Monthly fee.
- Same-bank/interbank transfer fees.
- ATM coverage and charges.
- Supported rails.
- Digital service convenience.
- Merchant acceptance.
- International coverage in later phases.

Avoid claiming real brands have a particular in-game fee or quality unless the game explicitly labels it as a fictional balance parameter. If the name of a real institution is used, keep its in-game product policy visibly simulated.

No institution should lock a player's existing money merely to make a competitor look attractive. Account closure and switching require transparent transfer/closure steps.

## 5. ATM and wallet loops

### ATM loop

Find terminal → select account/card → validate amount and fee → withdraw/deposit → receive cash/receipt → update account and ATM inventory.

ATM stock and location can add exploration value, but essential transactions should have alternate digital routes so players are not soft-locked by map placement.

### Wallet loop

Choose provider → create wallet → link funding source → top up → use QR/payment → cash out if supported → review statement.

Wallet top-up is an internal transfer/reclassification of the player's liquid assets, not income.

## 6. Budget gameplay

Budgeting is optional and configurable. Provide three starting templates:
- Balanced.
- Savings-focused.
- Flexible/lifestyle.

Templates are suggestions and can be edited. They must not auto-spend money without consent.

Budget statuses:
- Normal.
- Near limit.
- Limit reached.
- Exceeded.

A budget warning should inform, not block unrelated activity. Only a player-enabled spending guard may decline a transaction because a category budget is exceeded.

## 7. Savings goals and milestone rewards

Goals can include:
- Emergency reserve.
- First vehicle/property/asset.
- First restaurant.
- Business expansion reserve.
- Travel or lifestyle goal.
- Custom target.

The existing Restaurant reference acquisition price (documented in the TWENTY 8/Freelancer economic path) can be used as one initial goal benchmark, but the live amount must always come from the canonical economy/price resolver. Do not duplicate the current restaurant price as a permanent PFM constant.

Reward milestones may occur at 10%, 25%, 50%, 75%, and 100%. Rewards should primarily be achievements, visual status, titles, profile items, or access to optional analysis. Any monetary reward needs an explicit source budget and a one-time transaction ID.

## 8. Financial events

Optional events can include:
- Payday notification.
- Successful savings milestone.
- Cashback campaign funded by merchant/provider promotion budget.
- Fee-waiver achievement.
- Limited-time merchant discount.
- Financial literacy challenge.
- International payment availability unlock.

Never introduce arbitrary catastrophic events that erase the player's savings. No punishment for taking time away from the game.

## 9. Financial health and fairness

A financial score must not simply reward players with the largest absolute balance.

Potential components:
- Budget awareness (review and configuration).
- Positive cash-flow consistency.
- Reserve adequacy relative to the player's own modeled expenses.
- Savings-goal progress.
- Low avoidable fee leakage.
- Transaction integrity (no exploit loops).

Normalize metrics by the player's earning capacity and simulation duration. Do not reward transferring money repeatedly between accounts, creating duplicate wallets, or opening the most accounts.

Financial score must not:
- Increase salary automatically without a clear game rule.
- Change bank credit eligibility in the first release.
- Penalize offline play or inactive days.
- Replace existing corporate or career leaderboards.
- Reveal another player's detailed private account balances.

## 10. Career and ownership transitions

PFM remains available across all player career stages:
- New player.
- TWENTY 8 employee.
- Freelancer.
- Resigned player.
- Business owner/executive.

Personal bank accounts and their history persist through resignation or business ownership. Business account access is separate and permissioned by owner/role. The player's contribution of personal savings to a business is an explicit capital transaction, not operating revenue.

## 11. Fees, returns and credit

For the first release:
- Use transparent account and payment fees only where they improve meaningful choices.
- Avoid negative interest/fees that can silently drain a new player's starter funds.
- No loans, overdrafts, credit scoring, credit card interest, default, collections, or insolvency simulation.

Savings interest/profit-sharing is deferred until the game has a calibrated funding/asset side for the bank. Do not create deposits plus interest as a free money faucet. If introduced, every yield payment requires an explicit institution funding/expense model.

## 12. Play-session pacing

A normal session should allow:
- Check balance.
- Receive pending income.
- Make a transfer.
- Pay a merchant.
- Complete a savings goal action.
- Exit.

Do not require the player to visit a branch, open multiple apps, clear notifications, or make a daily transaction to retain progression.
