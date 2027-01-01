# Unified UI System — Phase 1

## Purpose

This document defines the shared visual and interaction contract for Beyond Vigintillion. It is presentation-only. It must not change simulation formulas, feature availability, route identifiers, action handlers, save serialization, or offline progression.

## Canonical component API

- `BvModuleFrame`: required boundary around the active routed module. Exposes `data-bv-module-root` and the stable module ID for global styling, diagnostics and UI tests.
- `BvCard` / `BvSurface`: reusable card and surface wrappers. Use variants `quiet`, `surface`, `inset`, `raised`, `feature`, `operational`, `warning` and `critical`.
- `BvSection`: semantic section header with icon-first identity, optional kicker, title, description and actions.
- `BvMetric`: KPI layout; icon, label, LED value and supporting detail.
- `BvListItem`: open compact row for entities, settings, records and progression ladders.
- `BvSurfaceGrid`: responsive layout for metrics and related cards.
- `BvButton`: canonical action button. `LuxuryButton` remains as a backward-compatible export of the same implementation.
- `TelemetryMetric`, `HudPanel`, `HudChartFrame`, `DataTable`, `DropdownMenu`, `ContextMenu`, `Tooltip` and `ToggleSwitch` remain adapters or specialized controls.

## Visual rules

1. Use the self-hosted Oxanium variable family for the technical display system and light weights for headings and labels.
2. Use a consistent Lucide stroke width of 1.45. Icon color remains semantic; default information and structural icons use the calibrated ice-blue token.
3. LED values use tabular numerals and a restrained optical highlight. Do not apply continuous glow or pulsing to ordinary metrics.
4. Surfaces use static smoked-obsidian fills, a one-pixel low-contrast rim, 12px radius and no heavy shadow.
5. Do not use page-wide particle fields, animated surface beams, SVG noise, cursor-following glare or nested backdrop blur on data panels. Gameplay feedback remains separate from background decoration.
6. Use 48px minimum touch targets for icon-only mobile shell controls. Compact inline actions may use the explicit XS/SM button sizes.
7. Keep dense tables and long records flat. Do not wrap every table row in another card.

## Migration and compatibility

The active routed module is wrapped in `BvModuleFrame`. Existing `bv-panel`, `sovereign-card`, `hud-panel`, `luxury-glass` and established Tailwind panel patterns are temporarily mapped to the same surface tokens by the compatibility layer in `src/index.css`.

New or substantially revised UI must use the canonical components rather than introducing another card class. Existing feature JSX can be migrated incrementally without changing its domain props, event handlers or state transitions. Remove legacy class adapters only after all remaining consumers have been migrated and verified.

## Verification

`src/components/ui/surfaceKit.test.tsx` verifies module boundaries, surface composition, responsive grid metadata and native button semantics. CI continues to run TypeScript, the complete domain/UI unit suite, production build and PWA checks.


## Responsive typography and control sizing (December 2026)

- Manrope is the interface font for body copy, labels, tables, fields and button labels.
- Oxanium remains reserved for page/section display headings, tabular technical values and LED telemetry.
- Smallest ordinary metadata is raised to approximately 11–12px CSS; primary labels to 12–13px; body copy to 14–15px.
- Page titles, section titles and large numeric values use fluid `clamp()` tokens rather than fixed viewport-independent sizes.
- BvButton sizes use 36/40/44/48px minimum heights for XS/SM/MD/LG. Raw actions with established `min-h-8` through `min-h-11` classes are normalized to the same scale.
- Header icon actions remain 48px; bottom navigation remains icon-first and keeps its own larger vertical tap area.
- Text/select controls use a 44px minimum height. Checkbox, radio and range controls retain native compact dimensions.
- At narrow viewports, text is allowed to wrap, navigation labels retain legibility, and controls can compress without creating horizontal overflow.
