import type { SectorId } from '../types';
import type { JurisdictionId } from '../regulatory/types';

export type ExtendedCountryCode =
  | JurisdictionId
  | 'JP'
  | 'DE'
  | 'GB'
  | 'CH'
  | 'IN'
  | 'BR';

export type MapLens = 'presence' | 'tax' | 'logistics' | 'risk' | 'rivals';

export type MapRealm = 'earth' | 'orbital' | 'lunar' | 'dyson';

export interface GeoCountryNode {
  id: ExtendedCountryCode;
  isoNumeric: string;
  name: string;
  region: 'Southeast Asia' | 'East Asia' | 'South Asia' | 'Middle East' | 'Europe' | 'North America' | 'South America';
  hubCity: string;
  /** [longitude, latitude] in WGS84 degrees */
  coords: [number, number];
  /** True when backed by full statutory rules in src/engine/regulatory/rulebook.ts */
  inRulebook: boolean;
  currency: string;
  /** Statutory baseline corporate tax rate percentage (0..100) */
  corporateTaxPct: number;
  indirectTaxLabel: string;
  wageIndex: number; // 0..100 relative cost (lower = cheaper manufacturing)
  productivityIndex: number; // 0..100 output efficiency
  infrastructureScore: number; // 0..100 port, power, digital & customs quality
  complianceDifficulty: number; // 0..100 regulatory friction
  sanctionsRisk: 'low' | 'moderate' | 'elevated';
  timezoneOffsetHours: number;
  strategicSummary: string;
  dominantSectors: SectorId[];
  chokepointNote?: string;
  aiRivalId?: string;
}

export interface TradeCorridor {
  id: string;
  fromId: ExtendedCountryCode;
  toId: ExtendedCountryCode;
  label: string;
  distanceKm: number;
  transitDays: number;
  freightMultiplier: number;
  chokepoint?: string;
  riskLevel: 'low' | 'moderate' | 'high';
  kind: 'baseline' | 'subsidiary' | 'invoice';
  volumeLabel?: string;
}

export interface SolarPoint {
  lon: number;
  lat: number;
}

export interface RealmStatus {
  id: MapRealm;
  label: string;
  subtitle: string;
  unlocked: boolean;
  requiredExpansionId?: string;
  requiredLabel?: string;
  scaleLabel: string;
}
