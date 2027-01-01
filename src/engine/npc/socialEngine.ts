import {
  NPC_POPULATION,
  getNpcProfileById,
} from './population';
import {
  PENDING_PORTRAIT_COUNT,
  VERIFIED_PORTRAIT_COUNT,
} from './portraitManifest';
import {
  NPC_RELATIONSHIP_STAGES,
  type NpcAgencyPrompt,
  type NpcContactCategory,
  type NpcConversationMessage,
  type NpcDirectoryFilters,
  type NpcInteractionEvent,
  type NpcInteractionKind,
  type NpcMasterProfile,
  type NpcMilestoneRecord,
  type NpcRelationshipCenterSummary,
  type NpcRelationshipRecord,
  type NpcRelationshipStage,
  type NpcSocialState,
  type NpcSyncOutboxEntry,
} from './socialTypes';

export const NPC_SOCIAL_VERSION = 1;
export const NPC_SOCIAL_CACHE_KEY = 'beyond_vigintillion_npc_social_v1';
const MAX_HISTORY_PER_NPC = 40;
const MAX_MESSAGES_PER_NPC = 60;
const MAX_MEMORY_NOTES_PER_NPC = 24;
const MAX_OUTBOX_ENTRIES = 120;
const MAX_MILESTONES = 40;

export interface NpcInteractionActionMeta {
  readonly kind: NpcInteractionKind;
  readonly label: string;
  readonly shortDescription: string;
  readonly minStageIndex: number;
  readonly cooldownMs: number;
  readonly baseTrust: number;
  readonly baseFamiliarity: number;
  readonly baseReliability: number;
  readonly baseInterest: number;
  readonly personal: boolean;
}

export const NPC_INTERACTION_ACTIONS: readonly NpcInteractionActionMeta[] = [
  {
    kind: 'start_conversation',
    label: 'Introduce & Talk',
    shortDescription: 'Open a respectful conversation and learn their current focus.',
    minStageIndex: 0,
    cooldownMs: 30_000,
    baseTrust: 5,
    baseFamiliarity: 8,
    baseReliability: 2,
    baseInterest: 4,
    personal: true,
  },
  {
    kind: 'ask_industry',
    label: 'Discuss Industry',
    shortDescription: 'Exchange perspective on their sector and day-to-day priorities.',
    minStageIndex: 1,
    cooldownMs: 45_000,
    baseTrust: 6,
    baseFamiliarity: 6,
    baseReliability: 4,
    baseInterest: 5,
    personal: false,
  },
  {
    kind: 'share_interest',
    label: 'Share Personal Interest',
    shortDescription: 'Connect over hobbies, culture, or passions outside work.',
    minStageIndex: 2,
    cooldownMs: 60_000,
    baseTrust: 8,
    baseFamiliarity: 10,
    baseReliability: 2,
    baseInterest: 11,
    personal: true,
  },
  {
    kind: 'follow_up',
    label: 'Follow Up',
    shortDescription: 'Reference a previous conversation and keep commitments warm.',
    minStageIndex: 2,
    cooldownMs: 60_000,
    baseTrust: 9,
    baseFamiliarity: 7,
    baseReliability: 11,
    baseInterest: 6,
    personal: true,
  },
  {
    kind: 'offer_assistance',
    label: 'Offer Assistance',
    shortDescription: 'Offer practical help or an introduction with no strings attached.',
    minStageIndex: 3,
    cooldownMs: 90_000,
    baseTrust: 12,
    baseFamiliarity: 6,
    baseReliability: 12,
    baseInterest: 7,
    personal: true,
  },
  {
    kind: 'invite_activity',
    label: 'Invite to Activity',
    shortDescription: 'Suggest a coffee, exhibition, or hobby outing together.',
    minStageIndex: 3,
    cooldownMs: 120_000,
    baseTrust: 10,
    baseFamiliarity: 12,
    baseReliability: 6,
    baseInterest: 12,
    personal: true,
  },
  {
    kind: 'collaborate',
    label: 'Propose Collaboration',
    shortDescription: 'Work together on a shared project or advisory exchange.',
    minStageIndex: 3,
    cooldownMs: 120_000,
    baseTrust: 11,
    baseFamiliarity: 8,
    baseReliability: 13,
    baseInterest: 8,
    personal: false,
  },
  {
    kind: 'attend_event',
    label: 'Attend Shared Event',
    shortDescription: 'Show up together at a forum, symposium, or local gathering.',
    minStageIndex: 4,
    cooldownMs: 150_000,
    baseTrust: 11,
    baseFamiliarity: 13,
    baseReliability: 9,
    baseInterest: 11,
    personal: true,
  },
  {
    kind: 'remember_occasion',
    label: 'Remember Occasion',
    shortDescription: 'Send a thoughtful note recognizing a milestone or anniversary.',
    minStageIndex: 4,
    cooldownMs: 180_000,
    baseTrust: 14,
    baseFamiliarity: 10,
    baseReliability: 13,
    baseInterest: 14,
    personal: true,
  },
  {
    kind: 'check_in',
    label: 'Check In',
    shortDescription: 'Ask how their week is going with genuine attention.',
    minStageIndex: 2,
    cooldownMs: 60_000,
    baseTrust: 6,
    baseFamiliarity: 7,
    baseReliability: 5,
    baseInterest: 6,
    personal: true,
  },
] as const;

const ACTION_META_MAP = new Map<NpcInteractionKind, NpcInteractionActionMeta>(
  NPC_INTERACTION_ACTIONS.map((a) => [a.kind, a])
);

export function getRelationshipStageIndex(stage: NpcRelationshipStage): number {
  return NPC_RELATIONSHIP_STAGES.indexOf(stage);
}

function clamp100(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function makeEventId(prefix: string, npcId: string, now: number, counter: number): string {
  return `${prefix}-${npcId}-${now}-${counter}`;
}

function appendOutbox(
  state: NpcSocialState,
  npcId: string,
  action: string,
  now: number
): NpcSyncOutboxEntry[] {
  const entry: NpcSyncOutboxEntry = {
    id: `outbox-${npcId}-${now}-${state.totalInteractionsLogged}`,
    entityId: npcId,
    action,
    timestamp: now,
    idempotencyKey: `${npcId}:${action}:${now}:${state.totalInteractionsLogged}`,
    synced: false,
  };
  return [entry, ...state.outbox].slice(0, MAX_OUTBOX_ENTRIES);
}

function addMilestoneIfNew(
  milestones: NpcMilestoneRecord[],
  id: string,
  label: string,
  description: string,
  now: number,
  npcId?: string
): NpcMilestoneRecord[] {
  if (milestones.some((m) => m.id === id)) return milestones;
  return [{ id, label, description, achievedAt: now, npcId }, ...milestones].slice(0, MAX_MILESTONES);
}

export function createEmptyRelationshipRecord(profile: NpcMasterProfile): NpcRelationshipRecord {
  return {
    npcId: profile.id,
    stage: 'UNKNOWN',
    discovered: false,
    savedAsContact: false,
    favorite: false,
    contactCategory: profile.defaultContactCategory,
    professionalConnection: false,
    trust: 0,
    familiarity: 0,
    reliability: 0,
    mutualInterest: 0,
    interactionCount: 0,
    meaningfulInteractionCount: 0,
    uniqueActionKinds: [],
    lastInteractionAt: null,
    lastActionKind: null,
    lastActionAtByKind: {},
    recentSpamCount: 0,
    playerNote: '',
    memoryNotes: [],
    history: [],
    messages: [],
    pendingAgencyPrompt: null,
    firstMetAt: null,
    becameFriendAt: null,
    becameCloseFriendAt: null,
  };
}

export function getOrCreateRelationshipRecord(
  state: NpcSocialState,
  npcId: string
): NpcRelationshipRecord {
  const existing = state.relationships[npcId];
  if (existing) return existing;
  const profile = getNpcProfileById(npcId);
  if (!profile) {
    throw new Error(`Unknown NPC ID: ${npcId}`);
  }
  return createEmptyRelationshipRecord(profile);
}

/**
 * Creates a grounded initial social state with a small curated circle of
 * initially discovered NPCs (zero auto-friends — everyone starts realistic:
 * 6 discovered, 2 met, 0 saved as contacts, 0 friends).
 */
export function createInitialNpcSocialState(now = Date.now()): NpcSocialState {
  const relationships: Record<string, NpcRelationshipRecord> = {};
  const starterDiscoveredIds = [
    'NPC-0001',
    'NPC-0017',
    'NPC-0033',
    'NPC-0049',
    'NPC-0065',
    'NPC-0081',
    'NPC-0097',
    'NPC-0101',
  ];

  for (let i = 0; i < starterDiscoveredIds.length; i++) {
    const id = starterDiscoveredIds[i];
    const profile = getNpcProfileById(id);
    if (!profile) continue;
    const base = createEmptyRelationshipRecord(profile);
    if (i < 2) {
      relationships[id] = {
        ...base,
        discovered: true,
        stage: 'MET',
        firstMetAt: now - (i + 1) * 3_600_000,
        lastInteractionAt: now - (i + 1) * 3_600_000,
        trust: 10,
        familiarity: 12,
        reliability: 8,
        mutualInterest: 9,
        interactionCount: 1,
        meaningfulInteractionCount: 1,
        uniqueActionKinds: ['start_conversation'],
        lastActionKind: 'start_conversation',
        memoryNotes: [
          {
            id: `mem-init-${id}`,
            tag: 'first_meeting',
            summary: `Briefly crossed paths with ${profile.fullName} (${profile.occupation}) in ${profile.city}.`,
            timestamp: now - (i + 1) * 3_600_000,
          },
        ],
        history: [
          {
            id: `evt-init-${id}`,
            npcId: id,
            kind: 'start_conversation',
            label: 'Initial Introduction',
            actor: 'npc',
            timestamp: now - (i + 1) * 3_600_000,
            outcome: 'neutral',
            summary: `First brief introduction in ${profile.city}.`,
            npcResponse: `Good to meet you. I'm ${profile.displayName}, ${profile.occupation} at ${profile.organization}.`,
            trustDelta: 10,
            familiarityDelta: 12,
            memoryTag: 'first_meeting',
          },
        ],
        messages: [
          {
            id: `msg-init-${id}`,
            sender: 'npc',
            text: `Good to meet you. I'm ${profile.displayName}, ${profile.occupation} at ${profile.organization}. Reach out whenever you'd like to talk about ${profile.preferredTopics[0].toLowerCase()}.`,
            timestamp: now - (i + 1) * 3_600_000,
            contextTag: 'first_meeting',
          },
        ],
      };
    } else {
      relationships[id] = {
        ...base,
        discovered: true,
        stage: 'DISCOVERED',
      };
    }
  }

  return {
    version: NPC_SOCIAL_VERSION,
    relationships,
    milestones: [
      {
        id: 'milestone-first-sightings',
        label: 'First Faces in the City',
        description: 'Discovered your first circles across the 500-person global population.',
        achievedAt: now,
      },
    ],
    outbox: [],
    lastAgencyCheckAt: now,
    totalInteractionsLogged: 2,
  };
}

/**
 * Computes canonical relationship stage from cumulative quality signals.
 * Note: 'CONTACT' is reached via meaningful engagement OR saving a contact;
 * 'FRIEND' and 'CLOSE_FRIEND' strictly require trust, familiarity, reliability,
 * mutual interest, and interaction variety — never mere button presses.
 */
export function evaluateRelationshipStage(record: NpcRelationshipRecord): NpcRelationshipStage {
  const variety = record.uniqueActionKinds.length;
  const meaningful = record.meaningfulInteractionCount;

  if (
    record.trust >= 78 &&
    record.familiarity >= 78 &&
    record.reliability >= 68 &&
    record.mutualInterest >= 68 &&
    meaningful >= 10 &&
    variety >= 6
  ) {
    return 'CLOSE_FRIEND';
  }

  if (
    record.trust >= 52 &&
    record.familiarity >= 52 &&
    record.reliability >= 42 &&
    record.mutualInterest >= 42 &&
    meaningful >= 6 &&
    variety >= 4
  ) {
    return 'FRIEND';
  }

  if (record.savedAsContact || (record.trust >= 30 && record.familiarity >= 32 && meaningful >= 4)) {
    return 'CONTACT';
  }

  if (record.trust >= 18 && record.familiarity >= 20 && meaningful >= 2) {
    return 'ACQUAINTANCE';
  }

  if (meaningful >= 1 || record.firstMetAt !== null) {
    return 'MET';
  }

  if (record.discovered) {
    return 'DISCOVERED';
  }

  return 'UNKNOWN';
}

export function isNpcAvailableAtHour(profile: NpcMasterProfile, hour24: number): boolean {
  const normalized = ((Math.floor(hour24) % 24) + 24) % 24;
  return normalized >= profile.schedule.activeHoursStart && normalized <= profile.schedule.activeHoursEnd;
}

export function discoverNpc(
  state: NpcSocialState,
  npcId: string,
  now = Date.now()
): NpcSocialState {
  const profile = getNpcProfileById(npcId);
  if (!profile) return state;
  const current = getOrCreateRelationshipRecord(state, npcId);
  if (current.discovered && current.stage !== 'UNKNOWN') return state;

  const updated: NpcRelationshipRecord = {
    ...current,
    discovered: true,
    stage: current.stage === 'UNKNOWN' ? 'DISCOVERED' : current.stage,
  };

  return {
    ...state,
    relationships: { ...state.relationships, [npcId]: updated },
    outbox: appendOutbox(state, npcId, 'discover', now),
  };
}

/**
 * Adds an NPC to the player's personal contact book.
 * Strictly NEVER promotes friendship level to FRIEND or CLOSE_FRIEND!
 */
export function saveNpcContact(
  state: NpcSocialState,
  npcId: string,
  now = Date.now()
): NpcSocialState {
  const profile = getNpcProfileById(npcId);
  if (!profile) return state;
  const current = getOrCreateRelationshipRecord(state, npcId);
  if (current.savedAsContact) return state;

  const nextStage: NpcRelationshipStage =
    getRelationshipStageIndex(current.stage) < getRelationshipStageIndex('CONTACT')
      ? 'CONTACT'
      : current.stage;

  const updated: NpcRelationshipRecord = {
    ...current,
    discovered: true,
    savedAsContact: true,
    stage: nextStage,
  };

  const savedCount =
    Object.values(state.relationships).filter((r) => r.savedAsContact).length + 1;
  let milestones = state.milestones;
  if (savedCount === 1) {
    milestones = addMilestoneIfNew(
      milestones,
      'milestone-first-contact',
      'First Saved Contact',
      `Saved ${profile.fullName} into your personal contact book.`,
      now,
      npcId
    );
  }
  if (savedCount >= 10) {
    milestones = addMilestoneIfNew(
      milestones,
      'milestone-10-contacts',
      'Growing Network',
      'Maintained 10 personal contacts across the global economy.',
      now
    );
  }

  return {
    ...state,
    relationships: { ...state.relationships, [npcId]: updated },
    milestones,
    outbox: appendOutbox(state, npcId, 'save_contact', now),
  };
}

/**
 * Removes an NPC from personal contacts WITHOUT deleting master profile,
 * interaction history, or relationship memory.
 */
export function removeNpcContact(
  state: NpcSocialState,
  npcId: string,
  now = Date.now()
): NpcSocialState {
  const existing = state.relationships[npcId];
  if (!existing || !existing.savedAsContact) return state;

  const withoutSaved: NpcRelationshipRecord = {
    ...existing,
    savedAsContact: false,
    favorite: false,
  };
  // Re-evaluate stage honestly without saved-contact floor, keeping real friendships intact.
  withoutSaved.stage = evaluateRelationshipStage(withoutSaved);

  return {
    ...state,
    relationships: { ...state.relationships, [npcId]: withoutSaved },
    outbox: appendOutbox(state, npcId, 'remove_contact', now),
  };
}

export function toggleNpcFavorite(
  state: NpcSocialState,
  npcId: string,
  now = Date.now()
): NpcSocialState {
  const existing = state.relationships[npcId];
  if (!existing || !existing.savedAsContact) return state;
  return {
    ...state,
    relationships: {
      ...state.relationships,
      [npcId]: { ...existing, favorite: !existing.favorite },
    },
    outbox: appendOutbox(state, npcId, existing.favorite ? 'unfavorite' : 'favorite', now),
  };
}

export function setNpcContactCategory(
  state: NpcSocialState,
  npcId: string,
  category: Exclude<NpcContactCategory, 'all'>,
  now = Date.now()
): NpcSocialState {
  const profile = getNpcProfileById(npcId);
  if (!profile) return state;
  const current = getOrCreateRelationshipRecord(state, npcId);
  return {
    ...state,
    relationships: {
      ...state.relationships,
      [npcId]: { ...current, contactCategory: category },
    },
    outbox: appendOutbox(state, npcId, `category:${category}`, now),
  };
}

export function updateNpcPlayerNote(
  state: NpcSocialState,
  npcId: string,
  note: string
): NpcSocialState {
  const profile = getNpcProfileById(npcId);
  if (!profile) return state;
  const current = getOrCreateRelationshipRecord(state, npcId);
  return {
    ...state,
    relationships: {
      ...state.relationships,
      [npcId]: { ...current, playerNote: note.slice(0, 500) },
    },
  };
}

function buildNpcReply(
  profile: NpcMasterProfile,
  record: NpcRelationshipRecord,
  kind: NpcInteractionKind,
  outcome: NpcInteractionEvent['outcome'],
  customMessage?: string
): string {
  const prevMem = record.memoryNotes[0];
  const topic = profile.interests[0].toLowerCase();
  const hobby = profile.hobbies[0].toLowerCase();
  const toneLead =
    profile.communicationStyle === 'Direct & concise'
      ? ''
      : profile.communicationStyle === 'Warm & conversational'
      ? 'Always glad to hear from you. '
      : profile.communicationStyle === 'Diplomatic & formal'
      ? 'Thank you for reaching out. '
      : profile.communicationStyle === 'Analytical & measured'
      ? 'Worth considering carefully. '
      : profile.communicationStyle === 'Curious & expressive'
      ? 'That actually reminds me of something interesting! '
      : 'I appreciate you taking the time. ';

  if (outcome === 'deferred') {
    if (record.recentSpamCount >= 2) {
      return `${toneLead}I appreciate the enthusiasm, though let's pick this back up after a little breathing room. ${profile.boundaryNote}`;
    }
    return `${toneLead}Let's revisit that once we've built a bit more context together. Right now my schedule at ${profile.organization} is tight.`;
  }

  if (outcome === 'declined') {
    return `${toneLead}I'm going to pass on that for now—${profile.boundaryNote.toLowerCase()} I'd rather be candid than overpromise.`;
  }

  const memoryCallback =
    prevMem && record.meaningfulInteractionCount >= 2
      ? ` Still remembering when we last spoke about ${prevMem.tag.replace(/_/g, ' ')}.`
      : '';

  switch (kind) {
    case 'start_conversation':
      return `${toneLead}I'm ${profile.displayName}, working as ${profile.occupation} in ${profile.city}. Day to day, my team handles work in ${profile.industryLabel.toLowerCase()} — specifically: ${profile.economicRole.charAt(0).toLowerCase()}${profile.economicRole.slice(1)}.${memoryCallback}`;
    case 'ask_industry':
      return `${toneLead}In ${profile.industryLabel}, the disciplined operators stand out. At ${profile.organization} we're paying close attention to ${profile.skills[0].toLowerCase()} and ${profile.skills[1].toLowerCase()}.${memoryCallback}`;
    case 'share_interest':
      return `${toneLead}You mentioned ${topic}? I've been spending quiet mornings around ${hobby} lately—nice to talk about something beyond quarterly targets.${memoryCallback}`;
    case 'follow_up':
      return `${toneLead}Thank you for actually following up.${memoryCallback || ` Most people forget after a first introduction.`} That kind of consistency builds real trust with me.`;
    case 'offer_assistance':
      return `${toneLead}That's genuinely helpful of you. Knowing someone like you is willing to help without expecting an instant payoff means a lot.${memoryCallback}`;
    case 'invite_activity':
      return `${toneLead}Count me in when our calendars line up. A quiet outing around ${topic} sounds far better than another crowded conference room.${memoryCallback}`;
    case 'collaborate':
      return `${toneLead}Working together on a clear scope makes sense—strictly grounded in real deliverables, of course. Let's map expectations properly.${memoryCallback}`;
    case 'attend_event':
      return `${toneLead}Glad we went to that gathering together. Hearing other perspectives in person always sharpens how I think about ${profile.industryLabel.toLowerCase()}.${memoryCallback}`;
    case 'remember_occasion':
      return `${toneLead}You remembered? Honestly, I didn't expect that. It's rare to have people in this world pay attention to the small milestones.${memoryCallback}`;
    case 'check_in':
      if (customMessage && customMessage.trim().length > 0) {
        const cleaned = customMessage.trim().slice(0, 60).replace(/[.!?]+$/, '');
        return `${toneLead}Appreciate the note—"${cleaned}${customMessage.trim().length > 60 ? '…' : ''}". Things in ${profile.city} are steady; how are your own priorities holding up?${memoryCallback}`;
      }
      return `${toneLead}Things at ${profile.organization} have been full, though steady. Glad you checked in—how has your week been treating you?${memoryCallback}`;
  }
}

export interface PerformNpcInteractionResult {
  nextState: NpcSocialState;
  event: NpcInteractionEvent | null;
  error?: string;
}

/**
 * Executes a deterministic, personality-aware, spam-resistant social interaction.
 * Strictly zero monetary side effects — never alters player cash or ledgers.
 */
export function performNpcInteraction(
  state: NpcSocialState,
  npcId: string,
  kind: NpcInteractionKind,
  options?: { now?: number; customMessage?: string; worldHour?: number }
): PerformNpcInteractionResult {
  const now = options?.now ?? Date.now();
  const profile = getNpcProfileById(npcId);
  if (!profile) {
    return { nextState: state, event: null, error: 'Unknown NPC profile.' };
  }

  const meta = ACTION_META_MAP.get(kind);
  if (!meta) {
    return { nextState: state, event: null, error: 'Unsupported interaction type.' };
  }

  const current = getOrCreateRelationshipRecord(state, npcId);
  const currentStageIndex = getRelationshipStageIndex(current.stage);

  // Cooldown / anti-spam check
  const lastOfKind = current.lastActionAtByKind[kind] ?? 0;
  const elapsedSinceKind = now - lastOfKind;
  const isRapidRepeat =
    current.lastActionKind === kind && current.lastInteractionAt !== null && now - current.lastInteractionAt < 18_000;
  const isCoolingDown = lastOfKind > 0 && elapsedSinceKind < meta.cooldownMs;

  let outcome: NpcInteractionEvent['outcome'] = 'positive';
  let trustDelta = 0;
  let familiarityDelta = 0;
  let reliabilityDelta = 0;
  let interestDelta = 0;
  let spamIncrement = 0;

  // Deterministic boundary checks: stage gating & personality willingness
  if (currentStageIndex < meta.minStageIndex && !isCoolingDown) {
    outcome = 'declined';
    trustDelta = -1;
    familiarityDelta = 2;
    spamIncrement = 1;
  } else if (isRapidRepeat || isCoolingDown) {
    outcome = 'deferred';
    trustDelta = 0;
    familiarityDelta = 1;
    spamIncrement = 1;
  } else if (
    kind === 'invite_activity' &&
    profile.trustTendency < 0.42 &&
    current.trust < 34
  ) {
    outcome = 'deferred';
    trustDelta = 1;
    familiarityDelta = 3;
    spamIncrement = 0;
  } else {
    // Reward variety & consistency while scaling modestly by personality openness.
    const repeatPenalty = current.lastActionKind === kind ? 0.55 : 1.0;
    const personalityMult = 0.8 + profile.trustTendency * 0.4;
    const offHoursPenalty =
      options?.worldHour !== undefined && !isNpcAvailableAtHour(profile, options.worldHour) ? 0.82 : 1.0;
    const mult = repeatPenalty * personalityMult * offHoursPenalty;

    trustDelta = Math.max(1, Math.round(meta.baseTrust * mult));
    familiarityDelta = Math.max(1, Math.round(meta.baseFamiliarity * mult));
    reliabilityDelta = Math.max(1, Math.round(meta.baseReliability * mult));
    interestDelta = Math.max(1, Math.round(meta.baseInterest * mult));
  }

  const playerPromptText =
    options?.customMessage?.trim() ||
    `${meta.label} — ${meta.shortDescription}`;

  const npcResponse = buildNpcReply(
    profile,
    { ...current, recentSpamCount: current.recentSpamCount + spamIncrement },
    kind,
    outcome,
    options?.customMessage
  );

  const memoryTag =
    outcome === 'positive'
      ? kind === 'start_conversation'
        ? 'first_meeting'
        : kind === 'share_interest'
        ? `shared_${profile.interests[0].toLowerCase().replace(/\s+/g, '_')}`
        : kind === 'collaborate'
        ? 'professional_collaboration'
        : kind === 'remember_occasion'
        ? 'remembered_milestone'
        : kind
      : undefined;

  const event: NpcInteractionEvent = {
    id: makeEventId('evt', npcId, now, current.interactionCount + 1),
    npcId,
    kind,
    label: meta.label,
    actor: 'player',
    timestamp: now,
    outcome,
    summary:
      outcome === 'positive'
        ? `${meta.label} went well with ${profile.displayName}.`
        : outcome === 'deferred'
        ? `${profile.displayName} asked to revisit this later.`
        : `${profile.displayName} politely declined for now.`,
    npcResponse,
    trustDelta,
    familiarityDelta,
    memoryTag,
  };

  const uniqueKinds = current.uniqueActionKinds.includes(kind)
    ? current.uniqueActionKinds
    : [...current.uniqueActionKinds, kind];

  const isMeaningful = outcome === 'positive';
  const nextRecord: NpcRelationshipRecord = {
    ...current,
    discovered: true,
    professionalConnection:
      current.professionalConnection || (outcome === 'positive' && !meta.personal && profile.isProfessionalRole),
    trust: clamp100(current.trust + trustDelta),
    familiarity: clamp100(current.familiarity + familiarityDelta),
    reliability: clamp100(current.reliability + reliabilityDelta),
    mutualInterest: clamp100(current.mutualInterest + interestDelta),
    interactionCount: current.interactionCount + 1,
    meaningfulInteractionCount: current.meaningfulInteractionCount + (isMeaningful ? 1 : 0),
    uniqueActionKinds: isMeaningful ? uniqueKinds : current.uniqueActionKinds,
    lastInteractionAt: now,
    lastActionKind: kind,
    lastActionAtByKind: { ...current.lastActionAtByKind, [kind]: now },
    recentSpamCount: isMeaningful ? 0 : Math.min(5, current.recentSpamCount + spamIncrement),
    firstMetAt: current.firstMetAt ?? (isMeaningful ? now : null),
    memoryNotes: memoryTag
      ? [
          {
            id: makeEventId('mem', npcId, now, current.memoryNotes.length + 1),
            tag: memoryTag,
            summary: `${meta.label}: ${npcResponse.slice(0, 120)}${npcResponse.length > 120 ? '…' : ''}`,
            timestamp: now,
          },
          ...current.memoryNotes,
        ].slice(0, MAX_MEMORY_NOTES_PER_NPC)
      : current.memoryNotes,
    history: [event, ...current.history].slice(0, MAX_HISTORY_PER_NPC),
    messages: [
      {
        id: makeEventId('msg-n', npcId, now, current.messages.length + 2),
        sender: 'npc' as const,
        text: npcResponse,
        timestamp: now + 1,
        contextTag: memoryTag ?? outcome,
      },
      {
        id: makeEventId('msg-p', npcId, now, current.messages.length + 1),
        sender: 'player' as const,
        text: playerPromptText,
        timestamp: now,
        contextTag: kind,
      },
      ...current.messages,
    ].slice(0, MAX_MESSAGES_PER_NPC),
  };

  nextRecord.stage = evaluateRelationshipStage(nextRecord);
  let milestones = state.milestones;

  if (nextRecord.stage === 'FRIEND' && !current.becameFriendAt) {
    nextRecord.becameFriendAt = now;
    milestones = addMilestoneIfNew(
      milestones,
      `milestone-friend-${npcId}`,
      `New Friend: ${profile.displayName}`,
      `Built genuine trust and consistency with ${profile.fullName} (${profile.occupation}).`,
      now,
      npcId
    );
  }

  if (nextRecord.stage === 'CLOSE_FRIEND' && !current.becameCloseFriendAt) {
    nextRecord.becameCloseFriendAt = now;
    milestones = addMilestoneIfNew(
      milestones,
      `milestone-close-friend-${npcId}`,
      `Close Friend: ${profile.displayName}`,
      `Reached a lasting personal bond with ${profile.fullName}.`,
      now,
      npcId
    );
  }

  const nextState: NpcSocialState = {
    ...state,
    relationships: { ...state.relationships, [npcId]: nextRecord },
    milestones,
    outbox: appendOutbox(state, npcId, `interact:${kind}:${outcome}`, now),
    totalInteractionsLogged: state.totalInteractionsLogged + 1,
  };

  return { nextState, event };
}

/**
 * Generates deterministic inbound NPC social agency prompts for saved contacts
 * or met NPCs who haven't reached out recently. Never creates money or rewards.
 */
export function runNpcSocialAgencyTick(
  state: NpcSocialState,
  now = Date.now(),
  minIntervalMs = 240_000
): NpcSocialState {
  if (now - state.lastAgencyCheckAt < minIntervalMs) return state;

  const eligible = Object.values(state.relationships).filter(
    (r) =>
      (r.savedAsContact || getRelationshipStageIndex(r.stage) >= 2) &&
      !r.pendingAgencyPrompt &&
      (r.lastInteractionAt === null || now - r.lastInteractionAt >= 120_000)
  );

  if (eligible.length === 0) {
    return { ...state, lastAgencyCheckAt: now };
  }

  // Pick deterministically based on timestamp minute bucket so replay stays consistent.
  const pickIdx = Math.floor(now / 60_000) % eligible.length;
  const target = eligible[pickIdx];
  const profile = getNpcProfileById(target.npcId);
  if (!profile) return { ...state, lastAgencyCheckAt: now };

  const promptKinds: readonly NpcAgencyPrompt['kind'][] = [
    'check_in',
    'invitation',
    'industry_note',
    'offer_help',
    'follow_up',
  ];
  const kind = promptKinds[(target.interactionCount + pickIdx) % promptKinds.length];

  const promptCopy: Record<NpcAgencyPrompt['kind'], { headline: string; message: string }> = {
    check_in: {
      headline: `${profile.displayName} sent a quick check-in`,
      message: `Hey — had a quiet moment in ${profile.city} and wondered how your week is shaping up.`,
    },
    invitation: {
      headline: `Invitation from ${profile.displayName}`,
      message: `There's a small gathering touching on ${profile.interests[0].toLowerCase()} later this week. No pressure, just thought of you.`,
    },
    industry_note: {
      headline: `${profile.displayName} shared an observation`,
      message: `Noticed a shift affecting ${profile.industryLabel.toLowerCase()} lately at ${profile.organization}. Happy to trade notes whenever you're free.`,
    },
    offer_help: {
      headline: `${profile.displayName} offered to lend a hand`,
      message: `If you need a candid second pair of eyes on anything tied to ${profile.skills[0].toLowerCase()}, let me know.`,
    },
    follow_up: {
      headline: `${profile.displayName} followed up on your last chat`,
      message: `Wanted to circle back after our last conversation. Always good keeping our thread warm.`,
    },
  };

  const prompt: NpcAgencyPrompt = {
    id: `agency-${profile.id}-${now}`,
    npcId: profile.id,
    kind,
    headline: promptCopy[kind].headline,
    message: promptCopy[kind].message,
    createdAt: now,
    resolved: false,
  };

  return {
    ...state,
    lastAgencyCheckAt: now,
    relationships: {
      ...state.relationships,
      [profile.id]: {
        ...target,
        pendingAgencyPrompt: prompt,
      },
    },
  };
}

export function respondToNpcAgencyPrompt(
  state: NpcSocialState,
  npcId: string,
  decision: 'accepted' | 'deferred' | 'declined',
  now = Date.now()
): NpcSocialState {
  const existing = state.relationships[npcId];
  const profile = getNpcProfileById(npcId);
  if (!existing || !existing.pendingAgencyPrompt || !profile) return state;

  const prompt = existing.pendingAgencyPrompt;
  const trustDelta = decision === 'accepted' ? 8 : decision === 'deferred' ? 1 : -2;
  const familiarityDelta = decision === 'accepted' ? 9 : decision === 'deferred' ? 2 : 1;
  const reliabilityDelta = decision === 'accepted' ? 9 : decision === 'deferred' ? 2 : -1;

  const npcAck =
    decision === 'accepted'
      ? `Glad to hear it—looking forward to catching up properly.`
      : decision === 'deferred'
      ? `No problem at all. Let me know when timing works better.`
      : `Fair enough, appreciate the honest reply.`;

  const event: NpcInteractionEvent = {
    id: makeEventId('evt-ag', npcId, now, existing.interactionCount + 1),
    npcId,
    kind: prompt.kind === 'invitation' ? 'invite_activity' : 'follow_up',
    label: `Responded: ${prompt.headline}`,
    actor: 'npc',
    timestamp: now,
    outcome: decision === 'accepted' ? 'positive' : decision === 'deferred' ? 'deferred' : 'declined',
    summary: `You ${decision} outreach from ${profile.displayName}.`,
    npcResponse: npcAck,
    trustDelta,
    familiarityDelta,
    memoryTag: decision === 'accepted' ? `accepted_${prompt.kind}` : `declined_${prompt.kind}`,
  };

  const updated: NpcRelationshipRecord = {
    ...existing,
    trust: clamp100(existing.trust + trustDelta),
    familiarity: clamp100(existing.familiarity + familiarityDelta),
    reliability: clamp100(existing.reliability + reliabilityDelta),
    mutualInterest: clamp100(existing.mutualInterest + (decision === 'accepted' ? 7 : 0)),
    interactionCount: existing.interactionCount + 1,
    meaningfulInteractionCount: existing.meaningfulInteractionCount + (decision === 'accepted' ? 1 : 0),
    lastInteractionAt: now,
    pendingAgencyPrompt: null,
    memoryNotes: [
      {
        id: makeEventId('mem-ag', npcId, now, existing.memoryNotes.length + 1),
        tag: event.memoryTag ?? 'outreach',
        summary: `${prompt.headline} — player ${decision}.`,
        timestamp: now,
      },
      ...existing.memoryNotes,
    ].slice(0, MAX_MEMORY_NOTES_PER_NPC),
    history: [event, ...existing.history].slice(0, MAX_HISTORY_PER_NPC),
    messages: [
      {
        id: makeEventId('msg-ag-n', npcId, now, existing.messages.length + 2),
        sender: 'npc' as const,
        text: npcAck,
        timestamp: now + 1,
      },
      {
        id: makeEventId('msg-ag-p', npcId, now, existing.messages.length + 1),
        sender: 'player' as const,
        text:
          decision === 'accepted'
            ? `Accepted: "${prompt.headline}"`
            : decision === 'deferred'
            ? `Asked to revisit later: "${prompt.headline}"`
            : `Politely declined: "${prompt.headline}"`,
        timestamp: now,
      },
      {
        id: makeEventId('msg-ag-orig', npcId, now, existing.messages.length),
        sender: 'npc' as const,
        text: prompt.message,
        timestamp: prompt.createdAt,
      },
      ...existing.messages,
    ].slice(0, MAX_MESSAGES_PER_NPC),
  };

  updated.stage = evaluateRelationshipStage(updated);

  return {
    ...state,
    relationships: { ...state.relationships, [npcId]: updated },
    outbox: appendOutbox(state, npcId, `agency:${decision}`, now),
    totalInteractionsLogged: state.totalInteractionsLogged + 1,
  };
}

export function filterNpcDirectory(
  state: NpcSocialState,
  filters: NpcDirectoryFilters
): NpcMasterProfile[] {
  const q = filters.search.trim().toLowerCase();
  return NPC_POPULATION.filter((npc) => {
    if (filters.category !== 'all' && npc.category !== filters.category) return false;
    if (filters.industry !== 'all' && npc.industry !== filters.industry) return false;
    if (filters.region !== 'all' && npc.region !== filters.region) return false;
    if (filters.organization !== 'all' && npc.organization !== filters.organization) return false;
    if (filters.portraitStatus !== 'all' && npc.portrait.status !== filters.portraitStatus) return false;

    const record = state.relationships[npc.id];
    const stage: NpcRelationshipStage = record?.stage ?? 'UNKNOWN';
    if (filters.relationship === 'known') {
      if (!record || (!record.discovered && stage === 'UNKNOWN')) return false;
    } else if (filters.relationship === 'saved') {
      if (!record?.savedAsContact) return false;
    } else if (filters.relationship !== 'all' && stage !== filters.relationship) {
      return false;
    }

    if (q) {
      const hay = `${npc.id} ${npc.fullName} ${npc.occupation} ${npc.organization} ${npc.city} ${npc.region} ${npc.industryLabel}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export type MyContactsSortBy = 'name' | 'recent' | 'relationship';

export function getMyContactsList(
  state: NpcSocialState,
  options: {
    search: string;
    category: NpcContactCategory;
    favoritesOnly: boolean;
    sortBy: MyContactsSortBy;
  }
): Array<{ profile: NpcMasterProfile; record: NpcRelationshipRecord }> {
  const q = options.search.trim().toLowerCase();
  const rows: Array<{ profile: NpcMasterProfile; record: NpcRelationshipRecord }> = [];

  for (const record of Object.values(state.relationships)) {
    if (!record.savedAsContact) continue;
    if (options.favoritesOnly && !record.favorite) continue;
    if (options.category !== 'all' && record.contactCategory !== options.category) continue;
    const profile = getNpcProfileById(record.npcId);
    if (!profile) continue;
    if (q) {
      const hay = `${profile.id} ${profile.fullName} ${profile.occupation} ${profile.organization} ${profile.city}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    rows.push({ profile, record });
  }

  rows.sort((a, b) => {
    if (a.record.favorite !== b.record.favorite) return a.record.favorite ? -1 : 1;
    if (options.sortBy === 'recent') {
      return (b.record.lastInteractionAt ?? 0) - (a.record.lastInteractionAt ?? 0);
    }
    if (options.sortBy === 'relationship') {
      const stageDiff =
        getRelationshipStageIndex(b.record.stage) - getRelationshipStageIndex(a.record.stage);
      if (stageDiff !== 0) return stageDiff;
      return b.record.trust + b.record.familiarity - (a.record.trust + a.record.familiarity);
    }
    return a.profile.fullName.localeCompare(b.profile.fullName);
  });

  return rows;
}

export function getRelationshipCenterSummary(
  state: NpcSocialState
): NpcRelationshipCenterSummary {
  const records = Object.values(state.relationships);
  let totalKnown = 0;
  let totalSavedContacts = 0;
  let totalFavorites = 0;
  let totalFriends = 0;
  let totalCloseFriends = 0;
  let totalProfessionalConnections = 0;

  const recent: Array<{ profile: NpcMasterProfile; record: NpcRelationshipRecord }> = [];
  const pendingOutreach: Array<{
    profile: NpcMasterProfile;
    record: NpcRelationshipRecord;
    prompt: NpcAgencyPrompt;
  }> = [];

  for (const record of records) {
    const profile = getNpcProfileById(record.npcId);
    if (!profile) continue;

    if (record.discovered || record.stage !== 'UNKNOWN') totalKnown += 1;
    if (record.savedAsContact) totalSavedContacts += 1;
    if (record.favorite) totalFavorites += 1;
    if (record.stage === 'FRIEND' || record.stage === 'CLOSE_FRIEND') totalFriends += 1;
    if (record.stage === 'CLOSE_FRIEND') totalCloseFriends += 1;
    if (record.professionalConnection || (record.savedAsContact && profile.isProfessionalRole && record.stage !== 'FRIEND' && record.stage !== 'CLOSE_FRIEND')) {
      totalProfessionalConnections += 1;
    }

    if (record.lastInteractionAt !== null) {
      recent.push({ profile, record });
    }
    if (record.pendingAgencyPrompt && !record.pendingAgencyPrompt.resolved) {
      pendingOutreach.push({ profile, record, prompt: record.pendingAgencyPrompt });
    }
  }

  recent.sort((a, b) => (b.record.lastInteractionAt ?? 0) - (a.record.lastInteractionAt ?? 0));
  pendingOutreach.sort((a, b) => b.prompt.createdAt - a.prompt.createdAt);

  return {
    totalPopulation: NPC_POPULATION.length,
    totalVerifiedPortraits: VERIFIED_PORTRAIT_COUNT,
    totalPendingPortraits: PENDING_PORTRAIT_COUNT,
    totalKnown,
    totalSavedContacts,
    totalFavorites,
    totalFriends,
    totalCloseFriends,
    totalProfessionalConnections,
    pendingOutreachCount: pendingOutreach.length,
    recentRelationships: recent.slice(0, 12),
    pendingOutreach,
    milestones: state.milestones,
  };
}

export function normalizeNpcSocialState(raw: unknown, now = Date.now()): NpcSocialState {
  if (!raw || typeof raw !== 'object') {
    return createInitialNpcSocialState(now);
  }
  const obj = raw as Partial<NpcSocialState>;
  const safeRelationships: Record<string, NpcRelationshipRecord> = {};

  if (obj.relationships && typeof obj.relationships === 'object') {
    for (const [npcId, entry] of Object.entries(obj.relationships)) {
      const profile = getNpcProfileById(npcId);
      if (!profile || !entry || typeof entry !== 'object') continue;
      const base = createEmptyRelationshipRecord(profile);
      const r = entry as Partial<NpcRelationshipRecord>;
      const stage: NpcRelationshipStage =
        typeof r.stage === 'string' && NPC_RELATIONSHIP_STAGES.includes(r.stage as NpcRelationshipStage)
          ? (r.stage as NpcRelationshipStage)
          : base.stage;

      safeRelationships[npcId] = {
        ...base,
        ...r,
        npcId,
        stage,
        discovered: Boolean(r.discovered),
        savedAsContact: Boolean(r.savedAsContact),
        favorite: Boolean(r.favorite && r.savedAsContact),
        professionalConnection: Boolean(r.professionalConnection),
        trust: clamp100(Number(r.trust ?? 0)),
        familiarity: clamp100(Number(r.familiarity ?? 0)),
        reliability: clamp100(Number(r.reliability ?? 0)),
        mutualInterest: clamp100(Number(r.mutualInterest ?? 0)),
        interactionCount: Math.max(0, Math.floor(Number(r.interactionCount ?? 0))),
        meaningfulInteractionCount: Math.max(0, Math.floor(Number(r.meaningfulInteractionCount ?? 0))),
        uniqueActionKinds: Array.isArray(r.uniqueActionKinds) ? r.uniqueActionKinds : [],
        lastActionAtByKind:
          r.lastActionAtByKind && typeof r.lastActionAtByKind === 'object'
            ? r.lastActionAtByKind
            : {},
        recentSpamCount: Math.max(0, Math.floor(Number(r.recentSpamCount ?? 0))),
        playerNote: typeof r.playerNote === 'string' ? r.playerNote.slice(0, 500) : '',
        memoryNotes: Array.isArray(r.memoryNotes) ? r.memoryNotes.slice(0, MAX_MEMORY_NOTES_PER_NPC) : [],
        history: Array.isArray(r.history) ? r.history.slice(0, MAX_HISTORY_PER_NPC) : [],
        messages: Array.isArray(r.messages) ? r.messages.slice(0, MAX_MESSAGES_PER_NPC) : [],
        pendingAgencyPrompt: r.pendingAgencyPrompt ?? null,
      };
    }
  }

  return {
    version: NPC_SOCIAL_VERSION,
    relationships: safeRelationships,
    milestones: Array.isArray(obj.milestones) ? obj.milestones.slice(0, MAX_MILESTONES) : [],
    outbox: Array.isArray(obj.outbox) ? obj.outbox.slice(0, MAX_OUTBOX_ENTRIES) : [],
    lastAgencyCheckAt: Number.isFinite(Number(obj.lastAgencyCheckAt))
      ? Number(obj.lastAgencyCheckAt)
      : now,
    totalInteractionsLogged: Math.max(0, Math.floor(Number(obj.totalInteractionsLogged ?? 0))),
  };
}

export function loadNpcSocialCache(now = Date.now()): NpcSocialState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(NPC_SOCIAL_CACHE_KEY);
    if (!raw) return null;
    return normalizeNpcSocialState(JSON.parse(raw), now);
  } catch {
    return null;
  }
}

export function saveNpcSocialCache(state: NpcSocialState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(NPC_SOCIAL_CACHE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues safely; primary save envelope persists in IndexedDB/localStorage.
  }
}
