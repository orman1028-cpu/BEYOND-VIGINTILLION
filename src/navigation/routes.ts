import type { EssentialServiceId, NavTab, ResearchBranchId, SectorId, SupplyChainId } from '../engine/types';
import { ESSENTIAL_SERVICES } from '../engine/data/essentialServices';
import { RESEARCH_BRANCHES } from '../engine/data/research';
import { BUSINESS_MAP, SECTORS } from '../engine/data/industries';
import { SUPPLY_CHAINS } from '../engine/data/supplyChain';
import { NAVIGATION_ITEMS, resolvePlayerNavigationTab } from './registry';
import { isAssetEmpirePageId, type AssetEmpirePageId } from '../assetEmpire/types';

export type OrganizationRouteSection =
  | 'overview'
  | 'leadership'
  | 'recruitment'
  | 'succession'
  | 'governance'
  | 'performance';

const ORGANIZATION_ROUTE_SECTIONS: ReadonlySet<OrganizationRouteSection> = new Set([
  'overview',
  'leadership',
  'recruitment',
  'succession',
  'governance',
  'performance',
]);

export type ProfileRouteSection = 'overview' | 'progression' | 'identity';

const PROFILE_ROUTE_SECTIONS: ReadonlySet<ProfileRouteSection> = new Set([
  'overview',
  'progression',
  'identity',
]);

export type InfrastructureRouteSection = EssentialServiceId | 'public-budget' | 'administration';

const INFRASTRUCTURE_ROUTE_SECTIONS: ReadonlySet<string> = new Set([
  'public-budget',
  'administration',
  ...ESSENTIAL_SERVICES.map((service) => service.id),
]);

export type WorkforceRouteSection =
  | 'overview'
  | 'planning'
  | 'recruitment'
  | 'directory'
  | 'schedule'
  | 'leave'
  | 'individual-payroll'
  | 'performance'
  | 'wellbeing'
  | 'intelligence'
  | 'compliance';

const WORKFORCE_ROUTE_SECTIONS: ReadonlySet<WorkforceRouteSection> = new Set([
  'overview',
  'planning',
  'recruitment',
  'directory',
  'schedule',
  'leave',
  'individual-payroll',
  'performance',
  'wellbeing',
  'intelligence',
  'compliance',
]);

export type LeaderboardRouteSection = 'company' | 'asset-empire';

const LEADERBOARD_ROUTE_SECTIONS: ReadonlySet<LeaderboardRouteSection> = new Set([
  'company',
  'asset-empire',
]);

export interface NavigationRoute {
  tab: NavTab;
  sectorId?: SectorId;
  businessId?: string;
  researchBranchId?: ResearchBranchId;
  chainId?: SupplyChainId;
  giftId?: string;
  messageId?: string;
  npcId?: string;
  organizationSection?: OrganizationRouteSection;
  profileSection?: ProfileRouteSection;
  infrastructureSection?: InfrastructureRouteSection;
  workforceSection?: WorkforceRouteSection;
  assetEmpireSection?: AssetEmpirePageId;
  leaderboardSection?: LeaderboardRouteSection;
}

const BASE_SEGMENT = 'game';

function isSafeEntitySegment(value: string | undefined): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160 && /^[a-zA-Z0-9._:-]+$/.test(value);
}

export function createNavigationHash(route: NavigationRoute): string {
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.id === route.tab) ?? NAVIGATION_ITEMS[0];
  const segments = [BASE_SEGMENT, item.slug];

  if (route.tab === 'empire' && route.sectorId && SECTORS.some((sector) => sector.id === route.sectorId)) {
    segments.push('sectors', route.sectorId);
    if (route.businessId && BUSINESS_MAP[route.businessId]?.sectorId === route.sectorId) {
      segments.push('businesses', route.businessId);
    }
  }
  if (
    route.tab === 'research' &&
    route.researchBranchId &&
    RESEARCH_BRANCHES.some((branch) => branch.id === route.researchBranchId)
  ) {
    segments.push('branches', route.researchBranchId);
  }
  if (
    route.tab === 'operations' &&
    route.chainId &&
    SUPPLY_CHAINS.some((chain) => chain.id === route.chainId)
  ) {
    segments.push('chains', route.chainId);
  }
  if (
    route.tab === 'organization' &&
    route.organizationSection &&
    route.organizationSection !== 'overview' &&
    ORGANIZATION_ROUTE_SECTIONS.has(route.organizationSection)
  ) {
    segments.push(route.organizationSection);
  }
  if (
    route.tab === 'profile' &&
    route.profileSection &&
    route.profileSection !== 'overview' &&
    PROFILE_ROUTE_SECTIONS.has(route.profileSection)
  ) {
    segments.push(route.profileSection);
  }
  if (
    route.tab === 'infrastructure' &&
    route.infrastructureSection &&
    INFRASTRUCTURE_ROUTE_SECTIONS.has(route.infrastructureSection)
  ) {
    segments.push(route.infrastructureSection);
  }
  if (
    route.tab === 'workforce' &&
    route.workforceSection &&
    route.workforceSection !== 'overview' &&
    WORKFORCE_ROUTE_SECTIONS.has(route.workforceSection)
  ) {
    segments.push(route.workforceSection);
  }
  if (route.tab === 'gifts' && isSafeEntitySegment(route.giftId)) {
    segments.push(route.giftId);
  }
  if (route.tab === 'inbox' && isSafeEntitySegment(route.messageId)) {
    segments.push(route.messageId);
  }
  if (route.tab === 'npc-contacts' && isSafeEntitySegment(route.npcId)) {
    segments.push(route.npcId);
  }

  if (route.tab === 'asset-empire' && route.assetEmpireSection && isAssetEmpirePageId(route.assetEmpireSection) && route.assetEmpireSection !== 'overview') {
    segments.push(route.assetEmpireSection);
  }
  if (
    route.tab === 'leaderboard' &&
    route.leaderboardSection &&
    route.leaderboardSection !== 'company' &&
    LEADERBOARD_ROUTE_SECTIONS.has(route.leaderboardSection)
  ) {
    segments.push(route.leaderboardSection);
  }

  return '#/' + segments.map((segment) => encodeURIComponent(segment)).join('/');
}

export function parseNavigationHash(hash: string): NavigationRoute | null {
  const raw = hash.replace(/^#/, '').split('?')[0];
  if (!raw) return null;

  let segments: string[];
  try {
    segments = raw.split('/').filter(Boolean).map((segment) => decodeURIComponent(segment));
  } catch {
    return null;
  }

  if (segments[0] !== BASE_SEGMENT || !segments[1]) return null;
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.slug === segments[1]);
  if (!item) return null;

  if (item.id === 'empire' && segments.length >= 4) {
    if (segments[2] !== 'sectors') return null;
    const sector = SECTORS.find((candidate) => candidate.id === segments[3]);
    if (!sector) return null;
    if (segments.length === 4) return { tab: 'empire', sectorId: sector.id };
    if (segments.length === 6 && segments[4] === 'businesses') {
      const business = BUSINESS_MAP[segments[5]];
      if (!business || business.sectorId !== sector.id) return null;
      return { tab: 'empire', sectorId: sector.id, businessId: business.id };
    }
    return null;
  }

  if (item.id === 'research' && segments.length >= 4) {
    if (segments[2] !== 'branches') return null;
    const branch = RESEARCH_BRANCHES.find((candidate) => candidate.id === segments[3]);
    if (!branch || segments.length > 4) return null;
    return { tab: 'research', researchBranchId: branch.id };
  }

  if (item.id === 'operations' && segments.length >= 4) {
    if (segments[2] !== 'chains') return null;
    const chain = SUPPLY_CHAINS.find((candidate) => candidate.id === segments[3]);
    if (!chain || segments.length > 4) return null;
    return { tab: 'operations', chainId: chain.id };
  }

  if (item.id === 'organization' && segments.length === 3) {
    const section = segments[2] as OrganizationRouteSection;
    if (!ORGANIZATION_ROUTE_SECTIONS.has(section)) return null;
    return section === 'overview' ? { tab: 'organization' } : { tab: 'organization', organizationSection: section };
  }

  if (item.id === 'profile' && segments.length === 3) {
    const section = segments[2] as ProfileRouteSection;
    if (!PROFILE_ROUTE_SECTIONS.has(section)) return null;
    return section === 'overview' ? { tab: 'profile' } : { tab: 'profile', profileSection: section };
  }

  if (item.id === 'infrastructure' && segments.length === 3) {
    const section = segments[2];
    if (!INFRASTRUCTURE_ROUTE_SECTIONS.has(section)) return null;
    return { tab: 'infrastructure', infrastructureSection: section as InfrastructureRouteSection };
  }

  if (item.id === 'workforce' && segments.length === 3) {
    const section = segments[2] as WorkforceRouteSection;
    if (!WORKFORCE_ROUTE_SECTIONS.has(section)) return null;
    return section === 'overview' ? { tab: 'workforce' } : { tab: 'workforce', workforceSection: section };
  }

  if (item.id === 'gifts' && segments.length === 3 && isSafeEntitySegment(segments[2])) {
    return { tab: 'gifts', giftId: segments[2] };
  }

  if (item.id === 'inbox' && segments.length === 3 && isSafeEntitySegment(segments[2])) {
    return { tab: 'inbox', messageId: segments[2] };
  }
  if (item.id === 'npc-contacts' && segments.length === 3 && isSafeEntitySegment(segments[2])) {
    return { tab: 'npc-contacts', npcId: segments[2] };
  }

  if (item.id === 'asset-empire' && segments.length === 3) {
    const pageId = segments[2];
    if (!pageId || !isAssetEmpirePageId(pageId)) return null;
    return pageId === 'overview'
      ? { tab: 'asset-empire' }
      : { tab: 'asset-empire', assetEmpireSection: pageId };
  }

  if (item.id === 'leaderboard' && segments.length === 3) {
    const section = segments[2] as LeaderboardRouteSection;
    if (!LEADERBOARD_ROUTE_SECTIONS.has(section)) return null;
    return section === 'company'
      ? { tab: 'leaderboard' }
      : { tab: 'leaderboard', leaderboardSection: section };
  }

  if (segments.length > 2) return null;
  return { tab: item.id };
}


/**
 * Resolve a deep link against the player's current ownership access.
 * If a destination is gated, discard route-specific child state so a sector
 * or research branch can never leak into an unrelated fallback screen.
 */
export function resolveAccessibleNavigationRoute(
  route: NavigationRoute,
  hasCompany: boolean
): NavigationRoute {
  const tab = resolvePlayerNavigationTab(route.tab, hasCompany);
  return tab === route.tab ? route : { tab };
}
