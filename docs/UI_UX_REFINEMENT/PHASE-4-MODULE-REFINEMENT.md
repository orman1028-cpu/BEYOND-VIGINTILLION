# Phase 4 — Route-by-Route Module Refinement

**Project:** Beyond Vigintillion  
**Branch:** `fix/phase4-company-gated-route-capture`  
**Base:** `main` at `2ccdbed8d83f757f78e1b10784746e7381af4bae`  
**Status:** IN PROGRESS — initial Obsidian/Gold visual baseline restored; deep-link/history regressions fixed; local fonts and Light/High-Contrast compatibility improved; current Vercel build READY; automated CI runner remains unavailable

## 1. Objective

Refine the presentation of all 24 canonical routes against the accepted Phase 2 design contract and the shared Phase 3 tokens. The work is presentation-only. A route is not accepted because the source compiles or because the route can be opened; its rendered hierarchy, theme behavior, responsive layout, and representative controls must be inspected.

The preview is part of the acceptance workflow. Review must use a runnable branch deployment and actual screenshots. The user is not expected to create screenshots from an unavailable application preview.

## 2. Preservation contract

The following remain unchanged:

- Route IDs/slugs, navigation labels, descriptions, hierarchy, group ordering, and mobile navigation priorities.
- Original Cinzel, Manrope, and JetBrains Mono font families/weights, text sizes, line heights, letter spacing, icon library, icon dimensions, SVG artwork, and icon placement are preserved. Font files are now self-hosted from existing Fontsource dependencies so the same families can be cached for offline use.
- Visible content, information density, data records, table columns, chart values, legends, and interaction affordances.
- All handlers, validations, keyboard semantics, focus management, and overlay lifecycle.
- Game economy, company systems, career/progression rules, market simulation, financial ledgers, save/load, APIs, and PWA behavior.

Allowed changes are limited to semantic surface/color styling and presentation-only responsive corrections that retain all content and behavior. No dependency is added for this phase.

## 3. Route inventory and visual checklist

| # | Route | Main visual review targets | Initial review |
|---:|---|---|---|
| 1 | Dashboard | Wealth summary, core interaction, strategic advice, chart, onboarding state | STYLE PATCHED — RECAPTURE REQUIRED |
| 2 | TXT Career | Position, salary, attendance/shift states, mission cards, career actions | STYLE PATCHED — RECAPTURE REQUIRED |
| 3 | Freelance Market | Opportunity catalogue, filters, contract states, payout data | PENDING |
| 4 | Creator Economy | Platform/account cards, activity states, earnings and payout controls | PENDING |
| 5 | Executive Profile / Personal Profile | Dynamic identity mode, progression record, savings and ownership state | PENDING |
| 6 | Organization & Leadership | Executive structure, recruitment, governance panels, tables | PENDING — company-gated |
| 7 | Workforce Management | Workforce overview, requisitions, shifts, attendance, leave and payroll | PENDING — company-gated |
| 8 | Business Empire | Company/sector selector, business cards, capital and operating values | PENDING |
| 9 | Operations | Supply-chain flow, inventory, staffing and procurement controls | PENDING |
| 10 | Personal Banking | Accounts, debit cards, ATM, wallet/QR, transfer forms and statements | STYLE PATCHED — RECAPTURE REQUIRED |
| 11 | Corporate | Treasury, holdings, debt, subsidiaries, investment and transaction panels | STYLE PATCHED — RECAPTURE REQUIRED |
| 12 | Global Capital Markets | Exchange selection, order entry, order book, IPO and compliance states | STYLE PATCHED — RECAPTURE REQUIRED |
| 13 | Industries | Industry dependency graph, sector status and synergy information | PENDING |
| 14 | Global Strategy Lab | Economic model controls, assumptions, analytical tables and charts | PENDING |
| 15 | Essential Infrastructure | Service status, facilities, budget and operational controls | PENDING |
| 16 | World Map | Map canvas, geographic overlays, legend, selected entity and map controls | PENDING |
| 17 | Upgrades | Upgrade catalogue, cost/requirement state and progression information | PENDING |
| 18 | Research & Development | Research branches, technology tree, facility and material states | PENDING |
| 19 | Expansion | Expansion catalogue, cost, requirements and geographic context | PENDING |
| 20 | Prestige | Ascension requirements, permanent effects and confirmation surface | PENDING |
| 21 | Achievements | Achievement grid, completion state, rewards and progress | PENDING |
| 22 | Statistics | Dense metric groupings, trends, numeric alignment and chart labels | PENDING |
| 23 | Leaderboard | Rank hierarchy, rival rows, identity and score readability | PENDING |
| 24 | Settings | Theme selector, accessibility preferences, save/backup and destructive-action dialogs | PENDING |

The Organization and Workforce routes are gated by company ownership in the application. The application now resolves unauthorised new-player deep links deterministically: Organization → Executive Profile and Workforce → Dashboard. The audit checks both fallback routes in the no-company fixture, then uses a separate production-format company-owned fixture to capture the populated Organization and Workforce modules at mobile and desktop sizes.

## 4. Automated visual evidence

The branch includes `scripts/phase4-visual-audit.mjs`. It reuses the real application save serializer and Playwright/Chromium installed by the existing browser-acceptance job.

Capture matrix:

- All 24 routes at 390 × 844 and 1440 × 960 in AMOLED.
- Dashboard, TXT Career, Personal Banking, Corporate, and Global Capital Markets at both viewports in Charcoal and Warm Porcelain.
- Dashboard and Settings at both viewports in System mode with OS dark and OS light preferences.
- Runtime page errors, console errors, document/body width, effective theme, visible heading text, low-content warnings, and the two company-access fallback checks are recorded in `visual-audit-report.json`. The audit now fails the job on incomplete capture count, horizontal overflow, low-content modules, runtime errors, console errors, or failed company-access checks. The company-owned fixture is merged with the production-shaped initial state rather than replacing its business record map.

The browser capture run published from source commit `11453bd6b5af34d350ed1fc1f330bb4e82cf7400` completed with **76 captures**, all 24 routes, zero overflow warnings, zero low-content warnings, zero runtime errors, zero console errors, and **2 PASS company-access checks**. This is historical evidence only. The current reset/audit hardening has not yet produced a fresh 76-capture run, and the old report is not a visual-design PASS.

GitHub Actions has repeatedly failed before runner allocation: the latest observed run `#594` has jobs with `runner_id: 0` and `steps: []`, so no test/build step result is available from Actions. A previous Vercel preview for commit `62290edf25b742c699b60c551304fc14f0d0e032` reached **READY**; a newer preview for the current audit changes is being checked separately. The static GitHub Pages gallery remains tied to the earlier source commit `11453bd6b5af34d350ed1fc1f330bb4e82cf7400` and must not be treated as evidence for the current reset. The separate `Beyond-Vigintillion-preview` directory protects the production Pages path.

A successful capture is evidence that the browser reached a route; it is not itself a visual-quality PASS. The screenshots still require visual inspection and a route checklist decision.

## 5. Refinement order

1. Capture the Phase 3 baseline before module changes.
2. Review the full-width and mobile baseline for the 24 routes; record layout/contrast/overflow defects per route.
3. Refine the highest-impact shared module patterns without changing data or semantics.
4. Apply module-specific presentation corrections only where screenshot evidence shows a real defect.
5. Recapture the same route and viewport after each correction.
6. Run typecheck, unit tests, production build, PWA verification, and browser acceptance after the visual changes.

Initial focus order: Dashboard → Personal Banking → TXT Career → Corporate → Global Capital Markets → Workforce Management → remaining routes. This order prioritizes the player command center and financial/career surfaces while retaining a checklist for every registered route.

## 6. Acceptance gates

| Gate | Required evidence | Status |
|---|---|---|
| Branch preview | Vercel preview for application-code commit `6da2e34a` reports READY: https://beyond-vigintillion-fabq8mvz7.vercel.app (branch head `7bc68c4` adds documentation only) | PASS — BUILD ONLY |
| Route coverage | 24 routes × two base viewports captured in AMOLED (48 captures) | PASS — HISTORICAL ONLY; CURRENT RECAPTURE PENDING |
| Theme coverage | Charcoal, Light, System-dark and System-light subset captured (28 captures) on earlier source `11453bd6` | PASS — HISTORICAL ONLY; CURRENT RECAPTURE PENDING |
| Automated responsive scan | Zero document/body width overflow warnings; current script now fails on any overflow | PASS — HISTORICAL ONLY; CURRENT RUN PENDING |
| Automated runtime scan | Zero page errors and console errors; current script now fails on either | PASS — HISTORICAL ONLY; CURRENT RUN PENDING |
| Visual review | Before/after screenshots inspected at matching dimensions | PENDING |
| Interaction preservation | Existing callbacks, forms, tables, charts, dialogs and navigation remain intact | IN PROGRESS |
| Accessibility | Focus visibility, reduced motion, and rendered contrast measured | NOT VERIFIED |
| Regression | Current TypeScript, unit tests, PWA verification and browser acceptance must run on the current head. Latest run #602 failed before runner allocation (`runner_id: 0`, `steps: []`); rerun of #598 also failed before any step. Earlier full CI pass on `24e3a72` is historical only | NOT VERIFIED — RUNNER BLOCKER |
| Offline fonts | Original type families imported locally; Vercel build emitted Fontsource WOFF2 assets and the existing PWA build collector includes `.woff2` assets | PASS — ASSET BUILD; OFFLINE RUNTIME NOT VERIFIED |
| Bundle optimization | React, Lucide icons, Sonner, geo, motion and forms split into vendor chunks; entry reduced from `906.21 kB / 250.22 kB gzip` to `642.81 kB / 168.96 kB gzip` | PARTIAL — ~29% minified / ~32.5% gzip reduction; >500 kB warning remains |
| Physical devices | Android/iOS installed-PWA visual pass | NOT VERIFIED |

No route or Phase 4 is accepted until the rendered screenshot review and regression gates have evidence. If a capture, environment, or company-owned fixture is unavailable, its status remains NOT VERIFIED rather than being inferred as PASS.

### Company-gated route interpretation

Without company ownership, Organization must resolve to Profile and Workforce must resolve to Dashboard. The audit verifies both deep-link fallbacks separately. Populated module screenshots use an owned-company fixture; a successful route hash alone is insufficient, and each capture must contain meaningful module content.

## 7. Current boundary

This audit pass has corrected company-gated deep-link handling in initial navigation, direct URL entry, in-app navigation, and browser Back/Forward. The shared resolver canonicalizes inaccessible Organization requests to Profile and Workforce requests to Dashboard, with unit coverage for allowed and blocked states. The browser audit now asserts complete capture count, no horizontal overflow, no low-content routes, no runtime/console errors, and exactly two company-gate fixtures; each fixture checks initial deep-link entry, an in-session hash change, and browser Back into a stale blocked history entry. Company-owned test state is merged with the existing production-shaped business map. The original 24 December Obsidian/Gold stylesheet is retained exactly; compatibility CSS supplies solid surfaces for later modules, restores Light/High Contrast readability, and does not apply backdrop blur. The original Cinzel, Manrope, and JetBrains Mono typography is now self-hosted using already-installed Fontsource packages to preserve offline rendering. Vite config path resolution now uses `import.meta.url` rather than `__dirname`, and shared React, icon, toast, geo, motion and form code is separated into vendor chunks. These changes are committed on the PR branch only; production is unchanged. Vercel build is READY for current head `6da2e34a`; the emitted entry chunk is `642.81 kB` minified / `168.96 kB` gzip and still triggers the 500 kB advisory. Fontsource WOFF2 files are emitted locally; actual offline runtime remains unverified. Latest GitHub Actions run #602 and the rerun of #598 failed before runner allocation (`runner_id: 0`, `steps: []`); neither run executed typecheck, unit tests, PWA verification or browser acceptance. Historical 76-capture and CI results are not substituted for current-head validation. Visual screenshot review, rendered contrast/focus review and physical-device PWA testing remain pending.
