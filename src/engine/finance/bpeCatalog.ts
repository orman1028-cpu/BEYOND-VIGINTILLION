/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * Canonical Fictional Institution, Network, Product & NPC Catalog.
 *
 * Replaces all real-world bank/payment brand references with fictional BV institutions.
 * Legacy IDs are mapped transparently during save deserialization so existing player
 * balances and statement audit trails remain 100% intact.
 */

import type { CurrencyCode } from './money';
import { getBpeInstitutionOfficers, type BpeInstitutionKey } from '../npc/registry';

export type BpeInstitutionId = BpeInstitutionKey;

export type BpeInstitutionKind = 'COMMERCIAL_BANK' | 'DIGITAL_BANK' | 'MERCHANT_BANK' | 'INTERNATIONAL_BANK' | 'E_MONEY';

export type BpeCardScheme = 'BV_PAY';
export type BpeAtmNetworkId = 'BV_ON_US' | 'BV_LINK';
export type BpeInterbankRailId = 'BV_INSTANT' | 'BV_BATCH';
export type BpeQrNetworkId = 'BV_QR';
export type BpeFxNetworkId = 'BV_GLOBAL';

export interface BpeNpcOfficer {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly institutionId: BpeInstitutionId;
  readonly greeting: string;
  readonly initials: string;
}

export interface BpeInstitutionProfile {
  readonly id: BpeInstitutionId;
  readonly displayName: string;
  readonly shortName: string;
  readonly kind: BpeInstitutionKind;
  readonly isBank: boolean;
  readonly tagline: string;
  readonly strengths: readonly string[];
  readonly tradeoffs: readonly string[];
  readonly supportedCurrencies: readonly CurrencyCode[];
  readonly hasPhysicalBranches: boolean;
  /** Relative policy multipliers (BPS, 10_000 = 1.00x) consumed by BV Monetary Authority */
  readonly feeMultiplierBps: bigint;
  readonly yieldSpreadBps: bigint;
  readonly limitMultiplierBps: bigint;
  readonly atmCoverageScore: number; // 1–5
  readonly settlementSpeedScore: number; // 1–5
  readonly reputationScore: number; // 1–100
  readonly accentToken: string;
  readonly officer: BpeNpcOfficer;
  readonly secondaryNpc?: BpeNpcOfficer;
}

export const BPE_SIMULATION_NOTICE =
  'In-game fictional banking simulation only. All BV institutions, account numbers, cards, QR codes, and transfers exist solely inside Beyond Vigintillion.';

function bindOfficers(institutionId: BpeInstitutionId): {
  officer: BpeNpcOfficer;
  secondaryNpc?: BpeNpcOfficer;
} {
  const { primary, secondary } = getBpeInstitutionOfficers(institutionId);
  return {
    officer: {
      id: primary.id,
      name: primary.name,
      role: primary.role,
      institutionId,
      greeting: primary.greeting,
      initials: primary.initials,
    },
    ...(secondary
      ? {
          secondaryNpc: {
            id: secondary.id,
            name: secondary.name,
            role: secondary.role,
            institutionId,
            greeting: secondary.greeting,
            initials: secondary.initials,
          },
        }
      : {}),
  };
}

export const BPE_INSTITUTIONS: readonly BpeInstitutionProfile[] = [
  {
    id: 'bv-national',
    displayName: 'BV National Bank',
    shortName: 'BV National',
    kind: 'COMMERCIAL_BANK',
    isBank: true,
    tagline: 'Flagship branch & ATM network built for everyday stability.',
    strengths: ['Widest ATM footprint (lowest cash fee)', 'Full teller branch access', 'Highest institutional reputation'],
    tradeoffs: ['Lower savings yield', 'Standard batch clearing speed', 'Moderate monthly admin fee'],
    supportedCurrencies: ['USD'],
    hasPhysicalBranches: true,
    feeMultiplierBps: 10_000n,
    yieldSpreadBps: 7_500n,
    limitMultiplierBps: 12_000n,
    atmCoverageScore: 5,
    settlementSpeedScore: 3,
    reputationScore: 96,
    accentToken: '#D4AF37',
    ...bindOfficers('bv-national'),
  },
  {
    id: 'bv-digital',
    displayName: 'BV Digital Bank',
    shortName: 'BV Digital',
    kind: 'DIGITAL_BANK',
    isBank: true,
    tagline: 'Always-on mobile banking engineered for yield and speed.',
    strengths: ['Lowest monthly & transfer fees', 'Highest personal savings yield', 'Fast instant transfers'],
    tradeoffs: ['No physical teller branches', 'Limited on-us ATMs (uses BV Link)', 'Stricter single-tx ceiling'],
    supportedCurrencies: ['USD'],
    hasPhysicalBranches: false,
    feeMultiplierBps: 5_000n,
    yieldSpreadBps: 13_500n,
    limitMultiplierBps: 9_000n,
    atmCoverageScore: 2,
    settlementSpeedScore: 5,
    reputationScore: 89,
    accentToken: '#A1A1AA',
    ...bindOfficers('bv-digital'),
  },
  {
    id: 'bv-merchant',
    displayName: 'BV Merchant Bank',
    shortName: 'BV Merchant',
    kind: 'MERCHANT_BANK',
    isBank: true,
    tagline: 'High-limit treasury rail for payroll, merchants & scaling founders.',
    strengths: ['Highest daily transaction limits', 'Fastest QR & payroll settlement', 'Clean owner payout routing'],
    tradeoffs: ['Higher fee tier for tiny balances', 'Built for commercial-scale flows', 'Fewer retail ATM booths'],
    supportedCurrencies: ['USD'],
    hasPhysicalBranches: true,
    feeMultiplierBps: 12_500n,
    yieldSpreadBps: 8_500n,
    limitMultiplierBps: 30_000n,
    atmCoverageScore: 3,
    settlementSpeedScore: 5,
    reputationScore: 93,
    accentToken: '#A88932',
    ...bindOfficers('bv-merchant'),
  },
  {
    id: 'bv-international',
    displayName: 'BV International Bank',
    shortName: 'BV International',
    kind: 'INTERNATIONAL_BANK',
    isBank: true,
    tagline: 'Cross-border multi-currency vaults & global remittance corridors.',
    strengths: ['Holds EUR, SGD & JPY alongside USD', 'Transparent live FX corridor spreads', 'Global remittance routing'],
    tradeoffs: ['FX spread applies on conversions', 'Branch network limited to hub district', 'Currency-specific limits'],
    supportedCurrencies: ['USD', 'EUR', 'SGD', 'JPY'],
    hasPhysicalBranches: true,
    feeMultiplierBps: 14_000n,
    yieldSpreadBps: 9_000n,
    limitMultiplierBps: 20_000n,
    atmCoverageScore: 2,
    settlementSpeedScore: 4,
    reputationScore: 92,
    accentToken: '#E8C875',
    ...bindOfficers('bv-international'),
  },
  {
    id: 'bv-wallet',
    displayName: 'BV Wallet Services',
    shortName: 'BV Wallet',
    kind: 'E_MONEY',
    isBank: false,
    tagline: 'Fast digital wallet & BV-QR everyday payment rail (non-bank).',
    strengths: ['Instant top-up & BV-QR checkout', 'Low peer-to-peer transfer fees', 'Funded promo cashback pool'],
    tradeoffs: ['Not a bank (0% savings interest)', 'Smaller storage ceiling', 'Out-of-network cash-out fee'],
    supportedCurrencies: ['USD'],
    hasPhysicalBranches: false,
    feeMultiplierBps: 4_000n,
    yieldSpreadBps: 0n,
    limitMultiplierBps: 5_000n,
    atmCoverageScore: 1,
    settlementSpeedScore: 5,
    reputationScore: 86,
    accentToken: '#D4AF37',
    ...bindOfficers('bv-wallet'),
  },
];

export const BPE_BANK_INSTITUTIONS: readonly BpeInstitutionProfile[] = BPE_INSTITUTIONS.filter((i) => i.isBank);

const institutionMap = new Map<string, BpeInstitutionProfile>(
  BPE_INSTITUTIONS.map((item) => [item.id, item])
);

export function getBpeInstitution(id: string): BpeInstitutionProfile | undefined {
  return institutionMap.get(id) ?? institutionMap.get(mapLegacyInstitutionId(id));
}

/**
 * Transparent migration map from legacy real-world bank IDs into fictional BV institutions.
 * Preserves account ledger codes, numbers, and transaction audit history.
 */
export function mapLegacyInstitutionId(legacyId: string): BpeInstitutionId {
  switch (legacyId) {
    case 'bv-national':
    case 'bca':
    case 'bri':
    case 'bni':
    case 'btn':
    case 'bsi':
      return 'bv-national';
    case 'bv-digital':
    case 'danamon':
      return 'bv-digital';
    case 'bv-merchant':
    case 'mandiri':
      return 'bv-merchant';
    case 'bv-international':
    case 'cimb-niaga':
      return 'bv-international';
    case 'bv-wallet':
    case 'dana-sim':
      return 'bv-wallet';
    default:
      return 'bv-national';
  }
}

export function mapLegacyAtmNetworkId(legacyId: string): BpeAtmNetworkId {
  if (legacyId === 'OWN_BANK_SIM' || legacyId === 'BV_ON_US') return 'BV_ON_US';
  return 'BV_LINK';
}

export function mapLegacyRailId(legacyId: string): BpeInterbankRailId {
  if (legacyId === 'SKNBI_SIM' || legacyId === 'BV_BATCH') return 'BV_BATCH';
  return 'BV_INSTANT';
}

export function mapLegacyCardScheme(_legacyScheme: string): BpeCardScheme {
  return 'BV_PAY';
}

export const DRAFT_ENVELOPE_MAPPING = [
  { legacyName: 'BV Main Bank', bpeTarget: 'Transaction Account (BV National / BV Digital)', createsNewAsset: false, kind: 'Real bank sub-account' },
  { legacyName: 'BV Savings', bpeTarget: 'Yield Savings Account (any BV bank)', createsNewAsset: false, kind: 'Real bank sub-account' },
  { legacyName: 'BV Reserve', bpeTarget: 'Emergency Reserve Envelope (PFM)', createsNewAsset: false, kind: 'Virtual PFM allocation' },
  { legacyName: 'BV Pocket', bpeTarget: 'Daily Spending Envelope (PFM) or BV Wallet', createsNewAsset: false, kind: 'Virtual PFM allocation / top-up' },
] as const;
