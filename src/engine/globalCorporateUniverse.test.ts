import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTORS } from './data/industries';
import {
  GLOBAL_CORPORATE_COMPANIES,
  computeGlobalCorporateUniverse,
  validateGlobalCorporateUniverse,
} from './globalCorporateUniverse';

test('fictional corporate catalogue is unique and covers all 15 modeled sectors', () => {
  const validation = validateGlobalCorporateUniverse();
  assert.equal(validation.valid, true, validation.errors.join('; '));
  assert.equal(GLOBAL_CORPORATE_COMPANIES.length, 500);
  assert.deepEqual(
    new Set(GLOBAL_CORPORATE_COMPANIES.map((company) => company.sectorId)),
    new Set(SECTORS.map((sector) => sector.id))
  );
  assert.equal(new Set(GLOBAL_CORPORATE_COMPANIES.map((company) => company.id)).size, 500);
  assert.equal(new Set(GLOBAL_CORPORATE_COMPANIES.map((company) => company.name.toLowerCase())).size, 500);
});

test('generated cohort identities are distinct from the original company catalogue', () => {
  const names = GLOBAL_CORPORATE_COMPANIES.map((company) => company.name.toLowerCase());
  const ids = GLOBAL_CORPORATE_COMPANIES.map((company) => company.id);
  const tickers = GLOBAL_CORPORATE_COMPANIES.flatMap((company) => company.ticker ? [company.ticker] : []);
  assert.equal(new Set(names).size, names.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(tickers).size, tickers.length);
  assert.equal(GLOBAL_CORPORATE_COMPANIES.filter((company) => company.id.startsWith('world-firm-')).length, 458);
});

test('public company profiles map one-to-one to the fictional capital-market seed set', () => {
  const publicCompanies = GLOBAL_CORPORATE_COMPANIES.filter((company) => company.ownership === 'public');
  assert.equal(publicCompanies.length, 100);
  assert.ok(publicCompanies.every((company) => company.ticker && company.exchangeId && company.marketListingId));
  assert.equal(new Set(publicCompanies.map((company) => company.ticker)).size, publicCompanies.length);
  assert.equal(new Set(publicCompanies.map((company) => company.marketListingId)).size, publicCompanies.length);
  assert.ok(GLOBAL_CORPORATE_COMPANIES.filter((company) => company.ownership === 'private')
    .every((company) => !company.ticker && !company.marketListingId && !company.exchangeId));
});

test('global corporate metrics are deterministic and bounded', () => {
  const worldTime = { elapsedSeconds: 365.2425 * 86_400 * 3 };
  const first = computeGlobalCorporateUniverse(worldTime);
  const second = computeGlobalCorporateUniverse(worldTime);
  assert.deepEqual(first, second);
  assert.equal(first.companyCount, 500);
  assert.equal(first.listedCompanyCount, 100);
  assert.equal(first.privateCompanyCount, 400);
  assert.equal(first.sectorCount, 15);
  assert.ok(first.aggregateRevenueUsdBn > 0);
  assert.ok(first.companies.every((company) =>
    company.revenueUsdBn > 0
    && Number.isFinite(company.revenueUsdBn)
    && Number.isFinite(company.operatingProfitUsdBn)
    && company.estimatedEnterpriseValueUsdBn > 0
    && company.annualGrowthPct >= -20
    && company.annualGrowthPct <= 35
    && company.competitiveIndex >= 0
    && company.competitiveIndex <= 100
    && company.sourceClassification === 'SIMULATED'
  ));
});

test('sector rankings are deterministic within each modeled industry', () => {
  const snapshot = computeGlobalCorporateUniverse({ elapsedSeconds: 45 * 86_400 });
  const groups = new Map<string, typeof snapshot.companies>();
  for (const company of snapshot.companies) {
    const peers = groups.get(company.profile.sectorId) ?? [];
    peers.push(company);
    groups.set(company.profile.sectorId, peers);
    assert.ok(company.sectorRank >= 1);
    assert.ok(company.catalogueRevenueSharePct > 0 && company.catalogueRevenueSharePct <= 100);
  }
  for (const peers of groups.values()) {
    const rankedByRevenue = [...peers].sort(
      (a, b) => b.revenueUsdBn - a.revenueUsdBn || a.profile.id.localeCompare(b.profile.id)
    );
    assert.deepEqual(
      rankedByRevenue.map((company) => company.sectorRank),
      rankedByRevenue.map((_, index) => index + 1)
    );
    const shareTotal = peers.reduce((sum, company) => sum + company.catalogueRevenueSharePct, 0);
    assert.ok(Math.abs(shareTotal - 100) < 1e-7);
  }
});

test('world-clock changes alter modeled company conditions deterministically', () => {
  const start = computeGlobalCorporateUniverse({ elapsedSeconds: 0 });
  const later = computeGlobalCorporateUniverse({ elapsedSeconds: 90 * 86_400 });
  assert.notDeepEqual(start.companies.map((company) => company.revenueUsdBn), later.companies.map((company) => company.revenueUsdBn));
  assert.notEqual(start.cyclePhase, later.cyclePhase);
});

test('invalid world-clock values safely fall back to initial simulation state', () => {
  assert.deepEqual(
    computeGlobalCorporateUniverse({ elapsedSeconds: Number.NaN }),
    computeGlobalCorporateUniverse({ elapsedSeconds: 0 })
  );
});
