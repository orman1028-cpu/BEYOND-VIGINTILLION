# Freelance Marketplace — Domain & Economy Specification

## Purpose

Freelance Marketplace creates an optional independent-work loop for players who have completed their primary TWENTY 8 shift or who have no active primary shift. It converts spare gameplay time into short project sessions, skill progression, reputation, and additional personal savings.

This is a simulated in-game marketplace. It does not connect to real clients, publish user-generated work, process real-money payments, or represent an external labor platform.

## Domain boundaries

- TXT Career owns primary employment, shifts, promotions, and TXT payroll.
- Freelance Marketplace owns independent project opportunities, contracts, work progress, reputation, skills, and freelance payout history.
- PersonalSavings is the shared personal wallet. Freelance settlement credits only the net amount to this wallet.
- Freelance amounts do not modify TXT payroll history, TXT career earnings, GameState cash, lifetime earned, company revenue, corporate profit, or Workforce Management payroll.
- Workforce Management remains the system for employees hired by player-owned businesses.

Freelance remains available before company ownership, after resignation from TXT, and to migrated LEGACY_EXEMPT saves.

## Client intelligence and market demand

Ten persistent client NPCs represent different sectors, needs, specializations, difficulty preferences, and budget policies. The project catalogue contains 2,410 deterministic offers: the ten original project archetypes plus 2,400 combinations of 20 deliverable families and 12 project scopes. Each combination has a distinct stable ID, workload, difficulty, description, and price multiplier. Client budgets are held in the freelance market state and replenish once per simulation-day board refresh. A client cannot offer work unless its available budget can cover the required escrow reserve.

The daily board derives a demand index for every sector from the canonical computeEconomy(state) snapshot: industry level, active company count, revenue scale, and operating profitability. That index changes project ranking and reward calibration. A repeat client receives a controlled ranking preference after successful delivery; it does not create a guaranteed or mandatory workload.

Six persistent AI freelancer rivals each have a primary skill, sector focus, reputation, completed-project record, skill experience, and simulated lifetime earnings. Their daily activity changes the competition index used by opportunity ranking and reward calibration. AI income and activity are never credited to player wallets or company accounts.

## Player loop

1. Browse a funded inventory drawn from the 2,410-project catalogue. Up to eleven offers are retained (one distinct-client offer per client plus at most one sponsored micro-project); five are shown per page. The board targets one Gold, four Quick, three Standard, and two Specialist offers, then fills any remaining eligible client slots by score.
2. Browse the full catalogue using text search, skill and difficulty filters. A quote preview shows the current gross reward, estimated net, and available funding source. Catalogue acceptance is re-quoted and funded atomically by the engine; a stale or unfunded quote is rejected.
3. Accept a project. The client wallet or bounded marketplace liquidity reserve funds escrow. Player savings and corporate cash remain unchanged.
4. Complete one to five saved work stages. Each stage is deterministic and does not advance the world clock.
5. Submit the completed contract for client review. Quality and deadline performance determine the review score.
6. Release the approved gross amount from escrow, apply the commission rate locked into the accepted quote, and credit net payout exactly once to Personal Savings. Unused escrow returns to its original funding source.
7. Update client trust, repeat-business eligibility, skill XP, reputation, portfolio, and the separate payout ledger.

An active contract can be paused manually. Pausing releases its entire escrow to the original funding account while preserving completed work stages. Resuming revalidates capacity and obtains fresh funding from the original source where possible, with a controlled fallback for Quick projects. Cancellation of an active contract refunds escrow; cancellation of a paused contract archives its progress without a second refund. Four complete simulation days without a work-stage update trigger an automatic pause on the next market refresh.

Freelance starts with two active contract slots. Reputation 25 unlocks four slots, reputation 60 unlocks six, and reputation 85 unlocks eight. The eleven-offer inventory is paged five at a time. Accepting an offer immediately replenishes the inventory from remaining funded client projects and at most one sponsored micro-project; the daily sector-demand and funding refresh still runs once per simulation day. The full catalogue remains searchable even when a project is not in the live inventory. A recently delivered or cancelled template is placed on a seven-day cooldown so the catalogue does not recycle the same job immediately. Legacy saves receive the new inventory and reserve metadata without rewriting active quotes or historical payouts.

## Reward calibration

Project prices remain shares of the canonical Restaurant reference price, not arbitrary cash injections. The 2,400 generated variants scale each archetype by its deliverable family and project scope, producing a broad price range from compact starter work to high-value enterprise engagements. The 12 scopes also scale difficulty and workload from one to five work stages. A project receives the Gold label when its gross reward reaches at least 3.5% of the Restaurant reference price. Gold is a value designation only; acceptance still requires a funded 1.04× escrow reserve. The live inventory targets one Gold offer and a balanced mix of Quick, Standard, and Specialist work. The UI displays five offers per page so an expanded inventory does not overwhelm the screen.

Project reward quotes now include a career progression multiplier. Completed-project volume contributes a logarithmic premium of 4.5% per doubling, capped at 30%; reputation adds 0.1% per point, capped at 10%. The maximum career premium is therefore 40%. A successful settlement immediately re-quotes the available board at the new progression level. Daily client-budget replenishment scales with the same multiplier so higher-value work remains fundable.

The platform commission is a loyalty schedule based on the player's completed-project count when a new offer is quoted: 5.0% at 0–4 completed projects, 4.5% at 5–14, 4.0% at 15–34, 3.5% at 35–74, and 3.0% from 75 completed projects onward. The rate is captured when a contract is accepted, used by the net estimate, and applied unchanged at settlement. Existing accepted contracts and historical payout entries retain their original 5% rate if they predate this pricing version.

Client budgets refill daily but are capped at 2.5 times each client's initial budget share, scaled by player progression. The separate marketplace liquidity reserve starts at 12% of the Restaurant anchor, refills daily at 4.5% of the anchor adjusted by average sector demand and player progression, and is capped at 36% of the anchor times the progression multiplier. It may fund only Quick micro-projects with a base reward share no greater than 0.65%. The reserve never draws from player savings or company cash. One sponsored offer may be live at a time, and acceptance, pause, cancellation, settlement, and resume all debit or credit that reserve explicitly.

Settlement also applies a bounded quality adjustment and a 4% on-time bonus when submitted by the due simulation day. The fee amount and actual fee rate are recorded separately. The net payout is credited once to personal savings.

These figures are game-balance parameters. They are not real-world rates or market wage benchmarks.

## Skills and reputation

Eight skill tracks cover analytics, creative work, operations, technology, finance, research, customer experience, and logistics. Completed work stages award 35 XP each to the contract's primary skill. Skill level and reputation contribute to a capped quality score. Reputation increases only after a successful settlement; the current MVP has no punitive failure or reputation-loss mechanic.

## Time and offline behavior

The canonical WorldTimeState determines simulation day, acceptance timestamp, due day, and settlement timestamp. Active and paused contracts, work-stage progress, client budgets, and market reserve are saved in GameState and therefore survive reloads and offline sessions. A player cannot accept, advance, resume, or submit a project while an active TXT shift is still clocked in. Browsing remains available.

Deadlines are soft: late delivery removes the on-time bonus but does not confiscate progress or impose a negative wallet balance. A contract with no work-stage activity for four full simulation days is paused at the next market refresh; this releases escrow but preserves progress and does not reduce reputation.

## Persistence and compatibility

The domain is persisted alongside existing GameState, using the existing local save envelope and checksum. Save schema advances from 20 to 21. Legacy saves normalize to an empty freelance profile and current-day board without changing existing cash, payroll, business records, or history. Same-day offers without pricing-version metadata are re-quoted with the current career multiplier and fee schedule on load. Active legacy contracts retain their original quote and baseline fee; historical payout records are not recalculated. History arrays are bounded to protect save size.


## Escrow and settlement invariants

- Client-funded acceptance reserves grossReward multiplied by escrowReserveRate from the selected client's available budget and adds the same amount to client reservedEscrow and aggregate market escrow.
- Sponsored acceptance reserves the same amount from the bounded market liquidity reserve and aggregate market escrow; it never changes client reservedEscrow.
- Aggregate market escrow includes both funding sources; per-client reservedEscrow includes only client-funded contracts.
- Only active funded contracts may hold escrow. Paused contracts have refunded escrow and retain their progress and original quote.
- Settlement gross cannot exceed reserved escrow. The contract's captured platform fee rate is applied to gross; net payout is credited once to CareerState.personalSavings.
- Unspent escrow returns to the original funding source. Market reserve refunds never inflate client budgets, and client refunds never inflate the market reserve.
- Manual or automatic pause releases escrow exactly once. Resume checks capacity and funding again before restoring active status.
- Existing schema-v20/v21 saves default missing funding-source fields to client funding, reconstruct client escrow, seed bounded market liquidity once, and never rewrite historical payouts or accepted contract prices.

## Current scope and future expansion points

The release uses deterministic client NPCs, sector-weighted daily demand, AI freelancer competition, client reviews, repeat-business relationships, a capped professional portfolio, and simulated client-funded escrow. Multiplayer bidding, real user-generated job listings, external payment gateways, messaging, file uploads, arbitration, and live third-party job integrations are intentionally out of scope. Future expansion can add these capabilities only with a dedicated trust, moderation, and transaction architecture.
