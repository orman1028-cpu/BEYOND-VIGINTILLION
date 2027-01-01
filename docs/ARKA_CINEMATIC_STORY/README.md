# ARKA — Cinematic Storytelling & UI/UX Blueprint

**Version:** 1.0.0  
**Status:** Design proposal — pending visual approval  
**Scope:** Five-volume narrative, vertical 9:16 scene composition, storyboard, recurring cast, interaction contract, and repository integration boundaries.  
**Language:** All in-game narrative copy, dialogue, chapter titles, fictional documents, and notifications are written in English.

## 1. Purpose and authority

This document defines a cinematic presentation layer for the existing Beyond Vigintillion simulation. It does not define a replacement game loop, economy, career system, company registry, financial ledger, save model, or navigation system.

The repository's current domain code remains authoritative. This blueprint must be reconciled with the actual state available on the implementation branch before any scene or choice is wired to gameplay.

The player character is called **Arka** in the narrative bible as a default presentation identity. Runtime display should use the existing player identity where supported; do not create a second player identity record.

## 2. Canonical five-volume arc

| Volume | Title | Narrative purpose | Existing gameplay domains |
|---|---|---|---|
| I | The Rise | Establish the player, first employment, first earnings, and first independent opportunities. | TWENTY 8 Career, Personal Finance, Freelance Marketplace, Creator Economy when unlocked |
| II | The Storm | Explore attention, reputation, audience growth, commercial pressure, and responsible creator decisions. | Creator Economy, Personal Finance, Freelance Marketplace, reputation and existing contract systems |
| III | The Impact | Move from individual output to an operating organization with people, services, and measurable impact. | Existing Business/Industries, Workforce, Organization, Academy-related business definitions and prerequisites |
| IV | The Invitation | Introduce a larger strategic opportunity, requiring evidence, readiness, negotiation, and a deliberate decision. | Existing organization/governance, business readiness, contracts, research and strategic systems where supported |
| V | Asterion | Open a broader technology and human-impact horizon without bypassing the existing progression or representing Asterion as an already-owned company. | Existing R&D, AI, Creator Economy, global economy and organization systems |

Volume order is a narrative arc, not an unconditional gameplay lock. Episode availability must be derived from existing game state and legitimate prerequisites. Players must not be forced to complete a volume's scenes in order when the underlying gameplay has already moved beyond that state.

## 3. Narrative and gameplay contract

The runtime, when later approved, should follow:

`Existing Game State → Eligibility Check → Story Trigger → Cinematic Scene → Player Choice → Existing Gameplay Action → Verified State Change → Next Eligible Scene`

- A narrative scene may explain, contextualize, or invite an existing action.
- A choice that affects gameplay must call the existing domain action and display its actual result.
- Purely narrative choices may affect narrative flags only if a future approved narrative state model explicitly defines them.
- Do not invent retention, sentiment, share, save, or other Creator Economy metrics that the current engine does not expose.
- Never display fabricated balances, followers, views, revenue, workforce counts, company ownership, research completion, or approvals.
- Do not duplicate ledger, checkout, payroll, company, workforce, or research systems.
- Story progress must not be advanced by wall-clock timers alone.
- Narrative state must be additive and backward-compatible if a later implementation truly requires persistence. No save schema change is authorized by this document.

## 4. Shared visual direction

### 4.1 Format

- Primary concept format: portrait 9:16, mobile-first.
- The scene canvas should occupy the majority of the available viewport.
- Use a cinematic 2D illustrated environment with layered depth, atmospheric lighting, and contextual NPCs. 3D is not a requirement.
- Maintain the existing application shell and navigation. A story scene must not create a parallel app shell.

### 4.2 Composition

1. **Top identity:** game title, volume title, and compact chapter progress.
2. **Environment canvas:** the location and its focal point; character silhouettes and NPC placement must remain readable.
3. **Context identity:** speaker name, role, location, or relevant organization.
4. **Dialogue / document surface:** one readable block at a time; employment letters and contracts should feel like physical or in-world objects.
5. **Decision controls:** one primary action and up to two secondary choices where the scene requires them.
6. **Location / time tag:** optional and only when backed by world state or scene context.

Do not permanently overlay large KPI grids on the cinematic scene. Relevant numbers may appear in a compact contextual panel when the decision depends on them.

### 4.3 Style tokens

- Base: OLED/obsidian black and deep charcoal.
- Accent: restrained warm gold for identity, focus, primary actions, and progress.
- Secondary accents: cool slate/blue for night, technology, or environmental contrast.
- Typography: preserve the repository's Unified UI System and approved type tokens. Do not introduce a new font stack in implementation without design-system review.
- Surfaces: subtle glass and translucent dark panels; avoid thick gold borders around every element.
- Icons: reuse the existing icon system.
- Motion: meaningful scene transitions, subtle ambient movement, and character gestures only. Respect reduced-motion settings.
- Text: English narrative copy; preserve legibility and avoid tiny decorative text.

### 4.4 Interaction grammar

- Tap a character or contextual object only when it has a meaningful action.
- Dialogue advances on tap; optional typewriter effect must be skippable.
- Primary decision uses a high-contrast gold treatment.
- Secondary actions use quiet outlined or dark-glass treatments.
- Irreversible or financially consequential actions must use the existing confirmation and validation patterns.
- Never imply that a button has succeeded before the domain action returns success.
- Preserve thumb reach, safe areas, keyboard access, screen-reader labels, text scaling, and reduced motion.

## 5. Character continuity bible

The following names and roles are narrative proposals, not new engine entities. Their presence and dialogue must be gated by scene context. Do not imply that these characters are hired employees, directors, executives, or owners unless corresponding game state supports it.

| Character | Narrative function | Visual continuity |
|---|---|---|
| Arka | Player-facing protagonist | Young adult, dark hair, understated dark clothing; evolves from backpack and simple workwear to tailored professional attire only as progression warrants. |
| Elchia | Strategy and impact partner | Warm, composed expression; dark-brown hair; elegant neutral wardrobe with subtle gold details. |
| Rivaldo | Business critic and analytical counterpoint | Dark hair, glasses, precise posture; muted charcoal/navy wardrobe. |
| Aeris Thalor | Systems architect | Cool, analytical visual language; neat dark hair, refined technical attire. |
| Zeyron Arctis | Security and trust specialist | Restrained, authoritative silhouette; dark formal clothing; no exaggerated militaristic styling. |
| Nysera Caelum | AI and research scientist | Silver/light hair, cool slate accents; thoughtful, restrained futuristic styling. |
| Kaelion Veyr | Asterion leadership contact | Mature, composed executive presence; dark tailored clothing and understated insignia. |
| Elyra Solenne | Creative systems director | Warm gold accents, expressive but professional styling; visual contrast with technical characters. |

Character portraits should be authored as a controlled asset set. Maintain face shape, hair, wardrobe palette, age impression, and silhouette between scenes. Avoid changing a character's appearance arbitrarily between volumes.

## 6. Five-volume storyboard

Each volume has eight chapter slots to align with the established chapter-progress visual language. Chapter titles below are story proposals; the scene trigger and action must be validated against existing systems before implementation.

### Volume I — The Rise

**Theme:** From uncertainty to a first stable foothold.

1. **The Zero Leverage** — Arka's limited starting position; establish the stakes without inventing a new financial state.
2. **The Offer** — TWENTY 8 employment offer at Global Operations Headquarters; review terms and accept.
3. **The First Shift** — Introduce the existing Career shift experience and its real constraints.
4. **The First Settlement** — Show actual personal compensation after the existing payroll settlement.
5. **The First Signal** — Introduce a first independent opportunity only when the relevant freelance or creator system is available.
6. **The Client's Brief** — A contextual freelance contract scene; use existing contract, escrow, and delivery rules.
7. **Beyond the Desk** — Show the relationship between employment income and independent work without merging personal and corporate funds.
8. **A Different Horizon** — A state-driven transition toward the next eligible creator/business opportunity.

**Key screen:** the supplied TWENTY 8 employment-offer reference. It is the visual anchor for the opening scene: rain-lit headquarters, reception NPC, protagonist in foreground, physical offer document, Accept Offer and Read Terms actions, compact chapter progress.

### Volume II — The Storm

**Theme:** Visibility creates opportunity and pressure; attention must be converted into trust and sustainable value.

1. **The First Audience** — Creator account context, only after account creation is available.
2. **The Honeymoon Trap** — Early attention and the difference between impressions, views, qualified views, and followers.
3. **The Clarification Trap** — A public misunderstanding or communication dilemma; do not fabricate sentiment metrics.
4. **The Algorithm's Rhythm** — Explain actual publishing cadence and deterministic platform growth.
5. **The Brand Conversation** — Introduce a real eligible brand/contract opportunity if the current system exposes it.
6. **The Cost of Attention** — Present real costs, activity limits, and trade-offs.
7. **The Detox and the Anchor** — A values-based narrative pause; no unsupported hidden penalty or new wellness mechanic.
8. **Finding Real Value** — Progression based on actual creator and financial state.

**Key screen:** creator studio at night. The protagonist faces a creator partner and an analytical collaborator; a single dialogue card frames the tension between growing reach and earning trust. Any displayed figures must bind to existing Creator Economy metrics.

### Volume III — The Impact

**Theme:** Individual success becomes an organization with accountability and measurable outcomes.

1. **The Foundation** — Define the purpose of the next institution or initiative.
2. **The Friction** — Confront the difference between an appealing idea and operating reality.
3. **The First Team** — Use existing Workforce and assignment structures; no duplicate staff registry.
4. **The Agency** — Build on existing business definitions and unlock conditions, including digital agency where eligible.
5. **The Academy** — Use existing creator studio / live events / vocational academy progression and prerequisites; do not bypass the unlock chain.
6. **The Confrontation** — Governance and accountability decision.
7. **The Impact Program** — Present verified program outputs from available systems only.
8. **A System with a Soul** — Establish a sustainable operating model, not a new ledger or company type.

**Key screen:** an agency/academy strategy room with Elchia and relevant team members. The central object is a program proposal with evidence, readiness, and a grounded primary decision.

### Volume IV — The Invitation

**Theme:** A larger opportunity demands due diligence, negotiation, and the right to decline.

1. **The Anonymous Package** — A mysterious package arrives; it does not itself grant ownership, money, or access.
2. **The Arrival** — Identify the sender only when the narrative has enough context.
3. **The First Meeting** — A controlled cinematic meeting with a strategic counterpart.
4. **The Evidence Room** — Inspect claims and readiness using existing reports and state.
5. **The Negotiation** — Choices must map to supported contracts, organization, or strategy actions.
6. **The Risk Review** — Show known risks and unknowns; missing data must remain unknown, not silently pass.
7. **The Decision** — Accept, defer, investigate, or decline where the game state supports those paths.
8. **The New Horizon** — Unlock the next narrative chapter only after actual prerequisites are satisfied.

**Key screen:** a quiet executive meeting room, a sealed Asterion invitation, and three clear options: Review the Message, Schedule the Meeting, or Decline. The invitation is a story prop, not a purchase or instant entitlement.

### Volume V — Asterion

**Theme:** Technology, creative work, and human impact meet at a larger scale.

1. **A New Division** — Establish the context of Asterion without asserting player ownership.
2. **The System Clash** — Present competing views on scale, privacy, safety, and human agency.
3. **The Co-Creation** — A collaboration decision using supported project/organization systems.
4. **Chronicle Studio** — A creator-platform concept; only existing platform capabilities can be represented as operational.
5. **The Security Line** — Security, privacy, and trust review.
6. **Scaling Human Impact** — Measure only outcomes that existing systems can substantiate.
7. **The Next Generation** — Show the long-term ecosystem through existing progression and milestones.
8. **A Legacy in Motion** — Close the arc without implying an unsupported endgame state.

**Key screen:** Asterion campus / research environment at blue hour. The player meets the technical and leadership cast; the focal point is a contextual project briefing, not a new dashboard.

## 7. Scene transition language

Use a small, repeatable transition set:

- **Location cut:** short crossfade or cinematic cut when moving between physical environments.
- **Focus transition:** camera-like push or crop shift to a speaker/object; avoid excessive zoom.
- **Document reveal:** physical card unfolds or slides into focus; keep text selectable and accessible in the actual UI.
- **Decision resolve:** choice surface closes, then show a concise outcome grounded in the domain result.
- **Chapter transition:** chapter progress updates only after the scene's completion condition is met.

No transition may delay a critical gameplay action or obscure a financial/irreversible confirmation.

## 8. Proposed screen inventory

The following are the first key screens for visual approval. Each should be delivered as an individual portrait 9:16 composition, not as a collage or presentation poster.

| Screen ID | Volume | Scene | Primary focal point |
|---|---|---|---|
| V1-01 | I | TWENTY 8 Employment Offer | Offer document and receptionist |
| V1-02 | I | First Shift | Active shift scene and actual shift state |
| V2-01 | II | Creator Studio Night Session | Creator partner dialogue and real creator metrics |
| V2-02 | II | Brand Conversation | Contract brief and supported decision |
| V3-01 | III | Agency Strategy Room | Team, proposal, and business readiness |
| V3-02 | III | Academy Launch Review | Existing academy prerequisites and program |
| V4-01 | IV | Asterion Invitation | Sealed invitation and review choices |
| V4-02 | IV | Strategic Negotiation | Evidence, risk, and supported negotiation action |
| V5-01 | V | Asterion Arrival | Campus/research environment and cast |
| V5-02 | V | Chronicle Studio | Project briefing and human-impact context |

## 9. Acceptance criteria before Narrative Runtime

- All five volumes have an agreed narrative purpose and system mapping.
- The player begins on the existing TWENTY 8 employee-first path.
- Every proposed action has an identified existing domain action or is explicitly marked narrative-only.
- No scene fabricates a metric, balance, staff member, company, contract, approval, or research outcome.
- Character art and environments remain consistent across volumes.
- Every key screen is reviewed in 9:16 portrait at mobile reading size.
- Buttons, dialogue, and documents are readable and accessible.
- No duplicate app shell, ledger, workforce, creator, business, research, or navigation system is introduced.
- Existing saves and gameplay remain unaffected by the design-only phase.
- UI final approval is recorded before any Narrative Runtime implementation begins.

## 10. Current implementation boundary

This is a documentation-only proposal. It does not change application source code, engine logic, navigation, persistence, save schema, or production deployment. Mockup artwork is illustrative and must not be treated as proof of implemented UI or gameplay behavior.
