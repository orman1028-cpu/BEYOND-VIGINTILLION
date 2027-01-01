# IVX & Strategic AMOLED HUD Implementation Notes

## Scope & Hard Invariants
- **Read-only presentation layer**: No edits were made to simulation math, `BigNum`, economy formulas, `GameState`, `SerializedGameState`, save migration (`SAVE_SCHEMA_VERSION = 19`), or deep-link routes.
- **Preserved workforce compliance & payroll**: All Indonesian labor compliance, overtime orders, individual employee directory, timekeeping, and monthly payroll handlers in `src/engine/` and `src/components/WorkforceManagementView.tsx` remain intact.
- **Zero new heavy runtime dependencies**: Built purely on React 19, TypeScript, Tailwind CSS v4, and Lucide React.

## Implemented Architecture
- **Design Tokens (`src/index.css`)**: OLED AMOLED (`#030305`) & Charcoal (`#0c0d11`) themes, elevated/inset/overlay surfaces, semantic Status LED variables (`--led-operational`, `--led-warning`, `--led-critical`, `--led-info`, `--led-neutral`), selective `.hud-panel` / `.hud-brackets` geometry, and unified `:focus-visible` ring.
- **Shared FUI Primitives & Accessibility (`src/components/ui/`)**: `HudPanel`, `SurfacePanel`, `HudChartFrame`, `TelemetryMetric`, `StatusLED`, `HairlineDivider`, `DataTable`, `DropdownMenu`, `ContextMenu`, `Tooltip`/`InfoPopover`, `overlayA11y.ts` + `useOverlayFocus.ts` (focus trap, Escape dismissal, trigger focus restoration, `isEditableTarget` shortcut guard).
- **IVX Core (`src/ivx/`)**:
  - `types.ts` — Visual levels (`V0`–`V3`), provenance, confidence, stage/chain snapshots, module contracts, capability profiles, AI evidence context.
  - `capability.ts` — Maps `performanceMode`, `animationQuality`, `themeMode`, and `prefers-reduced-motion` to safe visual levels and motion flags.
  - `assetCatalog.ts` — Canonical catalog of existing bundled local images with explicit honesty notices.
  - `sceneRegistry.ts` — Visual contracts and honest data gaps across all **21 canonical modules** (with `operations` marked `pilot: true` and `settings` locked to calm `V0` form surfaces).
  - `adapters.ts` — Pure read-only domain visual adapters with zero mutation invariants and exact `BigNum` formatting.
  - `contextResolver.ts` — Read-only contextual evidence engine backed by existing deterministic `evaluateStrategicAdvice`, cleanly separating Facts, Calculations, Assumptions, Missing Data, and Advisory Proposals.
- **Shared IVX UI (`src/components/ivx/`)**: `IvxSceneFrame`, `IvxContextInspector`, `IvxAiContextPanel`.
- **Operations Pilot (`src/components/OperationsView.tsx`)**: Interactive 5-stage pipeline selection, selectable chain inspection with forwarded existing actions, seamless fallback to `SupplyChainPipelineDiagram`, representative asset honesty labeling, and Evidence drawer.
- **Dashboard & Priority Modules**: `DashboardView` (hero Wealth Core & Strategic Advisor Evidence drawer), `App.tsx` shell (overlay focus trapping, keyboard guards, LED toasts, rectilinear controls), `ModuleBanner`, `AppErrorBoundary`, `CapitalMarketsView`, and `WorkforceManagementView` shared token classes.

## Verification
- Automated tests: `src/components/ui/overlayA11y.test.ts` and `src/ivx/ivx.test.ts` registered in `package.json` `test` script alongside all existing engine/workforce tests.
