# 03 — UI Interaction & Responsive QA Matrix

**Project:** Beyond Vigintillion  
**Status:** Acceptance specification; pending execution  
**Parent documents:** [01 — Audit](./01-GLOBAL-UI-INTERACTION-AND-FEEDBACK-AUDIT.md), [02 — Overlay & Feedback Specification](./02-GLOBAL-OVERLAY-AND-FEEDBACK-SYSTEM-SPEC.md)  
**Audit baseline:** `4968014532f6920b19e4e2f8b85b07953f05814b`

---

## 1. Purpose

Matriks ini menjadi acceptance gate untuk perbaikan popup dan interaksi global. Build sukses tidak cukup untuk menyatakan modal, notification, achievement, atau dropdown responsif. Hasil harus diperiksa pada browser dan perangkat yang relevan.

## 2. Viewport Matrix

| Profile | CSS viewport | Target |
|---|---:|---|
| Narrow mobile | 320 × 640 | Minimum supported width; long copy and action wrapping |
| Compact mobile | 360 × 800 | Common compact phone layout |
| Standard mobile | 390 × 844 | Primary mobile capture |
| Large mobile | 430 × 932 | Wider phone and dynamic viewport |
| Mobile landscape | 640 × 360 | Short-height landscape and keyboard pressure |
| Tablet portrait | 768 × 1024 | Intermediate layout |
| Desktop | 1440 × 900 | Standard desktop |
| Desktop wide | 1920 × 1080 | Maximum-width and alignment behavior |

Actual device testing should record browser, OS, device pixel ratio, viewport and visual viewport dimensions. CSS viewport simulation is not a substitute for Android PWA/iOS Safari testing.

## 3. Global Overlay Acceptance

For every blocking overlay:

- [ ] Overlay is rendered in the global portal layer, not beneath a card/grid or transformed routed module.
- [ ] Backdrop covers the available viewport.
- [ ] Dialog panel stays within visual viewport and safe-area.
- [ ] Content scrolls internally when taller than available height.
- [ ] Header/title and close/cancel actions remain reachable.
- [ ] Primary action is not hidden behind mobile bottom navigation or software keyboard.
- [ ] Background scrolling is blocked while modal is active and restored after close.
- [ ] Click/touch within dialog does not trigger backdrop dismissal.
- [ ] Backdrop dismissal follows explicit per-dialog policy.
- [ ] Only the topmost overlay handles Escape.
- [ ] Ctrl/Cmd+K cannot open Command Palette above a blocking modal.
- [ ] Focus enters the overlay, remains correctly managed, and returns to the opener.
- [ ] Screen reader receives a meaningful title and role.
- [ ] Theme colors, border, typography, focus ring, and buttons match the active source baseline.
- [ ] Reduced Motion disables decorative motion but does not hide or delay content.
- [ ] Repeated interaction cannot submit the same action twice.

## 4. Achievement, Milestone, and Event Concurrency Matrix

| Scenario | Stimulus | Expected result |
|---|---|---|
| Single achievement | One achievement enters state | One history record and one celebration |
| Multiple achievements | 2+ achievement IDs added in one transition | Every ID retained; queue presents all or a documented grouped summary |
| Multiple milestones | 2+ milestones added | Every milestone retained |
| Achievement + milestone | Both families added together | Both retained, no priority-based loss |
| Sector + achievement | Sector unlock and achievement together | Both notification records and celebrations retained |
| Research + achievement | Research complete and achievement together | Both retained |
| Sector + research + milestone | Three event families change together | All events retained and ordered deterministically |
| Multi-unlock transaction | Transaction returns 2+ unlock items | Every unlock receives an event record |
| Re-render without new event | Same state renders repeatedly | No duplicate event |
| Duplicate engine result | Same stable event ID received twice | One record/one celebration |
| Dismiss active banner | Player dismisses a banner | Only active presentation is dismissed; history remains |
| New event during active banner | Another event arrives before timeout | It appends to queue; does not replace active banner |
| Modal open during celebration | Blocking modal is open | Non-critical banner waits; modal remains topmost |
| App backgrounded | Document hidden before queued event is shown | Pending event not lost; behavior on resume is deterministic |
| Reload after notification | Player reloads after event | Persisted notification behavior matches documented retention contract |

**Blocking condition:** any newly detected achievement/milestone/unlock disappears without history record or explicit documented grouping is a release blocker.

## 5. Celebration Banner and FX Matrix

- [ ] Banner is horizontally centered at 320, 360, 390, 430 px.
- [ ] Banner does not exceed viewport width or safe-area.
- [ ] Long achievement titles wrap and remain readable.
- [ ] Long descriptions do not hide CTA or close action.
- [ ] CTA navigates to correct module and contextual entity.
- [ ] Dismiss button has adequate touch target.
- [ ] Banner never covers active modal's primary controls.
- [ ] Consecutive events display in defined queue order.
- [ ] Banner remains fully readable with animation disabled.
- [ ] FX particles/callouts remain within viewport.
- [ ] Callout placement accounts for actual content width, not only anchor point.
- [ ] Performance Mode and Reduced Motion suppress decorative FX without suppressing event records.
- [ ] No animation class is referenced without a loaded CSS definition or a tested motion implementation.
- [ ] Timers are cleaned up on unmount and do not dismiss a newer event accidentally.

## 6. Notification Center Matrix

- [ ] Drawer fits narrow mobile viewport.
- [ ] Header, filters, and actions do not overlap.
- [ ] Filter toolbar wraps, scrolls, or reflows deterministically.
- [ ] Notification list scrolls independently of toolbar.
- [ ] Empty state distinguishes no history from no results in current filter.
- [ ] Read/Unread count matches stored records.
- [ ] Opening a notification follows documented read-state behavior.
- [ ] Mark All Read updates badge immediately and persistently if persistence is enabled.
- [ ] Clear All uses Undo or contextual confirmation.
- [ ] Clearing notification presentation does not erase engine achievements, ledger, or domain history.
- [ ] Notification action navigates only to a valid route.
- [ ] Timestamp formatting is consistent with English UI.
- [ ] Long messages wrap and do not overflow.
- [x] Implementation: history is saved in the canonical GameState snapshot (schema v30), with 40-item retention and legacy-save default migration.
- [ ] Reload persistence verified in browser/PWA runtime.
- [ ] More than 40 events follow explicit bounded retention rules without accidental data loss.

## 7. Toast and Feedback Matrix

- [ ] Only one visible toast host is active.
- [ ] Success feedback follows a confirmed successful engine transition.
- [ ] Failed local save does not appear as fully persisted success.
- [ ] Warning/error tone matches actual result.
- [ ] Actionable toast button works and respects current route availability.
- [ ] Toast stack does not cover primary mobile actions or notification controls.
- [ ] Duplicate rapid events are deduplicated or coalesced appropriately.
- [ ] Toast disappearance does not remove durable notification history.
- [ ] Legacy unused toast state is not allowed to affect unrelated controls.

## 8. Dialog-Specific Matrix

| Component / flow | Required tests |
|---|---|
| Transaction Review | Before/after values, stale preview revalidation, double submit, save failure |
| Shop Purchase | Context-specific product, account, price, company co-investment, cancel path |
| Shop Service Cancellation | Non-refundable terms, remaining duration, stop behavior, cancel/keep |
| Prestige Ascension | Reset/retention explanation, responsive panel, confirmation once |
| Settings Permanent Reset | Exact data impact, backup warning, pending state, failure path |
| Executive Dismissal | Correct executive/role, preserved leadership history, native confirm removed |
| Workforce Termination | Selected employee identity, reason/reference, consequence and audit trail |
| Business Audit | Viewport positioning, long content, scroll, close, nested navigation |
| IVX Context Panel | Drawer viewport, content scroll, nested module, focus/close |
| Offline Report | Short viewport, tall report, scroll, claim/dismiss and clock rollback |
| Employment Letter | Long text, small viewport, scroll to Accept, no clipped actions |
| PWA Install/Uninstall/iOS Guide | Scroll/height, Escape, focus, platform prompt handoff |
| Product Tour | Every target exists at each breakpoint; spotlight recalculates after scroll/resize |

## 9. Guided Tour Matrix

| Step | Desktop target | Mobile target | Expected |
|---|---|---|---|
| Wealth Core | Wealth Core control | Wealth Core control | Spotlight fits control |
| Strategic Advisor | Advisor module | Advisor module | Scroll/measure succeeds |
| Workspace Bar | Workspace bar | Mobile header actions | Highlights actual mobile controls |
| Main Navigation | Desktop nav | Open mobile drawer navigation | Target exists and is visible |
| Wealth Milestone | Milestone area | Milestone area | Spotlight stays inside viewport |

For mobile Navigation step:
- The drawer must be open before measuring its navigation target.
- Target must be the active visible instance, not a hidden desktop copy.
- Spotlight is recalculated after drawer open, scroll, and resize.
- Next/Back does not leave stale spotlight geometry.
- Escape/Skip closes the tour and restores normal navigation state.

## 10. Dropdown, Combobox, Tooltip, and Popover Matrix

### Select / Combobox
- [ ] Trigger and popup use active design tokens.
- [ ] Popup appears above cards and is not clipped (native OS picker owns the option surface; app trigger uses the shared 44px theme contract).
- [ ] Popup flips above trigger when insufficient room below.
- [ ] Popup shifts horizontally inside viewport.
- [ ] Scroll/resize/orientation repositioning is stable.
- [ ] Arrow keys, Home/End, Enter/Space, Escape and typeahead/search work.
- [ ] Selected and disabled options are exposed correctly.
- [ ] Empty search result is understandable.
- [ ] Touch selection and close behavior work.
- [ ] Form state and serialized selected value remain unchanged after migration.

### Tooltip / InfoPopover
- [x] Source integration: shared portal, visual-viewport measurement, edge flip/clamp, Escape/outside-pointer arbitration.
- [ ] Pointer and keyboard focus behavior verified in browser/device runtime.
- [ ] Touch users can reach supplemental information.
- [ ] Tooltip content is not essential action instruction by itself.
- [x] Source integration: popup flips/shift/clamps at screen edges using the shared position helper.
- [x] Source integration: parent overflow/transform no longer clips the portal surface.
- [ ] Screen-edge behavior and clipping verified in browser/device runtime.
- [ ] Escape/outside click policy works.
- [ ] Popup does not cover the control the user must operate.
- [ ] Focus returns to trigger when applicable.

## 11. Language and Visual Consistency

- [ ] All application-authored UI copy is English.
- [ ] Labels, placeholders, option labels, validation, error, loading, empty state, notifications, and tooltip are included.
- [ ] Dynamic player-generated names/content remain unchanged.
- [ ] Fonts and surfaces follow the actual active source baseline.
- [ ] No component introduces a separate radius/border/shadow system.
- [ ] Theme and High Contrast variants remain legible.
- [ ] Focus, selected, disabled, warning, error, and success states are visually distinct.
- [ ] Browser-native select popup is not left as an uncontrolled branded UI surface where custom consistency is required.

## 12. Automation and Manual Test Requirements

Recommended automated coverage:
- Component tests for Dialog/AlertDialog primitives.
- Overlay stack tests: nested overlays, Escape, focus restoration, scroll lock.
- Event extractor tests for all simultaneous progression combinations.
- Queue tests: FIFO order, priority, dedupe, dismiss, pause/resume.
- Notification history tests: add, read, clear, retention, persistence/migration.
- Select/Combobox keyboard and selected-value tests.
- Responsive screenshot tests for critical viewports.
- Existing engine and save persistence tests must remain green.

Required manual coverage:
- Android Chrome browser.
- Installed Android PWA standalone mode.
- iOS Safari when supported product audience requires it.
- Desktop Chromium and a second browser engine where available.
- Keyboard-only navigation.
- Touch interactions and landscape rotation.
- Reduced Motion and Performance Mode.

Record exact commit SHA and test environment for each acceptance run.

## 13. Release Acceptance Gate

The overlay/feedback work may be declared complete only when:

1. All P0 findings are fixed and verified.
2. All P1 findings are fixed or have an explicit accepted exception with rationale.
3. Simultaneous progression-event tests prove no event loss or duplication.
4. No modal, drawer, popup, toast, or celebration is clipped at supported viewports.
5. Overlay stacking, keyboard, focus, scroll lock, and dismissal are correct.
6. All dropdown/select/combobox interactions are consistent and accessible.
7. English authored UI copy audit is complete.
8. Existing financial, gameplay, navigation, persistence, and offline tests pass.
9. TypeScript, production build, PWA verification, and relevant unit/browser suites pass.
10. Screenshot evidence is reviewed by a human; passing build alone is insufficient.

## 14. Test Result Record

Fill this section for each implementation candidate:

| Field | Value |
|---|---|
| Commit SHA | Pending |
| Branch | Pending |
| Browser / OS | Pending |
| Device / viewport | Pending |
| Theme / contrast mode | Pending |
| Motion mode | Pending |
| Automated test result | Pending |
| Manual visual QA | Pending |
| Known defects | Pending |
| Reviewer / decision | Pending |

No result should be marked PASS without evidence from the exact candidate commit.
