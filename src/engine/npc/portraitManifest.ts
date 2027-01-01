import type { NpcPortraitAssetRef } from './socialTypes';

/**
 * Verified borderless portrait manifest.
 * Strictly records only portraits that genuinely exist as unique individual
 * files under public/assets/npc-portraits/ with zero duplicates and zero borders.
 *
 * Current verified unique count: 208 (192 generated borderless studio portraits +
 * 16 inner-cropped borderless portraits from the user's reference sheet).
 * Remaining 292 NPCs (NPC-0209..NPC-0500) are explicitly tracked as 'pending'
 * for future generation batches rather than filled with duplicates.
 */
export const VERIFIED_PORTRAIT_BATCHES: ReadonlyArray<{
  readonly startIndex: number;
  readonly endIndex: number;
  readonly sourceBatch: string;
}> = [
  { startIndex: 1, endIndex: 16, sourceBatch: 'executives' },
  { startIndex: 17, endIndex: 32, sourceBatch: 'workforce' },
  { startIndex: 33, endIndex: 48, sourceBatch: 'finance' },
  { startIndex: 49, endIndex: 64, sourceBatch: 'citizens' },
  { startIndex: 65, endIndex: 80, sourceBatch: 'specialists' },
  { startIndex: 81, endIndex: 96, sourceBatch: 'creators' },
  { startIndex: 97, endIndex: 112, sourceBatch: 'reference-sheet-inner-crop' },
  { startIndex: 113, endIndex: 128, sourceBatch: 'global-batch-8' },
  { startIndex: 129, endIndex: 144, sourceBatch: 'global-batch-9' },
  { startIndex: 145, endIndex: 160, sourceBatch: 'global-batch-10' },
  { startIndex: 161, endIndex: 176, sourceBatch: 'global-batch-11' },
  { startIndex: 177, endIndex: 192, sourceBatch: 'global-batch-12' },
  { startIndex: 193, endIndex: 208, sourceBatch: 'global-batch-13' },
];

export const TOTAL_NPC_POPULATION_TARGET = 500;
export const VERIFIED_PORTRAIT_COUNT = 208;
export const PENDING_PORTRAIT_COUNT = TOTAL_NPC_POPULATION_TARGET - VERIFIED_PORTRAIT_COUNT;

export function formatNpcId(index1Based: number): string {
  return `NPC-${String(index1Based).padStart(4, '0')}`;
}

export function getPortraitAssetRef(npcId: string, index1Based: number): NpcPortraitAssetRef {
  const batch = VERIFIED_PORTRAIT_BATCHES.find(
    (b) => index1Based >= b.startIndex && index1Based <= b.endIndex
  );

  if (batch) {
    return {
      npcId,
      file: `assets/npc-portraits/${npcId}.jpg`,
      status: 'verified',
      sourceBatch: batch.sourceBatch,
      borderless: true,
      width: 256,
      height: 256,
    };
  }

  return {
    npcId,
    file: null,
    status: 'pending',
    sourceBatch: 'awaiting-generation-batch',
    borderless: true,
    width: 256,
    height: 256,
  };
}

/**
 * Resolves the runtime URL for a portrait file under Vite BASE_URL.
 * Works identically on local dev, Vercel root deployments, and GitHub Pages.
 */
export function resolveNpcPortraitUrl(ref: NpcPortraitAssetRef, baseUrl = '/'): string | null {
  if (ref.status !== 'verified' || !ref.file) return null;
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}${ref.file.replace(/^\/+/, '')}`;
}
