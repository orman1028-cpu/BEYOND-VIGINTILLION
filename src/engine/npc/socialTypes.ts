import type { SectorId } from '../types';

export type NpcCategoryId =
  | 'employees_workforce'
  | 'business_executives'
  | 'specialists_professionals'
  | 'customers_citizens'
  | 'suppliers_services'
  | 'investors_finance'
  | 'institutional_officials'
  | 'competitors_rivals'
  | 'creators_media';

export interface NpcCategoryMeta {
  readonly id: NpcCategoryId;
  readonly label: string;
  readonly shortLabel: string;
  readonly targetCount: number;
  readonly description: string;
}

export const NPC_CATEGORIES: readonly NpcCategoryMeta[] = [
  {
    id: 'employees_workforce',
    label: 'Employees & Workforce',
    shortLabel: 'Workforce',
    targetCount: 100,
    description: 'Operations staff, technicians, managers, and skilled personnel keeping sectors running.',
  },
  {
    id: 'business_executives',
    label: 'Business Owners & Executives',
    shortLabel: 'Executives',
    targetCount: 70,
    description: 'Founders, managing directors, board chairs, and operating leaders across global industries.',
  },
  {
    id: 'specialists_professionals',
    label: 'Specialists & Professionals',
    shortLabel: 'Specialists',
    targetCount: 70,
    description: 'Engineers, physicians, legal counsel, architects, researchers, and technical advisors.',
  },
  {
    id: 'customers_citizens',
    label: 'Customers & Citizens',
    shortLabel: 'Citizens',
    targetCount: 80,
    description: 'Household buyers, educators, independent clients, and community members shaping demand.',
  },
  {
    id: 'suppliers_services',
    label: 'Suppliers & Service Providers',
    shortLabel: 'Suppliers',
    targetCount: 50,
    description: 'Logistics operators, vendors, contractors, maritime captains, and B2B service partners.',
  },
  {
    id: 'investors_finance',
    label: 'Investors & Financial Professionals',
    shortLabel: 'Investors',
    targetCount: 40,
    description: 'Fund managers, venture partners, underwriters, bankers, and capital allocators.',
  },
  {
    id: 'institutional_officials',
    label: 'Institutional & Public Officials',
    shortLabel: 'Officials',
    targetCount: 30,
    description: 'Regulators, port directors, policy advisors, standards auditors, and civic leaders.',
  },
  {
    id: 'competitors_rivals',
    label: 'Competitors & Business Rivals',
    shortLabel: 'Rivals',
    targetCount: 30,
    description: 'Competing founders, challenger executives, and strategic market counterparts.',
  },
  {
    id: 'creators_media',
    label: 'Creators, Media & Community Leaders',
    shortLabel: 'Creators',
    targetCount: 30,
    description: 'Independent journalists, editors, digital creators, analysts, and civic organizers.',
  },
] as const;

export const NPC_CATEGORY_MAP: Record<NpcCategoryId, NpcCategoryMeta> = NPC_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<NpcCategoryId, NpcCategoryMeta>
);

export type NpcRelationshipStage =
  | 'UNKNOWN'
  | 'DISCOVERED'
  | 'MET'
  | 'ACQUAINTANCE'
  | 'CONTACT'
  | 'FRIEND'
  | 'CLOSE_FRIEND';

export const NPC_RELATIONSHIP_STAGES: readonly NpcRelationshipStage[] = [
  'UNKNOWN',
  'DISCOVERED',
  'MET',
  'ACQUAINTANCE',
  'CONTACT',
  'FRIEND',
  'CLOSE_FRIEND',
] as const;

export const NPC_RELATIONSHIP_STAGE_LABELS: Record<NpcRelationshipStage, string> = {
  UNKNOWN: 'Unknown',
  DISCOVERED: 'Discovered',
  MET: 'Met',
  ACQUAINTANCE: 'Acquaintance',
  CONTACT: 'Contact',
  FRIEND: 'Friend',
  CLOSE_FRIEND: 'Close Friend',
};

export type NpcContactCategory =
  | 'all'
  | 'personal'
  | 'business'
  | 'finance'
  | 'advisory'
  | 'operations'
  | 'community'
  | 'rival';

export type NpcGenderPresentation = 'Woman' | 'Man' | 'Non-binary';

export type NpcAgeRange = '22–29' | '30–39' | '40–49' | '50–59' | '60–74';

export type NpcCommunicationStyle =
  | 'Direct & concise'
  | 'Warm & conversational'
  | 'Analytical & measured'
  | 'Diplomatic & formal'
  | 'Curious & expressive'
  | 'Reserved & observant';

export type NpcPortraitStatus = 'verified' | 'pending';

export interface NpcPortraitAssetRef {
  readonly npcId: string;
  /** Project-relative path under public/, e.g. 'assets/npc-portraits/NPC-0001.jpg' */
  readonly file: string | null;
  readonly status: NpcPortraitStatus;
  readonly sourceBatch: string;
  readonly borderless: true;
  readonly width: number;
  readonly height: number;
}

export interface NpcAvailabilitySchedule {
  readonly timezoneLabel: string;
  /** Local active hours [startHour, endHour] in 24h format */
  readonly activeHoursStart: number;
  readonly activeHoursEnd: number;
  readonly preferredDays: string;
  readonly routineSummary: string;
}

export interface NpcMasterProfile {
  // Identity
  readonly id: string; // NPC-0001 .. NPC-0500
  readonly fullName: string;
  readonly displayName: string;
  readonly initials: string;
  readonly portrait: NpcPortraitAssetRef;
  readonly genderPresentation: NpcGenderPresentation;
  readonly ageRange: NpcAgeRange;
  readonly region: string;
  readonly city: string;
  readonly biography: string;

  // Professional Identity
  readonly category: NpcCategoryId;
  readonly occupation: string;
  readonly industry: SectorId;
  readonly industryLabel: string;
  readonly professionalLevel: 'Associate' | 'Mid-Level' | 'Senior' | 'Lead' | 'Executive' | 'Principal';
  readonly organization: string;
  readonly businessAffiliation: string;
  readonly skills: readonly string[];
  readonly expertise: string;
  readonly economicRole: string;

  // Personality
  readonly personalityTraits: readonly string[];
  readonly communicationStyle: NpcCommunicationStyle;
  readonly socialPreference: 'One-on-one' | 'Small gatherings' | 'Professional briefings' | 'Community forums' | 'Quiet correspondence';
  readonly strengths: readonly string[];
  readonly weaknesses: readonly string[];
  readonly trustTendency: number; // 0..1 baseline openness to trust
  readonly cooperationTendency: number; // 0..1 baseline willingness to collaborate

  // Personal Life
  readonly background: string;
  readonly personalAmbitions: string;
  readonly interests: readonly string[];
  readonly hobbies: readonly string[];
  readonly schedule: NpcAvailabilitySchedule;

  // Social Identity Baseline
  readonly defaultContactCategory: Exclude<NpcContactCategory, 'all'>;
  readonly isProfessionalRole: boolean;
  readonly preferredTopics: readonly string[];
  readonly boundaryNote: string;
}

export type NpcInteractionKind =
  | 'start_conversation'
  | 'share_interest'
  | 'ask_industry'
  | 'offer_assistance'
  | 'invite_activity'
  | 'attend_event'
  | 'collaborate'
  | 'follow_up'
  | 'remember_occasion'
  | 'check_in';

export interface NpcInteractionEvent {
  readonly id: string;
  readonly npcId: string;
  readonly kind: NpcInteractionKind;
  readonly label: string;
  readonly actor: 'player' | 'npc';
  readonly timestamp: number;
  readonly outcome: 'positive' | 'neutral' | 'deferred' | 'declined';
  readonly summary: string;
  readonly npcResponse: string;
  readonly trustDelta: number;
  readonly familiarityDelta: number;
  readonly memoryTag?: string;
}

export interface NpcConversationMessage {
  readonly id: string;
  readonly sender: 'player' | 'npc';
  readonly text: string;
  readonly timestamp: number;
  readonly contextTag?: string;
}

export interface NpcAgencyPrompt {
  readonly id: string;
  readonly npcId: string;
  readonly kind: 'check_in' | 'invitation' | 'offer_help' | 'industry_note' | 'follow_up';
  readonly headline: string;
  readonly message: string;
  readonly createdAt: number;
  readonly resolved: boolean;
  readonly response?: 'accepted' | 'deferred' | 'declined';
}

export interface NpcMemoryNote {
  readonly id: string;
  readonly tag: string;
  readonly summary: string;
  readonly timestamp: number;
}

export interface NpcRelationshipRecord {
  npcId: string;
  stage: NpcRelationshipStage;
  discovered: boolean;
  savedAsContact: boolean;
  favorite: boolean;
  contactCategory: Exclude<NpcContactCategory, 'all'>;
  /** Separate indicator for business/professional ties vs personal friendship */
  professionalConnection: boolean;
  trust: number; // 0..100
  familiarity: number; // 0..100
  reliability: number; // 0..100
  mutualInterest: number; // 0..100
  interactionCount: number;
  meaningfulInteractionCount: number;
  uniqueActionKinds: NpcInteractionKind[];
  lastInteractionAt: number | null;
  lastActionKind: NpcInteractionKind | null;
  lastActionAtByKind: Partial<Record<NpcInteractionKind, number>>;
  recentSpamCount: number;
  playerNote: string;
  memoryNotes: NpcMemoryNote[];
  history: NpcInteractionEvent[];
  messages: NpcConversationMessage[];
  pendingAgencyPrompt: NpcAgencyPrompt | null;
  firstMetAt: number | null;
  becameFriendAt: number | null;
  becameCloseFriendAt: number | null;
}

export interface NpcSyncOutboxEntry {
  readonly id: string;
  readonly entityId: string; // npcId
  readonly action: string;
  readonly timestamp: number;
  readonly idempotencyKey: string;
  readonly synced: boolean;
}

export interface NpcMilestoneRecord {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly achievedAt: number;
  readonly npcId?: string;
}

export interface NpcSocialState {
  version: number;
  relationships: Record<string, NpcRelationshipRecord>;
  milestones: NpcMilestoneRecord[];
  outbox: NpcSyncOutboxEntry[];
  lastAgencyCheckAt: number;
  totalInteractionsLogged: number;
}

export interface NpcDirectoryFilters {
  search: string;
  category: NpcCategoryId | 'all';
  industry: SectorId | 'all';
  region: string | 'all';
  relationship: NpcRelationshipStage | 'all' | 'known' | 'saved';
  organization: string | 'all';
  portraitStatus: 'all' | 'verified' | 'pending';
}

export interface NpcRelationshipCenterSummary {
  totalPopulation: number;
  totalVerifiedPortraits: number;
  totalPendingPortraits: number;
  totalKnown: number;
  totalSavedContacts: number;
  totalFavorites: number;
  totalFriends: number;
  totalCloseFriends: number;
  totalProfessionalConnections: number;
  pendingOutreachCount: number;
  recentRelationships: Array<{ profile: NpcMasterProfile; record: NpcRelationshipRecord }>;
  pendingOutreach: Array<{ profile: NpcMasterProfile; record: NpcRelationshipRecord; prompt: NpcAgencyPrompt }>;
  milestones: NpcMilestoneRecord[];
}
