# Phase 2 — Premium Living Design System Specification

**Project:** Beyond Vigintillion  
**Baseline:** `main` at `23670983140c6c16206edf95ddfc9ed61257aec4`  
**Specification date:** 2026-12-27  
**Working branch:** `feat/premium-living-ui-refinement`  
**Status:** Design specification recorded; application implementation has not started.

This specification is derived from the Phase 1 repository audit. It is a visual contract for subsequent implementation. It does not authorize gameplay, data, navigation, typography, icon, or business-rule changes.

## 1. Design Direction

**Product identity:** premium interactive economic universe.  
**Visual language:** institutional financial intelligence + private-banking restraint + corporate simulation.  
**Primary identity:** Dark & Gold.  
**Theme set:** System, AMOLED Obsidian, Charcoal Noir, and a complete Warm Porcelain Light theme.

The desired experience is composed, legible, information-dense, and responsive. It should feel active through truthful interface feedback and state transitions, not perpetual movement or fabricated data.

Avoid generic SaaS cards, heavy neon, excessive glass blur, gold-on-every-surface, and decorative effects that compete with financial information.

## 2. Non-Negotiable Preservation Contract

The following are invariant across all phases:

1. Do not change font files, font family, font size, font weight, line height, letter spacing, text rendering, or typographic hierarchy.
2. Do not change the icon library, icon artwork, icon dimensions, SVG paths, or relative icon placement.
3. Do not change route identifiers, menu labels, visible text, navigation order, group order, navigation hierarchy, or copy.
4. Do not change features, gameplay rules, economic formulas, prices, balances, transaction behavior, simulation timing, progression, or competitive logic.
5. Do not change API contracts, database structures, persistence structures, save schema, migrations, authentication, authorization, or state ownership.
6. Do not change button callbacks, form validation, keyboard behavior, modal/dropdown semantics, focus handling, or existing feedback mechanisms.
7. Do not hide information or features to make a page appear cleaner.
8. Do not add fake financial movement, transaction activity, chart movement, market status, or loading work.

Allowed scope: semantic color and surface tokens, presentation-only CSS, visual state styling, restrained animation of existing UI state changes, and responsive layout correction that preserves information and interaction.

## 3. Theme Architecture

### 3.1 Theme mode contract

The current `GameSettings.themeMode` field is the existing preference channel. Extend its accepted values additively:

```ts
type ThemeMode = 'system' | 'amoled' | 'charcoal' | 'light';
```

Compatibility rules:

- Keep `amoled` and `charcoal` as valid values. Existing saves using either must continue to render the same selected theme.
- `system` resolves to AMOLED Obsidian when the OS preference is dark and Warm Porcelain when the OS preference is light.
- `light` is an explicit manual override; `amoled` and `charcoal` remain explicit dark overrides.
- New-game/default settings may default to `system`, as required by the product brief. Existing saved values must take precedence over that default.
- Reuse the existing `themeMode` setting. Do not add a second theme store, parallel preference object, balance state, or save field.
- A theme-mode enum extension is a presentation preference change, not a game economy change. Do not increment the save schema version solely for these additional values.
- Verify deserialization and default merging against legacy saves before release. Invalid/unknown persisted theme values must fall back safely without altering other saved data.
- Keep the existing High Contrast preference independent and composable with every theme.
- Preserve the existing High/Reduced animation preference.

The settings screen may append System and Light options while retaining the existing AMOLED Obsidian and Charcoal Noir options, their current labels, and their existing behavior. Do not rename current options.

### 3.2 Effective theme resolution

Use one effective-theme resolver:

| Stored preference | Effective theme |
|---|---|
| `system` + OS dark | AMOLED Obsidian |
| `system` + OS light | Warm Porcelain |
| `amoled` | AMOLED Obsidian |
| `charcoal` | Charcoal Noir |
| `light` | Warm Porcelain |

The resolver must subscribe to `matchMedia('(prefers-color-scheme: dark)')` changes while System is selected, and remove the listener during cleanup.

Avoid a theme flash:
- Resolve/apply the effective root class before the browser paints the application after the initial game state is loaded (prefer a carefully verified layout-phase synchronization).
- Keep the Tailwind `dark` variant active only for effective dark themes. The existing custom variant is `&:where(.dark, .dark *)`; leaving `.dark` on the root in Light mode would incorrectly retain dark utility styles.
- Update the browser/PWA theme-color metadata to match the effective theme without changing application content.
- Preserve `prefers-reduced-motion` behavior and High Contrast regardless of theme.
- Ensure system changes do not override an explicit manual selection.

Theme state and all actual game state must remain separate: switching the theme cannot dispatch gameplay commands, recalculate the economy, mutate ledgers, or change save progression.

## 4. Semantic Color Tokens

The values below are starting palette targets. They are not a declaration that every foreground/background pairing has passed the final WCAG audit. Validate actual rendered pairs and component states after implementation.

### 4.1 Dark — AMOLED Obsidian

| Semantic token | Target |
|---|---|
| `--bg-canvas` | `#05070A` |
| `--bg-inset` | `#090D12` |
| `--bg-surface` | `#0D131A` |
| `--surface-secondary` | `#121A23` |
| `--bg-elevated` | `#1B2530` |
| `--surface-floating` | `#202C38` |
| `--text-primary` | `#F1F3F6` |
| `--text-secondary` | `#AEB8C4` |
| `--text-muted` | `#8491A0` |
| `--accent-gold` | `#C9A85F` |
| `--accent-gold-hover` | `#D9BC77` |
| `--accent-gold-active` | `#A98743` |
| `--accent-gold-soft` | `#A98A52` |
| `--focus-ring` | `#D9BC77` |
| `--overlay` | `rgba(3, 6, 10, 0.76)` |

Status foreground targets on dark surfaces:
- Success: `#56C596`
- Warning: `#E2B65A`
- Danger: `#EF8585`
- Information: `#80C3E0`

### 4.2 Dark — Charcoal Noir

Charcoal remains a distinct, less absolute dark surface set. It must not collapse into the AMOLED theme.

| Semantic token | Target |
|---|---|
| `--bg-canvas` | `#11151B` |
| `--bg-inset` | `#171D25` |
| `--bg-surface` | `#1D2530` |
| `--surface-secondary` | `#252F3B` |
| `--bg-elevated` | `#303B48` |
| `--surface-floating` | `#394656` |

Text and status roles should maintain the same semantic mapping as AMOLED, with actual contrast checked against each Charcoal surface. Use the existing theme selector and surface overrides as migration references.

### 4.3 Light — Warm Porcelain

| Semantic token | Target |
|---|---|
| `--bg-canvas` | `#F4F1E8` |
| `--bg-inset` | `#EAE6DD` |
| `--bg-surface` | `#FFFEFA` |
| `--surface-secondary` | `#F8F5ED` |
| `--bg-elevated` | `#FFFFFF` |
| `--surface-floating` | `#FFFFFF` |
| `--text-primary` | `#252A31` |
| `--text-secondary` | `#555E69` |
| `--text-muted` | `#626B76` |
| `--accent-gold` | `#8A6428` |
| `--accent-gold-hover` | `#76531F` |
| `--accent-gold-active` | `#68491B` |
| `--accent-gold-soft` | `#A1844D` |
| `--focus-ring` | `#76531F` |
| `--overlay` | `rgba(25, 28, 33, 0.42)` |

Status foreground targets on white/light surfaces:
- Success: `#1F704D`
- Warning: `#855B15`
- Danger: `#A33E3E`
- Information: `#2C6483`

Light mode is an independent surface and contrast design. Do not implement it by applying `filter: invert()` or mechanically swapping black and white.

### 4.4 Existing token compatibility

Preserve the meaning and continue supporting current aliases during migration:

- `--bg-canvas`, `--bg-inset`, `--bg-surface`, `--bg-elevated`, `--bg-overlay`.
- `--glass-surface`.
- `--text-primary`, `--text-secondary`, `--text-muted`.
- `--accent-gold`, `--accent-gold-bright`, `--accent-gold-soft`, `--accent-champagne`.
- `--focus-ring`.
- Existing `--led-*`, `--border-*`, and `--shadow-luxury-*` variables.

New semantic aliases may be introduced for missing roles, such as `--surface-secondary`, `--surface-interactive`, `--surface-floating`, `--accent-gold-hover`, `--accent-gold-active`, and semantic status foreground/background/border tokens.

Do not globally rename/remove legacy tokens in one pass. Map each alias to the intended canonical token by theme and preserve any deliberate variant behavior.

### 4.5 Contrast gates

Target WCAG 2.2 AA:
- Normal text: at least 4.5:1.
- Large text: at least 3:1.
- Essential component boundaries and graphical controls: at least 3:1 where the WCAG non-text contrast criterion applies.

Measure actual foreground/background pairs, including muted labels, disabled controls, placeholders, chart labels, tooltips, selected/hover/focus states, and High Contrast. Do not infer a PASS from the token hex values alone.

The initial text palette was checked against its base surface targets as a preliminary calculation. That check does not cover Charcoal, transparency/blur compositing, images, gradients, overlays, or component-specific surfaces. Final route-level contrast remains NOT VERIFIED until rendered testing.

## 5. Surface Hierarchy

Use the same five semantic elevation levels in both themes, but calibrate their colors and shadow behavior independently.

| Level | Role | Visual treatment |
|---|---|---|
| 1 — Base Layer | Application canvas | Quiet background tone and low-intensity ambient lighting |
| 2 — Primary Surface | Main workspace and content area | Clear separation from canvas, restrained border |
| 3 — Secondary Surface | Related information groups and subpanels | Slightly distinct tone; avoid wrapping every item in a card |
| 4 — Interactive Surface | Buttons, inputs, selects, tabs, clickable rows | Distinct hover, active, focus, disabled states |
| 5 — Floating Surface | Dialogs, popovers, dropdowns, tooltips | Highest elevation, clear backdrop, viewport-safe placement |

Use the existing surface primitives as the first migration target. Avoid stacked blur-on-blur. Keep dense data tables and charts readable and avoid unnecessary frosted glass behind them.

## 6. Spacing Tokens

Use a four-pixel base scale. Map existing spacing to these values where appropriate; do not change text size or information hierarchy.

| Token | Value |
|---|---:|
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-5` | 20px |
| `--space-6` | 24px |
| `--space-8` | 32px |
| `--space-10` | 40px |
| `--space-12` | 48px |
| `--space-16` | 64px |

Spacing adoption is incremental. Do not globally replace Tailwind utilities where doing so would alter a component's functional hit area or information layout unexpectedly.

## 7. Radius Tokens

| Token | Value | Intended use |
|---|---:|---|
| `--radius-sm` | 4px | Compact controls, chips, small fields |
| `--radius-md` | 8px | Standard controls and compact surfaces |
| `--radius-lg` | 12px | Panels and normal cards |
| `--radius-xl` | 16px | Major feature surfaces and selected hero regions |

This is a semantic mapping, not an instruction to force all current elements to the same radius. Preserve intentional architectural/chamfered treatments where they are part of a component identity.

## 8. Shadow Tokens

| Token | Role |
|---|---|
| `--shadow-surface` | Low-elevation primary surfaces |
| `--shadow-card` | Standard raised cards |
| `--shadow-elevated` | Prominent panels and menus |
| `--shadow-modal` | Dialogs and floating overlays |
| `--shadow-ambient` | Very low-intensity environmental glow |
| `--shadow-focus` | Focus ring companion; never a substitute for a visible outline |

Dark theme shadows should emphasize edge separation and subtle inset highlights. Light theme shadows should use neutral, low-opacity depth rather than broad black shadows. Gold glow is reserved for meaningful primary emphasis and must not be applied to every panel.

## 9. Motion Tokens and Living Interface Rules

### 9.1 Timing contract

| Motion token | Duration | Use |
|---|---:|---|
| `--motion-micro` | 150ms | Press, hover, focus, small state feedback |
| `--motion-standard` | 200ms | Buttons, navigation, tabs, simple controls |
| `--motion-component` | 240ms | Menus, panels, overlays and component state |
| `--motion-entry` | 280ms | Restrained entrance where orientation improves |

Preferred easing: `cubic-bezier(0.22, 1, 0.36, 1)`. Use transform and opacity where possible. Keep existing motion behavior and reduced-motion support; avoid introducing a new animation framework.

### 9.2 Permitted Living Interface behavior

- Apply hover, pressed, focus-visible, disabled, selected, and loading visual states to controls that already support those states.
- Animate a financial value only when the authoritative state value changes. The displayed terminal value must exactly equal the source value.
- Animate chart series only in response to actual series changes. Preserve data points, labels, formulas, legends, tooltips, and selection behavior.
- Use existing progress and status state as the animation trigger.
- Prefer one-time state transitions over infinite animation.
- Do not fabricate activity, balances, transactions, market ticks, loading duration, success states, or progress.

### 9.3 Reduced motion and performance

- Respect both the existing application animation preference and OS `prefers-reduced-motion`.
- When reduced motion is active, remove decorative motion and reduce transforms while retaining essential state feedback.
- Do not run continuous effects solely to make a static screen appear active.
- Avoid layout-triggering animation loops, unnecessary filters, high-frequency number updates, and background animations that consume mobile battery.
- Test state transitions when tabs change, overlays open/close, and the application enters or exits offline state.

## 10. Component Visual Standards

All changes below are presentational and must preserve existing props, handlers, data, text, and semantics.

| Component family | Visual refinement scope | Preservation requirement |
|---|---|---|
| Buttons | Shared surface, border, hover/active/focus/disabled/loading states | Same action, variant meaning, icon placement and text |
| Inputs/forms | Theme-aware field surfaces, borders, focus, placeholder and validation contrast | Same fields, values, validation and submit behavior |
| Cards/panels | Semantic surface elevation, selective border/shadow, whitespace | No information removal or content reordering |
| Tables | Header/row separation, numeric alignment, focus/hover, scroll affordance | All columns, sort, export, virtualization and records retained |
| Navigation | Clear active/inactive/focus states, balanced surfaces | All 24 routes, icons, labels, group/child ordering unchanged |
| Modals/dialogs | Floating elevation, backdrop, transition and viewport fit | Focus trap/restore, keyboard behavior, callback semantics intact |
| Dropdowns/popovers | Clear open state, safe viewport positioning, elevation | Same options, anchors, keyboard controls and actions |
| Badges/status | Semantic success/warning/danger/info palette | State meaning and accompanying text unchanged |
| Charts | Theme-aware grid, axis, tooltip, series contrast and selected data | No change to chart data, formula, series, legend or interaction |
| Empty/loading/error | Consistent presentation using existing states | Existing state trigger and copy retained |

Avoid turning every section into an identical card. Use open sections, dividers, and whitespace when they communicate hierarchy better.

## 11. Module-Specific Visual Character

The design system is shared, but the presentation emphasis can vary by actual module.

- **Financial:** clear numeric scanning, restrained primary balance emphasis, transaction rows and statements suited to comparison.
- **Corporate:** enterprise treasury and operating information, clear separation among corporate financial measures, treasury, debt, and operating status.
- **Markets/economy:** analytical grid and data hierarchy; market colors must preserve their existing semantic meaning and must not imply a new signal.
- **Career/workforce:** visible existing job, schedule, attendance, leave, and progression states without adding new status or gameplay mechanics.
- **Empire/operations/industries:** emphasize relationships and operational grouping without hiding data or changing the existing progression structure.
- **Achievements/progression:** show only the existing progress, milestone, rank, and achievement state.
- **World Map/Global Strategy Lab:** preserve geospatial/category color meaning and dense information; theme-aware controls must remain legible.
- **Settings:** preserve all existing settings, current labels, and actions while adding only the two theme choices required by the specification.

No module is authorized to gain a new feature from this visual task.

## 12. Responsive Rules and Validation Matrix

Keep the app's current breakpoint system unless the route audit demonstrates a concrete failure.

Target viewport set for visual verification:

| Class | Viewport |
|---|---|
| Small mobile | 320 × 740 |
| Standard mobile | 390 × 844 |
| Large mobile | 430 × 932 |
| Tablet | 768 × 1024 |
| Laptop | 1280 × 800 |
| Desktop | 1440 × 900 |
| Wide desktop | 1920 × 1080 |

Responsive invariants:

- No unintended page-level horizontal overflow or clipped content.
- Preserve all table data; use a clear table-level horizontal scroll container when the full column set cannot fit.
- Maintain readable chart axes, tooltip placement, and interactive controls.
- Keep dialogs and dropdowns within the viewport and safe areas.
- Keep navigation from covering the active work area.
- Avoid extremely wide content columns; retain readable max-widths already aligned with module behavior.
- Make touch targets usable through control padding/hit area without resizing existing icons.
- Do not reorder navigation or change information hierarchy to achieve a mobile layout.

This matrix defines required future tests. It is not a claim that these viewports have already passed.

## 13. Accessibility Contract

- Preserve native semantic elements, existing ARIA attributes, labels, and keyboard support.
- Do not rely on color alone to identify financial or workflow states; preserve existing text/icon explanations.
- Maintain visible focus indicators in both themes and all High Contrast combinations.
- Check text and non-text contrast against rendered composited surfaces.
- Respect reduced motion.
- Validate touch target and overlay focus behavior after responsive changes.
- Validate status indicators, muted text, disabled controls, placeholders, charts, and map overlays separately.
- Do not weaken or remove existing accessibility behavior to achieve a visual effect.

## 14. Implementation Sequence and Exit Gates

| Phase | Scope | Exit condition |
|---|---|---|
| 1 — Audit | Repository, routes, existing style, theme, baseline and risks | Static inventory complete; untestable items disclosed |
| 2 — Design system | Token contract, theme mapping, component, responsive, motion and accessibility rules | This document accepted as the implementation baseline |
| 3 — Global implementation | Root theme resolver, root canvas, tokens, shared controls, surfaces, navigation and overlays | Shared primitives use tokens; existing UI tests and relevant route checks pass |
| 4 — Module refinement | All 24 routes and their forms/tables/charts/dialogs | Every registered route has a visual checklist and reviewed result |
| 5 — Living interface | Contextual motion, real state transitions, existing progress/financial feedback | No fabricated data; reduced motion and performance checks pass |
| 6 — Responsive/theme validation | System, AMOLED, Charcoal, Light, High Contrast, mobile to wide desktop | Every target combination is tested or marked NOT VERIFIED |
| 7 — Regression/visual audit | Behavior, typography, icons, data, save/load, screenshots, build/tests | Evidence-backed acceptance report complete |

Do not begin the next phase when its preceding exit gate has not been met. No phase is accepted solely because code compiles.

## 15. Required Evidence

Capture before/after screenshots at matching dimensions for at least:

- Dashboard in AMOLED, Charcoal, and Light.
- Personal Banking in AMOLED and Light.
- TXT Career in AMOLED and Light.
- Corporate in AMOLED and Light.
- Workforce Management in AMOLED and Light.
- Main navigation on standard mobile.
- Representative dense table, chart, modal/dropdown, empty, loading, and error states.

Also record:
- Typecheck, lint, unit tests, production build, PWA verification, and browser acceptance.
- Keyboard and reduced-motion results.
- Contrast measurements for representative text and component pairs.
- Console errors and page overflow checks.
- Confirmation that typography, icon metrics, routes, UI copy, gameplay, data, API, and save/load are unchanged.

If screenshot capture or a physical-device test is unavailable, state NOT VERIFIED.

## 16. Phase 2 Exit Gate

| Requirement | Status |
|---|---|
| Theme architecture defined from existing `themeMode` setting | PASS |
| Existing theme values and High Contrast compatibility specified | PASS |
| Semantic palettes for AMOLED, Charcoal, and Light specified | PASS |
| Surface, spacing, radius, shadow and motion tokens defined | PASS |
| Component preservation standards defined | PASS |
| Responsive target viewports specified | PASS |
| Accessibility and reduced-motion gates specified | PASS |
| Implementation and evidence gates specified | PASS |
| Rendered contrast audit | NOT VERIFIED |
| Visual implementation in browser | NOT VERIFIED |

**Decision:** Phase 2 design specification is complete. It is ready to serve as the implementation baseline. The application source remains unchanged at this point; all runtime visual claims are deferred to Phases 3–7.
