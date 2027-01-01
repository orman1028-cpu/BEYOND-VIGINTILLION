# Obsidian / Gold — Module Consistency Implementation

**Project:** Beyond Vigintillion  
**Branch:** `ui/obsidian-gold-module-consistency`  
**Base:** `main`  
**Scope:** Visual theme consistency only. Gameplay, financial, save-data and progression logic are out of scope.

## Goals

- Make AMOLED Obsidian, Charcoal Noir, Light / Warm Porcelain, System and High Contrast use the same semantic color contract.
- Preserve the original Obsidian / Gold identity: Cinzel display headings, Manrope body text, JetBrains Mono financial values, solid surfaces and restrained 2px panel/control edges.
- Remove reliance on hard-coded neutral and gold text colors in module components.
- Keep status colors and domain-specific chart colors semantic rather than converting every colored value to gold.
- Avoid changing component data contracts, event handlers, financial calculations, state shape, save migrations or route behavior.

## Shared theme contract

| Purpose | Token |
|---|---|
| Canvas / surface / inset / raised | `--bg-canvas`, `--bg-surface`, `--bg-inset`, `--bg-elevated` |
| Primary / secondary / muted text | `--text-primary`, `--text-secondary`, `--text-muted` |
| Gold / bright gold / champagne | `--accent-gold`, `--accent-gold-bright`, `--accent-champagne` |
| Borders | `--border-subtle`, `--border-default`, `--border-gold` |
| Status | `--led-operational`, `--led-warning`, `--led-critical`, `--led-info` and matching background/border tokens |

## Implemented

### Theme foundation

- Corrected Light and High Contrast surface cascade so inset and raised variants keep their hierarchy.
- Added semantic mappings for legacy neutral/slate text classes and operational, warning, critical and information status classes.
- Preserved legible foregrounds in intentionally dark inset areas and mapped hard-coded legacy inset surfaces to theme tokens where the component was migrated.
- Standardized legacy border-white and translucent card treatment under the module root.
- Disabled inherited backdrop blur and normalized legacy card radius/shadow treatments in the app workspace.
- Added explicit High Contrast status palettes for dark and light appearances.

### Shared components

- `StatusLED` now uses semantic LED tokens for all status tones; removed the special fixed OKLCH operational color.
- `ModuleBanner` is explicitly a photographic dark surface in every theme, with fixed high-contrast foregrounds and semantic status colors.
- Updated Settings theme helper copy to describe all four theme choices.

### Module and subpanel token migration

The presentation-only migration covers:

- Dashboard and application shell compatibility.
- TXT Career and both profile / organization presentations through Executive Workspace.
- Freelance Market and Creator Economy.
- Business Empire, Corporate, Personal Banking and Capital Markets.
- Workforce Management and workforce enterprise panels.
- Operations, Industries, Global Strategy Lab, Infrastructure and World Map.
- Research, Upgrades, Expansion, Prestige, Achievements, Statistics and Leaderboard.
- Settings and PWA controls.
- Banking subpanels: Digital Banking, Interbank and Wallet Payments.
- Employment Letter entry modal.

Neutral text, gold accents, card surfaces and common borders were moved to semantic theme tokens. Status tones and chart/diagram category colors remain separate because they encode domain meaning.

## Preservation boundary

No edits were made to financial engine functions, ledgers, balances, transaction sequencing, payroll calculations, career progression, rival scoring, business valuation, save manager schema, storage keys, migrations, game tick logic or route resolution. Changes in feature components are restricted to presentation classes; no props, handlers or state transitions were changed.

## Verification

- Vercel Preview for the latest branch head: `READY`.
- Production build transformed 2,400 modules and completed successfully.
- Latest entry bundle: 644.55 kB minified / 168.79 kB gzip. Vite's existing >500 kB advisory remains.
- This build result verifies compilation/bundling, not visual correctness or runtime interaction.

## Acceptance still required

- Run TypeScript checks, unit tests and browser acceptance against this exact branch head.
- Capture and inspect all navigation modules in desktop and mobile viewports for AMOLED, Charcoal, Light, System and High Contrast.
- Check light-theme text contrast in status chips, chart labels, modal/drawer surfaces, form controls and nested dark surfaces.
- Verify keyboard focus, menu/dialog stacking, mobile horizontal overflow and PWA/offline behavior.
- Confirm no console/runtime errors and no regression to transaction, payroll, progression or save behavior.

Do not merge to production until the current-head CI and fresh visual acceptance evidence are available and reviewed.
