import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LEGACY_ROLE_ALIASES,
  SPECIALIST_ROLES_V2,
  evaluateBusinessWorkforceOutputV2,
  evaluateSpecialistHiringAvailability,
  resolveWorkforceProfileV2,
} from './workforce';

test('Phase 6 includes required specialist role families with independent calibration metadata', () => {
  const families = new Set(Object.values(SPECIALIST_ROLES_V2).map((r) => r.family));
  assert.ok(families.has('freight_forwarding'));
  assert.ok(families.has('investment_banking'));
  assert.ok(families.has('food_processing_qa'));
  assert.ok(families.has('frontier_biotech'));
  assert.ok(families.has('orbital_lab_space_med'));

  for (const role of Object.values(SPECIALIST_ROLES_V2)) {
    assert.ok(role.wageWeight > 0);
    assert.ok(role.scarcityMultiplier >= 1);
    assert.ok(role.automationExposure >= 0 && role.automationExposure <= 1);
    assert.equal(role.evidenceClass, 'BALANCE_PARAMETER');
  }
  assert.ok(LEGACY_ROLE_ALIASES.forwarding_manager.includes('logistics_manager'));
  assert.ok(LEGACY_ROLE_ALIASES.investment_banking_director.includes('finance_manager'));
});

test('Phase 6 resolves business-archetype profile first and sector fallback otherwise', () => {
  assert.equal(resolveWorkforceProfileV2('freight_forwarder').source, 'business_archetype');
  assert.equal(resolveWorkforceProfileV2('global_financial_corp').source, 'business_archetype');
  assert.equal(resolveWorkforceProfileV2('food_factory').source, 'business_archetype');
  assert.equal(resolveWorkforceProfileV2('food_manufacturing').source, 'business_archetype');
  assert.equal(resolveWorkforceProfileV2('biotechnology').source, 'business_archetype');
  assert.equal(resolveWorkforceProfileV2('orbital_infrastructure').source, 'business_archetype');
  assert.equal(resolveWorkforceProfileV2('convenience_store').source, 'sector_fallback');
});

test('Phase 6 preserves legacy assigned employees via compatibility aliases without double counting', () => {
  // Legacy player saved logistics_manager + dispatcher + compliance_officer under freight_forwarder
  const res = evaluateBusinessWorkforceOutputV2('freight_forwarder', 1, 1, {
    logistics_manager: 2,
    dispatcher: 2,
    compliance_officer: 1,
  });
  assert.equal(res.totalLegacyAliasedStaff, 5);
  assert.equal(res.criticalCoveragePct, 100);
  assert.equal(res.throttledByCriticalGap, false);
  assert.equal(res.synergyDoubleCounted, false);
  assert.ok(res.explanation.includes('legacy-aliased staff preserved'));
});

test('Phase 6 critical-role gaps throttle only the affected business, not unrelated sector businesses', () => {
  const shortForwarder = evaluateBusinessWorkforceOutputV2('freight_forwarder', 1, 1, {});
  assert.equal(shortForwarder.throttledByCriticalGap, true);
  assert.ok(shortForwarder.missingCriticalRoleIds.includes('forwarding_manager'));
  assert.ok(shortForwarder.outputMultiplier < 0.5);

  const staffedTrucker = evaluateBusinessWorkforceOutputV2('trucking_company', 1, 1, {
    general_manager: 2,
  });
  assert.equal(staffedTrucker.throttledByCriticalGap, false);
  assert.equal(staffedTrucker.outputMultiplier, 1);
});

test('Phase 6 specialist hiring respects labor-market education and scarcity multipliers', () => {
  const pool = { basic: 100, vocational: 60, tertiary: 30, advanced: 10 };
  const spaceMed = evaluateSpecialistHiringAvailability('space_medicine_officer', pool, 8);
  assert.equal(spaceMed.educationRequired, 'advanced');
  assert.equal(spaceMed.canHire, Math.floor(10 / 2.3)); // scarcity = 2.3 => 4 max
  assert.ok(spaceMed.scarcePoolPenaltyPct > 100);

  const docs = evaluateSpecialistHiringAvailability('freight_documentation_specialist', pool, 8);
  assert.equal(docs.educationRequired, 'vocational');
  assert.equal(docs.canHire, 8);
});
