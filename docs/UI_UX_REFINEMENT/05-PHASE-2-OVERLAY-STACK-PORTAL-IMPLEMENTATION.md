# 05 — Phase 2: Shared Overlay Stack and Portal

**Project:** Beyond Vigintillion  
**Scope:** Global modal/drawer arbitration and portal migration for primary blocking surfaces  
**Parent:** [02 — Global Overlay & Feedback System Specification](./02-GLOBAL-OVERLAY-AND-FEEDBACK-SYSTEM-SPEC.md)  
**Status:** Integrated source change; runtime acceptance pending.

---

## 1. Implemented scope

### Shared overlay registry
- One `OverlayStack` tracks active managed overlays in opening order.
- The most recently opened managed overlay is the topmost Escape target.
- Tab focus trapping belongs to the highest blocking overlay, even when a non-blocking menu is opened above it.
- Latest callbacks and focus container references are read from refs, avoiding re-registration on every parent render.
- Focus restoration returns to the previous element only when it belongs to the next remaining overlay or no overlay remains.

### Shared interaction manager
- Replaces per-hook Escape listeners with one capture-phase listener for managed overlays.
- Blocks App-level keyboard shortcuts while a managed blocking overlay is active.
- Locks document/body scrolling while at least one managed blocking overlay is open, then restores prior inline styles.
- Applies inert and aria-hidden=true to the routed #root while a blocking overlay is active; restores the prior attributes when the final blocking overlay closes.
- Blurs focus from the background subtree before applying aria-hidden, then the managed focus step moves focus into the portal dialog.
- Assigns portal wrapper z-index from the same registration order used for keyboard arbitration.
- Exposes managed blocking state to App so celebration timing pauses behind a managed modal.

### Shared portal host
- Adds `#bv-overlay-root` as a sibling of `#root`.
- Adds a reusable `OverlayPortal` component.
- Migrates Command Palette, Notification Center, Field Manual drawer, Offline Report, Employment Letter, Business Audit, IVX context panel, Product Tour, mobile navigation drawer, and transaction review.
- Converts InfoPopover focus behavior to non-modal so it does not trap the page or lock scrolling.

## 2. Preservation boundary

This phase does not modify:
- Economic formulas, prices, cash/asset/net-worth calculations, financial ledger or transaction execution.
- Career rules, employment eligibility, achievement requirements, unlock rules, or research effects.
- Save storage keys, IndexedDB database layout, localStorage compatibility mirror, and backup envelope contract. This follow-up adds only an optional notificationHistory field inside the existing serialized GameState payload with a backwards-compatible v30 migration.
- Navigation IDs, route IDs, or business registry IDs.

No new storage key, database, or independent notification persistence namespace is introduced. Notification history uses the existing canonical save mechanism.

## 3. Explicit remaining scope

The shared stack and portal are not yet applied to every app-owned floating surface. Follow-up work remains for:
1. ~~PWA install/uninstall/iOS instruction dialogs in `PwaControls`.~~ Migrated to the shared overlay stack and portal in the local-dialog integration patch.
2. ~~Settings permanent-reset and Prestige ascension alert dialogs.~~ Migrated to the shared overlay stack and portal in the local-dialog integration patch.
3. ~~Hover Tooltip and InfoPopover viewport-aware positioning/portal behavior.~~ Implemented through the shared portal with visual-viewport-aware placement, edge clamping, and flip behavior. DropdownMenu and ContextMenu already use the same portal layer. Native Select controls use the shared 44px gold/obsidian trigger styling while retaining the platform picker for mobile accessibility.
4. ~~Background `inert` / `aria-hidden` isolation.~~ Implemented for the routed `#root` by the shared overlay manager; device/screen-reader acceptance remains pending.
5. ~~Responsive remediation of remaining app-owned floating help surfaces.~~ Tooltip and InfoPopover now use collision-aware portal positioning.
6. Manual QA on Android browser/PWA, iOS Safari where applicable, desktop browsers, keyboard-only navigation, touch, landscape, and reduced-motion mode.

The shared manager only arbitrates surfaces that register through `useOverlayFocus`. Do not mark the complete overlay specification as done.

## 4. Verification record

| Check | Result |
|---|---|
| OverlayStack unit tests | Added; not executed in this session |
| Static integration review for PWA, Settings, Prestige dialogs | Included in Vercel Production release `e928373d919297b3c108f6d490f292d2fc7e32c6` (`READY`); runtime QA pending |
| `npm run lint` | Not run |
| `npm test` | Not run |
| Production build | Vercel Production deployment for prior integration commit `e928373d919297b3c108f6d490f292d2fc7e32c6` reached `READY`; current isolation patch build pending |
| PWA verification | Not run |
| Browser/device visual QA | Not run; screen-reader and `inert` behavior still require runtime acceptance |
| Vercel Production | Prior dialog-integration release `e928373d919297b3c108f6d490f292d2fc7e32c6` verified `READY`; background-isolation follow-up build pending |

No test or runtime behavior is marked PASS without evidence from the exact integrated commit.

## 5. Integration policy

Integrate one complete logical patch as one commit directly to `main`. Let the existing Git-to-Vercel Production integration run normally. Do not create a feature branch/PR, trigger Preview deployments, or invoke manual deployment APIs for this production workflow.
