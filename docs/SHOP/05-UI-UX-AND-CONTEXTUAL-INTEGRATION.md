# UI/UX & Contextual Integration — Shop

## 1. Experience model

The player should encounter one Shop, not a collection of separate stores embedded in every module.

- **Main Shop:** full discovery, catalogue, recommendations, inventory, services, history, favorites, and account of owned products.
- **Contextual Shop entry:** a shortcut from a gameplay module to the same Shop with a relevant product/category/offer/target preselected.
- **Contextual return:** after purchase, activation, or cancellation, the player can return to the originating module through a validated in-game route.

Contextual entry must not bypass the normal eligibility, quote, preview, confirmation, payment, fulfillment, or receipt sequence.

## 2. Navigation integration

The existing navigation architecture is registry-driven. Add one stable Shop module ID to `src/navigation/registry.ts` and wire it through the existing route, breadcrumb, desktop navigation, mobile drawer, Quick Access, and Command Palette consumers.

Do not add a new route ID for each category or product. Use one Shop route with query/context state. The final navigation group and ordering should be chosen during UI implementation against the current six-group hierarchy and mobile Quick Access rules.

Preserve existing module IDs, routes, and module visibility rules. Shop availability must not make a company-scoped module visible before its current prerequisites are met.

## 3. Context contract

The conceptual context payload is:

```ts
interface ShopContext {
  categoryId?: string;
  productId?: string;
  offerId?: string;
  targetType?: 'PLAYER' | 'COMPANY' | 'BUSINESS' | 'ROLE' | 'WORKFORCE_ROLE' | 'PROJECT';
  targetId?: string;
  returnTo?: string;
}
```

Rules:
- All IDs must resolve against local registries or current canonical game state.
- `returnTo` must be an allowlisted in-game route resolved by the navigation registry; never accept an arbitrary external URL.
- A context is a navigation hint, not authorization and not proof of eligibility.
- A product/offer mismatch or invalid target falls back to a safe Shop category/landing view and shows a non-blocking explanation.
- The Shop recomputes eligibility and price; it must not trust price or effect data from the caller.
- Successful purchase and cancellation preserve the validated return route.
- Context must survive back/forward navigation and app reload when the existing route architecture supports it.

## 4. Information architecture

### Main Shop tabs

1. **Discover** — featured, recommended, new, and relevant products.
2. **Categories** — expandable category registry; no fixed category count.
3. **Inventory** — owned consumables, personal assets, and usable items.
4. **Active Services** — timed entitlements, active contracts, capacity, remaining time, target, and renewal controls.
5. **History** — receipts and purchase status linked to finance transactions.
6. **Favorites** — saved products/offers.

Tabs may be adapted to the existing mobile navigation model. Do not turn every tab into a global app module.

### Product discovery layout

- Featured recommendation at the top, only when a valid product exists.
- Compact search with clear/reset state.
- Category chips or collapsible filters.
- Sort by relevance, price, duration, tier/value, or newest.
- Product cards show name, concise effect, price, duration/type, requirement status, and target applicability.
- Product detail shows full effect, restrictions, stack policy, duration/expiry, prerequisites, payer, and comparison data.
- Locked products remain inspectable with missing requirements; they cannot be purchased.

### Product detail and quote preview

The preview must display:
- product and offer identity;
- selected target and beneficiary;
- exact payer account or corporate source;
- unit price, quantity, fees/taxes if applicable, and total;
- remaining available balance after purchase where the personal payer is used;
- expected effect and where it will appear;
- duration, charges, expiration, stacking behavior, and limitations;
- manual renewal/cancellation terms;
- any irreversible consequence.

Use a separate confirmation step for purchases that are expensive relative to the configured progression, consume a unique item, or apply a persistent target-specific effect. Do not use confirmation for harmless browsing.

## 5. Inventory and service UX

Each owned item must communicate its lifecycle accurately:
- Available
- Active
- Pending
- In progress
- Completed
- Expired
- Consumed
- Cancelled
- Failed / refunded

Show the real state from Shop and the owning domain. Never display an entitlement as active before the effect is committed by its adapter.

Inventory actions:
- Use / consume
- Activate / deactivate where supported
- Apply to target
- Renew manually
- Cancel future renewal/service where supported
- Inspect receipt and payment transaction

A timed service card must show remaining simulation time and the target it affects. The UI must not imply a wall-clock expiration if the backend uses game time.

## 6. Contextual entry-point matrix

| Source module | Contextual Shop entry | Target | Boundary |
|---|---|---|---|
| Organization & Leadership / Executive Workspace | Executive Search Intelligence or Candidate Dossier | Existing role/candidate | Reuse candidate pool and appointment validation; never duplicate candidates |
| Workforce Management | Workforce Scout Service or Training Program | Existing company/role/employee | Actual hire/onboarding and payroll remain corporate |
| Research & Development | Research Acceleration Service | Existing research project | Preserve materials, facility, utilities, points, and prerequisites |
| Global Strategy Lab | Market/Sector Intelligence Report | Sector or company | Derive insight from canonical economy and strategy state |
| Operations / Business Empire | Operations Intelligence or Resilience Service | Existing business | No silent corporate asset acquisition or procurement |
| Automation / executive domain views | Incremental Automation Capability | Company or approved domain | Core executive autonomy remains free and enabled under existing governance |
| Player Profile | Founder Asset / Personal Legacy Item | Player | Personal ownership; no unapproved company-stat effect |
| Main navigation | Browse Shop | None | Full catalogue and all standard controls |

Contextual buttons should use concise, user-facing descriptions such as “Explore service” or “View marketplace offer”. Do not expose internal adapter IDs in the UI.

## 7. Checkout states and feedback

Every checkout state must have an explicit visual and accessible representation:

| State | UI behavior |
|---|---|
| Browsing | No financial mutation |
| Locked | Explain unmet prerequisite and safe next step |
| Quote ready | Show complete quote and selected payer |
| Quote stale | Explain what changed and request a fresh quote |
| Insufficient funds | Show required amount, available amount, and account; no debit |
| Processing | Prevent duplicate confirmation; keep cancellation semantics explicit |
| Completed | Show receipt, granted item/effect, and return action |
| Pending service | Show entitlement claim, expected next state, and retry/owner domain |
| Failed/refunded | Show original transaction and reversal status |
| Already owned | Show owned item and allowed action rather than charging again |

Success feedback must reflect the actual engine result, not the button press. A network-independent purchase should not show a fake loading state waiting for an external server.

## 8. Visual and interaction requirements

- Reuse the existing Unified UI System and the current Strategic AMOLED HUD visual language.
- Keep the existing theme tokens; Shop must not introduce an unrelated standalone design system.
- Maintain high contrast, clear hierarchy, readable price/benefit comparison, and predictable button placement.
- Keep the primary browse/confirm action thumb-reachable on mobile.
- Avoid repeated taps for operations that can be completed in one meaningful action.
- Disable duplicate confirmation while a purchase intent is being resolved.
- Important or irreversible operations must show consequence and cost before confirmation.
- Preserve keyboard navigation, focus visibility/restoration, semantic labels, dialog Escape behavior, and screen-reader announcements.
- Respect reduced-motion settings. Avoid decorative animation during transaction processing.
- Use compact, stable layouts so inventory lists and product cards do not cause avoidable reflow.

## 9. Accessibility and responsive acceptance

- Full keyboard support for search, filters, sorting, cards, tabs, dialog, and confirmation.
- Every icon-only action has an accessible name.
- Product state is not represented by color alone.
- Price, duration, eligibility, and error messages are readable at mobile widths.
- Dialog focus is trapped and restored using the existing application interaction rules.
- Mobile layout does not hide the selected account, total price, or confirmation action.
- Screen readers receive status announcements for quote, purchase, grant, failure, and reversal.

## 10. Analytics and explainability UI

Capture local, non-identifying gameplay events for:
- catalogue impressions and product detail opens;
- contextual source module;
- quote creation and rejection reason;
- confirmed purchase and payer type;
- fulfillment result and time to activate;
- product utilization, expiry, renewal, cancellation, and refund;
- player-visible value metrics.

Do not collect external personal information or imply that events are transmitted to a server when the current game is offline-first. All analytics must follow the game's existing save/privacy approach.
