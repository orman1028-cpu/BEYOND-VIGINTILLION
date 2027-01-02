import {
  Award,
  BarChart3,
  Briefcase,
  BriefcaseBusiness,
  CircleDollarSign,
  Building2,
  Compass,
  Factory,
  FlaskConical,
  Gift,
  Gem,
  GitFork,
  Globe,
  Landmark,
  Layers,
  Mail,
  Map as MapIcon,
  Package,
  Settings,
  ShoppingBag,
  Sparkles,
  Trophy,
  Wallet,
  TrendingUp,
  UserRound,
  Network,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { CareerState, NavTab, ResearchBranchId, SectorId } from '../engine/types';
import { TXT_CAREER_LEVELS } from '../engine/data/career';
import { RESEARCH_BRANCHES } from '../engine/data/research';
import { SECTORS } from '../engine/data/industries';

export type NavigationGroupId = 'core' | 'empire' | 'capital' | 'technology' | 'progress' | 'system';
export type NavigationChild =
  | { id: SectorId; label: string; kind: 'sector' }
  | { id: ResearchBranchId; label: string; kind: 'research-branch' };

export interface NavigationGroup {
  id: NavigationGroupId;
  label: string;
  description: string;
  icon: LucideIcon;
}

export interface NavigationItem {
  id: NavTab;
  slug: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  groupId: NavigationGroupId;
  mobilePriority: number;
  children?: readonly NavigationChild[];
}

export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  { id: 'core', label: 'Core', description: 'Primary command center', icon: Wallet },
  { id: 'empire', label: 'Empire Management', description: 'Build and operate the empire', icon: Building2 },
  { id: 'capital', label: 'Capital & Growth', description: 'Finance, upgrades and expansion', icon: TrendingUp },
  { id: 'technology', label: 'Technology', description: 'Research and development', icon: FlaskConical },
  { id: 'progress', label: 'Progress & Competition', description: 'Milestones, rankings and legacy', icon: Trophy },
  { id: 'system', label: 'System', description: 'Application preferences and controls', icon: Settings },
];

const SECTOR_CHILDREN: readonly NavigationChild[] = SECTORS.map((sector) => ({
  id: sector.id,
  label: sector.name,
  kind: 'sector',
}));

const RESEARCH_CHILDREN: readonly NavigationChild[] = RESEARCH_BRANCHES.map((branch) => ({
  id: branch.id,
  label: branch.name,
  kind: 'research-branch',
}));

// This registry is the canonical source for sidebar, mobile navigation,
// breadcrumbs, command palette destinations and deep-link resolution.
export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { id: 'dashboard', slug: 'dashboard', label: 'Dashboard', shortLabel: 'Core', description: 'Empire overview and Wealth Core', icon: Wallet, groupId: 'core', mobilePriority: 120 },
  { id: 'career', slug: 'career', label: 'TXT Career', shortLabel: 'Career', description: 'TWENTY 8 employment, attendance, payroll and founder transition', icon: Briefcase, groupId: 'core', mobilePriority: 130 },
  { id: 'freelance', slug: 'freelance', label: 'Freelance Market', shortLabel: 'Freelance', description: 'Independent project work, skills, reputation and personal income', icon: BriefcaseBusiness, groupId: 'core', mobilePriority: 124 },
  { id: 'creator-economy', slug: 'creator-economy', label: 'Creator Economy', shortLabel: 'Creators', description: 'Five simulated creator platforms, audience growth, monetization and personal payouts', icon: CircleDollarSign, groupId: 'core', mobilePriority: 55 },
  { id: 'shop', slug: 'shop', label: 'Founder Shop', shortLabel: 'Shop', description: 'Personal marketplace, reports and founder assets', icon: ShoppingBag, groupId: 'core', mobilePriority: 118 },
  { id: 'inbox', slug: 'inbox', label: 'Executive Mail', shortLabel: 'Mail', description: 'Direct correspondence and contacts with the Founder, CEO and executives', icon: Mail, groupId: 'core', mobilePriority: 119 },
  { id: 'npc-contacts', slug: 'npc-contacts', label: 'NPC Contacts', shortLabel: 'Contacts', description: '500 unique NPC profiles, personal contact book, friendships and conversation memory', icon: Users, groupId: 'core', mobilePriority: 116 },
  { id: 'gifts', slug: 'gifts', label: 'Beyond Vigintillion Gift', shortLabel: 'Gifts', description: 'Private Founder vault receiving authenticated luxury pieces every 5 minutes', icon: Gift, groupId: 'core', mobilePriority: 117 },
  { id: 'profile', slug: 'profile', label: 'Executive Profile', shortLabel: 'Profile', description: 'Player identity, career record, honors and legacy', icon: UserRound, groupId: 'core', mobilePriority: 108 },
  { id: 'organization', slug: 'organization', label: 'Organization & Leadership', shortLabel: 'Organization', description: 'Corporate hierarchy, AI executives, recruitment, governance and performance', icon: Network, groupId: 'core', mobilePriority: 92 },
  { id: 'workforce', slug: 'workforce', label: 'Workforce Management', shortLabel: 'Workforce', description: 'Workforce planning, recruitment, schedules, attendance, leave and employee operations', icon: Users, groupId: 'empire', mobilePriority: 98 },
  { id: 'empire', slug: 'empire', label: 'Business Empire', shortLabel: 'Empire', description: 'Companies, sectors and business ownership', icon: Building2, groupId: 'empire', mobilePriority: 115, children: SECTOR_CHILDREN },
  { id: 'operations', slug: 'operations', label: 'Operations', shortLabel: 'Ops', description: 'Supply chains, workforce and daily operations', icon: Factory, groupId: 'empire', mobilePriority: 100 },
  { id: 'inventory', slug: 'inventory', label: 'Inventory & Logistics', shortLabel: 'Inventory', description: 'Universal physical inventory ledger, batches, transit, reservations and fixed assets', icon: Package, groupId: 'empire', mobilePriority: 99 },
  { id: 'asset-empire', slug: 'asset-empire', label: 'ASSET EMPIRE', shortLabel: 'Assets', description: 'Global asset registry, ownership, lifecycle, valuation and portfolio intelligence', icon: Gem, groupId: 'empire', mobilePriority: 97 },
  { id: 'banking', slug: 'banking', label: 'Banking & Payments', shortLabel: 'BPE', description: 'Fictional BV banks, ATM network, debit cards, BV-QR wallet, international FX & PFM', icon: Landmark, groupId: 'capital', mobilePriority: 90 },
  { id: 'corporate', slug: 'corporate', label: 'Corporate', shortLabel: 'Finance', description: 'Treasury, investments, debt and acquisitions', icon: Landmark, groupId: 'capital', mobilePriority: 85 },
  { id: 'markets', slug: 'markets', label: 'Global Capital Markets', shortLabel: 'Markets', description: 'International exchanges, equity ownership, IPOs and institutional capital flows', icon: BarChart3, groupId: 'capital', mobilePriority: 92 },
  { id: 'global-corporate', slug: 'global-corporate', label: 'Global Corporate Universe', shortLabel: 'Global Firms', description: 'Fictional global companies, industry competition and simulated corporate fundamentals', icon: Globe, groupId: 'empire', mobilePriority: 82 },
  { id: 'industries', slug: 'industries', label: 'Industries', shortLabel: 'DAG', description: 'Industrial dependency graph and sector synergies', icon: GitFork, groupId: 'empire', mobilePriority: 65 },
  { id: 'taxonomy', slug: 'taxonomy', label: 'Global Strategy Lab', shortLabel: 'Strategy', description: 'ISIC/KBLI 2025 taxonomy, unit economics BEP simulator, tier ladder and scarcity horizon', icon: Compass, groupId: 'empire', mobilePriority: 72 },
  { id: 'infrastructure', slug: 'infrastructure', label: 'Essential Infrastructure', shortLabel: 'Needs', description: 'Essential public and private services', icon: Globe, groupId: 'empire', mobilePriority: 80 },
  { id: 'map', slug: 'map', label: 'World Map', shortLabel: 'Map', description: 'Interactive sovereign globe, tax baselines, trade corridors and rival hubs', icon: MapIcon, groupId: 'empire', mobilePriority: 95 },
  { id: 'upgrades', slug: 'upgrades', label: 'Upgrades', shortLabel: 'Upgrades', description: 'Permanent and conditional improvements', icon: TrendingUp, groupId: 'capital', mobilePriority: 70 },
  { id: 'research', slug: 'research', label: 'Research & Development', shortLabel: 'R&D', description: 'Research facilities, materials and technology tree', icon: FlaskConical, groupId: 'technology', mobilePriority: 75, children: RESEARCH_CHILDREN },
  { id: 'expansion', slug: 'expansion', label: 'Expansion', shortLabel: 'Expand', description: 'Territorial, facility and scale expansion', icon: Layers, groupId: 'capital', mobilePriority: 60 },
  { id: 'prestige', slug: 'prestige', label: 'Prestige', shortLabel: 'Prestige', description: 'Ascension and permanent legacy progression', icon: Sparkles, groupId: 'progress', mobilePriority: 50 },
  { id: 'achievements', slug: 'achievements', label: 'Achievements', shortLabel: 'Milestones', description: 'Achievements and wealth milestones', icon: Award, groupId: 'progress', mobilePriority: 45 },
  { id: 'statistics', slug: 'statistics', label: 'Statistics', shortLabel: 'Stats', description: 'Economic, operational and progression metrics', icon: BarChart3, groupId: 'progress', mobilePriority: 35 },
  { id: 'leaderboard', slug: 'leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', description: 'Empire ranking and autonomous AI rivals', icon: Trophy, groupId: 'progress', mobilePriority: 40 },
  { id: 'settings', slug: 'settings', label: 'Settings', shortLabel: 'Settings', description: 'Preferences, backups and local save controls', icon: Settings, groupId: 'system', mobilePriority: 20 },
];


export type PlayerCareerIdentity = Pick<CareerState, 'status' | 'level'> | null | undefined;

export function getPlayerProfileNavigationLabels(
  hasCompany: boolean,
  career?: PlayerCareerIdentity
): Pick<NavigationItem, 'label' | 'shortLabel' | 'description'> {
  if (hasCompany && career?.status === 'ACTIVE') {
    return {
      label: 'Employee & Owner Profile',
      shortLabel: 'Dual Role',
      description: 'Dual-role identity: active TWENTY 8 employee career, independent business ownership, COI compliance and operating modes',
    };
  }

  if (hasCompany) {
    return {
      label: 'Executive Profile',
      shortLabel: 'Profile',
      description: 'Player identity, executive title, company ownership, honors and legacy',
    };
  }

  if (career?.status === 'OFFER_PENDING') {
    return {
      label: 'Candidate Profile',
      shortLabel: 'Candidate',
      description: 'TWENTY 8 · Employment offer awaiting acceptance; no employee appointment is active yet',
    };
  }

  if (career?.status === 'RESIGNED') {
    return {
      label: 'Former Employee Profile',
      shortLabel: 'Alumni',
      description: 'Personal identity and completed TWENTY 8 employment record; business ownership is not currently recorded',
    };
  }

  if (career?.status === 'ACTIVE') {
    const requestedLevel = Number.isFinite(career.level) ? Math.floor(career.level) : 1;
    const levelIndex = Math.max(0, Math.min(TXT_CAREER_LEVELS.length - 1, requestedLevel - 1));
    const position = TXT_CAREER_LEVELS[levelIndex];
    const shortLabels = ['Junior', 'Employee', 'Sr. Assoc.', 'Team Lead', 'Supervisor', 'Asst. Mgr', 'Manager', 'Sr. Mgr', 'General Mgr'];

    return {
      label: position.title + ' Profile',
      shortLabel: shortLabels[levelIndex] ?? 'Profile',
      description: position.title + ' · ' + position.department + ' · Employee grade ' + position.level + '; personal identity, career development and savings',
    };
  }

  return {
    label: 'Personal Profile',
    shortLabel: 'Personal',
    description: 'Personal identity, employment record, performance and savings',
  };
}

export function resolvePlayerNavigationTab(tab: NavTab, hasCompany: boolean): NavTab {
  if (hasCompany) return tab;
  if (tab === 'organization') return 'profile';
  if (tab === 'workforce') return 'dashboard';
  return tab;
}

export function getPlayerNavigationItems(
  hasCompany: boolean,
  career?: PlayerCareerIdentity
): NavigationItem[] {
  const profileLabels = getPlayerProfileNavigationLabels(hasCompany, career);
  return NAVIGATION_ITEMS
    .filter((item) => hasCompany || (item.id !== 'organization' && item.id !== 'workforce'))
    .map((item) => item.id === 'profile' ? { ...item, ...profileLabels } : item);
}

export const NAV_ITEMS = NAVIGATION_ITEMS;

export function getNavigationItem(tab: NavTab): NavigationItem {
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.id === tab);
  return item ?? NAVIGATION_ITEMS[0];
}

export function getNavigationGroup(groupId: NavigationGroupId): NavigationGroup {
  const group = NAVIGATION_GROUPS.find((candidate) => candidate.id === groupId);
  return group ?? NAVIGATION_GROUPS[0];
}

export function getNavigationChildLabel(tab: NavTab, childId: string): string | undefined {
  return getNavigationItem(tab).children?.find((child) => child.id === childId)?.label;
}
