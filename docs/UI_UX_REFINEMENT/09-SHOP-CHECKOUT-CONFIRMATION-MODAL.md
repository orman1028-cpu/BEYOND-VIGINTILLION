# 09 — Shop Checkout Confirmation Modal

## Finding

The purchase confirmation in `ShopView` was rendered inline inside the Offer Details panel. It therefore looked like a nested card on mobile instead of a distinct modal, and it did not participate in the shared overlay stack.

## Fix

The Shop confirmation now uses `OverlayPortal` and `useOverlayFocus`. It is a standalone alert dialog above the application, traps focus, arbitrates Escape, locks background scrolling, and uses the global background isolation.

The dialog displays the current personal debit, selected account, remaining balance, and separate company investment when applicable. It retains the existing canonical purchase handler and closes if the quote ceases to be valid.

## Verification boundary

Source-level integration was reviewed. The next Vercel Git-integrated Production build is the compile verification for this commit. Browser/device and screen-reader QA remain pending.
