# 10 — Shop Checkout Confirmation Dialog

## Root cause

The selected-offer panel in `ShopView.tsx` rendered `confirming` as an inline `div` inside the Offer Details `aside`. It was not a dialog and did not register with the shared overlay manager. On mobile, the two-column Shop layout collapses to one column, so the inline confirmation appeared as another card inside the Offer Details page, matching the reported screenshot.

## Implemented behavior

- The inline confirmation card is removed from the Offer Details panel.
- `Review purchase` opens a standalone `role="alertdialog"` through the shared `OverlayPortal`.
- The dialog registers with `useOverlayFocus` for Escape arbitration, focus containment/restoration, document scroll lock, and background isolation.
- The dialog is centered and independently scrollable on narrow screens; it is layered above the Shop page and mobile navigation.
- Before confirmation it repeats the current personal debit, selected payer account, remaining balance, and any separate company investment.
- The purchase still calls the existing `handlePurchase` path and canonical Shop quote, payment, inventory, and receipt flow.
- If the selected offer or quote becomes invalid while the dialog is open, the confirmation closes instead of allowing a stale purchase.

## Preservation boundary

No pricing rule, quote formula, payer selection, corporate-cost handling, eligibility rule, financial ledger, purchase idempotency, inventory, fulfillment, or receipt behavior is changed.

## Acceptance checks

- Review purchase opens a blocking modal, not an inline card.
- Shop background and bottom navigation are inert while the dialog is active.
- Escape and Cancel close the dialog without debiting funds.
- Confirm & buy invokes the existing Shop purchase handler exactly once.
- Mobile viewport can scroll the dialog content without exposing the background.
- Runtime browser/device QA is still required.
