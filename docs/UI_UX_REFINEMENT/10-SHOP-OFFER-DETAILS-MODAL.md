# 10 — Shop Offer Details Modal

The Offer Details view in ShopView previously rendered inside the catalogue's responsive grid as an inline aside. On mobile this moved below the offer cards. It now uses the shared portal and overlay-focus manager as a blocking dialog.

The purchase confirmation remains a second dialog layered above the offer details dialog. The two-step journey is:

1. Product card → Offer Details dialog.
2. Offer Details → Purchase Confirmation dialog.
3. Cancel/Escape on confirmation returns to details; closing details returns to the catalogue.

The catalogue no longer reserves a lower detail column. The quote, payer, target selection, and purchase handler remain unchanged.
