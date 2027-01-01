import type { AnimationQuality, NavTab } from '../engine/types';

export type FxKind =
  | 'buy'
  | 'sell'
  | 'upgrade'
  | 'branch'
  | 'hire'
  | 'research'
  | 'expand'
  | 'acquire'
  | 'merge'
  | 'borrow'
  | 'repay'
  | 'unlock_sector'
  | 'unlock_module'
  | 'milestone'
  | 'achievement'
  | 'ascend'
  | 'claim'
  | 'save'
  | 'error';

export type FxIntensity = 'subtle' | 'major' | 'legendary';

export type FxAudioCue =
  | 'purchase'
  | 'sell'
  | 'upgrade'
  | 'unlock'
  | 'milestone'
  | 'ascend'
  | 'error'
  | 'none';

export interface FxClassification {
  kind: FxKind;
  badge: string;
  intensity: FxIntensity;
  audio: FxAudioCue;
  tone: 'gold' | 'emerald' | 'champagne' | 'amber' | 'crimson';
}

export interface FxParticleSpec {
  id: number;
  dx: number;
  dy: number;
  size: number;
  rotation: number;
  delayMs: number;
  durationMs: number;
  color: string;
  shape: 'diamond' | 'bar' | 'dot';
}

export interface FxCalloutEvent {
  id: string;
  text: string;
  subText?: string;
  x: number;
  y: number;
  tone: 'gold' | 'emerald' | 'champagne' | 'amber' | 'crimson';
  intensity: FxIntensity;
}

export interface FxCelebrationEvent {
  id: string;
  kicker: string;
  title: string;
  subtitle?: string;
  tone: 'gold' | 'emerald' | 'champagne';
  intensity: 'major' | 'legendary';
  actionLabel?: string;
  targetTab?: NavTab;
  targetSectorId?: string;
}

const GOLD_PALETTE = ['#D4AF37', '#E8C875', '#A88932', '#FFFFFF'];
const CHAMPAGNE_PALETTE = ['#E8C875', '#FFFFFF', '#D4AF37', '#A1A1AA'];
const NEUTRAL_PALETTE = ['#FFFFFF', '#A1A1AA', '#A88932'];

/**
 * Classifies any confirmed transaction title and economic impact into a calibrated
 * dopamine feedback preset (visual intensity, color tone, badge, and audio cue).
 */
export function classifyTransactionFx(title: string): FxClassification {
  const lower = title.toLowerCase();

  if (lower.includes('merger') || lower.includes('merge sector')) {
    return {
      kind: 'merge',
      badge: 'MERGER COMPLETE',
      intensity: 'legendary',
      audio: 'unlock',
      tone: 'champagne',
    };
  }
  if (lower.includes('acquire')) {
    return {
      kind: 'acquire',
      badge: 'ACQUIRED',
      intensity: 'major',
      audio: 'milestone',
      tone: 'gold',
    };
  }
  if (lower.includes('sell') || lower.includes('liquidate')) {
    return {
      kind: 'sell',
      badge: 'SOLD',
      intensity: 'major',
      audio: 'sell',
      tone: 'emerald',
    };
  }
  if (lower.includes('expansion') || lower.includes('expand')) {
    return {
      kind: 'expand',
      badge: 'EXPANDED',
      intensity: 'major',
      audio: 'upgrade',
      tone: 'gold',
    };
  }
  if (lower.includes('research') || lower.includes('facility')) {
    return {
      kind: 'research',
      badge: lower.includes('start') ? 'R&D LAUNCHED' : 'BUILT',
      intensity: 'major',
      audio: 'upgrade',
      tone: 'champagne',
    };
  }
  if (lower.includes('branch')) {
    return {
      kind: 'branch',
      badge: 'BRANCH OPENED',
      intensity: 'major',
      audio: 'purchase',
      tone: 'gold',
    };
  }
  if (lower.includes('activate essential')) {
    return {
      kind: 'unlock_module',
      badge: 'MODULE ACTIVATED',
      intensity: 'legendary',
      audio: 'unlock',
      tone: 'champagne',
    };
  }
  if (lower.includes('upgrade')) {
    return {
      kind: 'upgrade',
      badge: 'UPGRADED',
      intensity: 'major',
      audio: 'upgrade',
      tone: 'gold',
    };
  }
  if (lower.includes('recruit')) {
    return {
      kind: 'hire',
      badge: 'HIRED',
      intensity: 'subtle',
      audio: 'purchase',
      tone: 'gold',
    };
  }
  if (lower.includes('borrow')) {
    return {
      kind: 'borrow',
      badge: 'CAPITAL DRAWN',
      intensity: 'subtle',
      audio: 'sell',
      tone: 'emerald',
    };
  }
  if (lower.includes('repay')) {
    return {
      kind: 'repay',
      badge: 'DEBT REPAID',
      intensity: 'subtle',
      audio: 'upgrade',
      tone: 'champagne',
    };
  }
  if (lower.includes('settle')) {
    return {
      kind: 'claim',
      badge: 'SETTLED',
      intensity: 'major',
      audio: 'sell',
      tone: 'emerald',
    };
  }
  if (lower.includes('buy') || lower.includes('procure') || lower.includes('order') || lower.includes('register')) {
    return {
      kind: 'buy',
      badge: 'PURCHASED',
      intensity: 'subtle',
      audio: 'purchase',
      tone: 'gold',
    };
  }

  return {
    kind: 'buy',
    badge: 'CONFIRMED',
    intensity: 'subtle',
    audio: 'purchase',
    tone: 'gold',
  };
}

/**
 * Classifies engine unlock strings emitted by syncMilestonesAndAchievements().
 */
export function classifyUnlockMessage(message: string): {
  kind: 'milestone' | 'achievement' | 'unlock_sector' | 'unlock_module';
  kicker: string;
  title: string;
} {
  if (message.startsWith('Achievement:')) {
    return {
      kind: 'achievement',
      kicker: 'Achievement Unlocked',
      title: message.replace(/^Achievement:\s*/i, '').trim(),
    };
  }
  if (message.startsWith('Milestones:') || message.startsWith('Milestone:')) {
    return {
      kind: 'milestone',
      kicker: 'Wealth Milestone Reached',
      title: message.replace(/^Milestones?:\s*/i, '').trim(),
    };
  }
  return {
    kind: 'unlock_module',
    kicker: 'New Module Unlocked',
    title: message.trim(),
  };
}

/**
 * Resolves particle burst count safely while honoring animation quality & performance settings.
 */
export function getParticleCount(
  intensity: FxIntensity,
  quality: AnimationQuality,
  performanceMode: boolean
): number {
  if (performanceMode) return 0;
  const base = intensity === 'legendary' ? 28 : intensity === 'major' ? 16 : 9;
  return quality === 'reduced' ? Math.max(4, Math.floor(base * 0.45)) : base;
}

/**
 * Deterministic pseudo-random generator for reproducible burst vectors.
 */
function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates radial metallic shard specifications for a compositor-only CSS burst.
 */
export function generateBurstParticles(
  seed: number,
  count: number,
  intensity: FxIntensity,
  tone: 'gold' | 'emerald' | 'champagne' | 'amber' | 'crimson' = 'gold'
): FxParticleSpec[] {
  if (count <= 0) return [];
  const palette =
    tone === 'emerald'
      ? CHAMPAGNE_PALETTE
      : tone === 'crimson'
        ? NEUTRAL_PALETTE
        : GOLD_PALETTE;
  const maxRadius = intensity === 'legendary' ? 168 : intensity === 'major' ? 108 : 64;
  const baseDuration = intensity === 'legendary' ? 920 : intensity === 'major' ? 680 : 480;
  const shapes: Array<'diamond' | 'bar' | 'dot'> = ['diamond', 'bar', 'dot'];

  return Array.from({ length: count }, (_, i) => {
    const rAngle = seededUnit(seed + i * 3.17);
    const rDist = seededUnit(seed + i * 7.41);
    const rSize = seededUnit(seed + i * 11.29);
    const rDelay = seededUnit(seed + i * 13.73);
    // Distribute evenly around 360° with gentle jitter so bursts look intentional & balanced.
    const angle = ((Math.PI * 2) / count) * i + (rAngle - 0.5) * 0.55;
    const distance = maxRadius * (0.42 + rDist * 0.62);
    // Slight upward buoyancy for satisfying lift.
    const dx = Math.round(Math.cos(angle) * distance);
    const dy = Math.round(Math.sin(angle) * distance - (intensity === 'legendary' ? 28 : 16));
    const size = intensity === 'legendary' ? 4 + Math.round(rSize * 5) : 3 + Math.round(rSize * 4);

    return {
      id: i,
      dx,
      dy,
      size,
      rotation: Math.round((rAngle - 0.5) * 320),
      delayMs: Math.round(rDelay * 70),
      durationMs: baseDuration + Math.round(rDist * 220),
      color: palette[i % palette.length],
      shape: shapes[i % shapes.length],
    };
  });
}

/**
 * Returns keys that transitioned from false/undefined to true.
 */
export function diffUnlockedKeys(
  prev: Partial<Record<string, boolean>>,
  next: Partial<Record<string, boolean>>
): string[] {
  const newlyUnlocked: string[] = [];
  for (const [key, isUnlocked] of Object.entries(next)) {
    if (isUnlocked && !prev[key]) {
      newlyUnlocked.push(key);
    }
  }
  return newlyUnlocked;
}

/**
 * Returns string IDs present in nextIds that were absent in prevIds.
 */
export function diffAddedIds(prevIds: readonly string[], nextIds: readonly string[]): string[] {
  const prevSet = new Set(prevIds);
  return nextIds.filter((id) => !prevSet.has(id));
}

/**
 * Formats floating feedback copy from signed cash & income deltas.
 */
export function clampViewportPoint(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
  pad = 48
): { x: number; y: number } {
  const safeW = Math.max(pad * 2, viewportW);
  const safeH = Math.max(pad * 2, viewportH);
  return {
    x: Math.min(safeW - pad, Math.max(pad, Math.round(x))),
    y: Math.min(safeH - pad, Math.max(pad, Math.round(y))),
  };
}
