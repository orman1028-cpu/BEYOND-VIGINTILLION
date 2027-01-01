import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BeyondVigintillionAudioV2,
  MONOLITH_VAULT_PRESET,
  clampUnitVolume,
  computePitchRatio,
  computeToneFilterFrequency,
  createSeededRandom,
  dbToGain,
} from './BeyondVigintillionAudioV2';
import { createInitialState } from '../engine/gameEngine';
import { deserializeAndMigrateState, serializeState } from '../engine/saveManager';

test('MONOLITH_VAULT_PRESET preserves all acoustic physics parameters', () => {
  assert.equal(MONOLITH_VAULT_PRESET.material, 'brass');
  assert.deepEqual(MONOLITH_VAULT_PRESET.ratios, [1, 1.498, 2.005, 3.01]);
  assert.equal(MONOLITH_VAULT_PRESET.chassisWet, 0.45);
  assert.equal(MONOLITH_VAULT_PRESET.haloWet, 0.52);
  assert.equal(MONOLITH_VAULT_PRESET.brightness, 0.82);
  assert.equal(MONOLITH_VAULT_PRESET.decayMult, 1.32);
  assert.equal(MONOLITH_VAULT_PRESET.spikeFreq, 4200);
  assert.equal(MONOLITH_VAULT_PRESET.knockHz, 158);
  assert.equal(MONOLITH_VAULT_PRESET.subLevelDb, -6);
});

test('acoustic math helpers clamp volume, convert dB, and map brightness & pitch deterministically', () => {
  assert.equal(clampUnitVolume(-0.4), 0);
  assert.equal(clampUnitVolume(1.9), 1);
  assert.equal(clampUnitVolume(Number.NaN), MONOLITH_VAULT_PRESET.volume);
  assert.ok(Math.abs(dbToGain(-6) - 0.501187) < 0.001);
  assert.equal(computePitchRatio(0), 1);
  assert.equal(computePitchRatio(12), 2);
  assert.equal(computeToneFilterFrequency(0), 1800);
  assert.equal(computeToneFilterFrequency(1), 13800);

  const randA = createSeededRandom(1337);
  const randB = createSeededRandom(1337);
  assert.deepEqual([randA(), randA(), randA()], [randB(), randB(), randB()]);
});

test('BeyondVigintillionAudioV2 respects enable/disable state and headless safe calls', () => {
  const engine = new BeyondVigintillionAudioV2();
  assert.equal(engine.isEnabled(), true);
  assert.equal(engine.init(), null);

  engine.setEnabled(false);
  assert.equal(engine.isEnabled(), false);
  // Must remain safe and silent when disabled in non-browser environment
  engine.playTileNav();
  engine.playSovereignLock();

  engine.setVolume(0.42);
  assert.equal(engine.config.volume, 0.42);

  engine.setEnabled(true);
  assert.equal(engine.isEnabled(), true);
});

test('sovereignAudioEnabled defaults to true and round-trips safely across legacy saves', () => {
  const initial = createInitialState(1_800_000_000_000);
  assert.equal(initial.settings.soundEnabled, true);
  assert.equal(initial.settings.sovereignAudioEnabled, true);

  const disabled = {
    ...initial,
    settings: {
      ...initial.settings,
      sovereignAudioEnabled: false,
    },
  };
  const restoredDisabled = deserializeAndMigrateState(serializeState(disabled));
  assert.ok(restoredDisabled);
  assert.equal(restoredDisabled.settings.sovereignAudioEnabled, false);

  const legacySerialized = serializeState(initial);
  delete (legacySerialized.settings as unknown as Record<string, unknown>).sovereignAudioEnabled;
  const migratedLegacy = deserializeAndMigrateState(legacySerialized);
  assert.ok(migratedLegacy);
  assert.equal(migratedLegacy.settings.sovereignAudioEnabled, true);
});
