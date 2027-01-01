import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampViewportPoint,
  classifyTransactionFx,
  classifyUnlockMessage,
  diffAddedIds,
  diffUnlockedKeys,
  generateBurstParticles,
  getParticleCount,
} from './feedbackFx';

test('classifyTransactionFx maps buy, sell, upgrade, acquire, and merge accurately', () => {
  const buy = classifyTransactionFx('Buy business');
  assert.equal(buy.kind, 'buy');
  assert.equal(buy.audio, 'purchase');
  assert.equal(buy.intensity, 'subtle');

  const sell = classifyTransactionFx('Sell investment lot');
  assert.equal(sell.kind, 'sell');
  assert.equal(sell.tone, 'emerald');
  assert.equal(sell.audio, 'sell');

  const upgrade = classifyTransactionFx('Purchase upgrade');
  assert.equal(upgrade.kind, 'upgrade');
  assert.equal(upgrade.intensity, 'major');
  assert.equal(upgrade.audio, 'upgrade');

  const acquire = classifyTransactionFx('Acquire company');
  assert.equal(acquire.kind, 'acquire');
  assert.equal(acquire.badge, 'ACQUIRED');
  assert.equal(acquire.audio, 'milestone');

  const merge = classifyTransactionFx('Execute corporate merger');
  assert.equal(merge.kind, 'merge');
  assert.equal(merge.intensity, 'legendary');
  assert.equal(merge.audio, 'unlock');
});

test('classifyUnlockMessage distinguishes achievements, milestones, and modules', () => {
  const ach = classifyUnlockMessage('Achievement: First Million');
  assert.equal(ach.kind, 'achievement');
  assert.equal(ach.title, 'First Million');

  const ms = classifyUnlockMessage('Milestone: Omega Horizon 4');
  assert.equal(ms.kind, 'milestone');
  assert.equal(ms.title, 'Omega Horizon 4');

  const mod = classifyUnlockMessage('Essential Infrastructure Ready');
  assert.equal(mod.kind, 'unlock_module');
  assert.equal(mod.title, 'Essential Infrastructure Ready');
});

test('getParticleCount honors performanceMode and reduced animationQuality', () => {
  assert.equal(getParticleCount('legendary', 'high', true), 0);
  assert.equal(getParticleCount('subtle', 'high', true), 0);
  assert.ok(getParticleCount('legendary', 'high', false) > getParticleCount('major', 'high', false));
  assert.ok(getParticleCount('major', 'high', false) > getParticleCount('subtle', 'high', false));
  assert.ok(getParticleCount('legendary', 'reduced', false) < getParticleCount('legendary', 'high', false));
});

test('generateBurstParticles produces deterministic bounded compositor vectors', () => {
  const first = generateBurstParticles(42, 12, 'major', 'gold');
  const second = generateBurstParticles(42, 12, 'major', 'gold');
  assert.deepEqual(first, second);
  assert.equal(first.length, 12);
  for (const p of first) {
    assert.ok(Number.isFinite(p.dx) && Number.isFinite(p.dy));
    assert.ok(p.durationMs >= 400 && p.durationMs <= 1200);
    assert.ok(p.size >= 3 && p.size <= 10);
  }
  assert.deepEqual(generateBurstParticles(1, 0, 'subtle'), []);
});

test('diffUnlockedKeys and diffAddedIds only return newly unlocked entries', () => {
  assert.deepEqual(
    diffUnlockedKeys({ food: true, retail: false }, { food: true, retail: true, logistics: true }),
    ['retail', 'logistics']
  );
  assert.deepEqual(diffAddedIds(['n1', 'n2'], ['n1', 'n2', 'n3']), ['n3']);
  assert.deepEqual(diffAddedIds(['a'], ['a']), []);
});

test('clampViewportPoint keeps FX anchors inside visible bounds', () => {
  assert.deepEqual(clampViewportPoint(-10, 9999, 1440, 900, 48), { x: 48, y: 852 });
  assert.deepEqual(clampViewportPoint(720, 450, 1440, 900, 48), { x: 720, y: 450 });
});
