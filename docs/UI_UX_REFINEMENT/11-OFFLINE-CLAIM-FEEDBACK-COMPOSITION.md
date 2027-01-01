# 11 — Offline Claim Feedback Composition

## Finding

The offline report dismissal handler called the global `triggerFx` compositor with:

- emerald tone;
- major intensity;
- full-screen aura enabled;
- a fixed anchor at 50% viewport width and 42% viewport height;
- a large expanding shockwave and floating monetary callout.

The report is already settled atomically at boot/resume. The dismissal action does not perform a new financial transaction. The fixed anchor was unrelated to the Continue Playing control and could overlap Dashboard KPI cards on mobile, producing the green circle and floating green dollar amount in the captured screen.

## Fix

- Remove the major emerald burst, aura, and floating callout from the offline-report dismissal handler.
- Use the existing Sonner success notification through the application's `notify` function.
- The global Toaster already applies mobile offsets above the bottom navigation, so the acknowledgement remains visible without covering financial KPIs.
- Preserve the offline settlement, report data, amount formatting, and dismissal behavior.

## Preservation boundary

No offline calculation, claim/settlement timestamp, cash balance, financial journal, engine tick, save state, or report visibility rule is changed. This is a feedback-composition change only.

## Verification

- Source review confirms the offline dismissal handler no longer calls `triggerFx`, sets an aura, or creates an anchored monetary callout.
- The existing `notify` success path records the acknowledgement and displays a mobile-offset toast.
- Vercel Production build verification is required for the merge commit.
- Real Android visual QA remains pending.
