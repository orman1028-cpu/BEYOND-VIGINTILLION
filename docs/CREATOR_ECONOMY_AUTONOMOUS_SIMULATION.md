# Creator Economy — Autonomous Simulation

**Implementation baseline:** 2026-12-28  
**Engine:** `src/engine/creatorEconomy.ts`  
**Save schema:** v28 (backward-compatible additive creator fields)

## Purpose

Creator accounts no longer depend entirely on manual button presses. After a player creates a simulated platform account, publishing cadence, impressions, views, qualified views, audience conversion and revenue estimates advance with the same deterministic World Time used by the business simulation.

The feature is an aggregate simulation, not a connection to real TikTok, Facebook, YouTube, Instagram or X accounts. It does not create external posts, use a camera, or promise real-world platform earnings.

## Causal model

### 1. Shared audience constraint

Let (P) be the saved world population. The creator network uses a configurable marketable audience ceiling:

`AudienceCapacity = min(P, floor(P × 0.65))`

The 65% penetration coefficient is a game-balance assumption, not a measured global platform usage rate. The ceiling is shared across all five creator accounts. It is not five independent population allowances.

Platform weights are TikTok 28%, YouTube 28%, Instagram 18%, Facebook 16%, and X 10%. Weights are normalized across currently created, auto-publishing accounts. When another account is created, audience allocation is redistributed; the aggregate follower total is still capped by the shared world-population ceiling.

Legacy saves are normalized on load/save. If existing followers exceed the current population cap, follower counts are reduced proportionally across platform accounts. This does not alter business cash, Personal Savings, or payout history.

### 2. Automatic distribution and growth

Each active account receives a weighted discovery pool. Daily impressions respond to both population and existing audience:

`Impressions/day = min(P × 0.18 × weight, (P × 0.08 × weight + followers × posts/day × 0.65) × reputationFactor)`

The simulation estimates daily views and qualified views using platform-specific view and qualified-view factors. Follower conversion is driven by qualified views, not raw impressions:

`FollowerGrowth/day = min(platformAudienceHeadroom, qualifiedViews/day × 1.8%)`

The 1.8% conversion coefficient, publishing cadence, view rates, discovery pool, reputation effect and audience weights are explicit gameplay calibration values. They are bounded and deterministic.

Manual publishing remains available. Manual reach is limited by world population and newly acquired followers are limited by the same shared audience headroom; manual actions cannot bypass the aggregate ceiling.

### 3. Monetization and USD/second

The model separates impressions, views, qualified views, engagement and followers. Only qualified-view volume is used for view-based advertising RPM.

Daily estimated revenue is the sum of unlocked monetization tracks:

- **Views / ads:** qualified views ÷ 1,000 × track RPM.
- **Gifts / Stars / fan support:** engagement ÷ 1,000 × support RPM.
- **Subscriptions:** active estimated paid supporters × net monthly creator revenue ÷ 30.
- **Brand partnerships:** followers ÷ 1,000 × monthly brand-value parameter ÷ 30.

The estimated per-second rate is:

`Creator USD/s = Estimated daily creator revenue ÷ 86,400`

Pending payout and lifetime revenue accrue as `USD/s × simulated seconds`. Fractional views, impressions, followers, posts and revenue are retained as remainders so short ticks do not lose value through integer rounding.

The present RPM and commercial parameters are illustrative game benchmarks, not universal platform tariffs:
- TikTok Creator Rewards: USD 0.55 per 1,000 qualified views.
- Facebook content monetization: USD 0.45 per 1,000 qualified views.
- YouTube Shorts: USD 0.06 per 1,000 qualified views.
- YouTube long-form/watch page: USD 2.70 per 1,000 qualified views.
- X Original Content: USD 0.35 per 1,000 qualified views.
- Gifts/support tracks use engagement RPM; subscriptions use net monthly supporter revenue; sponsorships use monthly follower-value parameters.

Platform eligibility thresholds remain gameplay requirements and do not claim to reproduce each platform's current legal or regional eligibility criteria. Real RPM varies by audience geography, content format, advertiser demand, view quality, niche, account eligibility and platform policy.

### 4. World-time and offline parity

`advanceCreatorEconomy(state, dtSeconds)` is called by the online game tick and by the offline progression engine. Both paths use the saved world population and simulation time. A background/offline checkpoint advances creator revenue once through the same offline settlement path; no second payout is issued merely because the app is reopened.

Creator revenue remains separate from corporate cash. Consolidated withdrawal continues to use the existing Personal Finance credit and the selected primary receiving account. A payout is only posted when the financial ledger accepts it.

### 5. Save compatibility

Creator account state gains:
- Qualified-view totals and daily history.
- Auto-publisher state.
- Fractional metric remainders.
- Current revenue rate in USD/second.
- View, impression and follower velocity diagnostics.

Fields are normalized when absent. Historical raw views are not automatically reclassified as qualified views, avoiding retroactive monetization eligibility. The change is additive and does not require a save-schema version bump.

## Dependencies and cause-effect map

| Module | Input | Effect on Creator Economy |
|---|---|---|
| Essential Services / Population | Current saved population | Hard ceiling for aggregate followers and discovery market |
| World Time | Simulated elapsed seconds and day | Drives post cadence, audience metrics and revenue accrual |
| Creator Economy | Account creation, reputation, account weight | Publishing, impressions, views, conversion and monetization |
| Offline Progression | Capped offline elapsed time | Advances the same creator simulation while away |
| Personal Finance / Banking | Pending payout and selected receiving account | Posts an auditable personal credit at withdrawal |
| Save Manager | Population, account state and fractional remainders | Preserves progress and clamps legacy audiences safely |
| Creator Economy UI | Followers/population, qualified views, estimated USD/s | Makes market limits and income velocity visible |

## Regression coverage added

- Automatic follower/view growth after account creation.
- Five-platform combined audience never exceeds the saved population (or the stricter 65% simulation capacity).
- Legacy followers reconcile down when population is smaller.
- Monetization thresholds use qualified views.
- Earnings rates remain finite and non-negative.
- Creator progression runs on online ticks.
- Creator progression and fractional state are included in offline settlement.
- Existing payout routing continues to credit Personal Savings without changing corporate cash.
