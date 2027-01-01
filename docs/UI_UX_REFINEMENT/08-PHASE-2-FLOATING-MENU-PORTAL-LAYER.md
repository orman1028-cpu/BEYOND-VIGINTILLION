# 08 — Phase 2 Follow-up: Floating Menu Portal Layer

**Project:** Beyond Vigintillion  
**Scope:** Move app-owned menu surfaces outside clipped/transformed module trees without making a full-screen transparent portal intercept the page.

## Implemented

- Extended OverlayPortal with an optional pointer-events mode. Blocking dialogs keep the default interactive surface; floating menus set the portal wrapper to pointer-events none and the visible menu panel to pointer-events auto.
- Migrated ContextMenu to OverlayPortal so it is not clipped by module containers. It remains non-blocking, uses the shared Escape arbitration, and caps its panel height to the viewport.
- Migrated DropdownMenu to OverlayPortal. It remains non-blocking and supports outside-pointer dismissal from both the trigger and portaled panel.
- DropdownMenu positions relative to its trigger, flips above when there is insufficient room below, clamps to viewport margins, and recalculates after viewport resize or scroll.
- Preserved keyboard arrow/Home/End navigation and item callbacks.

## Preservation boundary

No gameplay behavior, menu item actions, save data, finance state, navigation IDs, or modal focus-trap rules were changed.

## Remaining

- Tooltip and InfoPopover portal/viewport behavior.
- Select/Combobox menu consistency.
- Persistent notification history and manual browser/device accessibility QA.

## Verification

- Source assertions confirm the two menu surfaces use pointer-passthrough portal wrappers and the visible panels restore pointer interaction.
- ContextMenu and DropdownMenu remain registered as non-blocking surfaces.
- Vercel Production compile verification for the merge commit is pending.
- No browser/device runtime QA is claimed.
