import test from 'node:test';
import assert from 'node:assert/strict';
import { cmp, fromNumber, pow10, sub, ZERO } from './bigNum';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';
import { RESEARCH_NODES } from './data/research';
import { SECTORS } from './data/industries';
import {
  encodeEnvelope,
  exportBackupCode,
  importBackupBundle,
  loadGameFromStorage,
  parseEnvelopeBundle,
  saveGameToStorage,
} from './saveManager';
import {
  advanceRivalLeague,
  appendLeaderboardHistorySnapshot,
  captureLeaderboardHistoryIfDue,
  createLeaderboardHistorySnapshot,
  LEADERBOARD_HISTORY_INTERVAL_SECONDS,
  LEADERBOARD_HISTORY_MAX_SNAPSHOTS,
  buildLeaderboardEntries,
  calculateEmpirePowerRating,
  calculateComparableWorkforceCoveragePct,
  rankLeaderboardEntries,
  createInitialRivalLeague,
  getPlayerEmpireScore,
  getRivalEmpireScore,
  getRivalCompetitiveIntelligence,
  RIVAL_PROFILES,
  loadLocalRivalLeague,
  MAX_RIVAL_CATCH_UP_SECONDS,
  saveLocalRivalLeague,
  LOCAL_RIVAL_SAVE_KEY,
  type RivalStorageLike,
} from './rivalLeague';

function memoryStorage(): RivalStorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

test('local rival league creates nine distinct, persistent AI company competitors', () => {
  const league = createInitialRivalLeague(1_800_000_000_000);
  assert.equal(league.rivals.length, 9);
  assert.equal(new Set(league.rivals.map((rival) => rival.id)).size, 9);
  assert.ok(league.rivals.every((rival) => rival.assets.m > 0));
  assert.ok(league.rivals.every((rival) => rival.recentActivity.length > 0));
});

test('complete save snapshots persist and restore GameState with the matching Rival League', () => {
  const storage = memoryStorage();
  const state = createInitialState(1_800_000_000_000);
  const league = advanceRivalLeague(createInitialRivalLeague(1_800_000_000_000), 3_600, 250);

  const saved = saveGameToStorage(state, storage, league);
  assert.equal(saved.ok, true);

  const restored = loadGameFromStorage(storage);
  assert.equal(restored.corrupted, false);
  assert.ok(restored.state);
  assert.ok(restored.rivalLeague);
  assert.equal(restored.rivalLeague.simulatedSeconds, league.simulatedSeconds);
  assert.equal(restored.rivalLeague.rivals[0].totalActions, league.rivals[0].totalActions);
});

test('complete snapshot checksum detects Rival League payload tampering', () => {
  const state = createInitialState(1_800_000_000_000);
  const league = createInitialRivalLeague(1_800_000_000_000);
  const envelope = JSON.parse(encodeEnvelope(state, league)) as {
    rivalLeague: { simulatedSeconds: number };
  };
  envelope.rivalLeague.simulatedSeconds += 1;

  assert.equal(parseEnvelopeBundle(JSON.stringify(envelope)), null);
});

test('rivals advance with funded decisions, chronological timestamps, and bounded caps', () => {
  const before = createInitialRivalLeague(1_800_000_000_000);
  const after = advanceRivalLeague(before, 3_600, 250);
  assert.equal(after.simulatedSeconds, 3_600);
  assert.ok(after.rivals.every((rival) => rival.totalActions > 0));
  assert.ok(after.rivals.some((rival) => (rival.lastActionSimSeconds ?? 0) > 0));
  assert.ok(after.rivals.some((rival, index) => cmp(rival.assets, before.rivals[index].assets) !== 0));
  assert.ok(after.rivals.every((rival) => Number.isFinite(rival.nextDecisionInSeconds)));
  assert.ok(after.rivals.every((rival) => rival.researchCompleted <= RESEARCH_NODES.length));
  assert.ok(after.rivals.every((rival) => rival.researchFacilities <= 6));
});

test('rival decisions are deterministic for the same initial state and elapsed time', () => {
  const initial = createInitialRivalLeague(1_800_000_000_000);
  const first = advanceRivalLeague(initial, 2_700, 425);
  const second = advanceRivalLeague(initial, 2_700, 425);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
});

test('empire power rating is bounded, weights all eight dimensions including mastery, and penalizes losses', () => {
  const base = {
    netEquity: { m: 1, e: 80 },
    totalAssets: { m: 1, e: 82 },
    lifetimeNetProfit: { m: 1, e: 75 },
    revenuePerSecond: { m: 1, e: 30 },
    netIncomePerSecond: { m: 1, e: 28 },
    operatingMarginPct: 24,
    companies: 250,
    branches: 600,
    sectors: 8,
    workforce: 250_000,
    workforceCoveragePct: 92,
    population: { m: 1, e: 12 },
    researchCompleted: RESEARCH_NODES.length,
    researchFacilities: 6,
    researchPoints: { m: 1, e: 24 },
    prestigeCount: 4,
    prestigePower: { m: 1, e: 18 },
  };
  const rating = calculateEmpirePowerRating(base);
  for (const value of Object.values(rating)) {
    assert.ok(Number.isFinite(value));
    assert.ok(value >= 0 && value <= 1000);
  }
  assert.ok(rating.total > 0);
  assert.ok(rating.mastery > 0);

  const zeroPop = calculateEmpirePowerRating({ ...base, population: ZERO });
  assert.ok(rating.population > zeroPop.population);
  assert.ok(rating.total > zeroPop.total);

  const operatingLoss = calculateEmpirePowerRating({
    ...base,
    lifetimeNetProfit: ZERO,
    netIncomePerSecond: { m: -1, e: 28 },
    operatingMarginPct: -40,
  });
  assert.equal(operatingLoss.profitability, 0);
});

test('day-0 player gets 0 operations with 0 companies and legacy auto-core upgrades count toward innovation', () => {
  const fresh = createInitialState(1_800_000_000_000);
  const freshScore = getPlayerEmpireScore(fresh, computeEconomy(fresh));
  assert.equal(freshScore.operations, 0);

  const legacyState = {
    ...fresh,
    upgrades: ['auto_executive_assistant', 'auto_algorithmic_desk'],
  };
  const legacyScore = getPlayerEmpireScore(legacyState, computeEconomy(legacyState));
  assert.ok(legacyScore.innovation > freshScore.innovation);
});

test('rival accounting preserves negative net equity and excludes cash from totalAssets', () => {
  const state = createInitialState(1_800_000_000_000);
  const economy = computeEconomy(state);
  const league = createInitialRivalLeague(state.createdAt);
  const indebted = {
    ...league,
    rivals: league.rivals.map((rival, index) =>
      index === 0
        ? { ...rival, cash: fromNumber(100), assets: fromNumber(500), debt: fromNumber(2_000) }
        : rival
    ),
  };
  const entries = buildLeaderboardEntries(state, economy, indebted, 'wealth');
  const firstRivalEntry = entries.find((entry) => entry.id === indebted.rivals[0].id);
  assert.ok(firstRivalEntry);
  assert.ok(firstRivalEntry.wealth.m < 0);
  assert.equal(cmp(firstRivalEntry.wealth, sub(fromNumber(600), fromNumber(2_000))), 0);

  const cashRichRival = {
    ...league.rivals[0],
    assets: pow10(20),
    cash: pow10(25),
    debt: ZERO,
  };
  const baselineRival = {
    ...league.rivals[0],
    assets: pow10(20),
    cash: ZERO,
    debt: ZERO,
  };
  const richScore = getRivalEmpireScore(cashRichRival);
  const baseScore = getRivalEmpireScore(baselineRival);
  // Adding cash improves netEquity (financial), but scale uses totalAssets (excludes cash)
  assert.equal(richScore.scale, baseScore.scale);
  assert.ok(richScore.financial > baseScore.financial);
});

test('employee is excluded from the leaderboard until a business is owned; owner joins all nine rivals', () => {
  const initial = createInitialState(1_800_000_000_000);
  const employeeState = { ...initial, career: { ...initial.career!, status: 'ACTIVE' as const } };
  const league = advanceRivalLeague(createInitialRivalLeague(initial.createdAt), 900, 0);
  const employeeEconomy = computeEconomy(employeeState);
  const employeeEntries = buildLeaderboardEntries(employeeState, employeeEconomy, league, 'overall');

  assert.equal(employeeEntries.length, 9);
  assert.equal(employeeEntries.some((entry) => entry.kind === 'player'), false);
  assert.equal(employeeEntries[0].id, 'twenty-8-corporation');
  assert.equal(employeeEntries[0].name, 'TWENTY 8');
  assert.equal(employeeEntries[0].rank, 1);

  const ownerState = {
    ...initial,
    businesses: {
      ...initial.businesses,
      restaurant: { owned: 1, level: 1, branches: 1 },
    },
  };
  const ownerEconomy = computeEconomy(ownerState);
  for (const category of ['overall', 'wealth', 'profitability', 'industrial', 'scale', 'population', 'innovation', 'prestige', 'mastery'] as const) {
    const entries = buildLeaderboardEntries(ownerState, ownerEconomy, league, category);
    assert.equal(entries.length, 10);
    assert.equal(entries.filter((entry) => entry.kind === 'player').length, 1);
    assert.ok(entries.every((entry, index) => {
      if (index === 0) return entry.rank === 1;
      const previous = entries[index - 1];
      const expectedRank = entry.score === previous.score ? previous.rank : index + 1;
      return entry.rank === expectedRank && previous.score >= entry.score;
    }));
  }
});

test('local rival league storage and backup bundle round-trip cleanly and recover corrupt payloads', () => {
  const storage = memoryStorage();
  const initial = advanceRivalLeague(createInitialRivalLeague(1_800_000_000_000), 600, 100);
  assert.equal(saveLocalRivalLeague(initial, storage), true);
  const restored = loadLocalRivalLeague(storage, 1_800_000_001_000);
  assert.equal(restored.rivals.length, 9);
  assert.equal(restored.simulatedSeconds, initial.simulatedSeconds);
  assert.equal(restored.rivals[0].totalActions, initial.rivals[0].totalActions);

  const legacyEightCompanyLeague = {
    ...initial,
    rivals: initial.rivals.filter((rival) => rival.id !== 'twenty-8-corporation'),
  };
  storage.setItem(LOCAL_RIVAL_SAVE_KEY, JSON.stringify(legacyEightCompanyLeague));
  const migrated = loadLocalRivalLeague(storage, 1_800_000_001_500);
  assert.equal(migrated.rivals.length, 9);
  assert.ok(migrated.rivals.some((rival) => rival.id === 'twenty-8-corporation'));

  const playerState = createInitialState(1_800_000_000_000);
  const backupCode = exportBackupCode(playerState, initial);
  const bundle = importBackupBundle(backupCode);
  assert.ok(bundle);
  assert.ok(bundle.rivalLeague);
  assert.equal(bundle.rivalLeague.simulatedSeconds, initial.simulatedSeconds);

  const legacyCode = exportBackupCode(playerState);
  const legacyBundle = importBackupBundle(legacyCode);
  assert.ok(legacyBundle);
  assert.equal(legacyBundle.rivalLeague, null);

  storage.setItem(LOCAL_RIVAL_SAVE_KEY, '{not-json');
  const recovered = loadLocalRivalLeague(storage, 1_800_000_002_000);
  assert.equal(recovered.rivals.length, 9);
  assert.equal(recovered.simulatedSeconds, 0);
});

test('rival catch-up defaults to one day and honors explicit maxOfflineHours override up to 72h', () => {
  const initial = createInitialRivalLeague(1_800_000_000_000);
  const afterDefault = advanceRivalLeague(initial, MAX_RIVAL_CATCH_UP_SECONDS * 4, 0);
  assert.equal(afterDefault.simulatedSeconds, MAX_RIVAL_CATCH_UP_SECONDS);

  const after72h = advanceRivalLeague(initial, 72 * 3600, 0, 72 * 3600);
  assert.equal(after72h.simulatedSeconds, 72 * 3600);
});

test('leaderboard reflects saved company identity only after the player owns a business', () => {
  const base = createInitialState(1_800_000_000_000);
  const ownerWithoutCompanyName = {
    ...base,
    businesses: { ...base.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
    playerProfile: {
      ...base.playerProfile!,
      displayName: 'Personal Owner Name',
      companyPublicName: '',
      title: 'Founder & Chairperson',
    },
  };
  const economyNoName = computeEconomy(ownerWithoutCompanyName);
  const league = createInitialRivalLeague(ownerWithoutCompanyName.createdAt);
  const playerDefault = buildLeaderboardEntries(ownerWithoutCompanyName, economyNoName, league).find((entry) => entry.kind === 'player');
  assert.ok(playerDefault);
  assert.equal(playerDefault.name, 'Independent Enterprise');
  assert.notEqual(playerDefault.name, 'Personal Owner Name');

  const owner = {
    ...ownerWithoutCompanyName,
    playerProfile: {
      ...ownerWithoutCompanyName.playerProfile!,
      companyPublicName: 'Sovereign Holdings',
    },
  };
  const economy = computeEconomy(owner);
  const player = buildLeaderboardEntries(owner, economy, league).find((entry) => entry.kind === 'player');

  assert.ok(player);
  assert.equal(player.name, 'Sovereign Holdings');
  assert.equal(player.subtitle, 'Founder & Chairperson');
});

test('EPR remains differentiable beyond 10^150 through Omega Horizon magnitudes', () => {
  const base = {
    netEquity: { m: 1, e: 80 }, totalAssets: { m: 1, e: 82 }, lifetimeNetProfit: { m: 1, e: 75 },
    revenuePerSecond: { m: 1, e: 30 }, netIncomePerSecond: { m: 1, e: 28 }, operatingMarginPct: 24,
    companies: 250, branches: 600, sectors: 8, workforce: 250_000, workforceCoveragePct: 92,
    population: { m: 1, e: 12 }, researchCompleted: RESEARCH_NODES.length, researchFacilities: 6,
    researchPoints: { m: 1, e: 24 }, prestigeCount: 4, prestigePower: { m: 1, e: 18 },
  };
  const ratingAt = (exponent: number) => calculateEmpirePowerRating({
    ...base, netEquity: { m: 1, e: exponent }, totalAssets: { m: 1, e: exponent },
    lifetimeNetProfit: { m: 1, e: exponent }, revenuePerSecond: { m: 1, e: exponent },
    netIncomePerSecond: { m: 1, e: exponent }, population: { m: 1, e: exponent },
    researchPoints: { m: 1, e: exponent }, prestigePower: { m: 1, e: exponent },
  });
  const exponents = [150, 200, 230, 1000], ratings = exponents.map(ratingAt);
  const dimensions = ['financial', 'profitability', 'scale', 'population', 'innovation', 'prestige'] as const;
  for (const dimension of dimensions) {
    for (let index = 1; index < ratings.length; index += 1) {
      assert.ok(ratings[index][dimension] > ratings[index - 1][dimension],
        `${dimension} failed to increase between 10^${exponents[index - 1]} and 10^${exponents[index]}`);
    }
    assert.ok(ratings[ratings.length - 1][dimension] < 1000);
  }
});

test('EPR operations rating and autonomous rivals recognize the complete sector catalogue', () => {
  const base = {
    netEquity: { m: 1, e: 40 }, totalAssets: { m: 1, e: 40 }, lifetimeNetProfit: { m: 1, e: 30 },
    revenuePerSecond: { m: 1, e: 20 }, netIncomePerSecond: { m: 1, e: 18 }, operatingMarginPct: 20,
    companies: 100, branches: 200, sectors: 10, workforce: 20_000, workforceCoveragePct: 90,
    population: { m: 1, e: 10 }, researchCompleted: 5, researchFacilities: 2,
    researchPoints: { m: 1, e: 15 }, prestigeCount: 1, prestigePower: { m: 1, e: 10 },
  };
  assert.ok(calculateEmpirePowerRating({ ...base, sectors: SECTORS.length }).operations >
    calculateEmpirePowerRating(base).operations);
  assert.ok(createInitialRivalLeague(1_800_000_000_000).rivals.every(rival => rival.sectors <= SECTORS.length));
});

test('leaderboard ties receive competition ranks without prioritizing the player', () => {
  const ranked = rankLeaderboardEntries([
    { id: 'local-player', score: 800 },
    { id: 'ai-rival-alpha', score: 800 },
    { id: 'ai-rival-beta', score: 650 },
    { id: 'ai-rival-gamma', score: 650 },
    { id: 'ai-rival-delta', score: 600 },
  ]);

  assert.deepEqual(ranked.map((entry) => entry.id), [
    'ai-rival-alpha', 'local-player', 'ai-rival-beta', 'ai-rival-gamma', 'ai-rival-delta',
  ]);
  assert.deepEqual(ranked.map((entry) => entry.rank), [1, 1, 3, 3, 5]);
});

test('competitive intelligence assigns staged objectives and reacts to player discipline leads', () => {
  const league = createInitialRivalLeague(1_800_000_000_000);
  const nova = league.rivals.find((rival) => rival.id === 'nova-forge');
  const profile = RIVAL_PROFILES.find((item) => item.id === 'nova-forge');
  assert.ok(nova && profile);
  const intelligence = getRivalCompetitiveIntelligence(nova, profile, {
    sectors: nova.sectors + 3,
    researchCompleted: 0,
    prestigeCount: 0,
  });
  assert.equal(intelligence.specialization, 'Industrial Depth');
  assert.equal(intelligence.targetId, 'industrial-sector-10');
  assert.equal(intelligence.preferredAction, 'industrial');
  assert.equal(intelligence.playerAhead, true);
  assert.ok(intelligence.progressPct >= 0 && intelligence.progressPct <= 100);
});

test('expansion and infrastructure rivals react when the player leads comparable disciplines', () => {
  const league = createInitialRivalLeague(1_800_000_000_000);
  const expansionRival = league.rivals.find((rival) => rival.id === 'obsidian-holdings');
  const expansionProfile = RIVAL_PROFILES.find((profile) => profile.id === 'obsidian-holdings');
  const infrastructureRival = league.rivals.find((rival) => rival.id === 'aetheris-group');
  const infrastructureProfile = RIVAL_PROFILES.find((profile) => profile.id === 'aetheris-group');
  assert.ok(expansionRival && expansionProfile && infrastructureRival && infrastructureProfile);

  const expansionSignal = getRivalCompetitiveIntelligence(expansionRival, expansionProfile, {
    sectors: 0, researchCompleted: 0, prestigeCount: 0, companies: expansionRival.companies + 50,
  });
  const infrastructureSignal = getRivalCompetitiveIntelligence(infrastructureRival, infrastructureProfile, {
    sectors: 0, researchCompleted: 0, prestigeCount: 0, serviceFacilities: infrastructureRival.serviceFacilities + 20,
  });

  assert.equal(expansionSignal.preferredAction, 'expansion');
  assert.equal(expansionSignal.playerAhead, true);
  assert.equal(infrastructureSignal.preferredAction, 'infrastructure');
  assert.equal(infrastructureSignal.playerAhead, true);
});

test('TWENTY 8 has a full-spectrum employer specialization and a staged enterprise objective', () => {
  const league = createInitialRivalLeague(1_800_000_000_000);
  const twenty8 = league.rivals.find((rival) => rival.id === 'twenty-8-corporation');
  const profile = RIVAL_PROFILES.find((item) => item.id === 'twenty-8-corporation');
  assert.ok(twenty8 && profile);
  assert.equal(profile.isEmployer, true);
  assert.equal(profile.specialization, 'enterprise');
  const intelligence = getRivalCompetitiveIntelligence(twenty8, profile);
  assert.ok(intelligence.targetLabel.length > 0);
  assert.ok(intelligence.progressPct >= 0 && intelligence.progressPct <= 100);
});

test('competitive decisions remain deterministic with player-aware intelligence enabled', () => {
  const initial = createInitialRivalLeague(1_800_000_000_000);
  const metrics = { sectors: 7, researchCompleted: 8, prestigeCount: 2 };
  const first = advanceRivalLeague(initial, 3_600, 500, MAX_RIVAL_CATCH_UP_SECONDS, metrics);
  const second = advanceRivalLeague(initial, 3_600, 500, MAX_RIVAL_CATCH_UP_SECONDS, metrics);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
});

test('player and AI workforce coverage share the same headcount benchmark', () => {
  assert.equal(calculateComparableWorkforceCoveragePct(200, 1, 1), 100);
  assert.equal(calculateComparableWorkforceCoveragePct(100, 1, 1), 50);
  assert.equal(calculateComparableWorkforceCoveragePct(500, 1, 1), 100);
  assert.equal(calculateComparableWorkforceCoveragePct(0, 0, 0), 0);
});


test('leaderboard history snapshots cover all ranking categories and preserve employee eligibility', () => {
  const initial = createInitialState(1_800_000_000_000);
  const employeeState = { ...initial, career: { ...initial.career!, status: 'ACTIVE' as const } };
  const employeeEconomy = computeEconomy(employeeState);
  const league = {
    ...createInitialRivalLeague(initial.createdAt),
    simulatedSeconds: LEADERBOARD_HISTORY_INTERVAL_SECONDS,
  };

  const snapshot = createLeaderboardHistorySnapshot(employeeState, employeeEconomy, league, 1_800_000_000_123);

  assert.equal(snapshot.algorithmVersion, 'empire-power-v1');
  assert.equal(snapshot.id, 'leaderboard:empire-power-v1:1');
  assert.equal(snapshot.rankings.overall.length, 9);
  assert.equal(snapshot.rankings.overall[0].id, 'twenty-8-corporation');
  assert.equal(snapshot.rankings.overall[0].rank, 1);
  assert.equal(snapshot.rankings.overall.some((entry) => entry.id === 'local-player'), false);
  assert.deepEqual(
    Object.keys(snapshot.rankings).sort(),
    ['industrial', 'innovation', 'mastery', 'overall', 'population', 'prestige', 'profitability', 'scale', 'wealth'].sort()
  );
});

test('leaderboard history capture is bucket-idempotent and keeps at most 96 records', () => {
  const initial = createInitialState(1_800_000_000_000);
  const economy = computeEconomy(initial);
  const base = createInitialRivalLeague(initial.createdAt);
  const due = {
    ...base,
    simulatedSeconds: LEADERBOARD_HISTORY_INTERVAL_SECONDS,
  };
  const captured = captureLeaderboardHistoryIfDue(initial, economy, due, 1_800_000_000_000);

  assert.equal(captured.history?.length, 1);
  assert.equal(captureLeaderboardHistoryIfDue(initial, economy, captured, 1_800_000_000_100), captured);

  let rolling = base;
  const template = createLeaderboardHistorySnapshot(
    initial,
    economy,
    { ...base, simulatedSeconds: LEADERBOARD_HISTORY_INTERVAL_SECONDS },
    1_800_000_000_000
  );
  for (let index = 1; index <= LEADERBOARD_HISTORY_MAX_SNAPSHOTS + 4; index += 1) {
    rolling = appendLeaderboardHistorySnapshot(rolling, {
      ...template,
      id: `history-test-${index}`,
      capturedAt: 1_800_000_000_000 + index,
      simulatedSeconds: index * LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    });
  }

  assert.equal(rolling.history?.length, LEADERBOARD_HISTORY_MAX_SNAPSHOTS);
  assert.equal(rolling.history?.[0].id, 'history-test-5');
  assert.equal(rolling.history?.at(-1)?.id, `history-test-${LEADERBOARD_HISTORY_MAX_SNAPSHOTS + 4}`);
});

test('growing player climbs from #10 past entry and mid-tier rivals instead of remaining stuck at #10', () => {
  const base = createInitialState(1_800_000_000_000);
  const league = advanceRivalLeague(createInitialRivalLeague(base.createdAt), 3_600, 120);

  const starter = {
    ...base,
    businesses: {
      ...base.businesses,
      'street-cafe': { owned: 1, level: 1, branches: 1 },
    },
  };
  const starterEntries = buildLeaderboardEntries(starter, computeEconomy(starter), league, 'overall');
  const starterRank = starterEntries.find((entry) => entry.kind === 'player')?.rank ?? 99;
  assert.equal(starterRank, 10);

  const growing = {
    ...base,
    cash: fromNumber(5_000_000),
    lifetimeNetProfit: fromNumber(2_500_000),
    businesses: {
      ...base.businesses,
      'street-cafe': { owned: 15, level: 3, branches: 5 },
      restaurant: { owned: 10, level: 2, branches: 3 },
    },
  };
  const growingEntries = buildLeaderboardEntries(growing, computeEconomy(growing), league, 'overall');
  const growingRank = growingEntries.find((entry) => entry.kind === 'player')?.rank ?? 99;
  assert.ok(growingRank < 10, `expected growing player rank < 10, got ${growingRank}`);

  const diversified = {
    ...base,
    cash: fromNumber(500_000_000),
    lifetimeNetProfit: fromNumber(1_000_000_000),
    businesses: {
      ...base.businesses,
      'street-cafe': { owned: 40, level: 5, branches: 15 },
      restaurant: { owned: 30, level: 4, branches: 12 },
      'logistics-hub': { owned: 15, level: 3, branches: 6 },
    },
  };
  const diversifiedEntries = buildLeaderboardEntries(diversified, computeEconomy(diversified), league, 'overall');
  const diversifiedRank = diversifiedEntries.find((entry) => entry.kind === 'player')?.rank ?? 99;
  assert.ok(diversifiedRank < growingRank, `expected diversified rank ${diversifiedRank} < ${growingRank}`);
});
