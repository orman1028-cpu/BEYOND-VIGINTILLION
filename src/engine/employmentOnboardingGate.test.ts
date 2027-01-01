import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from './gameEngine';
import {
  acceptTxtEmployment,
  assertEmploymentOnboardingUnlocked,
  evaluateEmploymentOnboardingGate,
  isEmploymentOnboardingGateLocked,
  resolveEntryScreenMode,
} from './career';
import { deserializeAndMigrateState, serializeState } from './saveManager';

test('new game starts locked under Mandatory Employment Onboarding Gate with canSkip=false', () => {
  const state = createInitialState(Date.UTC(2027, 0, 1, 10, 0, 0));
  const gate = evaluateEmploymentOnboardingGate(state);

  assert.equal(gate.locked, true);
  assert.equal(gate.status, 'LOCKED_PENDING_ACCEPTANCE');
  assert.equal(gate.canEnterPrimaryGameplay, false);
  assert.equal(gate.canSkip, false);
  assert.ok(gate.offerReferenceNumber);
  assert.equal(isEmploymentOnboardingGateLocked(state), true);

  const check = assertEmploymentOnboardingUnlocked(state, 'primary gameplay');
  assert.equal(check.ok, false);
});

test('fresh launch shows title; closing before accepting restores straight into employment_gate', () => {
  const initial = createInitialState(Date.UTC(2027, 0, 1, 10, 0, 0));

  // First launch before any local save exists -> Title Screen (Enter Empire)
  assert.equal(
    resolveEntryScreenMode({
      isWriter: true,
      hasSavedState: false,
      state: initial,
      hasAutostart: false,
      forceWelcomeScreen: false,
    }),
    'title'
  );

  // Player entered once (saving OFFER_PENDING), then closed/refreshed/restarted before accepting
  const saved = serializeState(initial);
  const restored = deserializeAndMigrateState(saved);
  assert.ok(restored);
  assert.equal(restored.career?.status, 'OFFER_PENDING');
  assert.equal(restored.career?.appointmentState, 'OFFER_PENDING_ACCEPTANCE');
  assert.equal(isEmploymentOnboardingGateLocked(restored), true);

  // Reopen, refresh, device restart, offline launch, ?autostart=1, ?welcome=1 -> ALL stay locked
  for (const hasAutostart of [false, true]) {
    for (const forceWelcomeScreen of [false, true]) {
      assert.equal(
        resolveEntryScreenMode({
          isWriter: true,
          hasSavedState: true,
          state: restored,
          hasAutostart,
          forceWelcomeScreen,
        }),
        'employment_gate',
        `Expected employment_gate for hasAutostart=${hasAutostart}, forceWelcomeScreen=${forceWelcomeScreen}`
      );
    }
  }
});

test('interrupted ACCEPTANCE_PROCESSING save stays locked and completes deterministically on retry', () => {
  const initial = createInitialState(Date.UTC(2027, 0, 1, 10, 0, 0));
  const interrupted = {
    ...initial,
    career: {
      ...initial.career!,
      status: 'OFFER_PENDING' as const,
      appointmentState: 'ACCEPTANCE_PROCESSING' as const,
    },
  };

  // Save/reload mid-transaction must remain locked
  const restored = deserializeAndMigrateState(serializeState(interrupted));
  assert.ok(restored);
  assert.equal(isEmploymentOnboardingGateLocked(restored), true);
  assert.equal(
    resolveEntryScreenMode({
      isWriter: true,
      hasSavedState: true,
      state: restored,
      hasAutostart: true,
      forceWelcomeScreen: false,
    }),
    'employment_gate'
  );

  // Retrying acceptance succeeds cleanly with deterministic Employee ID and unlocks gameplay
  const accepted = acceptTxtEmployment(restored, {
    termsAccepted: true,
    expectedOfferRef: restored.career!.offerReferenceNumber!,
  });
  assert.equal(accepted.ok, true);
  assert.ok(accepted.employeeId);
  assert.equal(isEmploymentOnboardingGateLocked(accepted.state), false);
});

test('acceptance unlocks gameplay durably and repeated Accept calls are strictly idempotent', () => {
  const initial = createInitialState(Date.UTC(2027, 0, 1, 10, 0, 0));
  const offerRef = initial.career!.offerReferenceNumber!;

  // Acceptance without confirmation declaration must stay locked
  const rejected = acceptTxtEmployment(initial, {
    termsAccepted: false,
    expectedOfferRef: offerRef,
  });
  assert.equal(rejected.ok, false);
  assert.equal(isEmploymentOnboardingGateLocked(rejected.state), true);

  // Valid acceptance unlocks gate
  const accepted = acceptTxtEmployment(initial, {
    termsAccepted: true,
    expectedOfferRef: offerRef,
  });
  assert.equal(accepted.ok, true);
  const employeeId = accepted.employeeId!;
  const msgCountAfterAccept = accepted.state.executiveInbox?.messages.length ?? 0;

  const gateAfter = evaluateEmploymentOnboardingGate(accepted.state);
  assert.equal(gateAfter.locked, false);
  assert.equal(gateAfter.status, 'UNLOCKED_ACTIVE');
  assert.equal(gateAfter.canEnterPrimaryGameplay, true);
  assert.equal(gateAfter.canSkip, false);
  assert.equal(assertEmploymentOnboardingUnlocked(accepted.state).ok, true);

  // Persist & reopen after acceptance -> unlocked
  const restored = deserializeAndMigrateState(serializeState(accepted.state));
  assert.ok(restored);
  assert.equal(isEmploymentOnboardingGateLocked(restored), false);
  assert.equal(
    resolveEntryScreenMode({
      isWriter: true,
      hasSavedState: true,
      state: restored,
      hasAutostart: false,
      forceWelcomeScreen: false,
    }),
    'title'
  );
  assert.equal(
    resolveEntryScreenMode({
      isWriter: true,
      hasSavedState: true,
      state: restored,
      hasAutostart: true,
      forceWelcomeScreen: false,
    }),
    'playing'
  );

  // Repeated Accept calls produce zero duplicate Employee ID, contracts, or emails
  const replay1 = acceptTxtEmployment(restored, {
    termsAccepted: true,
    expectedOfferRef: offerRef,
  });
  const replay2 = acceptTxtEmployment(replay1.state, {
    termsAccepted: true,
    expectedOfferRef: offerRef,
  });
  assert.equal(replay1.ok, false);
  assert.equal(replay1.duplicate, true);
  assert.equal(replay1.appointmentState, 'ACTIVE_EMPLOYEE');
  assert.equal(replay1.employeeId, employeeId);
  assert.equal(replay2.duplicate, true);
  assert.equal(replay2.employeeId, employeeId);
  assert.equal(replay2.state.executiveInbox?.messages.length ?? 0, msgCountAfterAccept);
});

test('LEGACY_EXEMPT and RESIGNED saves remain unlocked even if appointmentState is missing', () => {
  const initial = createInitialState(Date.UTC(2027, 0, 1, 10, 0, 0));

  const legacy = {
    ...initial,
    career: {
      ...initial.career!,
      status: 'LEGACY_EXEMPT' as const,
      appointmentState: undefined,
    },
  };
  const legacyGate = evaluateEmploymentOnboardingGate(legacy);
  assert.equal(legacyGate.locked, false);
  assert.equal(legacyGate.status, 'UNLOCKED_LEGACY_EXEMPT');
  assert.equal(legacyGate.canEnterPrimaryGameplay, true);

  const resigned = {
    ...initial,
    career: {
      ...initial.career!,
      status: 'RESIGNED' as const,
      appointmentState: undefined,
    },
  };
  const resignedGate = evaluateEmploymentOnboardingGate(resigned);
  assert.equal(resignedGate.locked, false);
  assert.equal(resignedGate.status, 'UNLOCKED_RESIGNED');
  assert.equal(resignedGate.canEnterPrimaryGameplay, true);
});

test('read-only secondary tab stays on title writer-lock path', () => {
  const initial = createInitialState(Date.UTC(2027, 0, 1, 10, 0, 0));
  assert.equal(
    resolveEntryScreenMode({
      isWriter: false,
      hasSavedState: true,
      state: initial,
      hasAutostart: true,
      forceWelcomeScreen: false,
    }),
    'title'
  );
});
