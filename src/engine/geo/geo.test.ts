import test from 'node:test';
import assert from 'node:assert/strict';
import { GEO_COUNTRIES, GEO_COUNTRY_MAP } from './atlas';
import {
  buildTradeCorridors,
  computeSubsolarPoint,
  computeTransitDays,
  getCountryLensStyle,
  getUnlockedRealms,
  haversineDistanceKm,
} from './calculations';

test('atlas defines 12 unique countries including all 6 rulebook jurisdictions', () => {
  assert.equal(GEO_COUNTRIES.length, 12);
  assert.equal(new Set(GEO_COUNTRIES.map((c) => c.id)).size, 12);
  assert.equal(new Set(GEO_COUNTRIES.map((c) => c.isoNumeric)).size, 12);
  for (const code of ['ID', 'SG', 'US', 'IE', 'AE', 'CN'] as const) {
    assert.equal(GEO_COUNTRY_MAP[code].inRulebook, true);
    assert.ok(GEO_COUNTRY_MAP[code].corporateTaxPct >= 0);
  }
});

test('haversineDistanceKm matches real-world hub distances accurately', () => {
  const idToSg = haversineDistanceKm(GEO_COUNTRY_MAP.ID.coords, GEO_COUNTRY_MAP.SG.coords);
  assert.ok(idToSg > 850 && idToSg < 950, `Expected ~890 km Jakarta-Singapore, got ${idToSg}`);

  const ieToUs = haversineDistanceKm(GEO_COUNTRY_MAP.IE.coords, GEO_COUNTRY_MAP.US.coords);
  assert.ok(ieToUs > 5000 && ieToUs < 5300, `Expected ~5115 km Dublin-NYC, got ${ieToUs}`);

  assert.equal(haversineDistanceKm([0, 0], [0, 0]), 0);
});

test('computeTransitDays responds realistically to distance and infrastructure score', () => {
  const fast = computeTransitDays(5000, 95, 95);
  const slow = computeTransitDays(5000, 50, 50);
  assert.ok(fast < slow);
  assert.ok(fast >= 1);
});

test('computeSubsolarPoint stays within valid WGS84 solar bounds', () => {
  const noonUtc = Date.UTC(2026, 5, 21, 12, 0, 0);
  const pt = computeSubsolarPoint(noonUtc);
  assert.ok(Math.abs(pt.lon) <= 1, `Expected noon UTC subsolar lon near 0, got ${pt.lon}`);
  assert.ok(pt.lat > 22 && pt.lat <= 23.5, `Expected June solstice declination ~23.4, got ${pt.lat}`);
});

test('getCountryLensStyle scores tax, logistics, risk, and presence cleanly', () => {
  const sg = GEO_COUNTRY_MAP.SG;
  const presence = getCountryLensStyle(sg, 'presence', {
    hasEntity: true,
    hasActiveSite: true,
    hasPendingEntity: false,
    hasRival: true,
  });
  assert.equal(presence.score, 100);
  assert.equal(presence.metricLabel, 'Active');

  const aeTax = getCountryLensStyle(GEO_COUNTRY_MAP.AE, 'tax', {
    hasEntity: false,
    hasActiveSite: false,
    hasPendingEntity: false,
    hasRival: false,
  });
  const cnTax = getCountryLensStyle(GEO_COUNTRY_MAP.CN, 'tax', {
    hasEntity: false,
    hasActiveSite: false,
    hasPendingEntity: false,
    hasRival: false,
  });
  assert.ok(aeTax.score > cnTax.score);
});

test('buildTradeCorridors prioritizes invoice and subsidiary routes alongside baseline lanes', () => {
  const corridors = buildTradeCorridors({
    homeJurisdiction: 'ID',
    subsidiaryJurisdictions: ['SG'],
    invoiceRoutes: [{ from: 'ID', to: 'AE', label: 'INV-1', volumeLabel: '$12K' }],
  });
  assert.ok(corridors.some((c) => c.kind === 'invoice' && c.toId === 'AE'));
  assert.ok(corridors.some((c) => c.kind === 'subsidiary' && c.toId === 'SG'));
  assert.ok(corridors.some((c) => c.kind === 'baseline'));
});

test('getUnlockedRealms gates cosmic realms behind expansion IDs', () => {
  const base = getUnlockedRealms([]);
  assert.equal(base.find((r) => r.id === 'earth')?.unlocked, true);
  assert.equal(base.find((r) => r.id === 'orbital')?.unlocked, false);
  assert.equal(base.find((r) => r.id === 'dyson')?.unlocked, false);

  const cosmic = getUnlockedRealms(['exp_orbital_elevator', 'exp_lunar_industrial_ring', 'exp_dyson_consortium']);
  assert.ok(cosmic.every((r) => r.unlocked));
});
