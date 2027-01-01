# 12 — Mobile Navigation Drawer Ergonomics

## Screenshot audit

The reviewed states show the Core group and the Empire Management > Business Empire hierarchy expanded. The shell already had a fixed header, a scrollable navigation body, and a fixed utility footer. The main issues were the touch-control geometry, the mixed navigation/expansion action, and the lack of explicit small-screen and short-landscape sizing.

## Implemented

- Bound drawer width to 86vw with a 26rem maximum. Very narrow devices use a 90vw width so labels and nested rows retain adequate space.
- Kept the header and utility footer fixed while the NavigationTree remains the only scrollable region.
- Increased mobile group and primary module rows to 48 CSS px, nested sector/research rows to at least 44 CSS px, and utility actions to 48 CSS px.
- Increased label and icon sizing slightly while preserving the existing Manrope/Cinzel, obsidian, muted-border and gold-accent design tokens.
- Kept child labels on one line with ellipsis and made Locked/NEW metadata non-shrinking so text does not collide on narrow devices.
- Added a dedicated expansion chevron control for modules with children. Tapping the module title navigates; tapping the chevron only expands/collapses the child list. Expanding a submenu therefore no longer triggers the mobile navigation callback or closes the drawer.
- Added visible keyboard focus styling and a thin gold-tinted scrollbar.
- Added a compact landscape-height treatment while retaining touch targets of at least 42–44 CSS px in the reduced-height mode.
- Preserved the canonical navigation registry, route IDs, gated item filtering, sector unlock state, and child selection handlers.

## Preservation boundary

No navigation destinations, menu group labels, career visibility rules, sector lock rules, routes, save state, gameplay logic, or engine behavior were changed.

## Responsive acceptance matrix

| Viewport class | Expected behavior |
|---|---|
| Narrow phone (≤360 CSS px) | 90vw bounded drawer, compact nested indentation, no horizontal overflow |
| Standard / large phone | 86vw drawer up to 26rem; 48px primary rows; fixed header/footer |
| Tablet portrait | Drawer stops growing at 26rem and leaves a useful backdrop/context strip |
| Short landscape | Reduced vertical spacing; central list scrolls independently; header and utility footer remain reachable |
| Desktop | Existing expanded/icon-rail sidebar behavior unchanged |

## Verification boundary

- Source-level assertions confirm distinct navigation/expand buttons, minimum touch heights, bounded width, and independent scroll layout.
- Existing navigation registry/deep-link tests remain the relevant behavioral regression suite.
- Production build verification is provided by the Git-integrated Vercel Production deployment for the merge commit.
- Actual Android, iOS, tablet, desktop, keyboard and screen-reader QA remains outstanding; no device-level pass is claimed.
