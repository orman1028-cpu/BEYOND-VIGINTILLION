import { add, floor, gte, log10, pow10, ZERO, type BigNum } from './bigNum';
import { getPrestigeMultipliers } from './economy';
import { evaluateRequirements } from './requirements';
import type { EconomicSummary, GameState, PrestigeCurrencies, PrestigePreview } from './types';

export const ASCENSION_LIFETIME_REQUIREMENT: BigNum = pow10(12); // 1 Trillion
export const COSMIC_TOKEN_THRESHOLD: BigNum = pow10(21); // 1 Sextillion
export const INFINITY_SHARD_THRESHOLD: BigNum = pow10(63); // 1 Vigintillion
export const TRANSCENDENCE_THRESHOLD: BigNum = pow10(100); // 1 Googol

export function calculatePrestigePreview(
  state: GameState,
  summary: EconomicSummary
): PrestigePreview {
  const sectorUnlocked = Object.fromEntries(
    Object.entries(summary.sectors).map(([k, v]) => [k, v.unlocked])
  ) as Record<keyof typeof summary.sectors, boolean>;

  // First ascension may use lifetime earnings; every later ascension must be funded by
  // earnings accumulated in the current run. Displayed requirements use this same basis.
  const basis = gte(state.runEarned, ASCENSION_LIFETIME_REQUIREMENT)
    ? state.runEarned
    : state.prestigeCount === 0
      ? state.lifetimeEarned
      : state.runEarned;

  const requirements = evaluateRequirements(
    [
      {
        type: 'lifetime_earned',
        value: ASCENSION_LIFETIME_REQUIREMENT,
        label: state.prestigeCount === 0 ? 'Lifetime earnings (1T)' : 'Current run earnings (1T)',
      },
      {
        type: 'sector_count',
        value: 3,
        label: 'Active industry sectors',
      },
    ],
    {
      state: { ...state, lifetimeEarned: basis },
      totalAssets: summary.totalAssets,
      netIncomePerSec: summary.netIncomePerSec,
      sectorUnlocked,
    }
  );

  let legacyPoints = ZERO;
  let cosmicTokens = ZERO;
  let infinityShards = ZERO;
  let transcendenceEnergy = ZERO;

  if (gte(basis, ASCENSION_LIFETIME_REQUIREMENT)) {
    const expOver12 = Math.max(0, log10(basis) - 12);
    // Deterministic smooth curve: 10^12 => 1, 10^15 => 10, 10^18 => 50, scales indefinitely
    legacyPoints = floor(pow10(expOver12 * 0.42));
    if (!gte(legacyPoints, { m: 1, e: 0 })) legacyPoints = { m: 1, e: 0 };
  }

  if (gte(basis, COSMIC_TOKEN_THRESHOLD) || state.prestigeCount >= 2) {
    const expOver21 = Math.max(0, log10(basis) - 21);
    cosmicTokens = floor(pow10(expOver21 * 0.35));
    if (!gte(cosmicTokens, { m: 1, e: 0 })) cosmicTokens = { m: 1, e: 0 };
  }

  if (gte(basis, INFINITY_SHARD_THRESHOLD)) {
    const expOver63 = Math.max(0, log10(basis) - 63);
    infinityShards = floor(pow10(expOver63 * 0.32));
    if (!gte(infinityShards, { m: 1, e: 0 })) infinityShards = { m: 1, e: 0 };
  }

  if (gte(basis, TRANSCENDENCE_THRESHOLD)) {
    const expOver100 = Math.max(0, log10(basis) - 100);
    transcendenceEnergy = floor(pow10(expOver100 * 0.3));
    if (!gte(transcendenceEnergy, { m: 1, e: 0 })) transcendenceEnergy = { m: 1, e: 0 };
  }

  const earned: PrestigeCurrencies = {
    legacyPoints,
    cosmicTokens,
    infinityShards,
    transcendenceEnergy,
  };

  const newTotal: PrestigeCurrencies = {
    legacyPoints: add(state.prestige.legacyPoints, earned.legacyPoints),
    cosmicTokens: add(state.prestige.cosmicTokens, earned.cosmicTokens),
    infinityShards: add(state.prestige.infinityShards, earned.infinityShards),
    transcendenceEnergy: add(state.prestige.transcendenceEnergy, earned.transcendenceEnergy),
  };

  const curMods = getPrestigeMultipliers(state.prestige);
  const projMods = getPrestigeMultipliers(newTotal);

  return {
    eligible: requirements.met && gte(earned.legacyPoints, { m: 1, e: 0 }),
    requirements,
    earned,
    newTotal,
    currentRevMult: curMods.revenueMult,
    projectedRevMult: projMods.revenueMult,
    currentClickMult: curMods.clickMult,
    projectedClickMult: projMods.clickMult,
  };
}
