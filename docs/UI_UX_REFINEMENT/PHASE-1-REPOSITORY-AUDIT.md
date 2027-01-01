# Phase 1 — Repository and UI Audit

**Project:** Beyond Vigintillion  
**Repository:** `orman1028-cpu/Beyond-Vigintillion`  
**Audit baseline:** `main` at `23670983140c6c16206edf95ddfc9ed61257aec4`  
**Audit date:** 2026-12-27  
**Working branch:** `feat/premium-living-ui-refinement`  
**Scope:** Static repository inspection and remote CI evidence. No application source code was changed during this phase.

## 1. Executive Summary

The application is an established React/Vite economic simulation with a substantial navigation surface, reusable UI primitives, a centralized navigation registry, a dark visual system, and existing motion/accessibility support.

The most consequential design-system gap against the requested target is theme coverage: the application currently supports AMOLED Obsidian and Charcoal Noir, but no complete Light theme or System-following theme. A porcelain variant exists only for the `.luxury-glass` surface and is not a full application theme.

The visual implementation is also distributed across global CSS, shared components, and module-level Tailwind classes. A static inspection of representative modules found a mixture of semantic CSS variables, arbitrary color classes, neutral palette utility classes, and inline styles. This is a migration and regression risk for any global theme expansion.

**Phase 1 exit assessment: PASS for static repository inventory and risk identification. NOT VERIFIED for local working-tree state, rendered visual baselines, physical-device rendering, and whole-route visual testing.**

## 2. Repository and Baseline

| Item | Observed state |
|---|---|
| Repository | `orman1028-cpu/Beyond-Vigintillion` |
| Visibility | Private |
| Default branch | `main` |
| Baseline commit | `23670983140c6c16206edf95ddfc9ed61257aec4` |
| Application framework | React 19 |
| Build/dev tooling | Vite 8 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 + global CSS |
| Motion | Framer Motion 15 + CSS animations |
| Icon library | lucide-react 0.546 |
| Form stack | react-hook-form + Zod |
| Existing toast layer | Sonner |
| New dependencies required for the visual target | None identified |

The application entry point is `src/main.tsx`. It mounts the application inside Framer Motion's `MotionConfig reducedMotion="user"` and an application error boundary. PWA registration is also performed from this entry point.

The repository's default branch and files could be inspected through the GitHub connector. This execution environment did not expose a local checkout. Consequently, the local Git working tree, uncommitted user changes, local dependency install, and local browser session could not be inspected. No claim is made that the local working tree is clean.

## 3. Routes and Actual Module Inventory

The canonical registry is `src/navigation/registry.ts`. It defines **24 primary destinations** across six information-architecture groups. The navigation test in `src/navigation/navigation.test.ts` asserts the 24 unique destinations, six groups, canonical sector/research children, and deep-link round-tripping.

| Group | Registered destinations |
|---|---|
| Core | Dashboard; TXT Career; Freelance Market; Creator Economy; Executive Profile; Organization & Leadership |
| Empire Management | Workforce Management; Business Empire; Operations; Industries; Global Strategy Lab; Essential Infrastructure; World Map |
| Capital & Growth | Personal Banking; Corporate; Global Capital Markets; Upgrades; Expansion |
| Technology | Research & Development |
| Progress & Competition | Prestige; Achievements; Statistics; Leaderboard |
| System | Settings |

The list above is taken from the navigation registry; it does not assert that every route has identical depth, data availability, or interaction complexity.

### Shared UI inventory

The shared UI barrel `src/components/ui/index.ts` exports the existing presentation primitives, including:

- `BvSurface`, `BvCard`, `BvModuleFrame`, `BvSection`, `BvMetric`, `BvListItem`, and `BvSurfaceGrid` from `SurfaceKit`.
- `HudPanel`, `SurfacePanel`, `LuxuryButton` / `BvButton`, `LuxuryGlassCard`, and `StatusLED`.
- `DataTable`, `DropdownMenu`, `ContextMenu`, `Tooltip`, `InfoPopover`, and `ToggleSwitch`.
- `ModuleSkeleton`, overlay focus helpers, and overlay positioning/accessibility utilities.

The audit treats these as existing shared contracts. Their props, semantics, icon placement, interaction behavior, and consumers must be preserved during visual work.

## 4. Theme and Design-System Findings

### 4.1 Theme implementation

Relevant files:

- `src/engine/types.ts`: `ThemeMode = 'amoled' | 'charcoal'`.
- `src/engine/saveManager.ts`: `DEFAULT_SETTINGS.themeMode` is currently `'amoled'`.
- `src/components/SettingsView.tsx`: exposes AMOLED Obsidian and Charcoal Noir options, a separate High Contrast toggle, and High/Reduced animation quality.
- `src/App.tsx`: toggles `theme-charcoal` from the persisted setting and synchronizes High Contrast.
- `src/index.css`: defines the primary dark token set, Charcoal overrides, and High Contrast overrides.
- `src/styles/luxury-glass.css`: contains surface-specific Charcoal, High Contrast, and a porcelain override for `.luxury-glass`.

No complete application-level Light theme, System theme preference, `prefers-color-scheme` listener, or first-paint system-theme resolver was found in the inspected theme path. The existing porcelain surface override must not be treated as a complete Light theme.

**Priority: Critical for the requested acceptance scope.** Light and System cannot pass the requested acceptance criteria until designed and implemented across the root canvas, shared surfaces, forms, navigation, tables, charts, overlays, status colors, and module-specific styling.

### 4.2 Token governance

`src/index.css` is approximately 2,808 lines and contains multiple token declaration blocks and layered compatibility rules. A static scan found repeated declarations such as `--panel-surface-top`, `--glass-surface`, `--bg-canvas`, `--bg-inset`, `--bg-surface`, and `--bg-elevated`.

Repeated custom-property definitions are not automatically defects: some are deliberate theme overrides, variants, or later cascade layers. They must be mapped by selector and cascade before consolidation. Blind deduplication could alter existing surfaces.

The same stylesheet contains a large collection of literal colors, rgba/oklch values, surface rules, and legacy bridges. The visual refactor should introduce a documented semantic-token contract and migrate incrementally, not replace the stylesheet wholesale.

### 4.3 Module-level styling distribution

Static spot-checks of the module source found different degrees of color and surface-token usage. Representative examples:

| File | Lines | Hex color literals | CSS variable references | Neutral palette utility occurrences |
|---|---:|---:|---:|---:|
| `DashboardView.tsx` | 574 | 21 | 56 | 17 |
| `BankingView.tsx` | 530 | 5 | 0 | 76 |
| `CareerView.tsx` | 1,068 | 17 | 0 | 80 |
| `CorporateView.tsx` | 965 | 73 | 31 | 114 |
| `ExecutiveWorkspace.tsx` | 1,860 | 189 | 9 | 185 |
| `GlobalTaxonomyView.tsx` | 1,947 | 278 | 40 | 107 |
| `WorkforceManagementView.tsx` | 809 | 72 | 35 | 104 |
| `FreelanceMarketplaceView.tsx` | 743 | 76 | 6 | 94 |

These are heuristic source-text counts, not a classification of every color as problematic. Some literals represent data visualization series, semantic states, maps, or branded artwork and may be intentional. The counts demonstrate why a module-aware color inventory and visual review are required before migration.

## 5. Living Interface and Motion Baseline

Existing capabilities found:

- Framer Motion is installed and used by the app shell.
- The root `MotionConfig` respects the user's reduced-motion preference.
- CSS contains existing financial/gameplay feedback such as floating numbers, ripples, unlock effects, callouts, and celebration states.
- Skeleton shimmer and several ambient/arc effects already exist.
- `prefers-reduced-motion: reduce` rules disable a number of decorative animations.
- The app has existing feedback and notification infrastructure. It must be reused rather than duplicated.

The next phase should standardize motion timing and surface behavior, then identify which existing animations are meaningful, repetitive, or unnecessarily continuous. It must not create artificial financial movement, false transactions, fake market activity, or new gameplay feedback.

## 6. Responsive and Accessibility Baseline

Responsive utility prefixes and width-specific media queries are present across inspected modules and global styles. The stylesheet also sets `overflow-x: hidden` at the document/root level. This can conceal content clipping, so visual validation must inspect actual component boundaries and scroll containers rather than treating the absence of page-level horizontal scrolling as proof of a correct layout.

Existing accessibility support includes:

- A global `:focus-visible` outline rule.
- Keyboard focus utilities and viewport clamping for floating overlays in `src/components/ui/overlayA11y.ts`.
- Unit coverage for editable targets, focus-index wrapping, and floating-panel viewport bounds in `overlayA11y.test.ts`.
- Native button semantics and shared-surface contracts tested in `surfaceKit.test.tsx`.
- Existing High Contrast preference stored separately in local storage.
- Reduced-motion support at both Framer Motion and CSS levels.

These are useful foundations, not evidence of complete WCAG AA conformance. No measured contrast audit over every route, state, and theme was available in this static review.

## 7. Baseline CI Evidence

The commit `23670983140c6c16206edf95ddfc9ed61257aec4` reported successful GitHub Actions CI and GitHub Pages workflows, and a successful Vercel status check.

| Baseline check | Status | Evidence boundary |
|---|---|---|
| TypeScript typecheck | PASS | CI job completed successfully |
| Unit test workflow | PASS | CI job completed successfully |
| Production build | PASS | CI job completed successfully |
| PWA manifest/offline-shell verification | PASS | CI job completed successfully |
| Browser acceptance workflow | PASS | Banking/responsive/offline/backup acceptance job completed successfully |
| GitHub Pages build and publication workflow | PASS | Pages job completed successfully |
| Vercel commit status | PASS | Commit status reported success |
| Full 24-route screenshot comparison | NOT VERIFIED | No complete screenshot set inspected |
| Dark/Light/System visual matrix | NOT VERIFIED | Full Light/System theme does not exist yet |
| Physical Android/iOS installed-PWA validation | NOT VERIFIED | PR evidence explicitly excludes physical-device testing |

Workflow success must not be interpreted as a whole-application visual regression pass. The observed browser job is focused on banking, responsive behavior, offline operation, and backup acceptance.

## 8. Findings by Priority

### Critical

1. **No complete Light or System theme.**  
   Files: `src/engine/types.ts`, `src/engine/saveManager.ts`, `src/App.tsx`, `src/components/SettingsView.tsx`, `src/index.css`, `src/styles/luxury-glass.css`.  
   Reason: the current theme model is a two-option dark-only preference and the app does not follow the operating-system color scheme.

### High

2. **Theme colors are not consistently semantic across modules.**  
   Files: representative examples include `src/components/BankingView.tsx`, `CareerView.tsx`, `CorporateView.tsx`, `ExecutiveWorkspace.tsx`, `GlobalTaxonomyView.tsx`, and `WorkforceManagementView.tsx`.  
   Reason: a combination of hardcoded color classes, neutral utility colors, variables, and inline styling complicates a reliable multi-theme rollout.

3. **Global token declarations and cascade require a structured map.**  
   File: `src/index.css` (2,808 lines).  
   Reason: multiple token blocks, variant overrides, and compatibility selectors make broad CSS consolidation risky without selector/cascade analysis.

4. **No complete rendered visual baseline is available in this audit.**  
   Files/routes: all 24 registered destinations.  
   Reason: repository file access and CI metadata were available, but no local app runtime or screenshot artifact set was available to inspect. Visual before/after claims must remain NOT VERIFIED until captures are made at matching viewports.

### Medium

5. **Motion already exists but has multiple sources and timing conventions.**  
   Files: `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/styles/luxury-glass.css`, `src/components/fx/FeedbackFxOverlay.tsx`.  
   Reason: a coherent motion token layer and a contextual review are needed; indiscriminate animation additions would increase battery and GPU cost.

6. **Page-level overflow protection may hide local clipping.**  
   File: `src/index.css`.  
   Reason: `overflow-x: hidden` on root containers requires route-level inspection of tables, charts, floating menus, and wide data regions.

7. **Accessibility evidence is component-focused, not full-matrix evidence.**  
   Files: `src/components/ui/overlayA11y.ts`, its tests, and `src/components/ui/surfaceKit.test.tsx`.  
   Reason: focus primitives and semantic tests exist, but full contrast and route-state coverage have not been measured.

### Low

8. **No additional UI framework is justified.**  
   Files: `package.json`, `src/components/ui/index.ts`.  
   Reason: the existing stack already has the required styling, surface, form, icon, table, and motion capabilities. Additional dependencies would add risk without a demonstrated gap.

## 9. Preservation Guardrails

All implementation work must keep the following unchanged:

- Font files, font families, font sizes, font weights, line heights, and letter spacing.
- The Lucide icon set, icon artwork, icon size, and relative icon placement.
- Navigation labels, route identifiers, group ordering, menu ordering, descriptions, and all visible copy.
- Existing component semantics, callbacks, state transitions, focus behavior, modal lifecycle, dropdown actions, and form validation.
- Game formulas, market/economic values, balance ledgers, transaction flow, company accounting, achievements, progression, rivals, and career rules.
- API contracts, storage structure, save schema, migrations, authentication, persistence, and offline behavior.

Only presentation-layer tokens, colors, visual surfaces, non-semantic layout alignment/responsiveness, and carefully constrained motion may change.

## 10. Phase 1 Exit Gate

| Exit requirement | Status |
|---|---|
| Correct repository and main branch identified | PASS |
| Framework, styling, icon, and motion stack identified | PASS |
| Canonical route and module inventory collected | PASS |
| Shared UI primitives identified | PASS |
| Theme implementation and gaps identified | PASS |
| Major styling distribution risks identified | PASS |
| Baseline CI evidence reviewed | PASS |
| Local Git working tree inspected | NOT VERIFIED |
| Whole-route screenshot baseline inspected | NOT VERIFIED |
| Physical-device baseline inspected | NOT VERIFIED |

**Decision:** Phase 1 is complete for the available remote/static audit surface. The three NOT VERIFIED items remain explicit validation constraints and must not be silently promoted to PASS.

## 11. Next Phase

Phase 2 must finalize the semantic color/surface, spacing, radius, shadow, motion, responsive, and accessibility specification before any application source refactor begins. The proposed contract is recorded in [PHASE-2-PREMIUM-DESIGN-SYSTEM.md](./PHASE-2-PREMIUM-DESIGN-SYSTEM.md).
