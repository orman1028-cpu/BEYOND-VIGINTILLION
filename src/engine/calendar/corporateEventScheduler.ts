/**
 * CorporateEventScheduler — Idempotent domain event generation & Corporate Mail bridge.
 *
 * Bridges into the existing Executive Inbox (`src/engine/executiveInbox.ts`) WITHOUT
 * recreating mail delivery. Uses deterministic idempotency keys (`msg-cal-<key>`)
 * so retries, replays, and offline synchronization NEVER generate duplicate emails.
 */

import { MAX_EXECUTIVE_MESSAGES, normalizeExecutiveInboxState } from '../executiveInbox';
import type {
  ExecutiveInboxState,
  ExecutiveMessage,
  ExecutiveMessageAttachment,
  ExecutiveMessageCategory,
} from '../types';
import type {
  CorporateCalendarEvent,
  CorporateCalendarEventType,
  CorporateCalendarState,
  IsoCalendarDate,
  UtcInstantMs,
} from './types';

const EVENT_CATEGORY_MAP: Readonly<Record<CorporateCalendarEventType, ExecutiveMessageCategory>> = {
  EMPLOYMENT_ONBOARDING: 'Career',
  UPCOMING_FIRST_SHIFT: 'Career',
  SHIFT_REMINDER: 'Operations',
  PAYROLL_SCHEDULE_REMINDER: 'Treasury',
  APPROVED_LEAVE: 'Career',
  PERFORMANCE_EVALUATION: 'Career',
  PROMOTION_REVIEW: 'Career',
  CONTRACT_EXPIRATION: 'Executive',
  CUSTOM_CORPORATE_EVENT: 'Operations',
};

export interface ScheduleCorporateEventInput {
  readonly idempotencyKey: string;
  readonly type: CorporateCalendarEventType;
  readonly calendarId: string;
  readonly title: string;
  readonly summary: string;
  readonly effectiveDate: IsoCalendarDate;
  readonly scheduledAtUtc: UtcInstantMs;
  readonly timeZone: string;
  readonly contactId?: string;
  readonly senderName?: string;
  readonly senderRole?: string;
  readonly senderOrg?: string;
  readonly recipientName?: string;
  readonly eventKey?: string;
  readonly category?: ExecutiveMessageCategory;
  readonly entityRef?: string;
  readonly attachments?: ReadonlyArray<ExecutiveMessageAttachment>;
  readonly actionType?: ExecutiveMessage['actionType'];
  readonly dispatchEvenIfFuture?: boolean;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

function buildInboxMessageId(idempotencyKey: string): string {
  return `msg-cal-${idempotencyKey.replace(/[^a-zA-Z0-9:_-]/g, '_')}`;
}

/**
 * Purely schedules a CorporateCalendarEvent into CorporateCalendarState with strict
 * idempotency protection. Duplicate idempotencyKey returns duplicate=true with zero mutation.
 */
export function scheduleCorporateEvent(
  state: CorporateCalendarState,
  input: ScheduleCorporateEventInput
): { ok: boolean; duplicate: boolean; state: CorporateCalendarState; event: CorporateCalendarEvent | null } {
  const key = input.idempotencyKey.trim();
  if (!key) {
    return { ok: false, duplicate: false, state, event: null };
  }
  const existing = state.scheduledEvents.find((e) => e.idempotencyKey === key);
  if (existing || state.processedEventKeys.includes(key)) {
    return { ok: true, duplicate: true, state, event: existing ?? null };
  }

  const event: CorporateCalendarEvent = {
    eventId: `EVT-${key}`,
    idempotencyKey: key,
    type: input.type,
    calendarId: input.calendarId,
    title: input.title,
    summary: input.summary,
    effectiveDate: input.effectiveDate,
    scheduledAtUtc: Math.floor(input.scheduledAtUtc),
    timeZone: input.timeZone,
    contactId: input.contactId ?? 'txt-hr',
    senderName: input.senderName ?? 'Human Resources — TWENTY 8',
    senderRole: input.senderRole ?? 'Human Resources',
    senderOrg: input.senderOrg ?? 'TWENTY 8 (TXT)',
    metadata: {
      ...(input.metadata ?? {}),
      ...(input.eventKey ? { _eventKey: input.eventKey } : {}),
      ...(input.category ? { _category: input.category } : {}),
      ...(input.recipientName ? { _recipientName: input.recipientName } : {}),
      ...(input.entityRef ? { _entityRef: input.entityRef } : {}),
      ...(input.actionType ? { _actionType: input.actionType } : {}),
      ...(input.dispatchEvenIfFuture ? { _dispatchImmediately: true } : {}),
      ...(input.attachments && input.attachments.length > 0
        ? { _attachmentsJson: JSON.stringify(input.attachments) }
        : {}),
    },
    syncStatus: 'PENDING_SYNC',
    dispatchedToInbox: false,
  };

  return {
    ok: true,
    duplicate: false,
    event,
    state: {
      ...state,
      scheduledEvents: [event, ...state.scheduledEvents].slice(0, 500),
      processedEventKeys: [key, ...state.processedEventKeys].slice(0, 1000),
      lastUpdatedAtUtc: Math.max(state.lastUpdatedAtUtc, event.scheduledAtUtc),
    },
  };
}

/**
 * Dispatches due CorporateCalendarEvents into the existing Executive Inbox.
 * Executive Inbox remains the sole mail delivery owner.
 * Strictly idempotent by message ID (`msg-cal-<idempotencyKey>`).
 */
export function dispatchCorporateCalendarNotificationsToInbox(
  calendarState: CorporateCalendarState,
  inboxState: ExecutiveInboxState | undefined,
  nowUtcMs: UtcInstantMs
): {
  calendarState: CorporateCalendarState;
  inboxState: ExecutiveInboxState;
  dispatchedCount: number;
} {
  const safeNow = Math.floor(nowUtcMs);
  const inbox = normalizeExecutiveInboxState(inboxState, safeNow);
  const existingMessageIds = new Set(inbox.messages.map((m) => m.id));
  const existingEventKeys = new Set(
    inbox.messages.map((m) => m.eventKey).filter((k): k is string => Boolean(k))
  );
  const newlyDispatched: ExecutiveMessage[] = [];
  const nextEvents = calendarState.scheduledEvents.map((event) => {
    const dispatchImmediately = event.metadata?._dispatchImmediately === true;
    if (event.dispatchedToInbox || (!dispatchImmediately && event.scheduledAtUtc > safeNow)) {
      return event;
    }
    const messageId = buildInboxMessageId(event.idempotencyKey);
    const resolvedEventKey = typeof event.metadata?._eventKey === 'string' && event.metadata._eventKey.trim()
      ? event.metadata._eventKey.trim()
      : event.idempotencyKey;
    if (!existingMessageIds.has(messageId) && !existingEventKeys.has(resolvedEventKey)) {
      const preview =
        event.summary.replace(/\s+/g, ' ').trim().length > 120
          ? event.summary.replace(/\s+/g, ' ').trim().slice(0, 117) + '...'
          : event.summary.replace(/\s+/g, ' ').trim();
      const metaCategory = typeof event.metadata?._category === 'string'
        ? (event.metadata._category as ExecutiveMessageCategory)
        : undefined;
      const recipientName = typeof event.metadata?._recipientName === 'string'
        ? event.metadata._recipientName
        : undefined;
      const entityRef = typeof event.metadata?._entityRef === 'string'
        ? event.metadata._entityRef
        : undefined;
      const actionType = typeof event.metadata?._actionType === 'string'
        ? (event.metadata._actionType as ExecutiveMessage['actionType'])
        : undefined;
      let attachments: ExecutiveMessageAttachment[] | undefined;
      if (typeof event.metadata?._attachmentsJson === 'string') {
        try {
          const parsed = JSON.parse(event.metadata._attachmentsJson);
          if (Array.isArray(parsed)) attachments = parsed as ExecutiveMessageAttachment[];
        } catch {
          attachments = undefined;
        }
      }
      newlyDispatched.push({
        id: messageId,
        contactId: event.contactId,
        senderName: event.senderName,
        senderRole: event.senderRole,
        senderOrg: event.senderOrg,
        ...(recipientName ? { recipientName } : {}),
        subject: event.title,
        preview,
        body: [
          event.summary,
          '',
          `Effective Date: ${event.effectiveDate}`,
          `Calendar Timezone: ${event.timeZone}`,
          `Reference: ${resolvedEventKey}`,
        ].join('\n'),
        category: metaCategory ?? EVENT_CATEGORY_MAP[event.type] ?? 'Operations',
        sentAt: Math.min(safeNow, event.scheduledAtUtc),
        read: false,
        starred: event.type === 'EMPLOYMENT_ONBOARDING' || event.type === 'CONTRACT_EXPIRATION',
        archived: false,
        folder: 'inbox',
        eventKey: resolvedEventKey,
        ...(entityRef ? { entityRef } : {}),
        ...(attachments && attachments.length > 0 ? { attachments } : {}),
        ...(actionType ? { actionType } : {}),
        replies: [],
      });
      existingMessageIds.add(messageId);
      existingEventKeys.add(resolvedEventKey);
    }
    return { ...event, dispatchedToInbox: true };
  });

  if (newlyDispatched.length === 0) {
    return {
      calendarState: { ...calendarState, scheduledEvents: nextEvents },
      inboxState: inbox,
      dispatchedCount: 0,
    };
  }

  return {
    calendarState: {
      ...calendarState,
      scheduledEvents: nextEvents,
      lastUpdatedAtUtc: Math.max(calendarState.lastUpdatedAtUtc, safeNow),
    },
    inboxState: {
      ...inbox,
      messages: [...newlyDispatched, ...inbox.messages].slice(0, MAX_EXECUTIVE_MESSAGES),
      lastUpdatedAt: safeNow,
    },
    dispatchedCount: newlyDispatched.length,
  };
}
