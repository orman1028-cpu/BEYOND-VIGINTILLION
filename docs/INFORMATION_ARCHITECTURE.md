# Beyond Vigintillion — Unified Information Architecture

## Canonical navigation model

src/navigation/registry.ts is the single navigation registry. It defines six primary groups and all 26 application modules. Nested destinations are sourced from the canonical industry-sector and research-branch catalogues rather than duplicated labels.

| Primary group | Modules |
|---|---|
| Core | Dashboard, TXT Career, Freelance Market, Creator Economy, Founder Shop, Profile (dynamic Personal / Employee / Executive label), Organization & Leadership |
| Empire Management | Workforce Management, Business Empire, Operations, Industries, Global Strategy Lab, Essential Infrastructure, World Map |
| Capital & Growth | Corporate, Global Capital Markets, Upgrades, Expansion |
| Technology | Research & Development |
| Progress & Competition | Prestige, Achievements, Statistics, Leaderboard |
| System | Settings |

## Hierarchy

- Level 0: Beyond Vigintillion Strategic AMOLED HUD application shell.
- Level 1: Six primary navigation groups.
- Level 2: Twenty-six application modules (with `Organization & Leadership` and `Workforce Management` filtered until the player owns a company).
- Level 3: Business Empire sectors and Research & Development branches.
- Feature details such as company records, transactions, facilities and individual research nodes remain local content, not global menu entries. Fundamental valuation, market simulation, portfolio holdings and order execution are summarized inside Global Capital Markets; internal formulas remain in their domain engines.

## Shared consumers

The same registry drives desktop navigation, mobile drawer navigation, mobile Quick Access, Command Palette destinations, breadcrumb labels and route resolution.

Profile display names are resolved from live player state: an active TWENTY 8 employee sees the current position title followed by "Profile" (for example, "Junior Employee Profile"); a player with company ownership sees "Executive Profile"; otherwise the player sees "Personal Profile". The compact mobile label follows the same career level. Promotion and the employee-to-owner transition update these labels without changing the stable `profile` module ID or its deep link.

Every navigation consumer must receive the same player context. In particular, the mobile drawer must pass the filtered items from `getPlayerNavigationItems`, rather than falling back to the static registry.

src/navigation/engine.ts calculates context-aware mobile Quick Access ranking and generates breadcrumb items. src/navigation/routes.ts serializes and parses deep links.

## Deep-link format

- #/game/dashboard
- #/game/empire
- #/game/empire/sectors/food
- #/game/taxonomy
- #/game/map
- #/game/markets
- #/game/workforce
- #/game/research
- #/game/research/branches/ai
- #/game/settings

The app uses the URL hash to avoid server rewrite requirements and preserve compatibility with Vercel and GitHub Pages deployments. Browser Back and Forward restore the corresponding module and nested selection.

## Progressive availability

All existing modules remain visible and navigable to preserve current gameplay (except company-scoped leadership and workforce modules prior to company ownership). Sector availability is reflected in the navigation tree with a locked indicator sourced from the live economy state. Selecting a locked sector remains possible so the existing in-module prerequisite information is still available. Research branch navigation is synchronized with the URL; technology-node prerequisites remain enforced by the existing research engine.

The current game has no authenticated user roles, so RBAC/permission-based menu filtering is intentionally not introduced. It would add a new authorization concept without a corresponding account model.

## Accessibility and responsive behavior

- Navigation landmarks have explicit labels.
- Current destinations use aria-current="page".
- Expandable groups and modules expose aria-expanded. Modules with nested destinations use distinct controls: the module label navigates; the chevron expands or collapses children without dismissing a mobile drawer.
- Sector and research destinations remain keyboard-operable buttons.
- Global dialogs, drawers, menus, and popovers enforce keyboard trapping, Escape dismissal, and trigger focus restoration without hijacking editable inputs (`input`, `textarea`, `select`, `contenteditable`).
- Desktop navigation supports expanded and icon-rail modes.
- Mobile retains four dynamic Quick Access slots plus the hierarchical drawer, keeping sticky/fixed chrome compact and primary touch controls comfortable.
- The drawer uses a bounded responsive width, a fixed header and utility footer, and one independently scrollable navigation region. Primary rows target 48 CSS px and nested destinations target at least 44 CSS px; landscape mode keeps controls reachable in a shorter viewport.
- The main navigation tour target remains attached to the shared tree component.

## Verification

src/navigation/navigation.test.ts covers registry integrity (22 unique modules across 6 groups), nested destination catalogues, hash round-trips, malformed route rejection, breadcrumb generation and Quick Access behavior. The repository CI workflow performs TypeScript checking, unit tests, production build and PWA verification.