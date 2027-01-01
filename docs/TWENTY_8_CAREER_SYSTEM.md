# TWENTY 8 (TXT) Career System

## Purpose

TWENTY 8 is an independent external employer in the Beyond Vigintillion world. It creates the player's first structured income path before business ownership. TXT is not one of the 92 player-acquirable businesses and is not part of the player's Workforce or Organization appointments.

## Player journey

1. A new save starts with an employment offer in `OFFER_PENDING`.
2. Entering the game presents the one-time Letter of Appointment. Acceptance activates the Junior Employee role.
3. The employee completes attendance, a standard shift, optional overtime, and two daily assignments.
4. All TXT compensation is credited to `career.personalSavings`, not operating cash, `lifetimeEarned`, or business profit.
5. Career levels and promotion records are driven by accumulated experience points (XP), earned from completed shifts and validated daily assignments.
6. Once personal savings cover the current Restaurant reference price, the player may choose Resign & Buy Restaurant.
7. The transition journals a debit to company cash and a credit to contributed capital, transfers the exact acquisition price, purchases the Restaurant through the existing `buyBusiness` transaction, and marks the TXT employment as resigned.

## Timing and events

TXT uses the canonical `worldTime` clock. A standard workday contains eight working hours plus an automatically scheduled 30-minute rest break after four continuous work hours (8 hours 30 minutes elapsed). Optional overtime lasts up to one hour, requires the player's explicit acceptance, and is rewarded proportionally if ended early. Clock-in is available at most once per world day. The punctuality bonus applies between 07:00 and 09:00 in the save's captured local offset. Late clock-in does not block base salary. Shift timing is snapshotted at clock-in so active legacy shifts retain their original duration.

Daily assignments become available after a completed shift: Daily Operations Report and Skills Checkpoint. Each reward is idempotent for that completed shift day. Payroll records are bounded to the most recent 200 entries.

Offline progression advances the same world clock. An active shift is therefore eligible to complete while the application is offline, but no salary is posted automatically: the player must explicitly clock out. Offline progression preserves world time even when other economic systems have no activity.

## Compensation calibration

Reward rates are configurable in `src/engine/data/career.ts`. The base shift salary, punctuality, completion, overtime and daily-assignment rewards are percentages of the canonical Restaurant acquisition reference price. Career level increases the salary multiplier up to a configured cap. This keeps the starter path aligned with the same price used by acquisition and affordability checks.

These rates are simulation tuning parameters, not real-world wage benchmarks.

## Domain boundaries

- `CareerState`: player employment, shifts, promotions, personal savings and payroll history.
- `WorkforceState`: workers hired by businesses owned by the player.
- `OrganizationState`: AI executives appointed to the player's corporate group.
- `GameState.cash`: business treasury.
- `GameState.lifetimeEarned`: economic earnings used for wealth milestones. TXT payroll is excluded.
- Contributed personal savings become `EQUITY.CONTRIBUTED_CAPITAL`, not operating revenue.

## Save compatibility

Save schema advances from 15 to 16. New games receive `OFFER_PENDING`. Saves without the `career` field migrate to `LEGACY_EXEMPT` and are not forced into the employment flow. Legacy players can voluntarily enroll from the TXT Career module. Resigned players retain the career record and remaining personal savings.

## Payroll localization, learning and audit (v2)

The payroll view supports three explicit game-policy profiles:

- `GLOBAL-REF`: no local deductions; retained as the default for existing saves.
- `ID-JKT`: illustrative 5% income-tax withholding, 3% social contribution and USD 150 daily living cost.
- `US`: illustrative 12% income-tax withholding, 6.2% social contribution and USD 300 daily living cost.

These are game-balancing assumptions, not statutory payroll formulas. In particular, the employee payroll estimator must not reuse the corporate tax bands in the regulatory rulebook. The jurisdiction selection is saved inside CareerState, cannot be changed during an active shift, and applies only to future payroll entries. Existing v16 saves without the field normalize to `GLOBAL-REF`.

Each payroll entry stores gross amount, income-tax withholding, social contribution, living-cost deduction and net deposited amount. Living cost is charged once on the base-shift settlement for the world day and is capped so deductions cannot drive the personal wallet below zero. Payroll history keeps its existing 200-entry bound.

The Daily Operations Report and Skills Checkpoint now require a correct decision. Correct submissions credit their configured money reward, XP and Performance Points exactly once for the last completed shift day. XP thresholds, rather than shift count alone, drive employee promotions. Performance Points are an auditable quality score and do not currently boost salary, credit capacity or promotion speed.

The Career interface shows separate XP and Restaurant-capital progress bars, gross-to-net reward estimates, payout estimates, jurisdiction details, contract timing, payroll filters and ledger deductions. `Corp Cash` remains distinct from `Personal Savings`. Clock-out remains locked until eight working hours and the automatic rest break are complete. Optional overtime may be ended early; the game reward reflects the recorded time worked.

The career reward schedule remains intentionally accelerated and anchored to the Restaurant reference price to preserve the first-business onboarding path. The eight-hour work duration models the standard workday; reward amounts remain game-progression values, not real-world wages or statutory payroll calculations.
