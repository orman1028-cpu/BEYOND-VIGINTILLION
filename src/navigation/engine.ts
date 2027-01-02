import type { CareerState, EconomicSummary, GameState, NavTab, ResearchBranchId, SectorId } from '../engine/types';
import type { LeaderboardRouteSection, ProfileRouteSection } from './routes';
import { getAssetEmpirePageLabel, type AssetEmpirePageId } from '../assetEmpire/types';
import { getNavigationGroup, getNavigationItem, getPlayerNavigationItems } from './registry';

export interface NavigationContext {
  activeTab: NavTab;
  state: Pick<GameState, 'career' | 'essentialServices' | 'research' | 'upgrades' | 'achievements'> &
    Partial<Pick<GameState, 'founderGifts' | 'executiveInbox' | 'banking'>>;
  economy: Pick<EconomicSummary, 'totalBusinessesOwned'>;
}

export interface BreadcrumbItem {
  id: string;
  label: string;
  tab?: NavTab;
  sectorId?: SectorId;
  researchBranchId?: ResearchBranchId;
  kind: 'home' | 'group' | 'module' | 'child';
}

export interface BreadcrumbRoute {
  tab: NavTab;
  sectorId?: SectorId;
  researchBranchId?: ResearchBranchId;
  profileSection?: ProfileRouteSection;
  hasCompany?: boolean;
  career?: Pick<CareerState, 'status' | 'level'> | null;
  assetEmpireSection?: AssetEmpirePageId;
  leaderboardSection?: LeaderboardRouteSection;
}

export function getQuickAccessItems(context: NavigationContext, count = 4) {
  const availableGiftsCount = (context.state.founderGifts?.items ?? []).filter((item) => item.status === 'AVAILABLE').length;
  const unreadInboxCount = (context.state.executiveInbox?.messages ?? []).filter((msg) => !msg.read && !msg.archived).length;
  const hasBankAccount = (context.state.banking?.accounts.length ?? 0) > 0;

  return [...getPlayerNavigationItems(context.economy.totalBusinessesOwned > 0, context.state.career)]
    .map((item) => {
      let score = item.mobilePriority;
      if (item.id === context.activeTab) score += 1000;
      if (item.id === 'career' && context.state.career?.status === 'ACTIVE') score += 55;
      if (item.id === 'career' && context.state.career?.status === 'OFFER_PENDING') score += 75;
      if (item.id === 'gifts' && availableGiftsCount > 0) score += 6 + Math.min(2, availableGiftsCount - 1);
      if (item.id === 'inbox' && unreadInboxCount > 0) score += 3 + Math.min(2, unreadInboxCount - 1);
      if (item.id === 'banking' && !hasBankAccount && context.state.career?.status === 'ACTIVE') score += 10;
      if (item.id === 'infrastructure' && context.state.essentialServices.enabled) score += 50;
      if (item.id === 'research') {
        if (context.state.research.activeResearch) score += 55;
        if (
          context.state.research.facilities.basicLab +
          context.state.research.facilities.advancedLab +
          context.state.research.facilities.quantumLab > 0
        ) score += 20;
      }
      if (item.id === 'operations' && context.economy.totalBusinessesOwned > 0) score += 12;
      if (item.id === 'upgrades' && context.state.upgrades.length > 0) score += 15;
      if (item.id === 'achievements' && context.state.achievements.length > 0) score += 10;
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.mobilePriority - b.item.mobilePriority || a.item.label.localeCompare(b.item.label))
    .slice(0, Math.max(1, count))
    .map((entry) => entry.item);
}

export function getBreadcrumbItems(route: BreadcrumbRoute): BreadcrumbItem[] {
  const item = getPlayerNavigationItems(route.hasCompany ?? true, route.career).find((candidate) => candidate.id === route.tab) ?? getNavigationItem(route.tab);
  const group = getNavigationGroup(item.groupId);
  const crumbs: BreadcrumbItem[] = [
    { id: 'home', label: 'Dashboard', tab: 'dashboard', kind: 'home' },
  ];

  if (route.tab === 'dashboard') return crumbs;

  crumbs.push({ id: 'group-' + group.id, label: group.label, kind: 'group' });
  crumbs.push({ id: 'module-' + item.id, label: item.label, tab: item.id, kind: 'module' });

  if (route.tab === 'empire' && route.sectorId) {
    const child = item.children?.find((candidate) => candidate.id === route.sectorId);
    if (child) {
      crumbs.push({ id: 'sector-' + child.id, label: child.label, tab: 'empire', sectorId: route.sectorId, kind: 'child' });
    }
  }

  if (route.tab === 'research' && route.researchBranchId) {
    const child = item.children?.find((candidate) => candidate.id === route.researchBranchId);
    if (child) {
      crumbs.push({ id: 'research-' + child.id, label: child.label, tab: 'research', researchBranchId: route.researchBranchId, kind: 'child' });
    }
  }

  if (route.tab === 'asset-empire' && route.assetEmpireSection && route.assetEmpireSection !== 'overview') {
    crumbs.push({ id: 'asset-empire-' + route.assetEmpireSection, label: getAssetEmpirePageLabel(route.assetEmpireSection), tab: 'asset-empire', kind: 'child' });
  }

  if (route.tab === 'leaderboard' && route.leaderboardSection === 'asset-empire') {
    crumbs.push({ id: 'leaderboard-asset-empire', label: 'Asset Empire', tab: 'leaderboard', kind: 'child' });
  }

  if (route.tab === 'profile' && route.profileSection && route.profileSection !== 'overview') {
    const isDualRole = Boolean(route.hasCompany && route.career?.status === 'ACTIVE');
    const sectionLabel = route.profileSection === 'identity'
      ? 'Identity & Honors'
      : isDualRole
        ? 'Career & Ownership'
        : route.hasCompany
          ? 'Standing & Lineage'
          : 'Career & Skills';
    crumbs.push({
      id: 'profile-' + route.profileSection,
      label: sectionLabel,
      tab: 'profile',
      kind: 'child',
    });
  }

  return crumbs;
}
