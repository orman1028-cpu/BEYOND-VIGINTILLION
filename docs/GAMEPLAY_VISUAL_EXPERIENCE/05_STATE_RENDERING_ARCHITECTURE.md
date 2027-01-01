# 05 — State, Rendering & Simulation Architecture

## 1. Architectural objective

Visual experience harus menjadi renderer terhadap dunia permainan yang sudah dimiliki engine. UI tidak boleh menciptakan simulasi paralel, membuat shadow ledger baru, atau menggantikan domain rules.

![Experience architecture](assets/experience-architecture.svg)

## 2. Logical layers

| Layer | Responsibility | Must not own |
|---|---|---|
| Player Experience / UI | rendering, layout, local input state, accessibility, visual feedback | economic formulas, authoritative balances, settlement rules |
| Gameplay / Domain Engine | validate actions, enforce prerequisites, calculate state transitions | DOM layout, CSS animation, viewport behavior |
| World Simulation | world time, scheduled progression, deterministic simulation updates | visual frame timing or screen refresh rate |
| Persistence | save/load, serialization, migration, offline continuity | independent duplicate of domain state |

The diagram is logical, not an instruction to create four new services or packages. Use current repository boundaries.

## 3. Existing architecture boundaries

Follow the current source architecture and the existing IVX notes:

- App shell owns global orchestration and navigation.
- Module components render module-specific experience.
- Engine functions own domain decisions and state transitions.
- World time is the canonical simulation clock.
- Save manager owns serialization, compatibility, and persistence.
- Shared UI and IVX components are reused rather than forked.

Names such as GameState, CareerState, worldTime, saveManager, domain engine, and canonical navigation refer to existing project concepts. Before implementation, verify the current branch definitions; do not copy stale schema version numbers from an older report.

## 4. Command-to-render flow

1. Player activates a control.
2. Component invokes an existing action callback/command.
3. App orchestration routes the command to the engine.
4. Engine checks the current state, prerequisites, and idempotency.
5. Engine returns the resulting state or a rejected action.
6. Persistence records the state using the existing save path.
7. The relevant view renders the new state.
8. Animation/notification communicates the already-committed outcome.

The order may be adapted to the engine's actual transaction semantics, but the user-facing success state must never be shown before the action has succeeded.

## 5. State ownership and financial boundaries

| Data | Owner / boundary | Rendering rule |
|---|---|---|
| Corp Cash / operating treasury | player business/corporate state | never label as Personal Savings |
| Personal Savings | Career/personal wallet domain | show personal balance and personal ledger |
| TXT payroll | Career payroll history and settlement | preserve gross/net and policy labels |
| Freelance payout | Freelance contract settlement → Personal Savings | keep freelance history separate from TXT payroll |
| Business Revenue / Costs / Profit | existing economy/business engine | do not infer from wallet deposits |
| Contributed capital | accounting transition on business acquisition | do not classify as operating revenue |
| Assets / liabilities | owning asset or financial domain | preserve valuation/provenance distinctions |

The UI may summarize these values, but it must not merge them into one number. Any derived metric must use the same canonical domain calculation as the rest of the application.

## 6. World time and background execution

- All time-based gameplay must use the canonical world-time model.
- A timer displayed in React is a view of elapsed world time, not the clock authority.
- requestAnimationFrame, setInterval, or CSS animation may animate the interface; they must not determine reward eligibility or salary.
- Browser background throttling, tab suspension, device sleep, and reload must not produce incorrect time calculations.
- Offline progression must follow the existing engine/save policy. If salary requires explicit settlement, offline elapsed time must not auto-post salary.
- If a future multiplayer or cross-device authoritative backend is introduced, its authority model must be specified separately; do not assume a backend integration that is not present in the current repository.

## 7. State-driven scene contract

Scene components should be presentation-oriented:
- accept typed props derived from the authoritative state;
- expose callbacks for existing actions;
- not import economy functions directly when the parent/domain layer already provides derived values;
- not keep a shadow copy of saved gameplay state;
- not use display labels as a substitute for state;
- render empty, error, blocked, ready, active, complete, and offline states distinctly where applicable.

The supplied ShiftScene patch illustrates a useful direction: the scene accepts time, position, savings, stage, title, briefing, CTA, and action callback. It is a visual integration proposal and should not be treated as proof that the patch is merged into the current branch.

### Avoid ambiguous boolean combinations

For complex lifecycles, use a derived presentation-state resolver or a discriminated view model. This does not require adding a new persisted enum.

Example conceptual model:

~~~ts
type ShiftPresentation =
  | { status: 'ready'; primaryAction: 'clock-in' }
  | { status: 'standard-active'; elapsedSeconds: number }
  | { status: 'standard-complete'; overtimeAvailable: true }
  | { status: 'overtime-active'; elapsedSeconds: number }
  | { status: 'settlement-ready' }
  | { status: 'settled' }
  | { status: 'resigned' };
~~~

This is a UI contract example, not a declaration that these exact types already exist. The resolver must derive them from existing domain fields and validated action results.

## 8. Asset and rendering strategy

- Prefer local, already-approved assets when they are semantically suitable.
- Use lazy loading for large below-the-fold scene assets.
- Reserve correct aspect ratios to avoid layout shift.
- Use CSS gradients and SVG for simple atmospheric layers and diagrams.
- Use Canvas/WebGL/WebGPU only when a genuine visual interaction requires them and after performance/accessibility evaluation.
- Do not add a 3D renderer simply to make the product look like a console game.
- Never allow visual asset loading to block critical action controls.
- Provide a meaningful fallback when image assets are unavailable offline.

## 9. Offline and save compatibility

- Do not create a second local store for career, business, or financial state.
- Read/write through existing state and save contracts.
- Local visual preferences remain separate from gameplay state.
- New visual component state must not require save migration unless it truly introduces persistent gameplay data.
- Offline mode must preserve the same semantic state: queued actions, completed actions, failed actions, and unsaved state must be visibly distinguishable using the existing offline model.

## 10. Security and trust boundaries

- Browser state is not an authority for balances or rewards.
- Disabled UI is usability feedback, not a substitute for engine validation.
- Every important command must be validated by the domain engine.
- Important transactions must remain idempotent according to their existing command/transaction identifiers.
- AI advice must be distinguishable from facts and executable actions; no unconfirmed AI suggestion may mutate game state.
