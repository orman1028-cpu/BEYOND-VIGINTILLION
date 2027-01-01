# 06 — Phase 2 Follow-up: Local Blocking Dialog Integration

**Project:** Beyond Vigintillion  
**Scope:** Complete the migration of the remaining local blocking dialogs into the shared overlay manager and portal host.  
**Base:** `main` at `38066e0ffbb54fa2fe0ad996562174ef04b2c999`.

## Implemented

- PWA install introduction, uninstall/data-clear guidance, and iOS install guide now register with `useOverlayFocus` and render through `OverlayPortal`.
- Settings permanent reset confirmation now uses the shared Escape arbitration, focus handling, scroll lock, portal host, and alert-dialog semantics.
- Prestige ascension confirmation now uses the same shared overlay contract.
- Removed independent per-component Escape listeners from these dialogs. Escape is handled once by the shared overlay stack and closes only its topmost managed surface.
- Added a focusable dialog container to each migrated blocking surface so the manager has a deterministic fallback target.
- Corrected `ContextMenu` to be non-blocking. It no longer traps page focus or locks body scrolling while open; Escape remains arbitrated by the shared manager.
- Added background isolation in the shared manager: the routed #root becomes inert and aria-hidden while blocking dialogs are active, while the sibling #bv-overlay-root remains available.

## Preservation boundary

No gameplay formulas, prestige eligibility/rewards, reset behavior, PWA prompt invocation, cache ownership rules, or navigation IDs were changed. The save envelope and storage keys remain stable; notification history adds one optional, backwards-compatible GameState field in schema v30.

## Remaining

- DropdownMenu, ContextMenu, Tooltip, and InfoPopover now use shared portal layers and viewport-aware positioning. Native Select controls share a 44px gold/obsidian trigger contract and intentionally retain browser/OS-owned option pickers for mobile and assistive-technology compatibility.
- Persistent notification history is part of the canonical GameState save and backup; legacy saves migrate to an empty history without changing financial or gameplay fields.
- Browser/device QA for keyboard, touch, mobile safe areas, landscape, reduced-motion, and screen-reader behavior remains pending.

## Verification

- Source-level transformation assertions passed for every intended insertion/removal.
- Vercel Production build for merge commit `e928373d919297b3c108f6d490f292d2fc7e32c6` reached `READY`; full TypeScript check, unit tests, and browser/device runtime QA remain unverified.
- No browser/device runtime QA is claimed.
