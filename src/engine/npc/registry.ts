/**
 * BEYOND VIGINTILLION — CENTRAL CHARACTER & NPC REGISTRY
 * Single source of truth for consistent English character names, roles,
 * monograms, greetings, and shared candidate naming pools across BPE,
 * Executive, Advisory, and Workforce modules.
 *
 * Persistent save IDs and accounting codes remain immutable elsewhere;
 * this registry governs canonical character identity and UI display names.
 */

export type NpcDomain = 'bpe-institution' | 'bpe-station';

export type BpeInstitutionKey =
  | 'bv-national'
  | 'bv-digital'
  | 'bv-merchant'
  | 'bv-international'
  | 'bv-wallet';

export type BpeStationKey = 'hub' | 'atm' | 'interbank' | 'pfm';

export interface RegisteredNpcProfile {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly initials: string;
  readonly greeting: string;
  readonly domain: NpcDomain;
  readonly institutionId?: BpeInstitutionKey;
  readonly stationId?: BpeStationKey;
}

/**
 * Shared English corporate/luxury name pool for procedural candidates and hires.
 * Aligned with the executive universe in organization.ts & executiveInbox.ts.
 */
export const ENGLISH_FIRST_NAMES: readonly string[] = [
  'Alexander', 'Victoria', 'Evelyn', 'Marcus', 'Amelia', 'Nathaniel',
  'Isabella', 'Sebastian', 'Adrian', 'Charlotte', 'Julian', 'Audrey',
  'Dominic', 'Helena', 'Gabriel', 'Vivienne', 'Theodore', 'Sophia',
  'Damian', 'Cassandra', 'Leonard', 'Arabella', 'Maxwell', 'Elena',
  'Arthur', 'Beatrice', 'Graham', 'Lauren', 'Oliver', 'Daniel',
  'Hannah', 'Nolan', 'Margaret', 'Edward', 'Caroline', 'Thomas',
];

export const ENGLISH_LAST_NAMES: readonly string[] = [
  'Sterling', 'Ashford', 'Whitmore', 'Vaughn', 'Harrington', 'Wellington',
  'Sinclair', 'Blackwood', 'Montgomery', 'Kingsley', 'Beaumont', 'Winslow',
  'Caldwell', 'Rothwell', 'Langford', 'Ellington', 'Pemberton', 'Carter',
  'Mercer', 'Holloway', 'Whitaker', 'Bennett', 'Hayes', 'Brooks',
  'Foster', 'Parker', 'Reid', 'Spencer', 'Grant', 'Aldridge',
];

/** Canonical BPE officers (zero name/role overlap with DEFAULT_EXECUTIVE_CONTACTS). */
export const BPE_NPC_REGISTRY: readonly RegisteredNpcProfile[] = [
  // BV National Bank
  {
    id: 'npc-arthur-pemberton',
    name: 'Arthur Pemberton',
    role: 'Branch Manager',
    initials: 'AP',
    institutionId: 'bv-national',
    domain: 'bpe-institution',
    greeting: 'Welcome to BV National. Every deposit stays backed in the central ledger with full teller service.',
  },
  {
    id: 'npc-evelyn-carter',
    name: 'Evelyn Carter',
    role: 'Head Teller',
    initials: 'EC',
    institutionId: 'bv-national',
    domain: 'bpe-institution',
    greeting: 'Ready to route your payroll, update passbook accounts, or prepare cash withdrawals.',
  },
  // BV Digital Bank
  {
    id: 'npc-julian-mercer',
    name: 'Julian Mercer',
    role: 'Digital Banking Director',
    initials: 'JM',
    institutionId: 'bv-digital',
    domain: 'bpe-institution',
    greeting: 'No queues, leaner overhead, higher yield. Use mobile banking anytime for instant transfers.',
  },
  // BV Merchant Bank
  {
    id: 'npc-beatrice-holloway',
    name: 'Beatrice Holloway',
    role: 'Commercial Banking Head',
    initials: 'BH',
    institutionId: 'bv-merchant',
    domain: 'bpe-institution',
    greeting: 'Keep personal draws and corporate cash strictly separated. We route verified owner salaries and dividends.',
  },
  {
    id: 'npc-graham-whitaker',
    name: 'Graham Whitaker',
    role: 'Corporate Banker',
    initials: 'GW',
    institutionId: 'bv-merchant',
    domain: 'bpe-institution',
    greeting: 'Merchant batches settle cleanly against BV-QR receivables with zero double posting.',
  },
  // BV International Bank
  {
    id: 'npc-lauren-bennett',
    name: 'Lauren Bennett',
    role: 'Head of FX Desk',
    initials: 'LB',
    institutionId: 'bv-international',
    domain: 'bpe-institution',
    greeting: 'Each currency sits in its own reconciled vault. Rates and spreads come straight from Monetary Authority policy.',
  },
  {
    id: 'npc-oliver-hayes',
    name: 'Oliver Hayes',
    role: 'Global Treasury Specialist',
    initials: 'OH',
    institutionId: 'bv-international',
    domain: 'bpe-institution',
    greeting: 'Plan cross-border transfers ahead of macro shifts to minimize FX spread drag.',
  },
  // BV Wallet Services
  {
    id: 'npc-daniel-brooks',
    name: 'Daniel Brooks',
    role: 'Merchant & BV-QR Lead',
    initials: 'DB',
    institutionId: 'bv-wallet',
    domain: 'bpe-institution',
    greeting: 'BV Wallet is e-money, not a bank. Top-ups simply move your own funds without creating extra wealth.',
  },
  // Dedicated Financial District Stations
  {
    id: 'npc-district-liaison',
    name: 'Arthur Pemberton',
    role: 'Financial District Liaison',
    initials: 'AP',
    institutionId: 'bv-national',
    stationId: 'hub',
    domain: 'bpe-station',
    greeting: 'Step inside any institution to open accounts, withdraw physical bills, pay merchants via BV-QR, or manage your FX vaults.',
  },
  {
    id: 'npc-hannah-foster',
    name: 'Hannah Foster',
    role: 'ATM & Card Operations Lead',
    initials: 'HF',
    institutionId: 'bv-national',
    stationId: 'atm',
    domain: 'bpe-station',
    greeting: 'Issue BV Pay debit cards, manage your in-game PIN, and withdraw or deposit verified cash denominations.',
  },
  {
    id: 'npc-nolan-parker',
    name: 'Nolan Parker',
    role: 'Clearing & Settlement Officer',
    initials: 'NP',
    institutionId: 'bv-merchant',
    stationId: 'interbank',
    domain: 'bpe-station',
    greeting: 'BV Instant clears right away while BV Batch follows scheduled windows—always balanced inside Financial Core.',
  },
  {
    id: 'npc-margaret-reid',
    name: 'Margaret Reid',
    role: 'Personal Wealth Advisor',
    initials: 'MR',
    institutionId: 'bv-merchant',
    stationId: 'pfm',
    domain: 'bpe-station',
    greeting: 'I read directly from your central ledger. Virtual envelopes help you plan without creating phantom money.',
  },
];

const npcById = new Map<string, RegisteredNpcProfile>(
  BPE_NPC_REGISTRY.map((npc) => [npc.id, npc])
);

const npcByStation = new Map<BpeStationKey, RegisteredNpcProfile>(
  BPE_NPC_REGISTRY.filter((n): n is RegisteredNpcProfile & { stationId: BpeStationKey } => Boolean(n.stationId))
    .map((npc) => [npc.stationId, npc])
);

export function getNpcById(id: string): RegisteredNpcProfile | undefined {
  return npcById.get(id);
}

export function getBpeStationOfficer(stationId: BpeStationKey): RegisteredNpcProfile {
  const found = npcByStation.get(stationId);
  if (!found) {
    throw new Error(`Missing registered NPC officer for BPE station: ${stationId}`);
  }
  return found;
}

export function getBpeInstitutionOfficers(institutionId: BpeInstitutionKey): {
  primary: RegisteredNpcProfile;
  secondary?: RegisteredNpcProfile;
} {
  const matches = BPE_NPC_REGISTRY.filter(
    (npc) => npc.domain === 'bpe-institution' && npc.institutionId === institutionId
  );
  if (matches.length === 0) {
    throw new Error(`Missing registered NPC officer for BPE institution: ${institutionId}`);
  }
  return {
    primary: matches[0],
    secondary: matches[1],
  };
}
