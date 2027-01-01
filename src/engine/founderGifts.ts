import { fromNumber } from './bigNum';
import { resolvePrimaryReceivingAccountCode } from './finance/banking';
import { getPersonalFundsBalance, postPersonalCredit } from './finance/core';
import type {
  FounderGiftCategory,
  FounderGiftItem,
  FounderGiftRarity,
  FounderGiftState,
  FounderGiftVisualKey,
  GameState,
} from './types';
import { getWorldTimeSnapshot } from './worldTime';

export const FOUNDER_GIFT_INTERVAL_MS = 5 * 60 * 1000;
export const MAX_FOUNDER_GIFT_BATCH_PER_CHECK = 6;
export const MAX_FOUNDER_GIFT_HISTORY = 120;

export interface FounderGiftCatalogueEntry {
  id: string;
  name: string;
  category: FounderGiftCategory;
  rarity: FounderGiftRarity;
  visualKey: FounderGiftVisualKey;
  origin: string;
  era: string;
  description: string;
  acquisitionValueUsd: number;
  originalValueUsd: number;
}

export const FOUNDER_GIFT_CATALOGUE: readonly FounderGiftCatalogueEntry[] = [
  {
    id: 'calibre-obsidian-tourbillon',
    name: 'Valmont Obsidian Skeleton Tourbillon',
    category: 'Luxury',
    rarity: 'Imperial',
    visualKey: 'tourbillon',
    origin: 'Geneva, Switzerland',
    era: '2024 Bespoke Commission',
    description:
      'Numbered one-of-six rose gold tourbillon with hand-blackened titanium bridges and sapphire caseback. Originally commissioned for private board patrons at the Geneva salon.',
    acquisitionValueUsd: 168000,
    originalValueUsd: 245000,
  },
  {
    id: 'qing-cobalt-amphora',
    name: 'Double-Handled Cobalt Porcelain Amphora',
    category: 'Antique',
    rarity: 'Museum',
    visualKey: 'porcelain',
    origin: 'Jingdezhen Imperial Kiln',
    era: 'c. 1765',
    description:
      'Hand-painted river pavilion vase finished with deep cobalt oxide glaze beneath a warm crackled ivory surface. Held continuously in two European estate collections prior to acquisition.',
    acquisitionValueUsd: 92000,
    originalValueUsd: 148000,
  },
  {
    id: 'sovereign-foundry-ingot',
    name: 'Numbered 1 kg Hand-Poured Sovereign Ingot',
    category: 'High-Value',
    rarity: 'Distinguished',
    visualKey: 'bullion',
    origin: 'Zurich Private Vault',
    era: '1978 Mint Archive',
    description:
      'Fine 999.9 investment-grade poured bar exhibiting subtle vintage hearth striations and chamfered edges. Sealed with original assay documentation in the Founder reserve.',
    acquisitionValueUsd: 81500,
    originalValueUsd: 96500,
  },
  {
    id: 'kuro-urushi-fountain-pen',
    name: 'Kuro Urushi & 18k Gold Signing Pen',
    category: 'Luxury',
    rarity: 'Rare',
    visualKey: 'fountain-pen',
    origin: 'Kyoto Atelier',
    era: 'Contemporary Heirloom',
    description:
      'Turned ebonite barrel layered with twelve cured coats of mirror-black urushi lacquer and fitted with a hand-tuned 18-karat gold nib engraved with scroll botanical motifs.',
    acquisitionValueUsd: 14500,
    originalValueUsd: 24000,
  },
  {
    id: 'champagne-emerald-diamond',
    name: '4.8 ct Champagne Emerald-Cut Diamond',
    category: 'High-Value',
    rarity: 'Imperial',
    visualKey: 'diamond',
    origin: 'Antwerp Cutting House',
    era: 'Modern Master Cut',
    description:
      'Step-cut natural fancy light brown-champagne diamond mounted in a minimalist platinum display cradle. Selected for extraordinary table clarity and warm candlelit dispersion.',
    acquisitionValueUsd: 214000,
    originalValueUsd: 310000,
  },
  {
    id: 'meridian-celestial-chronometer',
    name: 'Alden & Sons Celestial Pocket Chronometer',
    category: 'Antique',
    rarity: 'Museum',
    visualKey: 'chronometer',
    origin: 'Clerkenwell, London',
    era: '1883',
    description:
      'Brushed brass key-wound pocket chronometer incorporating a gilded northern hemisphere star map, lunar aperture, and exposed detent escapement with its original braided fob chain.',
    acquisitionValueUsd: 64000,
    originalValueUsd: 112000,
  },
  {
    id: 'alpine-perpetual-dress-watch',
    name: 'Leman Perpetual Calendar Dress Watch',
    category: 'Luxury',
    rarity: 'Rare',
    visualKey: 'tourbillon',
    origin: 'Vallee de Joux, Switzerland',
    era: '2019 Salon Edition',
    description:
      'Ultra-thin hand-assembled perpetual calendar housed in brushed rose gold with matte obsidian dial geometry and alligator saddle strap. Presented inside a walnut travel box.',
    acquisitionValueUsd: 74000,
    originalValueUsd: 108000,
  },
  {
    id: 'delft-gilded-baluster-jar',
    name: 'Gilded Floral Baluster Collector Jar',
    category: 'Antique',
    rarity: 'Rare',
    visualKey: 'porcelain',
    origin: 'Haarlem Estate Archive',
    era: 'c. 1790',
    description:
      'Tin-glazed earthenware jar decorated in cobalt botanical arabesques with subtle burnished rim gilding. Accompanied by provenance letters from the nineteenth-century estate sale.',
    acquisitionValueUsd: 38500,
    originalValueUsd: 61000,
  },
  {
    id: 'alpine-reserve-bullion-pair',
    name: 'Matched Vintage Reserve Bullion Pair',
    category: 'High-Value',
    rarity: 'Rare',
    visualKey: 'bullion',
    origin: 'Basel Bullion Desk',
    era: '1964 Estate Casting',
    description:
      'Two sequentially stamped cast gold bars preserved together since their original foundry dispatch, bearing a warm satin patina admired by numismatic bullion collectors.',
    acquisitionValueUsd: 158000,
    originalValueUsd: 194000,
  },
  {
    id: 'imperial-boardroom-pen',
    name: 'Founders Edition Chased Gold Desk Pen',
    category: 'Rare Collectible',
    rarity: 'Distinguished',
    visualKey: 'fountain-pen',
    origin: 'Milan & Zurich',
    era: '2021 Patron Archive',
    description:
      'Limited-run executive signing instrument dressed in deep obsidian resin and hand-chased 18k vermeil band work. Traditionally reserved for landmark charter signatures.',
    acquisitionValueUsd: 19200,
    originalValueUsd: 32500,
  },
  {
    id: 'saffron-halo-solitaire',
    name: 'Warm Cognac Collector Solitaire Stone',
    category: 'Rare Collectible',
    rarity: 'Museum',
    visualKey: 'diamond',
    origin: 'Geneva Private Sale',
    era: 'Private Estate Vault',
    description:
      'Individually graded emerald-cut cognac stone presented loose-set in a dark charcoal velvet box for vault preservation or private commissioning.',
    acquisitionValueUsd: 142000,
    originalValueUsd: 218000,
  },
  {
    id: 'royal-observatory-deck-watch',
    name: 'Admiralty Brass Deck Chronometer',
    category: 'Antique',
    rarity: 'Imperial',
    visualKey: 'chronometer',
    origin: 'Greenwich Workshop',
    era: '1867',
    description:
      'Survey-grade brass chronometer originally calibrated for long-horizon maritime expeditions. Preserves its original winding key, signed dial, and unpolished exhibition patina.',
    acquisitionValueUsd: 88000,
    originalValueUsd: 156000,
  },
  {
    id: 'celestial-porcelain-ewer',
    name: 'Scholar Courtyard Porcelain Vessel',
    category: 'Rare Collectible',
    rarity: 'Rare',
    visualKey: 'porcelain',
    origin: 'Private Kyoto Collection',
    era: 'Late 18th Century',
    description:
      'Curved-handle porcelain vessel painted with cobalt mountain pines and scholar silhouettes. Kept in climate-controlled dark storage for the past six decades.',
    acquisitionValueUsd: 52000,
    originalValueUsd: 86000,
  },
  {
    id: 'heritage-sovereign-brick',
    name: 'Vault Series Brushed Gold Collector Bar',
    category: 'High-Value',
    rarity: 'Distinguished',
    visualKey: 'bullion',
    origin: 'London Bullion Vault',
    era: '1989 Allocation',
    description:
      'Clean-beveled vintage gold bar allocated directly from an institutional family office reserve. Retains original handling marks and certified weight inscription.',
    acquisitionValueUsd: 79000,
    originalValueUsd: 92000,
  },
  {
    id: 'nocturne-skeleton-atelier',
    name: 'Nocturne Openwork Minute Repeater',
    category: 'Luxury',
    rarity: 'Imperial',
    visualKey: 'tourbillon',
    origin: 'Le Brassus, Switzerland',
    era: '2025 Private Release',
    description:
      'An architectural rose gold timepiece displaying open-worked barrel wheels and twin chime hammers beneath a domed sapphire crystal. Delivered with its maker certificate.',
    acquisitionValueUsd: 245000,
    originalValueUsd: 365000,
  },
  {
    id: 'archivist-brass-astrolabe-watch',
    name: 'Navigator Sidereal Pocket Timepiece',
    category: 'Rare Collectible',
    rarity: 'Rare',
    visualKey: 'chronometer',
    origin: 'Paris & Vienna',
    era: '1896',
    description:
      'Engraved double-scale pocket timepiece combining sidereal star tracking with a blued steel sweep hand. Acquired from the archive of an alpine observatory family.',
    acquisitionValueUsd: 46000,
    originalValueUsd: 78500,
  },
  {
    id: 'chancellor-lacquer-stylus',
    name: 'Chancellor Reserve Urushi Signing Set',
    category: 'Luxury',
    rarity: 'Rare',
    visualKey: 'fountain-pen',
    origin: 'Kanazawa Workshop',
    era: '2023 Numbered Edition',
    description:
      'Individually numbered signing pen paired with a hand-stitched saddle leather presentation tray. Its gold band carries fine vine relief work executed under magnification.',
    acquisitionValueUsd: 16800,
    originalValueUsd: 27500,
  },
  {
    id: 'vermilion-vault-emerald-cut',
    name: 'Aurum Reserve Octagonal Champagne Gem',
    category: 'High-Value',
    rarity: 'Museum',
    visualKey: 'diamond',
    origin: 'Geneva Auction House',
    era: 'Estate Lot 42',
    description:
      'Exceptionally proportioned octagonal-cut stone featuring deep golden-amber flashes along its pavilion facets. Housed in a custom charcoal velvet heirloom case.',
    acquisitionValueUsd: 186000,
    originalValueUsd: 272000,
  },
];

export interface FounderGiftActionResult {
  ok: boolean;
  message: string;
  state: GameState;
  redeemedCount?: number;
  totalUsd?: number;
}

const VALID_CATEGORIES = new Set<FounderGiftCategory>([
  'Luxury',
  'High-Value',
  'Antique',
  'Rare Collectible',
]);

const VALID_RARITIES = new Set<FounderGiftRarity>([
  'Distinguished',
  'Rare',
  'Museum',
  'Imperial',
]);

const VALID_VISUALS = new Set<FounderGiftVisualKey>([
  'tourbillon',
  'porcelain',
  'bullion',
  'fountain-pen',
  'diamond',
  'chronometer',
]);

function formatAccessionNumber(sequence: number, timestamp: number): string {
  const year = new Date(timestamp).getUTCFullYear() || 2026;
  return `BVG-${year}-${String(Math.max(1, sequence)).padStart(4, '0')}`;
}

export function pickCatalogueEntry(sequence: number): FounderGiftCatalogueEntry {
  // Deterministic non-repeating weave across the 18 curated pieces
  const stride = 5;
  const idx = ((Math.max(1, sequence) - 1) * stride) % FOUNDER_GIFT_CATALOGUE.length;
  return FOUNDER_GIFT_CATALOGUE[idx];
}

export function buildFounderGiftItem(sequence: number, deliveredAt: number): FounderGiftItem {
  const entry = pickCatalogueEntry(sequence);
  return {
    id: `gift-${sequence}-${Math.floor(deliveredAt)}`,
    catalogueId: entry.id,
    accessionNumber: formatAccessionNumber(sequence, deliveredAt),
    name: entry.name,
    category: entry.category,
    rarity: entry.rarity,
    visualKey: entry.visualKey,
    origin: entry.origin,
    era: entry.era,
    description: entry.description,
    acquisitionValueUsd: entry.acquisitionValueUsd,
    originalValueUsd: entry.originalValueUsd,
    deliveredAt: Math.floor(deliveredAt),
    status: 'AVAILABLE',
    redeemedAt: null,
    financialTransactionId: null,
  };
}

export function findOpeningGift(items: readonly FounderGiftItem[]): FounderGiftItem | undefined {
  if (items.length === 0) return undefined;
  let oldest = items[0];
  for (let i = 1; i < items.length; i += 1) {
    const candidate = items[i];
    if (candidate.deliveredAt < oldest.deliveredAt) {
      oldest = candidate;
    } else if (candidate.deliveredAt === oldest.deliveredAt && candidate.id.localeCompare(oldest.id) < 0) {
      oldest = candidate;
    }
  }
  return oldest;
}

function parseGiftSequenceFromId(id: string): number | null {
  const match = /^gift-(\d+)-/.exec(id);
  if (!match) return null;
  const seq = Number(match[1]);
  return Number.isSafeInteger(seq) && seq >= 1 ? seq : null;
}

function pruneGiftHistory(items: FounderGiftItem[]): FounderGiftItem[] {
  const available = items.filter((item) => item.status === 'AVAILABLE');
  const redeemed = items
    .filter((item) => item.status === 'REDEEMED')
    .sort((a, b) => (b.redeemedAt ?? b.deliveredAt) - (a.redeemedAt ?? a.deliveredAt))
    .slice(0, Math.max(0, MAX_FOUNDER_GIFT_HISTORY - available.length));
  return [...available, ...redeemed].sort((a, b) => b.deliveredAt - a.deliveredAt);
}

export function createInitialFounderGiftState(now: number = Date.now()): FounderGiftState {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  const openingGift = buildFounderGiftItem(1, safeNow);
  return {
    items: [openingGift],
    nextGiftAt: safeNow + FOUNDER_GIFT_INTERVAL_MS,
    lastProcessedAt: safeNow,
    totalDelivered: 1,
    totalRedeemedCount: 0,
    totalRedeemedUsd: 0,
    openingGiftDelivered: true,
  };
}

export function normalizeFounderGiftState(raw: unknown, now: number = Date.now()): FounderGiftState {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  if (!raw || typeof raw !== 'object') {
    return createInitialFounderGiftState(safeNow);
  }
  const candidate = raw as Partial<FounderGiftState>;
  const rawItems = Array.isArray(candidate.items) ? candidate.items : [];
  const items: FounderGiftItem[] = [];
  const seenIds = new Set<string>();

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<FounderGiftItem>;
    if (typeof entry.id !== 'string' || !entry.id.trim() || seenIds.has(entry.id)) continue;
    if (typeof entry.name !== 'string' || !entry.name.trim()) continue;
    const category = VALID_CATEGORIES.has(entry.category as FounderGiftCategory)
      ? (entry.category as FounderGiftCategory)
      : 'Luxury';
    const rarity = VALID_RARITIES.has(entry.rarity as FounderGiftRarity)
      ? (entry.rarity as FounderGiftRarity)
      : 'Rare';
    const visualKey = VALID_VISUALS.has(entry.visualKey as FounderGiftVisualKey)
      ? (entry.visualKey as FounderGiftVisualKey)
      : 'tourbillon';
    const acq = Number(entry.acquisitionValueUsd);
    const orig = Number(entry.originalValueUsd);
    if (!Number.isFinite(acq) || acq < 0 || !Number.isFinite(orig) || orig <= 0) continue;

    const deliveredAt = Number.isFinite(Number(entry.deliveredAt)) && Number(entry.deliveredAt) > 0
      ? Math.floor(Number(entry.deliveredAt))
      : safeNow;
    const inferredSeq = parseGiftSequenceFromId(entry.id) ?? items.length + 1;
    seenIds.add(entry.id);
    items.push({
      id: entry.id,
      catalogueId: typeof entry.catalogueId === 'string' && entry.catalogueId ? entry.catalogueId : 'curated-archive',
      accessionNumber: typeof entry.accessionNumber === 'string' && entry.accessionNumber
        ? entry.accessionNumber
        : formatAccessionNumber(inferredSeq, deliveredAt),
      name: entry.name.slice(0, 120),
      category,
      rarity,
      visualKey,
      origin: typeof entry.origin === 'string' && entry.origin ? entry.origin.slice(0, 80) : 'Private Archive',
      era: typeof entry.era === 'string' && entry.era ? entry.era.slice(0, 60) : 'Archival Piece',
      description: typeof entry.description === 'string' && entry.description
        ? entry.description.slice(0, 500)
        : 'A private heirloom selected from the Founder archive.',
      acquisitionValueUsd: Math.round(acq * 100) / 100,
      originalValueUsd: Math.round(orig * 100) / 100,
      deliveredAt,
      status: entry.status === 'REDEEMED' ? 'REDEEMED' : 'AVAILABLE',
      redeemedAt: typeof entry.redeemedAt === 'number' && Number.isFinite(entry.redeemedAt)
        ? Math.floor(entry.redeemedAt)
        : null,
      financialTransactionId: typeof entry.financialTransactionId === 'string'
        ? entry.financialTransactionId
        : null,
    });
  }

  const openingGiftDelivered = Boolean(candidate.openingGiftDelivered) || items.length > 0;
  if (!openingGiftDelivered && items.length === 0) {
    return createInitialFounderGiftState(safeNow);
  }

  const redeemedItems = items.filter((i) => i.status === 'REDEEMED');
  const visibleRedeemedUsd = redeemedItems.reduce((sum, i) => sum + i.originalValueUsd, 0);
  const totalDelivered = Number.isFinite(Number(candidate.totalDelivered))
    ? Math.max(items.length, Math.floor(Number(candidate.totalDelivered)))
    : items.length;
  const totalRedeemedCount = Number.isFinite(Number(candidate.totalRedeemedCount))
    ? Math.max(redeemedItems.length, Math.floor(Number(candidate.totalRedeemedCount)))
    : redeemedItems.length;
  const totalRedeemedUsd = Number.isFinite(Number(candidate.totalRedeemedUsd))
    ? Math.max(visibleRedeemedUsd, Number(candidate.totalRedeemedUsd))
    : visibleRedeemedUsd;
  const lastProcessedAt = Number.isFinite(Number(candidate.lastProcessedAt)) && Number(candidate.lastProcessedAt) > 0
    ? Math.floor(Number(candidate.lastProcessedAt))
    : safeNow;
  const nextGiftAt = Number.isFinite(Number(candidate.nextGiftAt)) && Number(candidate.nextGiftAt) > 0
    ? Math.floor(Number(candidate.nextGiftAt))
    : safeNow + FOUNDER_GIFT_INTERVAL_MS;

  return {
    items: pruneGiftHistory(items),
    nextGiftAt,
    lastProcessedAt,
    totalDelivered,
    totalRedeemedCount,
    totalRedeemedUsd: Math.round(totalRedeemedUsd * 100) / 100,
    openingGiftDelivered: true,
  };
}

export function getFounderGiftCountdownMs(state: FounderGiftState | undefined, now: number = Date.now()): number {
  if (!state) return FOUNDER_GIFT_INTERVAL_MS;
  return Math.max(0, state.nextGiftAt - now);
}

export function getAvailableFounderGifts(state: FounderGiftState | undefined): FounderGiftItem[] {
  if (!state) return [];
  return state.items.filter((item) => item.status === 'AVAILABLE');
}

export function getAvailableFounderGiftValue(state: FounderGiftState | undefined): number {
  return getAvailableFounderGifts(state).reduce((sum, item) => sum + item.originalValueUsd, 0);
}

export function advanceFounderGiftsState(
  current: FounderGiftState | undefined,
  now: number = Date.now()
): { state: FounderGiftState; delivered: FounderGiftItem[] } {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  if (
    current &&
    current.openingGiftDelivered &&
    Array.isArray(current.items) &&
    Number.isFinite(current.nextGiftAt) &&
    current.nextGiftAt > 0 &&
    safeNow < current.nextGiftAt
  ) {
    return { state: current, delivered: [] };
  }

  const base = normalizeFounderGiftState(current, safeNow);

  if (safeNow < base.nextGiftAt) {
    return {
      state: base,
      delivered: [],
    };
  }

  const elapsedPastDue = safeNow - base.nextGiftAt;
  const dueCount = Math.floor(elapsedPastDue / FOUNDER_GIFT_INTERVAL_MS) + 1;
  const deliverCount = Math.min(MAX_FOUNDER_GIFT_BATCH_PER_CHECK, dueCount);

  const delivered: FounderGiftItem[] = [];
  let seq = base.totalDelivered;

  for (let i = 0; i < deliverCount; i += 1) {
    seq += 1;
    // Stamp each delivered gift chronologically up to safeNow
    const stamp = dueCount > deliverCount
      ? safeNow - (deliverCount - 1 - i) * FOUNDER_GIFT_INTERVAL_MS
      : base.nextGiftAt + i * FOUNDER_GIFT_INTERVAL_MS;
    delivered.push(buildFounderGiftItem(seq, stamp));
  }

  const nextGiftAt = safeNow + FOUNDER_GIFT_INTERVAL_MS;

  return {
    state: {
      ...base,
      items: pruneGiftHistory([...delivered, ...base.items]),
      nextGiftAt,
      lastProcessedAt: safeNow,
      totalDelivered: seq,
    },
    delivered,
  };
}

export function redeemFounderGift(
  state: GameState,
  giftId: string,
  now: number = Date.now()
): FounderGiftActionResult {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  const vault = normalizeFounderGiftState(state.founderGifts, safeNow);
  const gift = vault.items.find((item) => item.id === giftId);

  if (!gift) {
    return { ok: false, message: 'Gift record could not be found.', state };
  }
  if (gift.status === 'REDEEMED') {
    return { ok: false, message: 'This gift has already been redeemed into your personal income.', state };
  }

  const receivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!receivingAccountCode) {
    return { ok: false, message: 'Your primary personal bank account is unavailable.', state };
  }

  const payoutUsd = Number(gift.originalValueUsd.toFixed(2));
  if (!Number.isFinite(payoutUsd) || payoutUsd <= 0 || !Number.isSafeInteger(Math.round(payoutUsd * 100))) {
    return { ok: false, message: 'Gift valuation is outside supported settlement precision.', state };
  }

  const posting = postPersonalCredit(state.personalFinance, {
    personalAccountCode: receivingAccountCode,
    idempotencyKey: `founder-gift-redeem:${gift.id}`,
    sourceType: 'founder-gift-redemption',
    sourceReference: gift.id,
    amount: fromNumber(payoutUsd),
    postedAt: getWorldTimeSnapshot(state.worldTime).calendarTimestamp,
    description: `Founder Gift redeemed: ${gift.name}`,
  });

  if (!posting.ok || !posting.transaction) {
    return { ok: false, message: posting.message || 'Redemption could not be posted to your personal account.', state };
  }

  const nextItems = vault.items.map((item) =>
    item.id === gift.id
      ? {
          ...item,
          status: 'REDEEMED' as const,
          redeemedAt: safeNow,
          financialTransactionId: posting.transaction!.transactionId,
        }
      : item
  );

  const nextVault: FounderGiftState = {
    ...vault,
    items: pruneGiftHistory(nextItems),
    totalRedeemedCount: vault.totalRedeemedCount + 1,
    totalRedeemedUsd: Math.round((vault.totalRedeemedUsd + payoutUsd) * 100) / 100,
    lastProcessedAt: Math.max(vault.lastProcessedAt, safeNow),
  };

  return {
    ok: true,
    redeemedCount: 1,
    totalUsd: payoutUsd,
    message: `${gift.name} redeemed for ${payoutUsd.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} to your personal income.`,
    state: {
      ...state,
      personalFinance: posting.state,
      ...(state.career ? { career: { ...state.career, personalSavings: getPersonalFundsBalance(posting.state) } } : {}),
      founderGifts: nextVault,
    },
  };
}

export function redeemAllFounderGifts(
  state: GameState,
  now: number = Date.now()
): FounderGiftActionResult {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  const vault = normalizeFounderGiftState(state.founderGifts, safeNow);
  const available = vault.items.filter((item) => item.status === 'AVAILABLE');

  if (available.length === 0) {
    return { ok: false, message: 'No unredeemed Founder Gifts are waiting in the vault.', state };
  }

  const receivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!receivingAccountCode) {
    return { ok: false, message: 'Your primary personal bank account is unavailable.', state };
  }

  let nextPersonalFinance = state.personalFinance;
  const redeemedMap = new Map<string, string>();
  let totalUsd = 0;
  const postedAt = getWorldTimeSnapshot(state.worldTime).calendarTimestamp;

  for (const gift of available) {
    const payoutUsd = Number(gift.originalValueUsd.toFixed(2));
    if (!Number.isFinite(payoutUsd) || payoutUsd <= 0 || !Number.isSafeInteger(Math.round(payoutUsd * 100))) {
      return { ok: false, message: `Unable to settle ${gift.name}. No gifts were redeemed.`, state };
    }
    const posting = postPersonalCredit(nextPersonalFinance, {
      personalAccountCode: receivingAccountCode,
      idempotencyKey: `founder-gift-redeem:${gift.id}`,
      sourceType: 'founder-gift-redemption',
      sourceReference: gift.id,
      amount: fromNumber(payoutUsd),
      postedAt,
      description: `Founder Gift redeemed: ${gift.name}`,
    });
    if (!posting.ok || !posting.transaction) {
      return { ok: false, message: posting.message || 'Batch redemption failed. No gifts were changed.', state };
    }
    nextPersonalFinance = posting.state;
    redeemedMap.set(gift.id, posting.transaction.transactionId);
    totalUsd += payoutUsd;
  }

  const nextItems = vault.items.map((item) => {
    const txId = redeemedMap.get(item.id);
    if (!txId) return item;
    return {
      ...item,
      status: 'REDEEMED' as const,
      redeemedAt: safeNow,
      financialTransactionId: txId,
    };
  });

  const roundedTotal = Math.round(totalUsd * 100) / 100;

  return {
    ok: true,
    redeemedCount: redeemedMap.size,
    totalUsd: roundedTotal,
    message: `${redeemedMap.size} Founder ${redeemedMap.size === 1 ? 'Gift' : 'Gifts'} redeemed for ${roundedTotal.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} to your personal income.`,
    state: {
      ...state,
      personalFinance: nextPersonalFinance,
      ...(state.career ? { career: { ...state.career, personalSavings: getPersonalFundsBalance(nextPersonalFinance) } } : {}),
      founderGifts: {
        ...vault,
        items: pruneGiftHistory(nextItems),
        totalRedeemedCount: vault.totalRedeemedCount + redeemedMap.size,
        totalRedeemedUsd: Math.round((vault.totalRedeemedUsd + roundedTotal) * 100) / 100,
        lastProcessedAt: Math.max(vault.lastProcessedAt, safeNow),
      },
    },
  };
}
