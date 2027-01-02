import type { NavTab } from '../engine/types';

export interface IvxModuleExperience {
  environment: string;
  description: string;
}

/**
 * Player-facing environment names for the canonical module registry.
 * These labels establish context; they do not claim that every space is a modeled live location.
 */
export const IVX_MODULE_EXPERIENCES: Readonly<Record<NavTab, IvxModuleExperience>> = {
  dashboard: {
    environment: 'Global Command Center',
    description: 'A consolidated view of the player-owned economic system and its current priorities.',
  },
  career: {
    environment: 'TWENTY 8 · Operations Floor',
    description: 'Your employment status, active shift, assignments, performance, and personal career progression.',
  },
  freelance: {
    environment: 'Independent Project Studio',
    description: 'A simulated client marketplace for contracts, deliverables, escrow, and independent income.',
  },
  'creator-economy': {
    environment: 'Creator Network Studio',
    description: 'Your simulated creator accounts, audience activity, monetization tracks, and payout history.',
  },
  shop: {
    environment: 'Founder Marketplace',
    description: 'A centralized catalogue for simulated personal purchases, saved reports, founder assets, receipts, and inventory.',
  },
  inbox: {
    environment: 'Executive Correspondence Desk',
    description: 'Direct messages and contact directory for the Founder, Group CEO, executives, and private vault curator.',
  },
  'npc-contacts': {
    environment: 'NPC Contacts & Relationship Directory',
    description: '500 unique individual profiles, personal contact book, relationship memory, and deterministic conversations.',
  },
  gifts: {
    environment: 'Beyond Vigintillion Gift Vault',
    description: 'Private endowment gallery receiving authenticated luxury items, antiques, and collectibles every five minutes.',
  },
  profile: {
    environment: 'Personal & Executive Dossier',
    description: 'The player identity and progression record appropriate to the current career and ownership state.',
  },
  organization: {
    environment: 'Executive Boardroom',
    description: 'Corporate leadership, appointments, governance, and succession for the player-owned group.',
  },
  workforce: {
    environment: 'People Operations Center',
    description: 'Staffing, schedules, attendance, leave, compliance, and payroll for owned businesses.',
  },
  empire: {
    environment: 'Business Portfolio Campus',
    description: 'The player-owned business portfolio, sector allocation, operating scale, and acquisition choices.',
  },
  operations: {
    environment: 'Supply Chain Control Room',
    description: 'Aggregate production, storage, logistics, retail flow, and operational bottlenecks.',
  },
  inventory: {
    environment: 'Universal Physical Inventory Ledger',
    description: 'Conserved batch lots, 12 multi-actor storage locations, reservations, in-transit freight, production transforms, and fixed assets.',
  },
  'asset-empire': {
    environment: 'Global Asset Portfolio Vault',
    description: 'Read-only asset registers, ownership evidence gaps, lifecycle state and separate valuation bases without creating a parallel asset or financial ledger.',
  },
  corporate: {
    environment: 'Corporate Treasury',
    description: 'Company financing, capital allocation, debt, holdings, and cross-border transaction state.',
  },
  banking: {
    environment: 'Personal Banking Hall',
    description: 'Personal accounts, receiving arrangements, transfers, and journal-derived account history.',
  },
  industries: {
    environment: 'Industrial Network',
    description: 'Sector dependencies, unlock conditions, and modeled industrial synergies.',
  },
  upgrades: {
    environment: 'Enterprise Systems Lab',
    description: 'Available permanent upgrades, requirements, costs, and their modeled effects.',
  },
  expansion: {
    environment: 'Expansion Frontier',
    description: 'The next scale and territory milestones available to the player-owned empire.',
  },
  prestige: {
    environment: 'Legacy Ascension Chamber',
    description: 'The current run, ascension preview, preserved legacy, and reset consequences.',
  },
  achievements: {
    environment: 'Milestone Hall',
    description: 'Achievement conditions, earned milestones, and progress toward the next recognition.',
  },
  statistics: {
    environment: 'Economic Observatory',
    description: 'Historical and current simulation metrics, scale comparisons, and wealth progression.',
  },
  leaderboard: {
    environment: 'Rival Intelligence Arena',
    description: 'The modeled rival league, company standings, and competitive comparisons.',
  },
  settings: {
    environment: 'System Control Room',
    description: 'Display, accessibility, performance, sound, and local save controls.',
  },
  infrastructure: {
    environment: 'Essential Infrastructure Network',
    description: 'Aggregate service coverage, capacity, facility status, and continuity dependencies.',
  },
  map: {
    environment: 'Sovereign Atlas',
    description: 'A geographic view of supported jurisdictions, modeled trade corridors, and selected regions.',
  },
  markets: {
    environment: 'Global Exchange Floor',
    description: 'Simulated exchange venues, listed instruments, order depth, and portfolio exposure.',
  },
  'global-corporate': {
    environment: 'Global Corporate Universe',
    description: 'Fictional companies, industries, competitive positions, and the wider modeled economy.',
  },
  taxonomy: {
    environment: 'Global Strategy Lab',
    description: 'Sector taxonomy, unit economics, strategic doctrine, audit conditions, and mandates.',
  },
  research: {
    environment: 'Research & Development Lab',
    description: 'Research branches, technology prerequisites, facility capacity, materials, and projects.',
  },
};
