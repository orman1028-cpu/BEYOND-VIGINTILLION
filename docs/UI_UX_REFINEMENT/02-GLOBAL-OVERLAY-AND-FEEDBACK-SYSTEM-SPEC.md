# 02 — Global Overlay & Feedback System Specification

**Project:** Beyond Vigintillion  
**Status:** Normative target architecture; partially implemented in phases 1 and 2. Remaining scope is tracked in the implementation reports.  
**Parent audit:** [01 — Global UI Interaction & Feedback Audit](./01-GLOBAL-UI-INTERACTION-AND-FEEDBACK-AUDIT.md)  
**Baseline:** `main` at `4968014532f6920b19e4e2f8b85b07953f05814b`

---

## 1. Purpose

Dokumen ini menetapkan arsitektur target untuk popup, dialog, menu, dropdown, tooltip, celebration, toast, dan notification lifecycle.

Sasarannya adalah satu sistem interaksi lintas-modul yang:
- Kontekstual dan muncul hanya ketika diperlukan.
- Menggunakan visual baseline yang sudah aktif.
- Konsisten berbahasa Inggris.
- Responsif pada mobile, tablet, dan desktop.
- Tidak terpotong oleh card, grid, overflow, transform, atau stacking context.
- Menampilkan setiap event penting tanpa kehilangan atau menggandakan event.
- Mempertahankan hasil engine, financial integrity, save state, serta navigation behavior.

Ini merupakan spesifikasi tujuan, bukan klaim bahwa sistem tersebut sudah tersedia.

## 2. Non-Negotiable Principles

1. **Context before confirmation.** Dialog harus menjelaskan keputusan spesifik, bukan menampilkan “Are you sure?” generik.
2. **No arbitrary popups.** Jangan membuka popup untuk navigasi, filter, expand/collapse, atau perubahan ringan yang reversible.
3. **One global overlay owner.** Semua modal/dialog global menggunakan satu host dan stack.
4. **Portal for viewport overlays.** Global overlays dirender ke portal root di bawah `document.body`, di luar animated module tree.
5. **One event, multiple consumers.** Achievement atau transaction event menghasilkan satu domain event yang dapat diteruskan ke notification history dan celebration queue.
6. **No lost events.** Event yang diterima harus diproses, dideduplikasi, atau ditandai gagal secara eksplisit—tidak boleh hilang akibat state overwrite.
7. **Visual baseline follows active source.** Jangan memperkenalkan font, radius, surface, atau efek yang berbeda tanpa keputusan desain terpisah.
8. **English interface copy.** Semua authored UI copy menggunakan bahasa Inggris.
9. **Engine remains authoritative.** UI tidak boleh menyatakan sukses sebelum engine dan persistence mengonfirmasi hasil.
10. **Accessibility is functional.** Keyboard, touch, focus, screen-reader semantics, contrast, dan reduced motion termasuk acceptance, bukan tambahan opsional.

## 3. Global Overlay Architecture

### 3.1 Component model

Target logical structure:

```text
Application Shell
├── Routed Module Tree
│   └── Module Content
├── Feedback Layer
│   ├── Toast Host
│   ├── Celebration Queue Host
│   └── Non-blocking Callouts
└── Global Overlay Host (Portal)
    ├── Modal / Alert Dialog
    ├── Transaction Review
    ├── Drawer
    ├── Command Palette
    ├── Select / Combobox Popup
    ├── Context Menu
    ├── Info Popover
    └── Tooltip Layer
```

Global overlay host harus berada di luar `motion.div` routed module wrapper. Portal harus tetap mendapatkan theme context, token CSS, direction/locale context yang memang digunakan aplikasi, serta shared event handlers yang dibutuhkan.

### 3.2 Overlay manager responsibilities

Satu manager/provider bertanggung jawab atas:

- Register/unregister overlay.
- Stack order dan topmost overlay.
- Scroll lock untuk blocking modal.
- Background inertness saat modal blocking aktif.
- Focus capture, initial focus, focus trap, dan restore focus.
- Escape handling untuk topmost dismissible overlay.
- Backdrop dismissal policy per overlay.
- Body scroll restoration ketika overlay terakhir ditutup.
- Prevent duplicate open / duplicate submission.
- Viewport sizing, safe-area, dan responsive placement.
- Interaction suppression di layer bawah.

Jangan membuat setiap modal memiliki implementasi focus/keyboard yang berbeda jika perilakunya dapat dibagi menjadi satu primitive.

### 3.3 Overlay types

| Type | Role | Blocking? | Example |
|---|---|---:|---|
| Confirm Dialog | `dialog` | Yes | Cancel contract, dismiss executive |
| Destructive Alert | `alertdialog` | Yes | Permanent reset, destructive removal |
| Transaction Review | `dialog` | Yes | Purchase, acquisition, capital allocation |
| Drawer | `dialog` | Yes while open | Notification Center, Field Manual |
| Command Palette | `dialog` | Yes | Quick Jump |
| Select / Combobox Popup | `listbox` / combobox pattern | No | Bank account selector |
| Action Menu | `menu` | No | More Actions |
| Context Menu | `menu` | No | Contextual entity actions |
| Info Popover | non-modal dialog/popover pattern | No | Explain metric |
| Tooltip | `tooltip` | No | Short supplemental label |
| Toast | status/alert region | No | Saved, action failed |
| Celebration Banner | `status` | No | Achievement unlocked |

Non-modal floating layers should not trap the entire page focus. Blocking dialogs must isolate background interaction.

### 3.4 Layer scale

Define one tokenized layer scale in the active application CSS. Exact values may be tuned during implementation, but ownership order must be stable.

Recommended semantic order:

| Layer token | Relative order | Purpose |
|---|---:|---|
| app-content | 0 | Routed application content |
| navigation-shell | 10 | Header/sidebar/bottom navigation |
| floating-controls | 20 | Scroll-to-top and shell controls |
| floating-menu | 30 | Action menus and context menus |
| tooltip-popover | 40 | Non-blocking informational surfaces |
| toast-feedback | 50 | Sonner/toast host |
| celebration-feedback | 55 | Non-blocking unlock banner and FX content |
| overlay-backdrop | 60 | Blocking overlay backdrop |
| overlay-panel | 61+ | Dialog/drawer; stack index assigned by manager |

The active stack, not arbitrary component-specific z-index values, decides which blocking overlay is on top. A celebration must never obscure the active modal's primary controls.

## 4. Contextual Confirmation Rules

### 4.1 Decision matrix

| Action class | Interaction | Required information |
|---|---|---|
| Navigation, filter, tab switch | Immediate | Active state feedback |
| Expand/collapse, sorting | Immediate | Updated state |
| Reversible preference | Immediate or inline | Current value and Undo/reset path if useful |
| Low-risk reversible action | Immediate with feedback | Result and Undo where supported |
| Material purchase/transaction | Transaction Review | Entity, amount, funding source, before/after balance, costs, benefits, risk |
| Cancel prepaid service | Confirm Dialog | Service, immediate effect, refund policy, remaining term |
| Cancel contract / release escrow | Confirm Dialog or workflow review | Contract parties, current status, funds held/released, consequences |
| Employee termination | Confirm Dialog | Employee identity, role, effective impact, preserved records, required reference |
| Executive dismissal | Confirm Dialog | Executive, appointment/role, leadership-history consequence |
| Close bank/account or revoke entitlement | Confirm Dialog | Account/entitlement, effects, pending obligations |
| Irreversible reset/delete | Destructive Alert | Exact scope, permanence, backup/recovery implication |
| Engine/persistence rejection | Error feedback | Actual rejection, state retained/not committed, next step |

The matrix is risk based. Do not automatically confirm every action.

### 4.2 Dialog content contract

A contextual confirmation should include:

1. **Title:** specific verb + object, e.g. `Terminate Employee`.
2. **Entity:** name, role, account, contract, product, or save scope.
3. **Consequence:** what changes immediately.
4. **Financial impact:** amount, source, refund/non-refund, or before/after metrics if relevant.
5. **Reversibility:** whether the action can be undone.
6. **Record preservation:** what history, ledger, or audit record remains.
7. **Actions:** explicit action label and safe cancellation.

Button labels:
- Use specific verbs such as `Cancel Service`, `Close Account`, `Terminate Employee`, `Erase Save Data`.
- Avoid `Yes`, `OK`, or `Confirm` when the action can be named.
- Cancellation/dismissal must not accidentally execute the primary action.

### 4.3 Transaction review

Reuse the existing App-level transaction review behavior where the action is already routed through it. Do not create a separate payment or ledger confirmation system per module.

Transaction review must:
- Show pre-action and projected post-action financial metrics.
- Distinguish cash movement from profit.
- Revalidate current engine state at confirmation time.
- Reject stale previews without committing.
- Disable duplicate submission while in flight.
- Show committed state only after engine and save result are known.
- Preserve canonical payment/quote/validation/fulfillment contracts.

## 5. Achievement & Progression Event Pipeline

### 5.1 Separate domain events from presentation

Domain event flow:

```text
Engine State Transition
        |
        v
Progression/Event Extractor
        |
        v
Stable Event IDs + Deduplication
        |
        +------------------------------+
        |                              |
        v                              v
Notification History             Celebration Queue
        |                              |
        v                              v
Notification Center              One Active Banner
```

A domain event should be produced once. Multiple presentation consumers may subscribe to it. Do not call different mutation/notification paths that create duplicate records for the same achievement.

### 5.2 Event categories

Keep domain event identity explicit. Suggested categories:

- `achievement_unlocked`
- `wealth_milestone_reached`
- `sector_unlocked`
- `research_completed`
- `module_unlocked`
- `transaction_completed`
- `contract_status_changed`
- `career_rank_changed`
- `system_save_warning`
- `system_storage_error`

Notification Center presentation categories may remain broader (Economy, Milestones, System), provided the underlying event ID/type is stable enough for dedupe and action routing.

### 5.3 Event identity and idempotency

Examples of deterministic event IDs:

- `achievement:<achievementId>`
- `milestone:<milestoneId>:<cycleId>`
- `sector-unlocked:<sectorId>`
- `research-completed:<researchId>`
- `transaction:<transactionId>:unlock:<unlockId>`

Use IDs grounded in domain state or transaction result. Do not use timestamps alone as the only dedupe key.

### 5.4 Queue policy

- Extract **all** deltas first. Do not return early after the first event family.
- Enqueue every newly detected achievement, milestone, sector unlock, research completion, and unlock result.
- Never process only array index zero when the domain result contains multiple valid events.
- Apply a deterministic presentation order. Recommended default: critical system warning, transaction consequence, sector/module unlock, research completion, achievement, wealth milestone, routine success.
- When multiple events are related, they may be summarized as a group, but the full event details must remain available in Notification Center.
- Display one celebration banner at a time.
- New events append to the queue; they do not replace the active banner.
- Dismissal skips only the active presentation, not the durable history record.
- A queue item is removed only after it is displayed/dismissed according to the queue policy; it must not be lost on a React render.
- Pause/preserve queue progression when the document is hidden. Resume when visible, or persist pending critical events in the canonical save if product behavior requires cross-session delivery.
- When a blocking modal is open, defer non-critical celebrations. Critical save/security failures may use the blocking dialog channel.
- Dedupe by event ID so repeated renders do not re-enqueue the same transition.

### 5.5 Celebration banner

Requirements:
- Centered within the safe viewport.
- Top offset respects mobile safe-area and fixed header.
- Width never exceeds available viewport.
- Text can wrap; do not truncate achievement title/description as the only presentation.
- CTA targets the correct module and optional sector/research entity.
- Dismiss button remains reachable with minimum 44px touch area.
- Does not cover modal primary action or mobile navigation.
- Uses Reduced Motion / Performance Mode settings.
- Content remains visible when animation is disabled.
- Auto-dismiss duration must be long enough for reading; queue advances only after dismissal or timeout.
- A long queue must not become an endless stack of toasts; use a compact grouped summary where appropriate while preserving individual history entries.

## 6. Notification History & Toast Contract

### 6.1 Durable record vs transient feedback

| Channel | Purpose | Lifetime |
|---|---|---|
| Notification history | Audit-like player-facing event record | Persists according to retention policy |
| Toast | Immediate acknowledgement of a completed/rejected action | Short-lived |
| Celebration | High-salience progression feedback | Queue-driven |
| Progress indicator | Pending asynchronous work | Until settled |
| Inline validation | Local form error/field guidance | Until corrected/dismissed |

Do not render the same success message through multiple visible toast systems. Keep one visible toast host. Notification history remains independent.

### 6.2 Notification data contract

Recommended record fields:

- Stable `id`.
- Domain `eventType` and `category`.
- English `title` and `message`.
- Tone/severity.
- Timestamp with explicit format/display policy.
- Read/unread state.
- Optional navigation/action payload using canonical navigation IDs.
- Optional entity reference or event metadata.
- Dedupe key / source event reference.

Do not store rendered JSX, callbacks, or unserializable objects in notification history.

### 6.3 Persistence

Current implementation holds notification history in local React state and limits it to 40 entries. Target behavior should decide and document the retention policy, then persist through the existing canonical save/persistence mechanism if cross-session history is required.

Do not create a second database, duplicate save file, or separate ad hoc localStorage namespace. Any GameState/save envelope extension requires explicit backwards-compatible migration and persistence tests.

### 6.4 Read/unread behavior

- Opening Notification Center does not silently mark all events read.
- Opening a notification's target may mark that specific item read if the user has actually navigated from it.
- Provide individual read state or an explicit Mark All Read action.
- Unread badge must equal the number of unread retained records.
- Clear All should have an Undo opportunity or a context-appropriate confirmation. It must not clear canonical domain history or ledger data.
- Filter empty state must say that no events match the selected filter, not imply the entire history is empty.
- Format timestamps consistently using an explicit locale/format choice aligned with English UI.

## 7. Toast and Feedback Policy

- Only show success toast after successful engine state transition.
- Show warning/error only for actual validation rejection or persistence/runtime failure.
- Distinguish `pending`, `success`, `warning`, and `error`.
- Use one toast host (Sonner is already present) unless a documented reason replaces it.
- Avoid duplicating a visible toast and a full-screen celebration for routine actions.
- High-salience achievements may use celebration + history record; routine purchase success may use toast + history only.
- Avoid repeated toast spam from rapid events; group or coalesce repetitive low-priority updates.
- Ensure an actionable toast does not navigate to an inaccessible route or stale context.
- Do not show a success toast for a write that failed to persist when persistence is required for the action's integrity.

## 8. Shared Select, Combobox, and Floating Controls

### 8.1 Component responsibilities

**`BvSelect`**
- Short, static, single-value choices.
- Selected value, disabled, invalid, required, placeholder, and error descriptions.
- Keyboard: ArrowUp/Down, Home/End, Enter/Space, Escape, typeahead as appropriate.
- Touch target suitable for mobile.
- Custom popup rendered in shared floating/portal layer.

**`BvCombobox`**
- Long, searchable, or dynamic option sets.
- Search input, result count, highlighted option, selected value, no-result state.
- Supports large data sources without rendering unnecessary rows if virtualization is justified.
- Explicit clear behavior where optional.
- Accessible combobox/listbox relationships and keyboard behavior.

**Action Menu / Context Menu**
- Commands, not value selection.
- Menuitem semantics, arrow navigation, Escape, outside click, disabled action state.
- Does not replace select/combobox.

### 8.2 Popup positioning

Shared floating layer must:
- Render in portal when parent clipping/transform is possible.
- Measure trigger and popup bounds.
- Flip above/below and left/right as required.
- Shift within viewport margin.
- Reposition on scroll, resize, orientation change, and visual viewport change.
- Close on outside interaction according to explicit policy.
- Preserve focus and selected value.
- Avoid overlap with fixed header, bottom navigation, keyboard, and safe-area insets.

Native `<select>` should not be the default for custom-branded option lists when consistent popup styling is a product requirement. Browser-owned install/share dialogs are platform exceptions and must not be confused with app-owned controls.

## 9. Tooltip and InfoPopover

### Tooltip
- Short supplemental text only.
- Triggered through pointer and keyboard focus.
- Must not be essential for understanding an action.
- Touch users need a reachable mechanism; use a popover/help control when persistent reading is needed.
- Floating geometry must flip/shift; never clip under card/grid overflow.
- Use appropriate delay and avoid flicker between trigger and content.

### InfoPopover
- Explicit trigger button with accessible label and `aria-expanded`.
- Dismiss through close button, Escape, and outside interaction as appropriate.
- Not modal unless product workflow truly requires modal behavior.
- Must remain within viewport and not cover the control needed to continue.
- Long explanations should use a drawer or dialog instead of an oversized popover.

## 10. Responsive Dialog Contract

Every modal/dialog/drawer must:
- Use `100dvh`-aware positioning where supported with safe fallback.
- Respect safe-area insets on mobile.
- Have a max-height derived from the available visual viewport.
- Scroll its content internally; do not push essential buttons outside the viewport.
- Keep title and close action reachable.
- Place primary/secondary actions in a stable footer when content is long.
- Adapt action layout: horizontal where sufficient, vertical or stacked on narrow viewport.
- Prevent background scroll while blocking modal is active.
- Restore scroll and focus correctly after dismissal.
- Support landscape and software keyboard conditions.
- Avoid nested scroll traps and accidental backdrop dismiss when user starts a drag inside dialog.

PWA browser/system prompts are platform-owned. The app should style its own introduction/instruction screens and call native platform UI only when required.

## 11. Keyboard, Touch, Focus, and Accessibility

- One topmost overlay receives Escape.
- Escape does not close an underlying overlay when a nested menu/popover is active.
- Ctrl/Cmd+K is ignored while a blocking overlay is active unless palette is intentionally invoked from an explicit allowed context.
- Blocking modal traps focus, sets background inert, and restores focus to its opener.
- Non-modal popup uses appropriate roving focus/active descendant behavior without trapping entire page.
- Touch controls meet at least the application's established mobile target sizing; icon-only controls should remain approximately 44–48 CSS px.
- Outside click logic must not swallow pointer/touch interactions that originate within an overlay.
- Focus ring is visible in all active themes and high contrast.
- Reduced Motion and Performance Mode disable non-essential effects without hiding outcome information.
- Screen-reader announcement uses polite status for routine success and assertive alert only for urgent errors.

## 12. Visual and Copy Consistency

- Reuse active source CSS tokens and UI primitives.
- Do not independently introduce another font, surface radius, shadow, border system, or button style.
- Follow the active source's Obsidian/Gold presentation until design documents are intentionally revised.
- Authored UI copy uses English for titles, buttons, fields, dropdown options, tooltips, notifications, errors, loading and empty states.
- Player-authored entity names, descriptions, and submitted content remain unchanged.
- Avoid generic confirmations. Provide consequence-led copy and action-specific labels.

## 13. Implementation Phases

| Phase | Scope | Exit criteria |
|---|---|---|
| A | Overlay manager + Portal + shared primitives | One stack, focus/keyboard/scroll ownership, module modal escape from transform tree |
| B | Event dispatcher + achievement/milestone queue | Simultaneous event tests pass; no overwrite/loss/duplicate |
| C | Banner/FX + toast/notification lifecycle | Responsive, readable, reduced-motion safe; one toast host |
| D | Modal/dialog migration | Shop, Prestige, Settings, Workforce, Executive, Business Audit, IVX, PWA, Offline Report follow shared contract |
| E | Select/combobox + floating geometry | Migrate all 65 observed native select use sites with behavioral parity |
| F | Tooltip/popover/context menus | Viewport-safe positioning and keyboard/touch behavior |
| G | English copy audit + visual consistency | All authored UI strings in English; appearance follows active source baseline |
| H | Full QA and regression | All matrix items in [03 — QA Matrix](./03-UI-INTERACTION-RESPONSIVE-QA-MATRIX.md) pass |

## 14. Explicit Non-Goals

- No new economic/gameplay feature.
- No new game event/reward requirement.
- No alternate transaction/checkout flow.
- No separate notification database/ledger.
- No redesign of existing visual language inside this specification.
- No document rewrite of `UNIFIED_UI_SYSTEM.md` in this phase.
- No forced popup for every button.
