import { gte, gt, min, mulScalar, sub, subFloorZero, toNumberClamped, ZERO } from './bigNum';
import { BUSINESSES, SECTORS } from './data/industries';
import { TXT_CAREER_LEVELS } from './data/career';
import { DEBT_FACILITIES } from './data/corporate';
import { getAchievementProfileMastery } from './AchievementIntelligence';
import { applyWorkforceHiring, evaluateWorkforceHiring, getBusinessWorkforceMetrics } from './workforce';
import { addWorkforceEmploymentCohort } from './workforceLegal';
import { postSimpleJournal } from './regulatory/accounting';
import { applyTalentPotential, deriveLegacyTalentTier, getTalentTierDefinition, getTalentTierForSeed, isTalentTierId } from './talent';
import type {
  EconomicSummary,
  ExecutiveAppointment,
  ExecutiveAutonomy,
  ExecutiveCandidate,
  ExecutiveDecisionLog,
  ExecutiveGovernance,
  ExecutiveTraits,
  GameState,
  OrganizationState,
  PlayerAvatarRef,
  PlayerAvatarUploadStatus,
  PlayerProfile,
  RiskAppetite,
  SectorId,
} from './types';
import {
  PLAYER_DEFAULT_PORTRAIT_PATH,
  PLAYER_PROFILE_LIMITS,
  clampAvatarCrop,
  createDefaultPlayerAvatarRef,
  isNpcPortraitPath,
  sanitizeExpertiseTags,
} from '../lib/playerProfileSync';

export interface OrganizationRole {
  id: string;
  title: string;
  shortTitle: string;
  layer: 'board' | 'executive' | 'sector' | 'subsidiary' | 'director' | 'management';
  minSectorCompanies?: number;
  department: string;
  reportsTo: string;
  description: string;
  salaryRatio: number;
  minBusinesses: number;
  requiresRoleId?: string;
  sectorId?: SectorId;
}

export interface OrganizationEffects {
  revenueMultiplier: number;
  expenseMultiplier: number;
  payrollRatio: number;
  leadershipScore: number;
  appointedCount: number;
}

export interface OrganizationActionResult {
  ok: boolean;
  message: string;
  state: GameState;
}

const DEFAULT_GOVERNANCE: ExecutiveGovernance = {
  riskAppetite: 'balanced',
  autonomyEnabled: true,
  maximumPayrollSharePct: 2.5,
  delegatedCapitalLimitPct: 5,
  requireBoardApprovalForMajorDecisions: true,
};

const CORE_ROLES: readonly OrganizationRole[] = [
  { id: 'independent_director', title: 'Independent Director', shortTitle: 'Independent Director', layer: 'board', department: 'Corporate Governance', reportsTo: 'Player · Board Chair', description: 'Challenges executive decisions and protects long-term shareholder interests.', salaryRatio: 0.000025, minBusinesses: 2 },
  { id: 'finance_director', title: 'Board Finance Director', shortTitle: 'Finance Director', layer: 'board', department: 'Audit & Finance Committee', reportsTo: 'Player · Board Chair', description: 'Reviews financial controls, capital discipline and the integrity of reporting.', salaryRatio: 0.00003, minBusinesses: 2 },
  { id: 'risk_director', title: 'Board Risk Director', shortTitle: 'Risk Director', layer: 'board', department: 'Risk & Governance Committee', reportsTo: 'Player · Board Chair', description: 'Oversees enterprise risk, resilience and major exposure.', salaryRatio: 0.00003, minBusinesses: 3 },
  { id: 'group_ceo', title: 'Group Chief Executive Officer', shortTitle: 'Group CEO', layer: 'executive', department: 'Group Executive Office', reportsTo: 'Board of Directors', description: 'Leads the group, translates owner strategy into execution and coordinates the executive team.', salaryRatio: 0.00024, minBusinesses: 1 },
  { id: 'coo', title: 'Chief Operating Officer', shortTitle: 'COO', layer: 'executive', department: 'Operations', reportsTo: 'Group CEO', description: 'Optimizes production, supply chains, workforce deployment and operating efficiency.', salaryRatio: 0.00015, minBusinesses: 2, requiresRoleId: 'group_ceo' },
  { id: 'cfo', title: 'Chief Financial Officer', shortTitle: 'CFO', layer: 'executive', department: 'Finance & Treasury', reportsTo: 'Group CEO', description: 'Manages liquidity, capital allocation, investment discipline, debt and financial controls.', salaryRatio: 0.00015, minBusinesses: 2, requiresRoleId: 'group_ceo' },
  { id: 'cto', title: 'Chief Technology Officer', shortTitle: 'CTO', layer: 'executive', department: 'Technology', reportsTo: 'Group CEO', description: 'Owns technology architecture, automation, systems reliability and technical capabilities.', salaryRatio: 0.00013, minBusinesses: 2, requiresRoleId: 'group_ceo' },
  { id: 'chro', title: 'Chief Human Resources Officer', shortTitle: 'CHRO', layer: 'executive', department: 'People & Culture', reportsTo: 'Group CEO', description: 'Leads recruitment strategy, workforce development, compensation and organizational health.', salaryRatio: 0.00012, minBusinesses: 2, requiresRoleId: 'group_ceo' },
  { id: 'cmo', title: 'Chief Marketing Officer', shortTitle: 'CMO', layer: 'executive', department: 'Marketing & Growth', reportsTo: 'Group CEO', description: 'Develops customer acquisition, market positioning, brand strength and demand growth.', salaryRatio: 0.00012, minBusinesses: 2, requiresRoleId: 'group_ceo' },
  { id: 'cso', title: 'Chief Strategy Officer', shortTitle: 'CSO', layer: 'executive', department: 'Corporate Strategy', reportsTo: 'Group CEO', description: 'Coordinates long-range strategy, portfolio priorities, expansion and competitive positioning.', salaryRatio: 0.00013, minBusinesses: 3, requiresRoleId: 'group_ceo' },
  { id: 'caio', title: 'Chief AI Officer', shortTitle: 'CAIO', layer: 'executive', department: 'AI & Automation', reportsTo: 'Group CEO', description: 'Builds AI-assisted decision systems, automation policy and data-driven operations.', salaryRatio: 0.00013, minBusinesses: 3, requiresRoleId: 'group_ceo' },
  { id: 'cro', title: 'Chief Risk Officer', shortTitle: 'CRO', layer: 'executive', department: 'Enterprise Risk', reportsTo: 'Group CEO', description: 'Monitors financial, operational and strategic risk and strengthens resilience.', salaryRatio: 0.00012, minBusinesses: 3, requiresRoleId: 'group_ceo' },
  { id: 'crio', title: 'Chief Research & Innovation Officer', shortTitle: 'CRIO', layer: 'executive', department: 'Research & Innovation', reportsTo: 'Group CEO', description: 'Aligns research portfolios, laboratories, intellectual property and innovation priorities.', salaryRatio: 0.00011, minBusinesses: 3, requiresRoleId: 'group_ceo' },
  { id: 'cco', title: 'Chief Commercial Officer', shortTitle: 'CCO', layer: 'executive', department: 'Commercial', reportsTo: 'Group CEO', description: 'Coordinates sales, customer value, partnerships and commercial performance.', salaryRatio: 0.00012, minBusinesses: 3, requiresRoleId: 'group_ceo' },
  { id: 'clo', title: 'Chief Legal Officer', shortTitle: 'CLO', layer: 'executive', department: 'Legal & Compliance', reportsTo: 'Group CEO', description: 'Oversees legal exposure, contracts, compliance and corporate policy.', salaryRatio: 0.0001, minBusinesses: 4, requiresRoleId: 'group_ceo' },
  { id: 'cio', title: 'Chief Infrastructure Officer', shortTitle: 'CIO', layer: 'executive', department: 'Infrastructure', reportsTo: 'Group CEO', description: 'Coordinates facilities, essential infrastructure, capacity and long-term resilience.', salaryRatio: 0.00011, minBusinesses: 3, requiresRoleId: 'group_ceo' },
  { id: 'cso_sustainability', title: 'Chief Sustainability Officer', shortTitle: 'CSO · Sustainability', layer: 'executive', department: 'Sustainability', reportsTo: 'Group CEO', description: 'Improves resource efficiency, environmental performance and sustainable growth.', salaryRatio: 0.0001, minBusinesses: 4, requiresRoleId: 'group_ceo' },
];

const FIRST_NAMES = ['Alexander', 'Victoria', 'Evelyn', 'Marcus', 'Amelia', 'Nathaniel', 'Isabella', 'Sebastian', 'Adrian', 'Charlotte', 'Julian', 'Audrey', 'Dominic', 'Helena', 'Gabriel', 'Vivienne', 'Theodore', 'Sophia', 'Damian', 'Cassandra', 'Leonard', 'Arabella', 'Maxwell', 'Elena'];
const LAST_NAMES = ['Sterling', 'Ashford', 'Whitmore', 'Vaughn', 'Harrington', 'Wellington', 'Sinclair', 'Blackwood', 'Montgomery', 'Kingsley', 'Beaumont', 'Winslow', 'Caldwell', 'Rothwell', 'Langford', 'Ellington'];
const BACKGROUNDS = ['Built a multi-sector operating portfolio', 'Led a high-growth technology organization', 'Restructured a complex corporate group', 'Managed capital-intensive industrial operations', 'Scaled international commercial operations', 'Specialized in risk, audit and governance', 'Built advanced research and automation programs', 'Led workforce transformation at scale'];
const PERSONALITIES = ['Analytical operator', 'Measured strategist', 'Ambitious builder', 'Collaborative leader', 'Disciplined reformer', 'Resilient problem-solver', 'Data-driven innovator', 'Conservative steward'];

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

const hash = (value: string): number => {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
};

const roleSeed = (roleId: string, generation: number, candidateIndex: number): number =>
  hash(roleId + ':' + generation + ':' + candidateIndex);

const makeTraits = (seed: number): ExecutiveTraits => {
  const valueAt = (offset: number) => 48 + ((Math.imul(seed ^ (offset * 0x45d9f3b), 0x27d4eb2d) >>> 0) % 49);
  return {
    competence: valueAt(1),
    leadership: valueAt(2),
    integrity: valueAt(3),
    loyalty: valueAt(4),
    adaptability: valueAt(5),
    riskTolerance: valueAt(6),
    strategicIntelligence: valueAt(7),
  };
};

export function getOrganizationRoles(): OrganizationRole[] {
  const sectorRoles: OrganizationRole[] = SECTORS.flatMap((sector) => [
    {
      id: 'sector_president_' + sector.id,
      title: 'Sector President · ' + sector.name,
      shortTitle: 'President · ' + sector.shortName,
      layer: 'sector' as const,
      department: sector.name,
      reportsTo: 'Group CEO / COO',
      description: 'Leads the ' + sector.name + ' portfolio, sector performance and operating leadership.',
      salaryRatio: 0.000065,
      minBusinesses: 1,
      minSectorCompanies: 1,
      requiresRoleId: 'group_ceo',
      sectorId: sector.id,
    },
    {
      id: 'subsidiary_ceo_' + sector.id,
      title: 'Subsidiary CEO · ' + sector.name,
      shortTitle: 'Subsidiary CEO · ' + sector.shortName,
      layer: 'subsidiary' as const,
      department: sector.name + ' subsidiaries',
      reportsTo: 'Sector President',
      description: 'Leads subsidiary companies and aligns subsidiary performance with sector strategy.',
      salaryRatio: 0.000045,
      minBusinesses: 1,
      minSectorCompanies: 2,
      requiresRoleId: 'sector_president_' + sector.id,
      sectorId: sector.id,
    },
    {
      id: 'division_director_' + sector.id,
      title: 'Division Director · ' + sector.name,
      shortTitle: 'Director · ' + sector.shortName,
      layer: 'director' as const,
      department: sector.name + ' divisions',
      reportsTo: 'Subsidiary CEO',
      description: 'Owns division-level execution, budgets and cross-business coordination.',
      salaryRatio: 0.000035,
      minBusinesses: 1,
      minSectorCompanies: 1,
      requiresRoleId: 'subsidiary_ceo_' + sector.id,
      sectorId: sector.id,
    },
    {
      id: 'general_manager_' + sector.id,
      title: 'General Manager · ' + sector.name,
      shortTitle: 'General Manager · ' + sector.shortName,
      layer: 'director' as const,
      department: sector.name + ' business units',
      reportsTo: 'Division Director',
      description: 'Manages business-unit targets, staffing plans and operating delivery.',
      salaryRatio: 0.000028,
      minBusinesses: 1,
      minSectorCompanies: 1,
      requiresRoleId: 'division_director_' + sector.id,
      sectorId: sector.id,
    },
    {
      id: 'operations_manager_' + sector.id,
      title: 'Operations Manager · ' + sector.name,
      shortTitle: 'Operations Manager · ' + sector.shortName,
      layer: 'management' as const,
      department: sector.name + ' operations',
      reportsTo: 'General Manager',
      description: 'Coordinates day-to-day delivery, capacity, inventory and workforce execution.',
      salaryRatio: 0.00002,
      minBusinesses: 1,
      minSectorCompanies: 1,
      requiresRoleId: 'general_manager_' + sector.id,
      sectorId: sector.id,
    },
    {
      id: 'supervisor_' + sector.id,
      title: 'Supervisor · ' + sector.name,
      shortTitle: 'Supervisor · ' + sector.shortName,
      layer: 'management' as const,
      department: sector.name + ' frontline operations',
      reportsTo: 'Operations Manager',
      description: 'Supervises frontline execution, shift discipline and operating standards.',
      salaryRatio: 0.000015,
      minBusinesses: 1,
      minSectorCompanies: 1,
      requiresRoleId: 'operations_manager_' + sector.id,
      sectorId: sector.id,
    },
  ]);
  return [...CORE_ROLES, ...sectorRoles];
}

export function getOrganizationRole(roleId: string): OrganizationRole | undefined {
  return getOrganizationRoles().find((role) => role.id === roleId);
}

export const PLAYER_PROFILE_TITLES = [
  'Founder & Chairperson',
  'Sovereign Founder',
  'Ascendant Executive',
  'Achievement Strategist',
  'Empire Laureate',
  'Omega Achievement Architect',
  'Infinity Architect',
] as const;

const NON_EXECUTIVE_PROFILE_TITLES = [
  'Employment Offer Pending',
  'Former TWENTY 8 Employee',
  'Independent Player',
  ...TXT_CAREER_LEVELS.map((level) => level.title),
];

export function hasPlayerCompanyOwnership(state: GameState): boolean {
  return Object.values(state.businesses ?? {}).some((business) => Number(business?.owned ?? 0) > 0);
}

export interface PlayerCareerProfilePresentation {
  label: string;
  value: string;
  detail: string;
  hasCompanyOwnership: boolean;
}

export function getPlayerCareerProfilePresentation(state: GameState): PlayerCareerProfilePresentation {
  const hasCompanyOwnership = hasPlayerCompanyOwnership(state);
  const career = state.career;
  const requestedLevel = career && Number.isFinite(career.level) ? Math.floor(career.level) : 1;
  const levelIndex = Math.max(0, Math.min(TXT_CAREER_LEVELS.length - 1, requestedLevel - 1));
  const position = TXT_CAREER_LEVELS[levelIndex];

  if (career?.status === 'ACTIVE') {
    return {
      label: 'Current position',
      value: position.title,
      detail: 'TWENTY 8 · ' + position.department + ' · Level ' + position.level +
        (hasCompanyOwnership ? ' · Independent business owner' : ''),
      hasCompanyOwnership,
    };
  }

  if (career?.status === 'OFFER_PENDING') {
    return {
      label: 'Career status',
      value: 'Employment Offer Pending',
      detail: 'TWENTY 8 · ' + position.title + ' offer issued; employment begins only after acceptance.',
      hasCompanyOwnership,
    };
  }

  if (career?.status === 'RESIGNED') {
    return {
      label: 'Career record',
      value: 'Former TWENTY 8 Employee',
      detail: 'TWENTY 8 · Last recorded position: ' + position.title + ' · Level ' + position.level,
      hasCompanyOwnership,
    };
  }

  return {
    label: 'Profile status',
    value: 'Independent Player',
    detail: 'No active TWENTY 8 employment or player-owned business is recorded.',
    hasCompanyOwnership,
  };
}

export function getPlayerSystemVerifiedTitle(state: GameState): string {
  if (hasPlayerCompanyOwnership(state)) {
    const availableTitles = getAvailablePlayerTitles(state);
    const savedTitle = state.playerProfile?.title;
    return typeof savedTitle === 'string' && availableTitles.includes(savedTitle)
      ? savedTitle
      : 'Founder & Chairperson';
  }
  return getPlayerCareerProfilePresentation(state).value;
}

export function getAvailablePlayerTitles(state: GameState): string[] {
  if (!hasPlayerCompanyOwnership(state)) return [];
  const titles: string[] = ['Founder & Chairperson'];
  const achievementMastery = getAchievementProfileMastery(state.achievements);
  if (state.prestigeCount >= 1) titles.push('Sovereign Founder');
  if (state.prestigeCount >= 3) titles.push('Ascendant Executive');
  if (achievementMastery.strategistUnlocked) titles.push('Achievement Strategist');
  if (achievementMastery.laureateUnlocked) titles.push('Empire Laureate');
  if (achievementMastery.omegaArchitectUnlocked) titles.push('Omega Achievement Architect');
  if (state.highestDynamicMilestoneIndex >= 1) titles.push('Infinity Architect');
  return titles;
}

export function createInitialPlayerProfile(now = Date.now()): PlayerProfile {
  return {
    displayName: 'Founder',
    title: 'Employment Offer Pending',
    biography: 'Building a career through disciplined work, continuous learning, and responsible financial decisions.',
    emblem: 'briefcase',
    createdAt: now,
    updatedAt: now,
    avatarRef: createDefaultPlayerAvatarRef(now),
    customHeadline: '',
    motto: '',
    location: '',
    expertiseTags: [],
    profileVisibility: 'private',
    leaderboardOptIn: false,
    companyPublicName: '',
    profileVersion: 1,
    profileSyncOwnerUserId: null,
    lastSyncedRevision: 0,
    profileUpdatedOffline: false,
  };
}

export function createInitialOrganizationState(): OrganizationState {
  return {
    appointments: [],
    candidatePool: [],
    candidateGenerations: {},
    successionPlans: {},
    formerExecutives: [],
    governance: { ...DEFAULT_GOVERNANCE },
    decisionLog: [],
    simulatedSeconds: 0,
    nextDecisionAtSeconds: 21_600,
  };
}

export function normalizePlayerProfile(value: unknown, fallbackCreatedAt = Date.now()): PlayerProfile {
  const raw = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  const allowedEmblems = new Set(['crown', 'landmark', 'shield', 'globe', 'star', 'briefcase', 'signature_crest']);
  const displayName = typeof raw.displayName === 'string'
    ? raw.displayName.trim().slice(0, PLAYER_PROFILE_LIMITS.displayNameMax)
    : '';
  const biography = typeof raw.biography === 'string'
    ? raw.biography.trim().slice(0, PLAYER_PROFILE_LIMITS.biographyMax)
    : 'Building a career through disciplined work, continuous learning, and responsible financial decisions.';
  const title = typeof raw.title === 'string' && (
    PLAYER_PROFILE_TITLES.includes(raw.title as typeof PLAYER_PROFILE_TITLES[number]) ||
    NON_EXECUTIVE_PROFILE_TITLES.includes(raw.title)
  )
    ? raw.title
    : 'Employment Offer Pending';
  const createdAt = Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0 ? Number(raw.createdAt) : fallbackCreatedAt;
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) > 0 ? Number(raw.updatedAt) : fallbackCreatedAt;

  const rawAvatar = typeof raw.avatarRef === 'object' && raw.avatarRef !== null
    ? raw.avatarRef as Record<string, unknown>
    : null;
  const avatarKind = rawAvatar?.kind === 'custom' && typeof rawAvatar.mediaId === 'string' && rawAvatar.mediaId.trim()
    ? 'custom'
    : 'default';
  const rawAssetPath = typeof rawAvatar?.assetPath === 'string' && rawAvatar.assetPath.trim() && !isNpcPortraitPath(rawAvatar.assetPath)
    ? rawAvatar.assetPath.trim()
    : PLAYER_DEFAULT_PORTRAIT_PATH;
  const uploadStatus: PlayerAvatarUploadStatus =
    rawAvatar?.uploadStatus === 'local_only' ||
    rawAvatar?.uploadStatus === 'pending_upload' ||
    rawAvatar?.uploadStatus === 'uploaded' ||
    rawAvatar?.uploadStatus === 'error'
      ? rawAvatar.uploadStatus
      : 'local_only';

  const avatarRef: PlayerAvatarRef = avatarKind === 'custom'
    ? {
        kind: 'custom' as const,
        assetPath: rawAssetPath,
        mediaId: String(rawAvatar!.mediaId).trim().slice(0, 128),
        crop: clampAvatarCrop(rawAvatar?.crop as { x?: number; y?: number; zoom?: number }),
        mimeType: typeof rawAvatar?.mimeType === 'string' ? rawAvatar.mimeType : 'image/png',
        width: typeof rawAvatar?.width === 'number' && Number.isFinite(rawAvatar.width) ? Math.max(1, Math.floor(rawAvatar.width)) : undefined,
        height: typeof rawAvatar?.height === 'number' && Number.isFinite(rawAvatar.height) ? Math.max(1, Math.floor(rawAvatar.height)) : undefined,
        sizeBytes: typeof rawAvatar?.sizeBytes === 'number' && Number.isFinite(rawAvatar.sizeBytes) ? Math.max(1, Math.floor(rawAvatar.sizeBytes)) : undefined,
        updatedAt: typeof rawAvatar?.updatedAt === 'number' && Number.isFinite(rawAvatar.updatedAt) ? Math.floor(rawAvatar.updatedAt) : updatedAt,
        uploadStatus,
      }
    : {
        kind: 'default' as const,
        assetPath: PLAYER_DEFAULT_PORTRAIT_PATH,
        mediaId: null,
        crop: clampAvatarCrop(rawAvatar?.crop as { x?: number; y?: number; zoom?: number }),
        mimeType: 'image/png',
        updatedAt: typeof rawAvatar?.updatedAt === 'number' && Number.isFinite(rawAvatar.updatedAt) ? Math.floor(rawAvatar.updatedAt) : updatedAt,
        uploadStatus: 'local_only' as const,
      };

  const profileVersion = typeof raw.profileVersion === 'number' && Number.isFinite(raw.profileVersion) && raw.profileVersion >= 1
    ? Math.floor(raw.profileVersion)
    : 1;
  const lastSyncedRevision = typeof raw.lastSyncedRevision === 'number' && Number.isFinite(raw.lastSyncedRevision) && raw.lastSyncedRevision >= 0
    ? Math.floor(raw.lastSyncedRevision)
    : 0;
  const profileSyncOwnerUserId = typeof raw.profileSyncOwnerUserId === 'string' && raw.profileSyncOwnerUserId.trim()
    ? raw.profileSyncOwnerUserId.trim().toLowerCase()
    : null;

  return {
    displayName: displayName || 'Founder',
    title,
    biography,
    emblem: typeof raw.emblem === 'string' && allowedEmblems.has(raw.emblem) ? raw.emblem : 'crown',
    createdAt,
    updatedAt,
    avatarRef,
    customHeadline: typeof raw.customHeadline === 'string' ? raw.customHeadline.trim().slice(0, PLAYER_PROFILE_LIMITS.customHeadlineMax) : '',
    motto: typeof raw.motto === 'string' ? raw.motto.trim().slice(0, PLAYER_PROFILE_LIMITS.mottoMax) : '',
    location: typeof raw.location === 'string' ? raw.location.trim().slice(0, PLAYER_PROFILE_LIMITS.locationMax) : '',
    expertiseTags: sanitizeExpertiseTags(raw.expertiseTags),
    profileVisibility: raw.profileVisibility === 'public' ? 'public' : 'private',
    leaderboardOptIn: raw.leaderboardOptIn === true,
    companyPublicName: typeof raw.companyPublicName === 'string' ? raw.companyPublicName.trim().slice(0, PLAYER_PROFILE_LIMITS.companyPublicNameMax) : '',
    profileVersion,
    profileSyncOwnerUserId,
    lastSyncedRevision,
    profileUpdatedOffline: raw.profileUpdatedOffline === true,
  };
}

const sanitizeTraits = (value: unknown): ExecutiveTraits => {
  const raw = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  return {
    competence: clamp(Number(raw.competence), 0, 100),
    leadership: clamp(Number(raw.leadership), 0, 100),
    integrity: clamp(Number(raw.integrity), 0, 100),
    loyalty: clamp(Number(raw.loyalty), 0, 100),
    adaptability: clamp(Number(raw.adaptability), 0, 100),
    riskTolerance: clamp(Number(raw.riskTolerance), 0, 100),
    strategicIntelligence: clamp(Number(raw.strategicIntelligence), 0, 100),
  };
};

const sanitizeCandidate = (value: unknown): ExecutiveCandidate | null => {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const roleId = typeof raw.roleId === 'string' ? raw.roleId : '';
  if (!getOrganizationRole(roleId) || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  const traits = sanitizeTraits(raw.traits);
  const experienceYears = clamp(Number(raw.experienceYears), 1, 45);
  const tierId = isTalentTierId(raw.tierId)
    ? raw.tierId
    : deriveLegacyTalentTier(Object.values(traits), experienceYears);
  return {
    id: raw.id.slice(0, 100),
    name: raw.name.slice(0, 60),
    roleId,
    tierId,
    title: typeof raw.title === 'string' ? raw.title.slice(0, 100) : getOrganizationRole(roleId)!.title,
    specialization: typeof raw.specialization === 'string' ? raw.specialization.slice(0, 100) : '',
    background: typeof raw.background === 'string' ? raw.background.slice(0, 180) : '',
    personality: typeof raw.personality === 'string' ? raw.personality.slice(0, 80) : '',
    experienceYears,
    traits,
    salaryRatio: clamp(Number(raw.salaryRatio), 0.000005, 0.001),
  };
};

const sanitizeAppointment = (value: unknown): ExecutiveAppointment | null => {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const candidate = sanitizeCandidate(raw);
  if (!candidate || !['manual', 'assisted', 'autonomous'].includes(String(raw.autonomy))) return null;
  const deploymentValues = ['pending', 'active', 'suspended', 'ended'] as const;
  const appointedAt = Math.max(0, Number(raw.appointedAt) || 0);
  return {
    ...candidate,
    autonomy: raw.autonomy as ExecutiveAutonomy,
    deploymentStatus: deploymentValues.includes(raw.deploymentStatus as typeof deploymentValues[number])
      ? raw.deploymentStatus as ExecutiveAppointment['deploymentStatus']
      : 'active',
    deploymentReason: typeof raw.deploymentReason === 'string' ? raw.deploymentReason.slice(0, 180) : undefined,
    deployedAt: Math.max(0, Number(raw.deployedAt ?? appointedAt) || 0),
    appointedAt,
    lastReviewedAt: Math.max(0, Number(raw.lastReviewedAt) || 0),
  };
};

export function normalizeOrganizationState(value: unknown): OrganizationState {
  const raw = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  const rawGovernance = typeof raw.governance === 'object' && raw.governance !== null
    ? raw.governance as Record<string, unknown>
    : {};
  const riskValues: RiskAppetite[] = ['conservative', 'balanced', 'aggressive'];
  const governance: ExecutiveGovernance = {
    riskAppetite: riskValues.includes(rawGovernance.riskAppetite as RiskAppetite)
      ? rawGovernance.riskAppetite as RiskAppetite
      : DEFAULT_GOVERNANCE.riskAppetite,
    autonomyEnabled: rawGovernance.autonomyEnabled !== false,
    maximumPayrollSharePct: clamp(Number(rawGovernance.maximumPayrollSharePct ?? DEFAULT_GOVERNANCE.maximumPayrollSharePct), 0.5, 5),
    delegatedCapitalLimitPct: clamp(Number(rawGovernance.delegatedCapitalLimitPct ?? DEFAULT_GOVERNANCE.delegatedCapitalLimitPct), 0, 25),
    requireBoardApprovalForMajorDecisions: rawGovernance.requireBoardApprovalForMajorDecisions !== false,
  };
  const occupiedRoleIds = new Set<string>();
  const appointments = Array.isArray(raw.appointments)
    ? raw.appointments
        .map(sanitizeAppointment)
        .filter((item): item is ExecutiveAppointment => item !== null)
        .filter((item) => {
          if (occupiedRoleIds.has(item.roleId)) return false;
          occupiedRoleIds.add(item.roleId);
          return true;
        })
        .slice(0, 100)
    : [];
  const appointedCandidateIds = new Set(appointments.map((item) => item.id));
  const candidateIds = new Set<string>();
  const candidatePool = Array.isArray(raw.candidatePool)
    ? raw.candidatePool
        .map(sanitizeCandidate)
        .filter((item): item is ExecutiveCandidate => item !== null)
        .filter((item) => {
          if (appointedCandidateIds.has(item.id) || candidateIds.has(item.id)) return false;
          candidateIds.add(item.id);
          return true;
        })
        .slice(-1_000)
    : [];
  const formerExecutives = Array.isArray(raw.formerExecutives)
    ? raw.formerExecutives.map((item) => {
        if (typeof item !== 'object' || item === null) return null;
        const entry = item as Record<string, unknown>;
        const appointment = sanitizeAppointment(entry);
        return appointment ? {
          ...appointment,
          departedAt: Math.max(0, Number(entry.departedAt) || 0),
          reason: typeof entry.reason === 'string' ? entry.reason.slice(0, 120) : 'Role ended',
        } : null;
      }).filter((item): item is ExecutiveAppointment & { departedAt: number; reason: string } => item !== null).slice(-100)
    : [];
  const rawGenerations = typeof raw.candidateGenerations === 'object' && raw.candidateGenerations !== null
    ? raw.candidateGenerations as Record<string, unknown>
    : {};
  const candidateGenerations: Record<string, number> = {};
  for (const [key, generation] of Object.entries(rawGenerations)) {
    if (getOrganizationRole(key)) candidateGenerations[key] = clamp(Number(generation), 0, 100000);
  }
  const rawSuccessionPlans = typeof raw.successionPlans === 'object' && raw.successionPlans !== null
    ? raw.successionPlans as Record<string, unknown>
    : {};
  const successionPlans: Record<string, string> = {};
  for (const [roleId, candidateId] of Object.entries(rawSuccessionPlans)) {
    if (
      getOrganizationRole(roleId) &&
      typeof candidateId === 'string' &&
      candidatePool.some((candidate) => candidate.id === candidateId && candidate.roleId === roleId)
    ) {
      successionPlans[roleId] = candidateId.slice(0, 100);
    }
  }
  const decisionLog = Array.isArray(raw.decisionLog)
    ? raw.decisionLog
        .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
        .map((entry) => ({
          id: typeof entry.id === 'string' ? entry.id.slice(0, 120) : 'decision-' + String(entry.timestamp ?? ''),
          timestamp: Math.max(0, Number(entry.timestamp) || 0),
          category: typeof entry.category === 'string' ? entry.category.slice(0, 40) : 'Governance',
          message: typeof entry.message === 'string' ? entry.message.slice(0, 200) : '',
          appointmentId: typeof entry.appointmentId === 'string' ? entry.appointmentId.slice(0, 100) : undefined,
          roleId: typeof entry.roleId === 'string' && getOrganizationRole(entry.roleId) ? entry.roleId : undefined,
          domain: typeof entry.domain === 'string' ? entry.domain.slice(0, 60) : undefined,
          actionType: typeof entry.actionType === 'string' ? entry.actionType.slice(0, 80) : undefined,
          executionStatus: ['proposed', 'executed', 'deferred', 'rejected', 'rolled_back'].includes(String(entry.executionStatus))
            ? entry.executionStatus as ExecutiveDecisionLog['executionStatus']
            : undefined,
          simulationSeconds: Number.isFinite(Number(entry.simulationSeconds)) ? Math.max(0, Number(entry.simulationSeconds)) : undefined,
          idempotencyKey: typeof entry.idempotencyKey === 'string' ? entry.idempotencyKey.slice(0, 180) : undefined,
          transactionRefs: Array.isArray(entry.transactionRefs)
            ? entry.transactionRefs.filter((item): item is string => typeof item === 'string').slice(0, 8)
            : undefined,
          affectedModules: Array.isArray(entry.affectedModules)
            ? entry.affectedModules.filter((item): item is string => typeof item === 'string').slice(0, 8)
            : undefined,
        }))
        .filter((entry) => entry.message.length > 0)
        .slice(-100)
    : [];
  return {
    appointments,
    candidatePool,
    candidateGenerations,
    successionPlans,
    formerExecutives,
    governance,
    decisionLog,
    simulatedSeconds: clamp(Number(raw.simulatedSeconds), 0, 8_000_000_000_000),
    nextDecisionAtSeconds: clamp(Number(raw.nextDecisionAtSeconds ?? 21_600), 1, 8_000_000_000_000),
  };
}

type DecisionMetadata = Partial<Pick<
  ExecutiveDecisionLog,
  'appointmentId' | 'roleId' | 'domain' | 'actionType' | 'executionStatus' |
  'simulationSeconds' | 'idempotencyKey' | 'transactionRefs' | 'affectedModules'
>>;

const withDecision = (
  organization: OrganizationState,
  category: string,
  message: string,
  now = Date.now(),
  metadata: DecisionMetadata = {}
): OrganizationState => {
  const entry: ExecutiveDecisionLog = {
    id: 'decision-' + now + '-' + (organization.decisionLog.length + 1),
    timestamp: now,
    category,
    message,
    ...metadata,
  };
  return { ...organization, decisionLog: [...organization.decisionLog, entry].slice(-100) };
};

export function recordOrganizationDecision(
  organization: OrganizationState,
  category: string,
  message: string,
  now: number,
  metadata: DecisionMetadata = {}
): OrganizationState {
  return withDecision(organization, category, message, now, metadata);
}

export function isExecutiveDeployed(appointment: ExecutiveAppointment): boolean {
  return appointment.deploymentStatus === undefined || appointment.deploymentStatus === 'active';
}

export function generateCandidatesForRole(
  organization: OrganizationState,
  roleId: string,
  now = Date.now(),
  allowOccupiedPosition = false
): OrganizationState {
  const role = getOrganizationRole(roleId);
  if (!role || (!allowOccupiedPosition && organization.appointments.some((item) => item.roleId === roleId))) return organization;
  const generation = (organization.candidateGenerations[roleId] ?? 0) + 1;
  const candidates = Array.from({ length: 3 }, (_, index): ExecutiveCandidate => {
    const seed = roleSeed(roleId, generation, index);
    const tierId = getTalentTierForSeed(seed);
    const tier = getTalentTierDefinition(tierId);
    const traits = applyTalentPotential(makeTraits(seed), tierId);
    const average = Object.values(traits).reduce((sum, score) => sum + score, 0) / 7;
    const first = FIRST_NAMES[seed % FIRST_NAMES.length];
    const last = LAST_NAMES[(seed >>> 7) % LAST_NAMES.length];
    return {
      id: roleId + '-' + generation + '-' + index,
      name: first + ' ' + last,
      roleId,
      tierId,
      title: role.title,
      specialization: role.department,
      background: BACKGROUNDS[(seed >>> 13) % BACKGROUNDS.length],
      personality: PERSONALITIES[(seed >>> 19) % PERSONALITIES.length],
      experienceYears: 5 + ((seed >>> 23) % 21),
      traits,
      salaryRatio: role.salaryRatio * (0.82 + average / 280) * tier.compensationFactor,
    };
  });
  const next = {
    ...organization,
    candidatePool: [
      ...organization.candidatePool.filter((candidate) =>
        candidate.roleId !== roleId || candidate.id === organization.successionPlans[roleId]
      ),
      ...candidates,
    ],
    candidateGenerations: { ...organization.candidateGenerations, [roleId]: generation },
  };
  return withDecision(next, 'Recruitment', 'Generated a new candidate shortlist for ' + role.title + '.', now);
}

export function getRoleEligibility(
  state: GameState,
  economy: EconomicSummary,
  roleId: string,
  organization = normalizeOrganizationState(state.organization)
): { available: boolean; reason: string } {
  const role = getOrganizationRole(roleId);
  if (!role) return { available: false, reason: 'Unknown organization position.' };
  if (organization.appointments.some((item) => item.roleId === roleId)) {
    return { available: false, reason: 'This position is already filled.' };
  }
  if (economy.totalBusinessesOwned < role.minBusinesses) {
    return { available: false, reason: 'Requires at least ' + role.minBusinesses + ' active business type(s).' };
  }
  if (role.requiresRoleId) {
    const parent = organization.appointments.find((item) => item.roleId === role.requiresRoleId);
    if (!parent || !isExecutiveDeployed(parent)) {
      return { available: false, reason: 'Deploy the ' + (getOrganizationRole(role.requiresRoleId)?.shortTitle ?? role.requiresRoleId) + ' first.' };
    }
  }
  if (role.sectorId) {
    const sector = economy.sectors[role.sectorId];
    const minimumSectorCompanies = role.minSectorCompanies ?? 1;
    if (!sector?.unlocked || sector.ownedCompanies < minimumSectorCompanies) {
      return { available: false, reason: 'Requires an unlocked sector with at least ' + minimumSectorCompanies + ' owned business unit(s).' };
    }
  }
  if (!gt(economy.netIncomePerSec, ZERO)) {
    return { available: false, reason: 'Positive net operating income is required to support executive payroll.' };
  }
  return { available: true, reason: 'Position is available for recruitment.' };
}

export function getExecutiveHiringCost(economy: EconomicSummary, candidate: ExecutiveCandidate) {
  return mulScalar(economy.finance.totalRevenuePerSec, candidate.salaryRatio * 86_400);
}

export function appointCandidate(
  state: GameState,
  economy: EconomicSummary,
  roleId: string,
  candidateId: string,
  now = Date.now()
): OrganizationActionResult {
  const organization = normalizeOrganizationState(state.organization);
  const eligibility = getRoleEligibility(state, economy, roleId, organization);
  if (!eligibility.available) return { ok: false, message: eligibility.reason, state };
  const candidate = organization.candidatePool.find((item) => item.id === candidateId && item.roleId === roleId);
  if (!candidate) return { ok: false, message: 'Candidate is no longer available. Refresh the shortlist.', state };
  const targetRole = getOrganizationRole(roleId)!;
  const candidatePayrollRatio = targetRole.salaryRatio * (0.82 + candidate.traits.competence / 100 * 0.36);
  const currentPayrollRatio = organization.appointments
    .filter(isExecutiveDeployed)
    .reduce((total, item) => {
      const role = getOrganizationRole(item.roleId);
      return total + (role ? role.salaryRatio * (0.82 + item.traits.competence / 100 * 0.36) : 0);
    }, 0);
  const payrollLimitRatio = organization.governance.maximumPayrollSharePct / 100;
  if (currentPayrollRatio + candidatePayrollRatio > payrollLimitRatio + 1e-12) {
    return {
      ok: false,
      message: 'Appointment would exceed the executive payroll authority. Raise the approved payroll limit or free an existing appointment first.',
      state,
    };
  }
  const incrementalPayroll = mulScalar(economy.finance.totalRevenuePerSec, candidatePayrollRatio);
  if (!gt(subFloorZero(economy.netIncomePerSec, incrementalPayroll), ZERO)) {
    return {
      ok: false,
      message: 'Projected operating income cannot safely cover this executive\'s recurring payroll.',
      state,
    };
  }
  const hiringCost = getExecutiveHiringCost(economy, candidate);
  if (!gte(state.cash, hiringCost)) return { ok: false, message: 'Insufficient cash for the executive signing cost.', state };
  const appointment: ExecutiveAppointment = {
    ...candidate,
    autonomy: 'autonomous',
    deploymentStatus: 'active',
    deploymentReason: undefined,
    deployedAt: now,
    appointedAt: now,
    lastReviewedAt: now,
  };
  const updated = withDecision({
    ...organization,
    appointments: [...organization.appointments, appointment],
    candidatePool: organization.candidatePool.filter((item) => item.id !== candidateId),
    successionPlans: Object.fromEntries(
      Object.entries(organization.successionPlans).filter(([plannedRole, plannedCandidate]) =>
        plannedRole !== roleId && plannedCandidate !== candidateId
      )
    ),
  }, 'Appointment', candidate.name + ' appointed as ' + (getOrganizationRole(roleId)?.title ?? roleId) + '.', now);
  return {
    ok: true,
    message: candidate.name + ' appointed and deployed in Autonomous mode. One-day signing cost charged to the group.',
    state: { ...state, cash: sub(state.cash, hiringCost), organization: updated },
  };
}

export function setSuccessionPlan(
  organization: OrganizationState,
  roleId: string,
  candidateId: string | null,
  now = Date.now()
): OrganizationState {
  if (!getOrganizationRole(roleId)) return organization;
  const successionPlans = { ...organization.successionPlans };
  if (candidateId === null || candidateId === '') {
    delete successionPlans[roleId];
    return withDecision(
      { ...organization, successionPlans },
      'Succession',
      'Succession reserve cleared for ' + (getOrganizationRole(roleId)?.title ?? roleId) + '.',
      now
    );
  }

  const candidate = organization.candidatePool.find(
    (item) => item.id === candidateId && item.roleId === roleId
  );
  if (!candidate || organization.appointments.some((item) => item.id === candidateId)) {
    return organization;
  }
  for (const [plannedRole, plannedCandidate] of Object.entries(successionPlans)) {
    if (plannedCandidate === candidateId) delete successionPlans[plannedRole];
  }
  successionPlans[roleId] = candidateId;
  return withDecision(
    { ...organization, successionPlans },
    'Succession',
    candidate.name + ' designated as the reserved successor for ' + (getOrganizationRole(roleId)?.title ?? roleId) + '.',
    now
  );
}

export function dismissExecutive(
  organization: OrganizationState,
  executiveId: string,
  reason = 'Dismissed by the owner',
  now = Date.now()
): OrganizationState {
  const appointment = organization.appointments.find((item) => item.id === executiveId);
  if (!appointment) return organization;
  const next = {
    ...organization,
    appointments: organization.appointments.filter((item) => item.id !== executiveId),
    formerExecutives: [
      ...organization.formerExecutives,
      { ...appointment, departedAt: now, reason: reason.slice(0, 120) },
    ].slice(-100),
  };
  return withDecision(next, 'Leadership change', appointment.name + ' left the ' + (getOrganizationRole(appointment.roleId)?.title ?? appointment.roleId) + ' position.', now);
}

export function transferExecutive(
  organization: OrganizationState,
  executiveId: string,
  targetRoleId: string,
  state: GameState,
  economy: EconomicSummary,
  now = Date.now()
): { ok: boolean; message: string; organization: OrganizationState } {
  const current = organization.appointments.find((item) => item.id === executiveId);
  const target = getOrganizationRole(targetRoleId);
  if (!current || !target) return { ok: false, message: 'Executive or target position not found.', organization };
  if (current.roleId === targetRoleId) return { ok: false, message: 'Executive already holds this position.', organization };
  const withoutCurrent = {
    ...organization,
    appointments: organization.appointments.filter((item) => item.id !== executiveId),
  };
  const eligibility = getRoleEligibility({ ...state, organization: withoutCurrent }, economy, targetRoleId, withoutCurrent);
  if (!eligibility.available) return { ok: false, message: eligibility.reason, organization };
  if (current.traits.integrity < 45 || current.traits.competence < 45) {
    return { ok: false, message: 'This executive does not meet the minimum integrity and competence standard for promotion.', organization };
  }
  const promotedPayrollRatio = target.salaryRatio * (0.82 + current.traits.competence / 100 * 0.36);
  const remainingPayrollRatio = withoutCurrent.appointments
    .filter(isExecutiveDeployed)
    .reduce((total, item) => {
      const role = getOrganizationRole(item.roleId);
      return total + (role ? role.salaryRatio * (0.82 + item.traits.competence / 100 * 0.36) : 0);
    }, 0);
  const payrollLimitRatio = organization.governance.maximumPayrollSharePct / 100;
  if (remainingPayrollRatio + promotedPayrollRatio > payrollLimitRatio + 1e-12) {
    return {
      ok: false,
      message: 'Promotion would exceed the approved executive payroll cap. Raise the governance limit or vacate a seat first.',
      organization,
    };
  }
  const currentRole = getOrganizationRole(current.roleId);
  const currentRolePayrollRatio = currentRole && isExecutiveDeployed(current)
    ? currentRole.salaryRatio * (0.82 + current.traits.competence / 100 * 0.36)
    : 0;
  const deltaPayrollRatio = Math.max(0, promotedPayrollRatio - currentRolePayrollRatio);
  if (deltaPayrollRatio > 0) {
    const incrementalPayroll = mulScalar(economy.finance.totalRevenuePerSec, deltaPayrollRatio);
    if (!gt(subFloorZero(economy.netIncomePerSec, incrementalPayroll), ZERO)) {
      return {
        ok: false,
        message: 'Projected operating income cannot safely cover the promoted position\'s additional payroll.',
        organization,
      };
    }
  }
  const promoted: ExecutiveAppointment = {
    ...current,
    roleId: targetRoleId,
    title: target.title,
    specialization: target.department,
    salaryRatio: target.salaryRatio * (0.82 + current.traits.competence / 280),
    autonomy: current.autonomy,
    lastReviewedAt: now,
  };
  const next = withDecision({
    ...withoutCurrent,
    appointments: [...withoutCurrent.appointments, promoted],
  }, 'Promotion', current.name + ' promoted from ' + (getOrganizationRole(current.roleId)?.shortTitle ?? current.roleId) + ' to ' + target.shortTitle + '.', now);
  return { ok: true, message: current.name + ' promoted to ' + target.title + '.', organization: next };
}

export function setExecutiveAutonomy(
  organization: OrganizationState,
  executiveId: string,
  autonomy: ExecutiveAutonomy,
  now = Date.now()
): OrganizationState {
  const nextAppointments = organization.appointments.map((item) =>
    item.id === executiveId ? { ...item, autonomy, lastReviewedAt: now } : item
  );
  if (nextAppointments.every((item, index) => item === organization.appointments[index])) return organization;
  const executive = organization.appointments.find((item) => item.id === executiveId);
  return withDecision(
    { ...organization, appointments: nextAppointments },
    'Delegation',
    (executive?.name ?? 'Executive') + ' delegation changed to ' + autonomy + '.',
    now
  );
}

export function updateExecutiveGovernance(
  organization: OrganizationState,
  patch: Partial<ExecutiveGovernance>,
  now = Date.now()
): OrganizationState {
  const governance: ExecutiveGovernance = {
    ...organization.governance,
    ...patch,
    maximumPayrollSharePct: clamp(
      Number(patch.maximumPayrollSharePct ?? organization.governance.maximumPayrollSharePct),
      0.5,
      5
    ),
    delegatedCapitalLimitPct: clamp(
      Number(patch.delegatedCapitalLimitPct ?? organization.governance.delegatedCapitalLimitPct),
      0,
      25
    ),
  };
  const next = withDecision({ ...organization, governance }, 'Governance', 'Owner updated group governance and delegation policies.', now);
  return next;
}

export function calculateOrganizationEffects(rawOrganization?: OrganizationState): OrganizationEffects {
  const organization = rawOrganization ?? createInitialOrganizationState();
  let revenueBonus = 0;
  let expenseReduction = 0;
  let payrollRatio = 0;
  let leadershipTotal = 0;
  let leadershipWeight = 0;

  for (const appointment of organization.appointments) {
    if (!isExecutiveDeployed(appointment)) continue;
    const role = getOrganizationRole(appointment.roleId);
    if (!role) continue;
    const traits = appointment.traits;
    const competence = traits.competence / 100;
    const reliability = (traits.integrity + traits.loyalty) / 200;
    const experience = clamp(0.76 + appointment.experienceYears / 70, 0.76, 1.12);
    const autonomy = organization.governance.autonomyEnabled
      ? appointment.autonomy === 'autonomous' ? 1 : appointment.autonomy === 'assisted' ? 0.68 : 0.28
      : 0.18;
    const execution = competence * reliability * experience * autonomy;
    const contribution = execution * (0.68 + traits.strategicIntelligence / 250);
    leadershipTotal += (traits.competence * 0.35 + traits.leadership * 0.25 + traits.integrity * 0.2 + traits.strategicIntelligence * 0.2);
    leadershipWeight += 1;

    if (['group_ceo', 'cmo', 'cso', 'cco'].includes(role.id)) {
      revenueBonus += contribution * (role.id === 'group_ceo' ? 0.006 : 0.0045);
    } else if (role.layer === 'sector') {
      revenueBonus += contribution * 0.0018;
    } else if (role.layer === 'subsidiary') {
      revenueBonus += contribution * 0.0011;
      expenseReduction += contribution * 0.001;
    } else if (role.layer === 'director') {
      expenseReduction += contribution * 0.0012;
    } else if (role.layer === 'management') {
      expenseReduction += contribution * 0.0008;
    }
    if (['coo', 'cfo', 'cto', 'chro', 'caio', 'cro', 'cio', 'clo', 'crio', 'cso_sustainability'].includes(role.id)) {
      expenseReduction += contribution * 0.0032;
    }
    if (role.layer === 'board') {
      expenseReduction += contribution * 0.0008;
    }
    payrollRatio += role.salaryRatio * (0.82 + competence * 0.36);
  }

  const riskFactor = organization.governance.riskAppetite === 'aggressive'
    ? { revenue: 1.16, expense: 0.78 }
    : organization.governance.riskAppetite === 'conservative'
      ? { revenue: 0.78, expense: 1.16 }
      : { revenue: 1, expense: 1 };
  revenueBonus = clamp(revenueBonus * riskFactor.revenue, 0, 0.08);
  expenseReduction = clamp(expenseReduction * riskFactor.expense, 0, 0.07);
  payrollRatio = Math.min(
    payrollRatio,
    organization.governance.maximumPayrollSharePct / 100
  );

  return {
    revenueMultiplier: 1 + revenueBonus,
    expenseMultiplier: Math.max(0.93, 1 - expenseReduction),
    payrollRatio,
    leadershipScore: leadershipWeight > 0 ? leadershipTotal / leadershipWeight : 0,
    appointedCount: organization.appointments.length,
  };
}

export function getExecutiveKpi(
  appointment: ExecutiveAppointment,
  state: GameState,
  economy: EconomicSummary
): { score: number; label: string; metric: string } {
  const role = getOrganizationRole(appointment.roleId);
  const traits = appointment.traits;
  const leadershipQuality = (traits.competence * 0.3 + traits.leadership * 0.22 + traits.integrity * 0.18 + traits.strategicIntelligence * 0.3);
  let operationalMetric = 55;
  let metric = 'Leadership and strategic execution';
  if (appointment.roleId === 'cfo' || appointment.roleId === 'finance_director') {
    const rating = ({ AAA: 100, AA: 92, A: 82, BBB: 70, BB: 52, D: 20 } as const)[economy.finance.creditRating];
    operationalMetric = clamp(rating * 0.65 + clamp((economy.finance.operatingMarginPct + 20) * 1.6, 0, 100) * 0.35, 0, 100);
    metric = 'Credit quality and operating margin';
  } else if (appointment.roleId === 'coo' || appointment.roleId === 'chro') {
    operationalMetric = clamp(economy.workforce.coveragePct, 0, 100);
    metric = 'Workforce coverage and operating capacity';
  } else if (appointment.roleId === 'cto' || appointment.roleId === 'caio' || appointment.roleId === 'crio') {
    operationalMetric = clamp(state.research.completedResearch.length * 5 + Object.values(state.research.facilities).reduce((sum, count) => sum + count, 0) * 8, 0, 100);
    metric = 'Research and technology progression';
  } else if (appointment.roleId === 'cmo' || appointment.roleId === 'cco') {
    operationalMetric = clamp(economy.activeSectorCount * 7 + economy.totalBusinessesOwned * 2.5, 0, 100);
    metric = 'Market and portfolio scale';
  } else if (appointment.roleId === 'cro' || appointment.roleId === 'risk_director') {
    const rating = ({ AAA: 100, AA: 92, A: 82, BBB: 70, BB: 52, D: 20 } as const)[economy.finance.creditRating];
    operationalMetric = clamp(rating * 0.65 + (100 - economy.finance.debtToAssetRatioPct) * 0.35, 0, 100);
    metric = 'Credit standing and leverage exposure';
  } else if (appointment.roleId === 'group_ceo' || appointment.roleId === 'independent_director') {
    operationalMetric = clamp(economy.activeSectorCount * 8 + economy.totalBusinessesOwned * 2 + Math.max(0, economy.finance.operatingMarginPct), 0, 100);
    metric = 'Group scale and financial performance';
  } else if (role?.sectorId) {
    const sector = economy.sectors[role.sectorId];
    operationalMetric = sector ? clamp(sector.ownedCompanies * 12 + sector.industryLevel * 5 + (sector.netIncomePerSec.m >= 0 ? 15 : 0), 0, 100) : 0;
    metric = 'Sector ownership and operating contribution';
  } else if (appointment.roleId === 'cio') {
    operationalMetric = clamp(economy.activeSectorCount * 8 + (state.essentialServices.enabled ? 20 : 0), 0, 100);
    metric = 'Infrastructure coverage and scale';
  } else if (appointment.roleId === 'cso_sustainability') {
    operationalMetric = clamp((state.essentialServices.enabled ? 35 : 10) + economy.activeSectorCount * 5, 0, 100);
    metric = 'Infrastructure and sustainability maturity';
  }
  const score = Math.round(clamp(leadershipQuality * 0.62 + operationalMetric * 0.38, 0, 100));
  return { score, label: role?.shortTitle ?? appointment.roleId, metric };
}

/**
 * Runs a bounded autonomous operations review every six in-game hours.
 * The COO or CHRO may rebalance one under-staffed business when autonomy is
 * explicitly delegated, operating income is positive and qualified labour exists.
 * Hiring uses the canonical workforce ledger and therefore affects payroll,
 * staffing coverage and operating output through the existing economy engine.
 */
export function advanceOrganizationSimulation(
  state: GameState,
  economy: EconomicSummary,
  dtSeconds: number
): {
  organization: OrganizationState;
  workforce: GameState['workforce'];
  workforceManagement: GameState['workforceManagement'];
  cash: GameState['cash'];
  corporate: GameState['corporate'];
  corporateRegistry: GameState['corporateRegistry'];
  reviewed: boolean;
} {
  // Executive reviews use simulation time only. A valid Shop capacity license can
  // temporarily increase review throughput, but never changes appointment, autonomy,
  // delegation, budget, or authority checks.
  const organization = state.organization ?? createInitialOrganizationState();
  const elapsed = Math.max(0, Math.min(21_600, Number.isFinite(dtSeconds) ? dtSeconds : 0));
  const simulatedSeconds = organization.simulatedSeconds + elapsed;
  const effectiveWorldSeconds = Math.max(0, (state.worldTime?.elapsedSeconds ?? organization.simulatedSeconds) + elapsed);
  const activeAutomationLicense = (state.shop?.inventory ?? []).find((item) => {
    const service = item.service;
    return item.kind === 'service' && item.status === 'ACTIVE' &&
      service?.kind === 'automation_capacity' &&
      effectiveWorldSeconds >= service.startsAtWorldSeconds &&
      effectiveWorldSeconds < service.expiresAtWorldSeconds;
  });
  const licensedInterval = activeAutomationLicense?.service?.kind === 'automation_capacity'
    ? Math.max(10_800, Math.min(21_600, Math.floor(activeAutomationLicense.service.reviewIntervalSeconds)))
    : 21_600;
  const reviewIntervalSeconds = licensedInterval;
  const nextNormalReviewBoundary =
    (Math.floor(organization.simulatedSeconds / 21_600) + 1) * 21_600;
  // A short cadence scheduled by an expired license must not leak into a later
  // normal review cycle. Preserve overdue reviews, but restore the next future
  // review to the six-hour simulation boundary once the entitlement is inactive.
  const scheduledDecisionAtSeconds = activeAutomationLicense
    ? Math.min(organization.nextDecisionAtSeconds, organization.simulatedSeconds + reviewIntervalSeconds)
    : organization.nextDecisionAtSeconds <= organization.simulatedSeconds
      ? organization.nextDecisionAtSeconds
      : Math.max(organization.nextDecisionAtSeconds, nextNormalReviewBoundary);
  let nextDecisionAtSeconds = scheduledDecisionAtSeconds;
  let nextOrganization: OrganizationState = { ...organization, simulatedSeconds, nextDecisionAtSeconds };
  let workforce = state.workforce;
  let workforceManagement = state.workforceManagement;
  let cash = state.cash;
  let corporate = state.corporate;
  let corporateRegistry = state.corporateRegistry;

  if (simulatedSeconds < nextDecisionAtSeconds) {
    return { organization: nextOrganization, workforce, workforceManagement, cash, corporate, corporateRegistry, reviewed: false };
  }

  while (nextDecisionAtSeconds <= simulatedSeconds) nextDecisionAtSeconds += reviewIntervalSeconds;
  nextOrganization = { ...nextOrganization, nextDecisionAtSeconds };

  const simulationTimestamp = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const reviewPeriod = Math.floor(simulationTimestamp / (21_600 * 1000));

  // Reconcile deployments before domain actions. Legacy appointments without a deployment
  // marker remain active until their next explicit deployment migration is evaluated.
  let reconciledAppointments = [...nextOrganization.appointments];
  // Iterate to a stable parent-first result regardless of appointment insertion order.
  // This prevents a suspended CEO or sector leader from leaving reports active for one
  // additional review merely because their appointment appears later in the array.
  for (let pass = 0; pass < Math.max(1, reconciledAppointments.length); pass += 1) {
    const byRole = new Map<string, ExecutiveAppointment>(
      reconciledAppointments.map((item): [string, ExecutiveAppointment] => [item.roleId, item])
    );
    let changed = false;
    reconciledAppointments = reconciledAppointments.map((appointment) => {
      if (appointment.deploymentStatus === undefined || appointment.deploymentStatus === 'ended') return appointment;
      const role = getOrganizationRole(appointment.roleId);
      let reason = '';
      if (role?.requiresRoleId) {
        const parent = byRole.get(role.requiresRoleId);
        if (!parent || !isExecutiveDeployed(parent)) {
          reason = 'Reporting position ' + (getOrganizationRole(role.requiresRoleId)?.shortTitle ?? role.requiresRoleId) + ' is not deployed.';
        }
      }
      if (!reason && role?.minBusinesses && Number.isFinite(economy.totalBusinessesOwned) &&
        economy.totalBusinessesOwned < role.minBusinesses) {
        reason = 'The corporate group no longer meets the minimum business prerequisite.';
      }
      if (!reason && role?.sectorId) {
        const sector = economy.sectors?.[role.sectorId];
        if (!sector || !sector.unlocked || sector.ownedCompanies < (role.minSectorCompanies ?? 1)) {
          reason = 'The required sector business portfolio is no longer active.';
        }
      }
      const deploymentStatus = reason ? 'suspended' : 'active';
      if (appointment.deploymentStatus === deploymentStatus && appointment.deploymentReason === (reason || undefined)) {
        return appointment;
      }
      changed = true;
      return {
        ...appointment,
        deploymentStatus,
        deploymentReason: reason || undefined,
        deployedAt: deploymentStatus === 'active' ? simulationTimestamp : appointment.deployedAt,
        lastReviewedAt: simulationTimestamp,
      };
    });
    if (!changed) break;
  }
  if (reconciledAppointments.some((item, index) => item !== nextOrganization.appointments[index])) {
    nextOrganization = {
      ...nextOrganization,
      appointments: reconciledAppointments,
    };
    for (const appointment of reconciledAppointments) {
      const previous = organization.appointments.find((item) => item.id === appointment.id);
      if (previous && previous.deploymentStatus !== appointment.deploymentStatus) {
        nextOrganization = withDecision(
          nextOrganization,
          appointment.deploymentStatus === 'active' ? 'Deployment restored' : 'Deployment suspended',
          appointment.name + ' — ' + (appointment.deploymentReason ?? 'all deployment prerequisites are satisfied.'),
          simulationTimestamp,
          {
            appointmentId: appointment.id,
            roleId: appointment.roleId,
            domain: 'governance',
            actionType: 'deployment_reconciliation',
            executionStatus: appointment.deploymentStatus === 'active' ? 'executed' : 'deferred',
            simulationSeconds: simulatedSeconds,
            affectedModules: ['organization.deployment'],
          }
        );
      }
    }
  }

  if (!nextOrganization.governance.autonomyEnabled) {
    return { organization: nextOrganization, workforce, workforceManagement, cash, corporate, corporateRegistry, reviewed: true };
  }

  // CFO can only repay existing debt from cash above a one-day operating reserve.
  // The cash/debt mutation is committed only when its balanced, idempotent journal posts.
  const cfo = nextOrganization.appointments.find((item) =>
    item.roleId === 'cfo' && isExecutiveDeployed(item) && item.autonomy !== 'manual'
  );
  const debtReviewThreshold = nextOrganization.governance.riskAppetite === 'conservative'
    ? 25
    : nextOrganization.governance.riskAppetite === 'aggressive'
      ? 55
      : 35;
  if (cfo && economy.finance.debtToAssetRatioPct > debtReviewThreshold && nextOrganization.governance.delegatedCapitalLimitPct > 0) {
    const oneDayOperatingReserve = mulScalar(economy.finance.totalExpensesPerSec, 86_400);
    const surplusCash = subFloorZero(cash, oneDayOperatingReserve);
    const debtTargets = DEBT_FACILITIES
      .map((facility) => ({ facility, principal: corporate.debt[facility.id] ?? ZERO }))
      .filter((entry) => gt(entry.principal, ZERO))
      .sort((a, b) => b.facility.baseInterestRatePerSec - a.facility.baseInterestRatePerSec);
    const targetDebt = debtTargets[0];
    if (targetDebt && gt(surplusCash, ZERO)) {
      const autonomyFactor = cfo.autonomy === 'autonomous' ? 1 : 0.5;
      const delegatedLimit = mulScalar(
        surplusCash,
        nextOrganization.governance.delegatedCapitalLimitPct / 100 * autonomyFactor
      );
      const repayment = min(targetDebt.principal, delegatedLimit);
      if (gt(repayment, ZERO)) {
        const boardMembers = nextOrganization.appointments.filter((appointment) =>
          getOrganizationRole(appointment.roleId)?.layer === 'board' && isExecutiveDeployed(appointment)
        );
        const qualifyingApprovals = boardMembers.filter(
          (appointment) => appointment.traits.integrity >= 65 && appointment.traits.competence >= 60
        ).length;
        const boardApprovalGranted = !nextOrganization.governance.requireBoardApprovalForMajorDecisions ||
          (boardMembers.length > 0 && qualifyingApprovals >= Math.floor(boardMembers.length / 2) + 1);
        const idempotencyKey = 'autonomous-debt-repayment:' + cfo.id + ':' + reviewPeriod;
        const alreadyPosted = corporateRegistry.journalEntries.some((entry) => entry.transactionId === idempotencyKey);
        if (cfo.autonomy !== 'autonomous') {
          nextOrganization = withDecision(
            nextOrganization,
            'Treasury proposal',
            cfo.name + ' proposed a ' + targetDebt.facility.name + ' repayment; Assisted mode requires owner approval.',
            simulationTimestamp,
            {
              appointmentId: cfo.id, roleId: cfo.roleId, domain: 'finance', actionType: 'debt_repayment',
              executionStatus: 'proposed', simulationSeconds: simulatedSeconds, idempotencyKey,
              affectedModules: ['corporate.treasury', 'accounting'],
            }
          );
        } else if (!boardApprovalGranted) {
          nextOrganization = withDecision(
            nextOrganization,
            'Board review',
            cfo.name + ' submitted a debt-repayment proposal. Execution is paused until a qualifying Board majority approves it.',
            simulationTimestamp,
            {
              appointmentId: cfo.id, roleId: cfo.roleId, domain: 'finance', actionType: 'debt_repayment',
              executionStatus: 'deferred', simulationSeconds: simulatedSeconds, idempotencyKey,
              affectedModules: ['corporate.treasury', 'accounting'],
            }
          );
        } else if (!alreadyPosted) {
          const entity = corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
            ?? corporateRegistry.entities.find((item) => item.isActive);
          if (!entity) {
            nextOrganization = withDecision(
              nextOrganization, 'Treasury action deferred',
              cfo.name + ' could not repay debt because no active parent legal entity is available.',
              simulationTimestamp,
              { appointmentId: cfo.id, roleId: cfo.roleId, domain: 'finance', actionType: 'debt_repayment',
                executionStatus: 'deferred', simulationSeconds: simulatedSeconds, idempotencyKey }
            );
          } else {
            const journal = postSimpleJournal(corporateRegistry, {
              transactionId: idempotencyKey,
              entityId: entity.id,
              description: 'Autonomous principal repayment — ' + targetDebt.facility.name,
              postedAt: simulationTimestamp,
              sourceType: 'debt',
              debitAccount: 'LIABILITY.DEBT.' + targetDebt.facility.id.toUpperCase(),
              creditAccount: 'ASSET.CASH',
              amount: repayment,
              currency: entity.functionalCurrency,
              reference: cfo.id,
            });
            if (journal.ok) {
              corporateRegistry = journal.registry;
              cash = subFloorZero(cash, repayment);
              corporate = {
                ...corporate,
                debt: { ...corporate.debt, [targetDebt.facility.id]: subFloorZero(targetDebt.principal, repayment) },
              };
              nextOrganization = withDecision(
                nextOrganization,
                'Capital allocation',
                cfo.name + ' repaid ' + targetDebt.facility.name + ' within delegated authority and preserved one day of operating expenses. Balanced accounting journal posted.',
                simulationTimestamp,
                {
                  appointmentId: cfo.id, roleId: cfo.roleId, domain: 'finance', actionType: 'debt_repayment',
                  executionStatus: 'executed', simulationSeconds: simulatedSeconds, idempotencyKey,
                  transactionRefs: [idempotencyKey],
                  affectedModules: ['corporate.treasury', 'corporateRegistry.journalEntries'],
                }
              );
            } else {
              nextOrganization = withDecision(
                nextOrganization,
                'Treasury action deferred',
                cfo.name + ' debt repayment was not executed because the accounting journal failed: ' + journal.message,
                simulationTimestamp,
                {
                  appointmentId: cfo.id, roleId: cfo.roleId, domain: 'finance', actionType: 'debt_repayment',
                  executionStatus: 'deferred', simulationSeconds: simulatedSeconds, idempotencyKey,
                  affectedModules: ['corporate.treasury', 'accounting'],
                }
              );
            }
          }
        }
      }
    }
  }

  // COO, CHRO and deployed sector/unit operations leaders may address one material
  // staffing gap per review using the canonical workforce assignment/payroll system.
  const operationsExecutives = nextOrganization.appointments
    .filter((item) => {
      if (!isExecutiveDeployed(item) || item.autonomy === 'manual') return false;
      const role = getOrganizationRole(item.roleId);
      return item.roleId === 'coo' || item.roleId === 'chro' ||
        role?.layer === 'sector' || role?.layer === 'subsidiary' ||
        role?.layer === 'director' || role?.layer === 'management';
    })
    .sort((a, b) =>
      Number(b.autonomy === 'autonomous') - Number(a.autonomy === 'autonomous') ||
      a.roleId.localeCompare(b.roleId)
    );
  if (operationsExecutives.length > 0) {
    const scopedBusinesses = BUSINESSES.filter((business) =>
      (state.businesses[business.id]?.owned ?? 0) > 0 &&
      operationsExecutives.some((appointment) => {
        const role = getOrganizationRole(appointment.roleId);
        return !role?.sectorId || role.sectorId === business.sectorId;
      })
    );
    const candidates = scopedBusinesses
      .map((business) => ({
        business,
        metrics: getBusinessWorkforceMetrics(
          { ...state, workforce },
          business.id,
          state.businesses[business.id]
        ),
      }))
      .filter((entry) => entry.metrics.staffingCoverage < 0.98)
      .sort((a, b) => a.metrics.staffingCoverage - b.metrics.staffingCoverage);
    const target = candidates[0];
    if (target) {
      const responsible = operationsExecutives.find((appointment) => {
        const role = getOrganizationRole(appointment.roleId);
        return !role?.sectorId || role.sectorId === target.business.sectorId;
      }) ?? operationsExecutives[0];
      const hiring = evaluateWorkforceHiring(
        { ...state, cash, corporate, corporateRegistry, workforce },
        target.business.id,
        state.businesses[target.business.id],
        economy.workforce.availableByEducation
      );
      if (hiring.met && Object.keys(hiring.additions).length > 0) {
        const plannedHeadcount = Object.values(hiring.additions).reduce(
          (sum, value) => sum + Math.max(0, toNumberClamped(value)), 0
        );
        if (responsible.autonomy === 'autonomous') {
          workforce = applyWorkforceHiring(workforce, target.business.id, hiring.additions);
          for (const [roleId, addedCount] of Object.entries(hiring.additions)) {
            if (gt(addedCount, ZERO)) {
              const updated = addWorkforceEmploymentCohort(
                { ...state, workforce, workforceManagement },
                target.business.id,
                roleId,
                addedCount
              );
              workforceManagement = updated.workforceManagement;
            }
          }
          nextOrganization = withDecision(
            nextOrganization,
            'Autonomous operations',
            responsible.name + ' deployed a qualified workforce plan for ' + target.business.name +
              ' (' + Math.round(plannedHeadcount).toLocaleString('en-US') +
              ' employees). Existing workforce assignments and payroll calculations updated.',
            simulationTimestamp,
            {
              appointmentId: responsible.id,
              roleId: responsible.roleId,
              domain: 'workforce',
              actionType: 'staffing_rebalance',
              executionStatus: 'executed',
              simulationSeconds: simulatedSeconds,
              idempotencyKey: 'staffing-rebalance:' + responsible.id + ':' + target.business.id + ':' + reviewPeriod,
              affectedModules: ['workforce.assignments', 'economy.payroll', 'business.operations'],
            }
          );
        } else {
          nextOrganization = withDecision(
            nextOrganization,
            'Workforce proposal',
            responsible.name + ' proposed a qualified staffing plan for ' + target.business.name +
              ' (' + Math.round(plannedHeadcount).toLocaleString('en-US') +
              ' additional employees). Assisted mode did not change workforce assignments or payroll.',
            simulationTimestamp,
            {
              appointmentId: responsible.id,
              roleId: responsible.roleId,
              domain: 'workforce',
              actionType: 'staffing_rebalance',
              executionStatus: 'proposed',
              simulationSeconds: simulatedSeconds,
              idempotencyKey: 'staffing-proposal:' + responsible.id + ':' + target.business.id + ':' + reviewPeriod,
              affectedModules: ['workforce.assignments', 'economy.payroll', 'business.operations'],
            }
          );
        }
      } else if (!hiring.met) {
        nextOrganization = withDecision(
          nextOrganization,
          'Workforce plan deferred',
          responsible.name + ' deferred staffing for ' + target.business.name + ': ' +
            (hiring.evaluation.items.find((item) => !item.met)?.label || 'qualified workers or safe staffing capacity are unavailable.'),
          simulationTimestamp,
          {
            appointmentId: responsible.id, roleId: responsible.roleId, domain: 'workforce',
            actionType: 'staffing_rebalance', executionStatus: 'deferred',
            simulationSeconds: simulatedSeconds,
            idempotencyKey: 'staffing-rebalance:' + responsible.id + ':' + target.business.id + ':' + reviewPeriod,
            affectedModules: ['workforce.assignments', 'economy.payroll'],
          }
        );
      }
    }
  }

  return { organization: nextOrganization, workforce, workforceManagement, cash, corporate, corporateRegistry, reviewed: true };
}

export function resetOrganizationForAscension(
  rawOrganization: OrganizationState | undefined,
  now = Date.now()
): OrganizationState {
  const previous = normalizeOrganizationState(rawOrganization);
  const archived = previous.appointments.map((appointment) => ({
    ...appointment,
    departedAt: now,
    reason: 'Archived after Ascension',
  }));
  const reset = createInitialOrganizationState();
  return withDecision({
    ...reset,
    governance: previous.governance,
    formerExecutives: [...previous.formerExecutives, ...archived].slice(-100),
    decisionLog: previous.decisionLog,
  }, 'Ascension', 'Active leadership appointments were archived as the new corporate era began.', now);
}

export function updatePlayerProfile(
  state: GameState,
  patch: Partial<
    Pick<
      PlayerProfile,
      | 'displayName'
      | 'biography'
      | 'emblem'
      | 'title'
      | 'avatarRef'
      | 'customHeadline'
      | 'motto'
      | 'location'
      | 'expertiseTags'
      | 'profileVisibility'
      | 'leaderboardOptIn'
      | 'companyPublicName'
    >
  >,
  now = Date.now()
): GameState {
  const current = normalizePlayerProfile(state.playerProfile, state.createdAt);
  const requestedTitle = patch.title ?? current.title;
  const safeTitle = hasPlayerCompanyOwnership(state)
    ? (getAvailablePlayerTitles(state).includes(requestedTitle) ? requestedTitle : 'Founder & Chairperson')
    : getPlayerCareerProfilePresentation(state).value;
  const nextVersion = Math.max(1, current.profileVersion ?? 1) + 1;
  const next = normalizePlayerProfile({
    ...current,
    ...patch,
    companyPublicName: hasPlayerCompanyOwnership(state) ? (patch.companyPublicName ?? current.companyPublicName ?? '') : '',
    title: safeTitle,
    profileVersion: nextVersion,
    lastSyncedRevision: current.lastSyncedRevision ?? 0,
    profileUpdatedOffline: true,
    updatedAt: now,
  }, state.createdAt);
  return { ...state, playerProfile: next };
}
