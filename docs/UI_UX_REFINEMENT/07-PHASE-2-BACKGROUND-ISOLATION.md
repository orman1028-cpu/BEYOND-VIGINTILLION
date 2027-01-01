# 07 — Phase 2 Follow-up: Background Interaction Isolation

**Project:** Beyond Vigintillion  
**Scope:** Prevent interaction and assistive-technology navigation into the application background while a managed blocking overlay is active.

## Implemented

- The overlay manager snapshots the original inert and aria-hidden state of #root.
- Before isolation, focus is blurred from any active element inside #root so an element is not left focused inside an aria-hidden subtree.
- #root receives the inert attribute and aria-hidden="true" while at least one blocking overlay is registered.
- The original attributes are restored when the final blocking overlay is unregistered.
- Nested blocking overlays keep the background isolated until the last one closes.
- Non-blocking menus/popovers do not isolate the application or lock the page.
- #bv-overlay-root remains a sibling of #root, so the active dialog remains outside the isolated subtree.

## Preservation boundary

No game state, save schema, navigation, gameplay, financial, or PWA behavior is changed. Existing inert and aria-hidden attributes are restored exactly rather than being blindly removed.

## Subsequent floating-menu integration

DropdownMenu and ContextMenu were subsequently migrated to the shared portal. Their portal wrapper allows pointer events to pass through the unused full-screen area while keeping the visible menu panel interactive. ContextMenu remains non-blocking and is clamped to the viewport; DropdownMenu follows its trigger and recalculates placement on scroll/resize.

## Verification

- Static review confirms the app and overlay roots are sibling nodes in index.html.
- Static source assertions confirm isolation is synchronized on overlay registration and unregistration.
- Vercel Production compile verification for this commit is pending.
- Keyboard, touch, nested-dialog, browser-support, and screen-reader QA remain pending.
