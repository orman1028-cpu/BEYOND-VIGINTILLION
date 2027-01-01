/**
 * BEYOND VIGINTILLION — SHARED LAYOUT CONTRACT FOR SKELETON & SHIMMER FIDELITY
 *
 * Single source of truth for playstage padding, container widths, banner heights,
 * and route-to-skeleton archetype mapping. Both live layout containers (App.tsx,
 * ModuleBanner.tsx) and loading skeletons (ModuleSkeleton.tsx) MUST derive their
 * outer geometry from this module to eliminate CLS and structural drift.
 */

export const BANNER_HEIGHT_CLASS = {
  /** Ultra-compact modules (e.g. Industries). */
  micro: 'min-h-[52px] sm:min-h-[60px]',
  /** Research compact header band. */
  slim: 'min-h-[60px] sm:min-h-[68px]',
  /** Settings compact header band. */
  settings: 'min-h-[72px] sm:min-h-[86px]',
  /** Standard compact module banner. */
  compact: 'min-h-[82px] sm:min-h-[96px]',
  /** ModuleBanner default compact prop value. */
  compactDefault: 'min-h-[96px] sm:min-h-[112px]',
  /** Full architectural showcase banner (Corporate, Capital Markets, Taxonomy). */
  full: 'min-h-[168px] sm:min-h-[196px]',
} as const;

export const PLAYSTAGE_PADDING_FULL_BLEED = 'p-0';
export const PLAYSTAGE_PADDING_STANDARD = 'px-3 sm:px-5 lg:px-6 py-3 lg:py-3.5 pb-6';
export const PLAYSTAGE_CONTENT_FULL_BLEED = 'w-full';
export const PLAYSTAGE_CONTENT_STANDARD = 'mx-auto w-full max-w-[1600px]';

export function getPlaystagePaddingClass(moduleId?: string): string {
  return moduleId === 'dashboard' ? PLAYSTAGE_PADDING_FULL_BLEED : PLAYSTAGE_PADDING_STANDARD;
}

export function getPlaystageContentClass(moduleId?: string): string {
  return moduleId === 'dashboard' ? PLAYSTAGE_CONTENT_FULL_BLEED : PLAYSTAGE_CONTENT_STANDARD;
}

export type SkeletonArchetype =
  | 'hero_dashboard'
  | 'map_war_room'
  | 'full_banner_workspace'
  | 'card_grid'
  | 'tabbed_workspace'
  | 'ledger_table'
  | 'section_stack';

export interface ModuleSkeletonSpec {
  archetype: SkeletonArchetype;
  bannerHeightClass?: string;
  showTabs?: boolean;
  tabCount?: number;
  showToolbar?: boolean;
  metricSlots: 0 | 2 | 4;
  cardColumns: 1 | 2 | 3;
  cardCount: number;
  tableRows?: number;
  sectionCount?: number;
}

const DEFAULT_SPEC: ModuleSkeletonSpec = {
  archetype: 'tabbed_workspace',
  bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
  showTabs: false,
  metricSlots: 4,
  cardColumns: 2,
  cardCount: 4,
};

export const MODULE_SKELETON_SPECS: Record<string, ModuleSkeletonSpec> = {
  dashboard: {
    archetype: 'hero_dashboard',
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 2,
  },
  map: {
    archetype: 'map_war_room',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 2,
  },
  corporate: {
    archetype: 'full_banner_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.full,
    showTabs: true,
    tabCount: 4,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  markets: {
    archetype: 'full_banner_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.full,
    showTabs: true,
    tabCount: 4,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  taxonomy: {
    archetype: 'full_banner_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.full,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 3,
    cardCount: 6,
  },
  empire: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  industries: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.micro,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 3,
    cardCount: 6,
  },
  shop: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showTabs: true,
    tabCount: 3,
    showToolbar: true,
    metricSlots: 0,
    cardColumns: 3,
    cardCount: 6,
  },
  upgrades: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 3,
    cardCount: 6,
  },
  expansion: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  achievements: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 3,
    cardCount: 6,
  },
  freelance: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  'creator-economy': {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showTabs: true,
    tabCount: 3,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  gifts: {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    metricSlots: 2,
    cardColumns: 3,
    cardCount: 6,
  },
  'global-corporate': {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 3,
    cardCount: 6,
  },
  banking: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
    showTabs: true,
    tabCount: 5,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  operations: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
    showTabs: true,
    tabCount: 4,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  inventory: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showTabs: true,
    tabCount: 5,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  workforce: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
    showTabs: true,
    tabCount: 4,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  infrastructure: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
    showTabs: true,
    tabCount: 5,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  research: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.slim,
    showTabs: true,
    tabCount: 5,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  career: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compactDefault,
    showTabs: true,
    tabCount: 4,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  prestige: {
    archetype: 'tabbed_workspace',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showTabs: false,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 4,
  },
  statistics: {
    archetype: 'ledger_table',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 2,
    tableRows: 6,
  },
  leaderboard: {
    archetype: 'ledger_table',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    metricSlots: 4,
    cardColumns: 2,
    cardCount: 2,
    tableRows: 6,
  },
  inbox: {
    archetype: 'ledger_table',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    metricSlots: 2,
    cardColumns: 1,
    cardCount: 1,
    tableRows: 5,
  },
  settings: {
    archetype: 'section_stack',
    bannerHeightClass: BANNER_HEIGHT_CLASS.settings,
    showTabs: true,
    tabCount: 4,
    metricSlots: 0,
    cardColumns: 1,
    cardCount: 0,
    sectionCount: 4,
  },
  profile: {
    archetype: 'section_stack',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showTabs: true,
    tabCount: 3,
    metricSlots: 4,
    cardColumns: 1,
    cardCount: 0,
    sectionCount: 3,
  },
  organization: {
    archetype: 'section_stack',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showTabs: true,
    tabCount: 4,
    metricSlots: 4,
    cardColumns: 1,
    cardCount: 0,
    sectionCount: 3,
  },
  'npc-contacts': {
    archetype: 'card_grid',
    bannerHeightClass: BANNER_HEIGHT_CLASS.compact,
    showTabs: true,
    tabCount: 3,
    showToolbar: true,
    metricSlots: 4,
    cardColumns: 3,
    cardCount: 6,
  },
};

export function resolveModuleSkeletonSpec(
  moduleId?: string,
  archetypeOverride?: SkeletonArchetype
): ModuleSkeletonSpec {
  const base = moduleId ? MODULE_SKELETON_SPECS[moduleId] ?? DEFAULT_SPEC : DEFAULT_SPEC;
  if (!archetypeOverride) {
    return base;
  }
  return { ...base, archetype: archetypeOverride };
}
