import { gt, ZERO } from '../engine/bigNum';
import { getTotalBranchesCount } from '../engine/requirements';
import { MAX_GAME_NOTIFICATION_HISTORY } from '../engine/types';
import type { EconomicSummary, GameNotification, GameNotificationCategory, GameNotificationTone, GameState, NavTab, ResearchBranchId, SectorId } from '../engine/types';
import type { AssetEmpirePageId } from '../assetEmpire/types';

export interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  group: 'Views' | 'Sectors' | 'Research' | 'Assets' | 'Actions';
  keywords: string[];
  shortcut?: string;
  tab?: NavTab;
  sectorId?: SectorId;
  researchBranchId?: ResearchBranchId;
  assetEmpirePageId?: AssetEmpirePageId;
  actionId?:
    | 'save_now'
    | 'open_guide'
    | 'start_tour'
    | 'open_notifications'
    | 'open_chrono'
    | 'toggle_drip'
    | 'toggle_autoclicker';
}

export function filterCommandItems(items: readonly CommandItem[], query: string): CommandItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...items];

  const terms = normalized.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: CommandItem; score: number }> = [];

  for (const item of items) {
    const titleLower = item.title.toLowerCase();
    const subtitleLower = item.subtitle.toLowerCase();
    const haystack = `${titleLower} ${subtitleLower} ${item.group.toLowerCase()} ${item.keywords.join(' ').toLowerCase()}`;

    if (!terms.every((term) => haystack.includes(term))) continue;

    let score = 0;
    if (titleLower === normalized) score += 100;
    else if (titleLower.startsWith(normalized)) score += 60;
    else if (titleLower.includes(normalized)) score += 35;
    else score += 15;

    if (item.group === 'Views') score += 5;
    if (item.group === 'Research') score += 3;
    scored.push({ item, score });
  }

  return scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title)).map((entry) => entry.item);
}

export type SortDirection = 'asc' | 'desc';

export function sortItems<T>(
  items: readonly T[],
  getValue: (item: T) => number | string | boolean,
  direction: SortDirection
): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    const av = getValue(a);
    const bv = getValue(b);
    let cmp = 0;
    if (typeof av === 'number' && typeof bv === 'number') {
      cmp = av - bv;
    } else if (typeof av === 'boolean' && typeof bv === 'boolean') {
      cmp = Number(av) - Number(bv);
    } else {
      cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
    }
    return direction === 'asc' ? cmp : -cmp;
  });
  return copy;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number
): PaginatedResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const page = Math.min(totalPages, Math.max(1, Math.floor(requestedPage)));
  const startIndex = (page - 1) * safeSize;
  const endIndex = Math.min(totalItems, startIndex + safeSize);

  return {
    items: items.slice(startIndex, endIndex),
    page,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
  };
}

export type NotificationCategory = GameNotificationCategory;
export type NotificationTone = GameNotificationTone;
export type NotificationItem = GameNotification;

export function inferNotificationCategory(message: string): NotificationCategory {
  const lower = message.toLowerCase();
  if (
    lower.includes('milestone') ||
    lower.includes('achievement') ||
    lower.includes('ascension') ||
    lower.includes('research') ||
    lower.includes('unlocked')
  ) {
    return 'milestone';
  }
  if (
    lower.includes('saved') ||
    lower.includes('backup') ||
    lower.includes('clock') ||
    lower.includes('storage') ||
    lower.includes('reset') ||
    lower.includes('offline')
  ) {
    return 'system';
  }
  return 'economy';
}

export function appendNotification(
  list: readonly NotificationItem[],
  item: NotificationItem,
  maxItems = MAX_GAME_NOTIFICATION_HISTORY
): NotificationItem[] {
  if (list.some((existing) => existing.id === item.id)) return [...list];
  return [item, ...list].slice(0, Math.max(1, maxItems));
}

export function markNotificationRead(
  list: readonly NotificationItem[],
  id: string
): NotificationItem[] {
  let changed = false;
  const next = list.map((item) => {
    if (item.id === id && !item.read) {
      changed = true;
      return { ...item, read: true };
    }
    return item;
  });
  return changed ? next : [...list];
}

export function markAllNotificationsRead(list: readonly NotificationItem[]): NotificationItem[] {
  return list.map((item) => (item.read ? item : { ...item, read: true }));
}

export function filterNotifications(
  list: readonly NotificationItem[],
  category: 'all' | NotificationCategory,
  unreadOnly = false
): NotificationItem[] {
  return list.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (unreadOnly && item.read) return false;
    return true;
  });
}

export interface NotificationCategoryCounts {
  all: number;
  economy: number;
  milestone: number;
  system: number;
  unread: number;
}

export function countNotificationsByCategory(
  list: readonly NotificationItem[]
): NotificationCategoryCounts {
  let economy = 0;
  let milestone = 0;
  let system = 0;
  let unread = 0;
  for (const item of list) {
    if (item.category === 'economy') economy += 1;
    else if (item.category === 'milestone') milestone += 1;
    else system += 1;
    if (!item.read) unread += 1;
  }
  return {
    all: list.length,
    economy,
    milestone,
    system,
    unread,
  };
}

export function formatNotificationRelativeTime(timestamp: number, now = Date.now()): string {
  const diffMs = Math.max(0, now - timestamp);
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export interface BackupInspection {
  charCount: number;
  trimmedLength: number;
  looksFormatted: boolean;
  statusLabel: string;
}

export function inspectBackupText(rawText: string): BackupInspection {
  const trimmed = rawText.trim();
  const charCount = rawText.length;
  if (!trimmed) {
    return {
      charCount,
      trimmedLength: 0,
      looksFormatted: false,
      statusLabel: 'Empty — paste or export a checksum-verified snapshot',
    };
  }
  const looksFormatted =
    trimmed.startsWith('BV1:') ||
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    /^eyJ[A-Za-z0-9+/=]{16,}$/.test(trimmed);
  return {
    charCount,
    trimmedLength: trimmed.length,
    looksFormatted,
    statusLabel: looksFormatted
      ? 'Format recognized · ready to validate checksum'
      : 'Unrecognized format · paste a valid snapshot code',
  };
}

export interface OnboardingStepStatus {
  id: 'mint_capital' | 'acquire_business' | 'scale_operations' | 'infrastructure_rd';
  title: string;
  description: string;
  done: boolean;
  ctaLabel: string;
  targetTab: NavTab;
  secondaryCtaLabel?: string;
  secondaryTargetTab?: NavTab;
}

export function evaluateOnboardingSteps(
  state: GameState,
  economy: EconomicSummary
): OnboardingStepStatus[] {
  const hasMinted = state.totalClicks >= 1 || gt(state.lifetimeEarned, ZERO);
  const hasBusiness = economy.totalBusinessesOwned >= 1;
  const hasExpanded =
    state.upgrades.length >= 1 ||
    getTotalBranchesCount(state) > economy.totalBusinessesOwned ||
    economy.totalBusinessesOwned >= 2;
  const totalResearchLabs =
    (state.research.facilities.basicLab ?? 0) +
    (state.research.facilities.advancedLab ?? 0) +
    (state.research.facilities.quantumLab ?? 0);
  const hasSystem =
    state.essentialServices.enabled ||
    state.research.completedResearch.length >= 1 ||
    totalResearchLabs >= 1;

  return [
    {
      id: 'mint_capital',
      title: 'Build Initial Capital',
      description: 'Click the Wealth Core, press Space, or complete a career shift for seed capital.',
      done: hasMinted,
      ctaLabel: 'Focus Core',
      targetTab: 'dashboard',
    },
    {
      id: 'acquire_business',
      title: 'Acquire Your First Enterprise',
      description: 'Open Business Empire and purchase your first operating company.',
      done: hasBusiness,
      ctaLabel: 'Open Empire',
      targetTab: 'empire',
    },
    {
      id: 'scale_operations',
      title: 'Scale Operations',
      description: 'Buy an Upgrade, expand branches, or acquire a second enterprise.',
      done: hasExpanded,
      ctaLabel: 'Open Upgrades',
      targetTab: 'upgrades',
    },
    {
      id: 'infrastructure_rd',
      title: 'Activate Infrastructure or R&D',
      description: 'Enable Essential Infrastructure or commission your first Research Lab.',
      done: hasSystem,
      ctaLabel: 'Open Infrastructure',
      targetTab: 'infrastructure',
      secondaryCtaLabel: 'Open R&D',
      secondaryTargetTab: 'research',
    },
  ];
}
