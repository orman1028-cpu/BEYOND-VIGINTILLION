# 13 — Floating Help & Notification Persistence

## Findings

- Tooltip used local absolute positioning and could be clipped by transformed or overflow-hidden module surfaces.
- InfoPopover was anchored to an inline container and its outside-click handler did not consider a separate portal surface.
- Notification Center history lived only in React state; reloads lost the record history and read state.
- App-owned Select controls used native pickers, but trigger geometry and appearance varied across modules.

## Implemented

### Tooltip and InfoPopover
- Both surfaces render through the shared OverlayPortal.
- A shared pure position helper measures anchor and panel geometry, flips top/bottom placement where appropriate, and clamps horizontal placement to the current visual viewport.
- Positioning is recalculated after window scroll/resize and VisualViewport scroll/resize.
- InfoPopover treats its trigger and portaled panel as one outside-click region, uses the shared non-blocking overlay stack for Escape arbitration, and remains non-modal.
- Tooltip remains a supplemental, non-interactive description; it does not trap focus or intercept touch events.

### Select trigger consistency
- Native select triggers now share a minimum 44 CSS px target, spacing, gold chevron, focus-visible treatment, and active obsidian surface tokens.
- The browser/OS owns the option picker. This is an intentional accessibility and mobile-ergonomics decision: retain native keyboard, screen-reader, and platform picker behavior rather than introducing a custom listbox across existing forms. Selected values, form handlers, and serialization remain unchanged.

### Notification persistence
- Notification history is an optional, backward-compatible GameState.notificationHistory field.
- New notifications, read state, mark-all-read, and clear operations update the same GameState object that feeds the existing autosave, backup, and IndexedDB/localStorage mechanism.
- Save schema advances to v30. Earlier saves without history migrate to an empty array; no new storage key or database is added.
- Persistence is bounded at 40 entries, deduplicates by stable ID, validates category/tone/route, and caps message and action text lengths to avoid malformed or oversized save payloads.
- Notification history is UI history only; clearing it does not erase achievements, financial ledger, or domain records.

## Preservation boundary

No financial engine, transaction, gameplay progression, navigation route, offline settlement, or company/employee state is changed. This is UI feedback, save-model additive metadata, and presentation-only control styling.

## Verification

- Pure geometry tests cover flip, clamp, and VisualViewport offsets.
- Save round-trip and legacy migration tests cover notification history.
- Automated TypeScript/unit/PWA test execution and device-level acceptance must be recorded against the exact merge SHA.
- Real Android/iOS screen-reader, keyboard, and touch validation still requires physical/browser QA.
