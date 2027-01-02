import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NPC_POPULATION } from '../npc/population';
import { VERIFIED_PORTRAIT_COUNT, PENDING_PORTRAIT_COUNT } from '../npc/portraitManifest';
import {
  CANONICAL_TALENT_TIERS,
  CAPABILITY_KEYS,
  TALENT_CATALOG,
  TALENT_GACHA_SINGLE_FEE_USD,
  TALENT_GACHA_TEN_FEE_USD,
  getOverallCapabilityScore,
  getOverallReputationScore,
  getTalentTierDistribution,
} from './talentCatalog';
import {
  PERSONALITY_TRAITS,
  PROFESSIONAL_TRAITS,
  TALENT_TRAIT_LIBRARY,
  areTraitsCompatible,
  summarizeTraitModifiers,
} from './traitLibrary';
import {
  computeBannerOdds,
  computeOfferAcceptanceProbability,
  confirmTalentHire,
  createInitialTalentAcquisitionState,
  executeTalentGachaDraw,
  filterTalentCatalog,
  normalizeTalentAcquisitionState,
  submitRecruitmentOffer,
  terminateTalentContract,
  trainTalentCapability,
} from './talentEngine';

test('Talent catalog has exactly 500 unique Talents mapped 1-to-1 to existing 500 NPCs with exact tier distribution', () => {
  assert.equal(TALENT_CATALOG.length, 500);
  const talentIds = new Set<string>();
  const npcIds = new Set<string>();
  const fullNames = new Set<string>();
  const personalitySigs = new Set<string>();
  const combinedTraitSigs = new Set<string>();
  const skillSigs = new Set<string>();
  const employerSigs = new Set<string>();
  const reputationSigs = new Set<string>();
  const validNpcIds = new Set(NPC_POPULATION.map((n) => n.id));

  for (const t of TALENT_CATALOG) {
    assert.match(t.talentId, /^TAL-\d{4}$/);
    assert.ok(!talentIds.has(t.talentId), `Duplicate talentId ${t.talentId}`);
    assert.ok(!npcIds.has(t.npcId), `Duplicate npcId mapping ${t.npcId}`);
    assert.ok(!fullNames.has(t.fullName.toLowerCase()), `Duplicate talent fullName ${t.fullName}`);
    assert.ok(validNpcIds.has(t.npcId), `Unknown NPC identity ${t.npcId}`);
    talentIds.add(t.talentId);
    npcIds.add(t.npcId);
    fullNames.add(t.fullName.toLowerCase());

    const pSig = [...t.personalityTraitIds].sort().join('|');
    const cSig = `${pSig}||${[...t.professionalTraitIds].sort().join('|')}`;
    const sSig = [...t.specialistSkills].sort().join('|');
    const eSig = [...t.previousEmployers].sort().join('|');
    const rSig = [
      t.reputation.industryReputation,
      t.reputation.professionalRecognition,
      t.reputation.trustworthiness,
      t.reputation.publicReputation,
      t.reputation.businessNetworkInfluence,
      t.reputation.leadershipReputation,
      t.reputation.employerReputation,
      t.reputation.historicalTrackRecord,
    ].join('|');

    assert.ok(!personalitySigs.has(pSig), `Duplicate personality trait set for ${t.talentId}: ${pSig}`);
    assert.ok(!combinedTraitSigs.has(cSig), `Duplicate combined trait set for ${t.talentId}: ${cSig}`);
    assert.ok(!skillSigs.has(sSig), `Duplicate specialist skills for ${t.talentId}: ${sSig}`);
    assert.ok(!employerSigs.has(eSig), `Duplicate prior employers for ${t.talentId}: ${eSig}`);
    assert.ok(!reputationSigs.has(rSig), `Duplicate reputation profile for ${t.talentId}: ${rSig}`);

    personalitySigs.add(pSig);
    combinedTraitSigs.add(cSig);
    skillSigs.add(sSig);
    employerSigs.add(eSig);
    reputationSigs.add(rSig);

    // Every capability is valid 0-100
    for (const k of CAPABILITY_KEYS) {
      assert.ok(t.capabilities[k] >= 0 && t.capabilities[k] <= 100, `Out of range capability ${k}`);
    }
    assert.ok(Number.isInteger(t.recruitmentFeeUsd));
    assert.ok(Number.isInteger(t.expectedAnnualSalaryUsd));
    assert.ok(t.personalityTraitIds.length >= 3);
    assert.ok(t.professionalTraitIds.length >= 1);
    assert.ok(t.coreCapabilities.length >= 3);
    assert.ok(t.specialistSkills.length >= 2);
    assert.equal(t.portrait.borderless, true);
  }

  const dist = getTalentTierDistribution();
  assert.equal(dist.emerging, 180);
  assert.equal(dist.skilled, 120);
  assert.equal(dist.professional, 80);
  assert.equal(dist.senior, 55);
  assert.equal(dist.expert, 32);
  assert.equal(dist.distinguished, 18);
  assert.equal(dist.elite, 10);
  assert.equal(dist.luminary, 5);

  const expectedFees = [2_500, 7_500, 20_000, 55_000, 150_000, 400_000, 1_000_000, 2_500_000];
  assert.deepEqual(CANONICAL_TALENT_TIERS.map((t) => t.recruitmentFeeUsd), expectedFees);
  const probSum = CANONICAL_TALENT_TIERS.reduce((s, t) => s + t.baseProbabilityPct, 0);
  assert.equal(Math.round(probSum * 10) / 10, 100);
});

test('Trait library contains 20 personality and 12 professional traits with incompatibility and bounded modifiers', () => {
  assert.equal(PERSONALITY_TRAITS.length, 20);
  assert.equal(PROFESSIONAL_TRAITS.length, 12);
  assert.equal(TALENT_TRAIT_LIBRARY.length, 32);
  assert.equal(areTraitsCompatible('cautious', 'risk_tolerant'), false);
  assert.equal(areTraitsCompatible('collaborative', 'independent'), false);
  assert.equal(areTraitsCompatible('analytical', 'disciplined'), true);

  const bounded = summarizeTraitModifiers(['visionary', 'innovative', 'growth_architect', 'technical_innovator', 'ambitious', 'competitive']);
  assert.ok(bounded.innovationPct <= 18);
  assert.ok(bounded.productivityPct <= 18);
});

test('Specialist Tier III talent can outperform Tier V generalist in their core capability, and reputation is decoupled', () => {
  const tier3 = TALENT_CATALOG.filter((t) => t.tierId === 'professional');
  const tier5 = TALENT_CATALOG.filter((t) => t.tierId === 'expert');
  let beatCount = 0;
  for (const t3 of tier3) {
    const specialtyCap = t3.coreCapabilities[0];
    if (tier5.some((t5) => t3.capabilities[specialtyCap] > t5.capabilities[specialtyCap])) {
      beatCount += 1;
    }
  }
  assert.ok(beatCount > 0, 'At least one Tier III specialist must outperform a Tier V generalist in their specialty');

  // Verify reputation is not strictly equal to capability
  const diffs = TALENT_CATALOG.filter(
    (t) => Math.abs(getOverallReputationScore(t.reputation) - getOverallCapabilityScore(t.capabilities)) >= 4
  );
  assert.ok(diffs.length > 100, 'Reputation must remain meaningfully decoupled from capability');
});

test('Verified portraits reused cleanly from NPC manifest with exact on-disk count and zero duplicates', () => {
  const seenFiles = new Set<string>();
  let pending = 0;
  for (const t of TALENT_CATALOG) {
    if (t.portrait.status === 'verified') {
      assert.ok(t.portrait.file);
      assert.ok(!seenFiles.has(t.portrait.file));
      seenFiles.add(t.portrait.file);
      assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public', t.portrait.file)));
    } else {
      pending += 1;
    }
  }
  assert.equal(seenFiles.size, VERIFIED_PORTRAIT_COUNT);
  assert.equal(pending, PENDING_PORTRAIT_COUNT);
  assert.equal(seenFiles.size + pending, 500);
});

test('Gacha enforces whole USD fees, 10-pull uniqueness, idempotency, soft pity at 76, hard pity at 100, and exhausted fallback', () => {
  let state = createInitialTalentAcquisitionState(1000);

  // Insufficient funds rejected cleanly
  const broke = executeTalentGachaDraw(state, {
    bannerId: 'standard',
    count: 1,
    idempotencyKey: 'broke-1',
    availableCashUsd: 4999,
    now: 1001,
  });
  assert.equal(broke.ok, false);
  assert.equal(broke.chargeUsd, 0);

  // 10× search charges exactly $45,000 and guarantees 10 unique NPCs
  const ten = executeTalentGachaDraw(state, {
    bannerId: 'standard',
    count: 10,
    idempotencyKey: 'ten-1',
    availableCashUsd: 100_000,
    now: 1002,
  });
  assert.equal(ten.ok, true);
  assert.equal(ten.chargeUsd, TALENT_GACHA_TEN_FEE_USD);
  assert.equal(ten.record!.results.length, 10);
  const uniqueNpcs = new Set(ten.record!.results.map((r) => r.npcId));
  assert.equal(uniqueNpcs.size, 10);

  // Replay with same idempotencyKey returns stored draw with zero extra charge
  const replay = executeTalentGachaDraw(ten.state, {
    bannerId: 'standard',
    count: 10,
    idempotencyKey: 'ten-1',
    availableCashUsd: 0,
    now: 9999,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicateIdempotent, true);
  assert.equal(replay.chargeUsd, 0);
  assert.deepEqual(replay.record!.results, ten.record!.results);

  // Soft pity starts at draw 76 (+1pp per miss after 75)
  const odds75 = computeBannerOdds(state, 'standard', 74); // draw 75
  const odds76 = computeBannerOdds(state, 'standard', 75); // draw 76
  const odds80 = computeBannerOdds(state, 'standard', 79); // draw 80
  const odds100 = computeBannerOdds(state, 'standard', 99); // draw 100
  assert.equal(odds75.softPityActive, false);
  assert.equal(odds76.softPityActive, true);
  assert.equal(odds76.odds.find((o) => o.tierId === 'luminary')!.effectivePct, 2); // 1% base + 1pp
  assert.equal(odds80.odds.find((o) => o.tierId === 'luminary')!.effectivePct, 6); // 1% base + 5pp
  assert.equal(odds100.hardPityActive, true);
  assert.equal(odds100.odds.find((o) => o.tierId === 'luminary')!.effectivePct, 100);

  // Hard pity guarantees Luminary and resets pity counter to 0
  state = {
    ...state,
    pityByBanner: {
      ...state.pityByBanner,
      standard: { pullsSinceLuminary: 99, totalPulls: 99, luminaryPulls: 0 },
    },
  };
  const guaranteed = executeTalentGachaDraw(state, {
    bannerId: 'standard',
    count: 1,
    idempotencyKey: 'hard-pity-100',
    availableCashUsd: TALENT_GACHA_SINGLE_FEE_USD,
    now: 2000,
  });
  assert.equal(guaranteed.ok, true);
  assert.equal(guaranteed.record!.results[0].tierId, 'luminary');
  assert.equal(guaranteed.state.pityByBanner.standard.pullsSinceLuminary, 0);
  assert.equal(guaranteed.state.pityByBanner.standard.luminaryPulls, 1);

  // Exhausted Luminary pool falls back honestly at hard pity
  const allLuminaries = TALENT_CATALOG.filter((t) => t.tierId === 'luminary');
  const exhaustedState = {
    ...state,
    contracts: allLuminaries.map((t, idx) => ({
      contractId: `TCT-EX-${idx}`,
      offerId: `TOF-EX-${idx}`,
      talentId: t.talentId,
      npcId: t.npcId,
      businessId: 'lemonade',
      roleId: 'exec',
      roleLabel: 'Executive',
      hiredAt: 100,
      contractMonths: 24,
      annualSalaryUsd: t.expectedAnnualSalaryUsd,
      benefitsTier: 'executive' as const,
      benefitsCostAnnualUsd: 100000,
      performanceBonusPct: 10,
      recruitmentFeePaidUsd: t.recruitmentFeeUsd,
      workConditions: 'flexible' as const,
      status: 'active' as const,
      terminatedAt: null,
      terminationCostUsd: 0,
      terminationReason: null,
      trainingInvestedUsd: 0,
      trainingSessions: 0,
      journalEntryId: null,
      linkedEmployeeId: null,
    })),
    pityByBanner: {
      ...state.pityByBanner,
      standard: { pullsSinceLuminary: 99, totalPulls: 99, luminaryPulls: 5 },
    },
  };
  const fallback = executeTalentGachaDraw(exhaustedState, {
    bannerId: 'standard',
    count: 1,
    idempotencyKey: 'hard-pity-fallback',
    availableCashUsd: TALENT_GACHA_SINGLE_FEE_USD,
    now: 2500,
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.record!.fallbackApplied, true);
  assert.equal(fallback.record!.results[0].tierId, 'elite');
});

test('Offer negotiation, signing fee separation, duplicate-employment guard, training, termination, and round-trip normalization work deterministically', () => {
  const talent = TALENT_CATALOG.find((t) => t.tierId === 'skilled')!;
  let state = createInitialTalentAcquisitionState(1000);

  const highOdds = computeOfferAcceptanceProbability({
    talent,
    offeredAnnualSalaryUsd: Math.round(talent.expectedAnnualSalaryUsd * 1.3),
    contractMonths: 24,
    benefitsTier: 'executive',
    workConditions: 'flexible',
    performanceBonusPct: 20,
    companyReputationScore: 80,
    relationshipStage: 'CLOSE_FRIEND',
  });
  const lowOdds = computeOfferAcceptanceProbability({
    talent,
    offeredAnnualSalaryUsd: Math.round(talent.expectedAnnualSalaryUsd * 0.65),
    contractMonths: 48,
    benefitsTier: 'standard',
    workConditions: 'onsite',
    performanceBonusPct: 0,
    companyReputationScore: 20,
    relationshipStage: 'STRANGER',
  });
  assert.ok(highOdds > lowOdds);

  const offered = submitRecruitmentOffer(state, {
    talent,
    businessId: 'coffee_shop',
    roleId: 'manager',
    roleLabel: 'General Manager',
    offeredAnnualSalaryUsd: Math.round(talent.expectedAnnualSalaryUsd * 1.35),
    contractMonths: 24,
    benefitsTier: 'executive',
    workConditions: 'flexible',
    performanceBonusPct: 20,
    companyReputationScore: 90,
    relationshipStage: 'CLOSE_FRIEND',
    idempotencyKey: 'offer-test-1',
    now: 1200,
  });
  assert.equal(offered.ok, true);
  assert.equal(offered.offer!.status, 'accepted');
  state = offered.state;

  const hired = confirmTalentHire(state, offered.offer!.offerId, 100_000, 1300, 'JRN-1');
  assert.equal(hired.ok, true);
  assert.equal(hired.chargeUsd, talent.recruitmentFeeUsd);
  state = hired.state;

  // Duplicate active employment blocked
  const dup = submitRecruitmentOffer(state, {
    talent,
    businessId: 'restaurant',
    roleId: 'cook',
    roleLabel: 'Chef',
    offeredAnnualSalaryUsd: talent.expectedAnnualSalaryUsd * 2,
    contractMonths: 24,
    benefitsTier: 'executive',
    workConditions: 'flexible',
    performanceBonusPct: 20,
    companyReputationScore: 90,
    relationshipStage: 'FRIEND',
    idempotencyKey: 'offer-dup',
    now: 1400,
  });
  assert.equal(dup.ok, false);

  // Training improves capability & records separate cost
  const capKey = talent.coreCapabilities[0];
  const trained = trainTalentCapability(state, talent.talentId, capKey, 50_000, 1500, 'JRN-2');
  assert.equal(trained.ok, true);
  assert.ok(trained.chargeUsd > 0);
  state = trained.state;

  // Termination returns candidate cleanly to available pool
  const terminated = terminateTalentContract(state, hired.contract!.contractId, 'Role restructuring', 50_000, 1600, 'JRN-3');
  assert.equal(terminated.ok, true);
  assert.ok(terminated.chargeUsd > 0);
  state = terminated.state;
  const availableAfter = filterTalentCatalog(state, { availability: 'available' });
  assert.ok(availableAfter.some((t) => t.talentId === talent.talentId));

  // Save normalization round-trip preserves full state
  const normalized = normalizeTalentAcquisitionState(JSON.parse(JSON.stringify(state)), 2000);
  assert.equal(normalized.transactions.length, 3);
  assert.equal(normalized.developmentHistory.length, 1);
  assert.equal(normalized.contracts[0].status, 'terminated');
});
