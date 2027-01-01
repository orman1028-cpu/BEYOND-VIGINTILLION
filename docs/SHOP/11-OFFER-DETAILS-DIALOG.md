# 11 — Shop Offer Details Dialog

## Root cause

The View details button changed selectedOfferId, but the selected offer was rendered inside an aside in the product catalogue grid. On narrow screens the grid collapsed to one column, so the details section appeared below the product cards rather than as a popup.

## Implemented behavior

- The product catalogue now uses the full available width; there is no secondary details column below the list.
- Selecting View details opens a standalone role=dialog through the shared OverlayPortal.
- The details dialog registers with useOverlayFocus for focus handling, Escape arbitration, document scroll lock, and background isolation.
- When Review purchase is selected, the confirmation dialog opens as a second blocking overlay above the still-open details dialog.
- Cancel or Escape closes only the topmost confirmation and returns the player to the product details.
- Closing details with its close control or Escape dismisses the details dialog.
- Contextual Shop entry points that preselect an offer open that offer's details dialog automatically.

## Preservation boundary

The selected offer, target, payer account, quote calculation, pricing, payment handler, inventory, fulfillment, receipt, and financial ledger are unchanged.

## Acceptance checks

- Tapping View details opens a centered popup over the Shop instead of moving the page to a lower details panel.
- The detail popup fits the mobile viewport and scrolls internally when needed.
- Review purchase opens the confirmation dialog above the details dialog.
- Cancel returns to details without a debit.
- Confirm & buy uses the existing centralized Shop purchase handler.
- Escape closes the topmost dialog one layer at a time.
- Runtime Android/browser QA remains required.
