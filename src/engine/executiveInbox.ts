import { advanceFounderGiftsState, findOpeningGift } from './founderGifts';
import type {
  ExecutiveInboxState,
  ExecutiveMailDraft,
  ExecutiveMessage,
  ExecutiveMessageAttachment,
  ExecutiveMessageCategory,
  ExecutiveMessageReply,
  FounderGiftItem,
  GameState,
} from './types';

export const MAX_EXECUTIVE_MESSAGES = 160;
export const MAX_EXECUTIVE_DRAFTS = 40;

export interface ExecutiveContactProfile {
  id: string;
  name: string;
  monogram: string;
  role: string;
  organization: string;
  department: string;
  location: string;
  email: string;
  priority: 'Principal' | 'Executive' | 'Advisory';
  bio: string;
  signatureLine: string;
  organizationRoleId?: string;
}

export const DEFAULT_EXECUTIVE_CONTACTS: readonly ExecutiveContactProfile[] = [
  {
    id: 'founder',
    name: 'The Founder',
    monogram: 'BV',
    role: 'Principal & Patron',
    organization: 'Beyond Vigintillion Trust',
    department: 'Private Principal Office',
    location: 'Zurich · Geneva',
    email: 'principal@beyondvigintillion.trust',
    priority: 'Principal',
    bio: 'Steward of the Beyond Vigintillion endowment and curator of the private heirloom vault. Regularly dispatches rare acquisitions directly to your residence ledger.',
    signatureLine: 'With enduring regard,\nThe Founder',
  },
  {
    id: 'group-ceo',
    name: 'Elena Vance',
    monogram: 'EV',
    role: 'Group Chief Executive Officer',
    organization: 'Beyond Vigintillion Group',
    department: 'Group Executive Office',
    location: 'London',
    email: 'e.vance@beyondvigintillion.group',
    priority: 'Executive',
    bio: 'Leads group execution, coordinates operating chiefs, and relays concise strategic briefs on portfolio momentum and capital priorities.',
    signatureLine: 'Warm regards,\nElena Vance',
    organizationRoleId: 'group_ceo',
  },
  {
    id: 'cfo',
    name: 'Marcus Sterling',
    monogram: 'MS',
    role: 'Chief Financial Officer',
    organization: 'Beyond Vigintillion Group',
    department: 'Finance & Treasury',
    location: 'Zurich',
    email: 'm.sterling@beyondvigintillion.group',
    priority: 'Executive',
    bio: 'Oversees treasury discipline, balance-sheet resilience, debt posture, and clean separation between corporate capital and personal holdings.',
    signatureLine: 'Best regards,\nMarcus Sterling',
    organizationRoleId: 'cfo',
  },
  {
    id: 'coo',
    name: 'Priya Nair',
    monogram: 'PN',
    role: 'Chief Operating Officer',
    organization: 'Beyond Vigintillion Group',
    department: 'Global Operations',
    location: 'Singapore',
    email: 'p.nair@beyondvigintillion.group',
    priority: 'Executive',
    bio: 'Directs global supply continuity, workforce utilization, and cross-sector operational throughput across every active division.',
    signatureLine: 'Sincerely,\nPriya Nair',
    organizationRoleId: 'coo',
  },
  {
    id: 'curator',
    name: 'Claire Beaumont',
    monogram: 'CB',
    role: 'Private Vault Curator',
    organization: 'Beyond Vigintillion Trust',
    department: 'Antiquities & Private Acquisitions',
    location: 'Geneva · Paris',
    email: 'c.beaumont@beyondvigintillion.trust',
    priority: 'Advisory',
    bio: 'Authenticates every watch, gemstone, ingot, and antique before dispatch, recording both acquisition cost and appraised original value.',
    signatureLine: 'Curatorially yours,\nClaire Beaumont',
  },
  {
    id: 'counsel',
    name: 'Henrik Lindqvist',
    monogram: 'HL',
    role: 'General Counsel',
    organization: 'Beyond Vigintillion Group',
    department: 'Legal & Governance',
    location: 'Stockholm · London',
    email: 'h.lindqvist@beyondvigintillion.group',
    priority: 'Executive',
    bio: 'Advises the Board on corporate governance, charter filings, executive appointments, and fiduciary integrity.',
    signatureLine: 'Regards,\nHenrik Lindqvist',
    organizationRoleId: 'clo',
  },
  {
    id: 'cso',
    name: 'Amara Okafor',
    monogram: 'AO',
    role: 'Chief Strategy Officer',
    organization: 'Beyond Vigintillion Group',
    department: 'Strategy & Acquisitions',
    location: 'New York',
    email: 'a.okafor@beyondvigintillion.group',
    priority: 'Executive',
    bio: 'Maps expansion corridors, competitive alliances, and long-horizon capital bets across emerging industrial sectors.',
    signatureLine: 'All the best,\nAmara Okafor',
    organizationRoleId: 'cso',
  },
  {
    id: 'txt-md',
    name: 'David Morales',
    monogram: 'DM',
    role: 'Managing Director',
    organization: 'TWENTY 8',
    department: 'Executive Career Office',
    location: 'New York · Chicago',
    email: 'd.morales@twenty8.co',
    priority: 'Advisory',
    bio: 'Senior sponsor inside TWENTY 8 who tracks leadership readiness, performance reviews, and alumni relationships as you scale beyond employment.',
    signatureLine: 'Respectfully,\nDavid Morales',
  },
  {
    id: 'txt-hr',
    name: 'Human Resources — TWENTY 8',
    monogram: 'HR',
    role: 'People & Talent Office',
    organization: 'TWENTY 8 (TXT)',
    department: 'Human Resources',
    location: 'Global Corporate Desk',
    email: 'hr@twenty8.co',
    priority: 'Executive',
    bio: 'Issues official offers of appointment, onboarding schedules, employment records, and policy notices across TWENTY 8.',
    signatureLine: 'Sincerely,\nHuman Resources — TWENTY 8',
  },
  {
    id: 'txt-hr-ops',
    name: 'HR Operations — TWENTY 8',
    monogram: 'HO',
    role: 'Employment Lifecycle & Leave Desk',
    organization: 'TWENTY 8 (TXT)',
    department: 'HR Operations',
    location: 'Global Corporate Desk',
    email: 'hr.operations@twenty8.co',
    priority: 'Executive',
    bio: 'Administers offer confirmations, employee ID issuance, leave determinations, contract updates, and offboarding records.',
    signatureLine: 'Regards,\nHR Operations — TWENTY 8',
  },
  {
    id: 'txt-ops',
    name: 'Operations — TWENTY 8',
    monogram: 'OP',
    role: 'Workforce Scheduling & Floor Control',
    organization: 'TWENTY 8 (TXT)',
    department: 'Operations',
    location: 'Regional Operations Center',
    email: 'operations@twenty8.co',
    priority: 'Executive',
    bio: 'Coordinates shift rosters, first-shift assignments, authorized off-schedule notices, and schedule revisions.',
    signatureLine: 'Regards,\nOperations — TWENTY 8',
  },
  {
    id: 'txt-finance',
    name: 'Finance — TWENTY 8',
    monogram: 'FN',
    role: 'Payroll & Disbursement Control',
    organization: 'TWENTY 8 (TXT)',
    department: 'Finance',
    location: 'Corporate Treasury Desk',
    email: 'finance@twenty8.co',
    priority: 'Executive',
    bio: 'Processes verified payroll runs, statutory deductions, payslip records, and Personal Savings disbursements.',
    signatureLine: 'Regards,\nFinance — TWENTY 8',
  },
  {
    id: 'txt-mgmt',
    name: 'Management — TWENTY 8',
    monogram: 'MG',
    role: 'Career Progression & Review Board',
    organization: 'TWENTY 8 (TXT)',
    department: 'Management',
    location: 'Corporate Headquarters',
    email: 'management@twenty8.co',
    priority: 'Executive',
    bio: 'Issues promotion approvals, performance evaluation notices, and executive progression records.',
    signatureLine: 'Regards,\nManagement — TWENTY 8',
  },
  {
    id: 'txt-comms',
    name: 'Corporate Communications — TWENTY 8',
    monogram: 'CC',
    role: 'Official Notices Desk',
    organization: 'TWENTY 8 (TXT)',
    department: 'Corporate Communications',
    location: 'Global Corporate Desk',
    email: 'comms@twenty8.co',
    priority: 'Advisory',
    bio: 'Publishes official corporate bulletins, calendar policy announcements, and company-wide directives.',
    signatureLine: 'Regards,\nCorporate Communications — TWENTY 8',
  },
];

export interface ExecutiveInboxActionResult {
  ok: boolean;
  message: string;
  state: GameState;
  createdMessageId?: string;
}

function makeMonogram(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function resolveExecutiveContacts(state: Pick<GameState, 'organization'>): ExecutiveContactProfile[] {
  const appointments = state.organization?.appointments ?? [];
  return DEFAULT_EXECUTIVE_CONTACTS.map((contact) => {
    if (!contact.organizationRoleId) return contact;
    const match = appointments.find((item) => item.roleId === contact.organizationRoleId);
    if (!match || !match.name) return contact;
    return {
      ...contact,
      name: match.name,
      monogram: makeMonogram(match.name),
      email: `${match.name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@beyondvigintillion.group`,
      signatureLine: `Regards,\n${match.name}`,
    };
  });
}

function makePreview(body: string): string {
  const clean = body.replace(/\s+/g, ' ').trim();
  return clean.length > 120 ? clean.slice(0, 117).trimEnd() + '...' : clean;
}

function buildCurrency(amount: number): string {
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

export function createGiftDispatchMessage(gift: FounderGiftItem): ExecutiveMessage {
  const variance = gift.originalValueUsd - gift.acquisitionValueUsd;
  const varianceLabel = variance >= 0
    ? `+${buildCurrency(variance)} above acquisition cost`
    : `${buildCurrency(variance)} vs. acquisition cost`;
  const body = [
    `A new piece from the private vault has been placed in your Beyond Vigintillion Gift room.`,
    ``,
    `${gift.name} (${gift.accessionNumber})`,
    `${gift.category} · ${gift.rarity} · ${gift.origin} (${gift.era})`,
    ``,
    gift.description,
    ``,
    `Acquisition value: ${buildCurrency(gift.acquisitionValueUsd)}`,
    `Original appraised value: ${buildCurrency(gift.originalValueUsd)} (${varianceLabel})`,
    ``,
    `You may keep this piece inside your vault or redeem it directly into your personal income account whenever you wish.`,
    ``,
    `Curatorially yours,`,
    `Claire Beaumont`,
  ].join('\n');

  return {
    id: `msg-gift-${gift.id}`,
    contactId: 'founder',
    senderName: 'The Founder',
    senderRole: 'Principal & Patron',
    senderOrg: 'Beyond Vigintillion Trust',
    subject: `Gift Delivered: ${gift.name}`,
    preview: `${gift.category} · Appraised at ${buildCurrency(gift.originalValueUsd)}. Ready in your Gift Vault.`,
    body,
    category: 'Gift Dispatch',
    sentAt: gift.deliveredAt,
    read: false,
    starred: true,
    archived: false,
    relatedGiftId: gift.id,
    replies: [],
  };
}

export function createInitialExecutiveInboxState(
  now: number = Date.now(),
  openingGift?: FounderGiftItem
): ExecutiveInboxState {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  const messages: ExecutiveMessage[] = [
    {
      id: 'msg-welcome-founder',
      contactId: 'founder',
      senderName: 'The Founder',
      senderRole: 'Principal & Patron',
      senderOrg: 'Beyond Vigintillion Trust',
      subject: 'Welcome to the Private Executive Desk',
      preview: 'Your direct correspondence line and Beyond Vigintillion Gift vault are now open.',
      body: [
        'Welcome,',
        '',
        'I have opened this private correspondence desk so that key voices across the enterprise—executive leadership, treasury, legal counsel, and our vault curator—can reach you without noise.',
        '',
        'Alongside your inbox, your Beyond Vigintillion Gift room is now active. Every five minutes, the Trust will dispatch an authenticated luxury piece, antique, or rare collectible directly to your vault. Each delivery carries both its acquisition value and its original appraised value.',
        '',
        'Should you prefer liquid capital, any gift may be redeemed directly into your personal income ledger at any time.',
        '',
        'Build with patience and clarity.',
        '',
        'With enduring regard,',
        'The Founder',
      ].join('\n'),
      category: 'Founder',
      sentAt: safeNow - 1000 * 60 * 4,
      read: false,
      starred: true,
      archived: false,
      ...(openingGift ? { relatedGiftId: openingGift.id } : {}),
      replies: [],
    },
    {
      id: 'msg-brief-ceo',
      contactId: 'group-ceo',
      senderName: 'Elena Vance',
      senderRole: 'Group Chief Executive Officer',
      senderOrg: 'Beyond Vigintillion Group',
      subject: 'Quarterly Leadership Alignment & Open Line',
      preview: 'Direct briefings on capital allocation, hiring priorities, and operating pace are ready whenever you need them.',
      body: [
        'Good day,',
        '',
        'The executive desk is now synchronized with your leadership office. As the group expands across new sectors, I will keep concise notes here regarding operating discipline and key inflection points.',
        '',
        'Feel free to write directly from the Contacts directory if you would like to log a directive or align on treasury priorities.',
        '',
        'Warm regards,',
        'Elena Vance',
      ].join('\n'),
      category: 'Executive',
      sentAt: safeNow - 1000 * 60 * 28,
      read: false,
      starred: false,
      archived: false,
      replies: [],
    },
    {
      id: 'msg-curator-appraisal',
      contactId: 'curator',
      senderName: 'Claire Beaumont',
      senderRole: 'Private Vault Curator',
      senderOrg: 'Beyond Vigintillion Trust',
      subject: 'How Vault Appraisals & Redemptions Work',
      preview: 'Every gift arrives with both acquisition value and original appraised value recorded on its provenance sheet.',
      body: [
        'Greetings,',
        '',
        'Every object dispatched to Beyond Vigintillion Gift is logged by accession number along with its origin, era, acquisition cost paid by the Trust, and its original appraised value.',
        '',
        'When you choose to redeem a piece, the full original value is settled directly into your primary personal bank account and recorded cleanly in your personal statement.',
        '',
        'I will verify every shipment as it arrives on the five-minute courier cycle.',
        '',
        'Curatorially yours,',
        'Claire Beaumont',
      ].join('\n'),
      category: 'Treasury',
      sentAt: safeNow - 1000 * 60 * 75,
      read: true,
      starred: false,
      archived: false,
      replies: [],
    },
    {
      id: 'msg-cfo-ledger',
      contactId: 'cfo',
      senderName: 'Marcus Sterling',
      senderRole: 'Chief Financial Officer',
      senderOrg: 'Beyond Vigintillion Group',
      subject: 'Personal vs. Corporate Treasury Separation',
      preview: 'Gift redemptions route strictly into your personal income account, leaving operating cash untouched.',
      body: [
        'Hello,',
        '',
        'Just a brief confirmation from Treasury: proceeds from redeemed Founder Gifts are posted straight to your personal bank ledger under Founder Gift redemption.',
        '',
        'Corporate cash remains reserved for operating obligations and acquisitions unless you deliberately contribute personal funds.',
        '',
        'Best regards,',
        'Marcus Sterling',
      ].join('\n'),
      category: 'Treasury',
      sentAt: safeNow - 1000 * 60 * 140,
      read: true,
      starred: false,
      archived: false,
      replies: [],
    },
    {
      id: 'msg-txt-md',
      contactId: 'txt-md',
      senderName: 'David Morales',
      senderRole: 'Managing Director',
      senderOrg: 'TWENTY 8',
      subject: 'Executive Sponsorship & Standing Offer',
      preview: 'Strong execution compounds fast. Keep my contact close as your ambitions move beyond employment.',
      body: [
        'Good to connect,',
        '',
        'Whether you are sharpening fundamentals inside TWENTY 8 or stepping out to build something independent, consistent judgment stands out quickly.',
        '',
        'Reach out anytime you want to note a career milestone or keep leadership informed of your progress.',
        '',
        'Respectfully,',
        'David Morales',
      ].join('\n'),
      category: 'Career',
      sentAt: safeNow - 1000 * 60 * 240,
      read: true,
      starred: false,
      archived: false,
      replies: [],
    },
  ];

  if (openingGift) {
    messages.unshift(createGiftDispatchMessage(openingGift));
  }

  messages.sort((a, b) => b.sentAt - a.sentAt);

  return {
    messages,
    drafts: [],
    initialized: true,
    lastUpdatedAt: safeNow,
  };
}

const VALID_CATEGORIES = new Set<ExecutiveMessageCategory>([
  'Founder',
  'Executive',
  'Gift Dispatch',
  'Treasury',
  'Operations',
  'Career',
  'Human Resources',
  'HR Operations',
  'Finance',
  'Management',
  'Corporate Communications',
]);

const VALID_ATTACHMENT_TYPES = new Set<ExecutiveMessageAttachment['documentType']>([
  'EMPLOYMENT_OFFER',
  'EMPLOYMENT_CONFIRMATION',
  'ONBOARDING_SCHEDULE',
  'FIRST_SHIFT_NOTICE',
  'PAYSLIP',
  'LEAVE_DECISION',
  'SHIFT_NOTICE',
  'PROMOTION_LETTER',
  'PERFORMANCE_EVALUATION',
  'RESIGNATION_CONFIRMATION',
  'CORPORATE_RECORD',
]);

const VALID_ACTION_TYPES = new Set<NonNullable<ExecutiveMessage['actionType']>>([
  'OPEN_EMPLOYMENT_OFFER',
  'OPEN_CAREER_FLOOR',
  'OPEN_CAREER_CONTRACT',
  'OPEN_CAREER_LEAVE',
]);

function normalizeAttachments(raw: unknown, fallbackIssuedAt: number): ExecutiveMessageAttachment[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const result: ExecutiveMessageAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<ExecutiveMessageAttachment>;
    if (typeof entry.id !== 'string' || !entry.id.trim()) continue;
    if (typeof entry.documentId !== 'string' || !entry.documentId.trim()) continue;
    if (typeof entry.title !== 'string' || !entry.title.trim()) continue;
    const docType = VALID_ATTACHMENT_TYPES.has(entry.documentType as ExecutiveMessageAttachment['documentType'])
      ? (entry.documentType as ExecutiveMessageAttachment['documentType'])
      : 'CORPORATE_RECORD';
    result.push({
      id: entry.id.slice(0, 120),
      documentId: entry.documentId.slice(0, 120),
      documentType: docType,
      title: entry.title.slice(0, 140),
      version: typeof entry.version === 'string' && entry.version.trim() ? entry.version.slice(0, 40) : 'v1.0',
      issuedAtUtc: Number.isFinite(Number(entry.issuedAtUtc)) ? Math.floor(Number(entry.issuedAtUtc)) : fallbackIssuedAt,
      immutable: true,
      referenceNumber: typeof entry.referenceNumber === 'string' && entry.referenceNumber.trim()
        ? entry.referenceNumber.slice(0, 80)
        : entry.documentId.slice(0, 80),
      ...(typeof entry.summarySnapshot === 'string' && entry.summarySnapshot.trim()
        ? { summarySnapshot: entry.summarySnapshot.slice(0, 400) }
        : {}),
    });
  }
  return result.length > 0 ? result : undefined;
}

export function normalizeExecutiveInboxState(
  raw: unknown,
  now: number = Date.now(),
  openingGift?: FounderGiftItem
): ExecutiveInboxState {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  if (!raw || typeof raw !== 'object') {
    return createInitialExecutiveInboxState(safeNow, openingGift);
  }
  const candidate = raw as Partial<ExecutiveInboxState>;
  const rawMessages = Array.isArray(candidate.messages) ? candidate.messages : [];
  const messages: ExecutiveMessage[] = [];
  const seen = new Set<string>();

  for (const item of rawMessages) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<ExecutiveMessage>;
    if (typeof entry.id !== 'string' || !entry.id.trim() || seen.has(entry.id)) continue;
    if (typeof entry.subject !== 'string' || !entry.subject.trim()) continue;
    if (typeof entry.body !== 'string') continue;

    seen.add(entry.id);
    const replies: ExecutiveMessageReply[] = Array.isArray(entry.replies)
      ? entry.replies
          .filter((r): r is ExecutiveMessageReply => Boolean(r && typeof r === 'object' && typeof r.id === 'string' && typeof r.body === 'string'))
          .slice(-40)
          .map((r) => ({
            id: r.id,
            sender: r.sender === 'contact' ? 'contact' : 'player',
            senderName: typeof r.senderName === 'string' ? r.senderName.slice(0, 80) : 'You',
            body: r.body.slice(0, 2000),
            sentAt: Number.isFinite(Number(r.sentAt)) ? Math.floor(Number(r.sentAt)) : safeNow,
          }))
      : [];

    const attachments = normalizeAttachments(entry.attachments, safeNow);
    messages.push({
      id: entry.id,
      contactId: typeof entry.contactId === 'string' && entry.contactId ? entry.contactId : 'founder',
      senderName: typeof entry.senderName === 'string' && entry.senderName ? entry.senderName.slice(0, 80) : 'Executive Office',
      senderRole: typeof entry.senderRole === 'string' ? entry.senderRole.slice(0, 80) : 'Executive',
      senderOrg: typeof entry.senderOrg === 'string' ? entry.senderOrg.slice(0, 80) : 'Beyond Vigintillion Group',
      ...(typeof entry.recipientName === 'string' && entry.recipientName.trim() ? { recipientName: entry.recipientName.slice(0, 100) } : {}),
      subject: entry.subject.slice(0, 140),
      preview: typeof entry.preview === 'string' && entry.preview ? entry.preview.slice(0, 160) : makePreview(entry.body),
      body: entry.body.slice(0, 4000),
      category: VALID_CATEGORIES.has(entry.category as ExecutiveMessageCategory)
        ? (entry.category as ExecutiveMessageCategory)
        : 'Executive',
      sentAt: Number.isFinite(Number(entry.sentAt)) && Number(entry.sentAt) > 0
        ? Math.floor(Number(entry.sentAt))
        : safeNow,
      read: Boolean(entry.read),
      starred: Boolean(entry.starred),
      archived: Boolean(entry.archived),
      ...(entry.folder === 'sent' || entry.folder === 'inbox' ? { folder: entry.folder } : {}),
      ...(typeof entry.eventKey === 'string' && entry.eventKey.trim() ? { eventKey: entry.eventKey.slice(0, 180) } : {}),
      ...(typeof entry.entityRef === 'string' && entry.entityRef.trim() ? { entityRef: entry.entityRef.slice(0, 120) } : {}),
      ...(attachments ? { attachments } : {}),
      ...(entry.actionType && VALID_ACTION_TYPES.has(entry.actionType) ? { actionType: entry.actionType } : {}),
      ...(typeof entry.relatedGiftId === 'string' && entry.relatedGiftId ? { relatedGiftId: entry.relatedGiftId } : {}),
      replies,
    });
  }

  const rawDrafts = Array.isArray(candidate.drafts) ? candidate.drafts : [];
  const drafts: ExecutiveMailDraft[] = [];
  const seenDrafts = new Set<string>();
  for (const item of rawDrafts) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Partial<ExecutiveMailDraft>;
    if (typeof d.id !== 'string' || !d.id.trim() || seenDrafts.has(d.id)) continue;
    seenDrafts.add(d.id);
    drafts.push({
      id: d.id.slice(0, 100),
      contactId: typeof d.contactId === 'string' && d.contactId.trim() ? d.contactId.slice(0, 60) : 'txt-hr',
      subject: typeof d.subject === 'string' ? d.subject.slice(0, 140) : '',
      body: typeof d.body === 'string' ? d.body.slice(0, 2000) : '',
      updatedAt: Number.isFinite(Number(d.updatedAt)) ? Math.floor(Number(d.updatedAt)) : safeNow,
    });
  }

  if (!candidate.initialized && messages.length === 0) {
    return createInitialExecutiveInboxState(safeNow, openingGift);
  }

  return {
    messages: pruneInboxMessages(messages),
    drafts: drafts.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_EXECUTIVE_DRAFTS),
    initialized: true,
    lastUpdatedAt: Number.isFinite(Number(candidate.lastUpdatedAt)) ? Math.floor(Number(candidate.lastUpdatedAt)) : safeNow,
  };
}

export function pruneInboxMessages(
  messages: ExecutiveMessage[],
  pendingGiftIds?: ReadonlySet<string>
): ExecutiveMessage[] {
  const sorted = [...messages].sort((a, b) => b.sentAt - a.sentAt);
  if (sorted.length <= MAX_EXECUTIVE_MESSAGES) return sorted;
  const pinned: ExecutiveMessage[] = [];
  const regular: ExecutiveMessage[] = [];
  for (const msg of sorted) {
    const isPendingGiftDispatch =
      Boolean(msg.relatedGiftId && pendingGiftIds?.has(msg.relatedGiftId) && msg.category === 'Gift Dispatch');
    if (msg.starred || isPendingGiftDispatch) {
      pinned.push(msg);
    } else {
      regular.push(msg);
    }
  }
  const keepRegular = Math.max(0, MAX_EXECUTIVE_MESSAGES - pinned.length);
  return [...pinned.slice(0, MAX_EXECUTIVE_MESSAGES), ...regular.slice(0, keepRegular)]
    .sort((a, b) => b.sentAt - a.sentAt);
}

export function findGiftDispatchMessageId(
  inbox: ExecutiveInboxState | undefined,
  giftId: string
): string | null {
  if (!inbox || !giftId) return null;
  const match = inbox.messages.find(
    (msg) => msg.relatedGiftId === giftId && msg.category === 'Gift Dispatch'
  ) ?? inbox.messages.find((msg) => msg.relatedGiftId === giftId);
  return match?.id ?? null;
}

export function getUnreadExecutiveMessageCount(inbox: ExecutiveInboxState | undefined): number {
  if (!inbox) return 0;
  return inbox.messages.filter((msg) => !msg.read && !msg.archived && msg.folder !== 'sent').length;
}

export function processIntegratedGiftAndInboxUpdates(
  state: GameState,
  now: number = Date.now()
): { state: GameState; deliveredGifts: FounderGiftItem[] } {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  const hasInitializedGifts = Boolean(
    state.founderGifts &&
      state.founderGifts.openingGiftDelivered &&
      Array.isArray(state.founderGifts.items) &&
      Number.isFinite(state.founderGifts.nextGiftAt) &&
      state.founderGifts.nextGiftAt > 0
  );
  const hasInitializedInbox = Boolean(
    state.executiveInbox &&
      state.executiveInbox.initialized &&
      Array.isArray(state.executiveInbox.messages)
  );
  if (hasInitializedGifts && hasInitializedInbox && safeNow < state.founderGifts!.nextGiftAt) {
    return { state, deliveredGifts: [] };
  }

  const giftStep = advanceFounderGiftsState(state.founderGifts, safeNow);
  const openingGift = findOpeningGift(giftStep.state.items);
  const baseInbox = hasInitializedInbox
    ? state.executiveInbox!
    : normalizeExecutiveInboxState(state.executiveInbox, safeNow, openingGift);

  if (giftStep.delivered.length === 0) {
    if (state.founderGifts === giftStep.state && state.executiveInbox === baseInbox) {
      return { state, deliveredGifts: [] };
    }
    return {
      state: {
        ...state,
        founderGifts: giftStep.state,
        executiveInbox: baseInbox,
      },
      deliveredGifts: [],
    };
  }

  const pendingGiftIds = new Set(
    giftStep.state.items.filter((item) => item.status === 'AVAILABLE').map((item) => item.id)
  );
  const dispatchMessages = giftStep.delivered
    .filter((gift) => !baseInbox.messages.some((msg) => msg.relatedGiftId === gift.id && msg.category === 'Gift Dispatch'))
    .map((gift) => createGiftDispatchMessage(gift));

  const nextInbox: ExecutiveInboxState = {
    ...baseInbox,
    messages: pruneInboxMessages([...dispatchMessages, ...baseInbox.messages], pendingGiftIds),
    lastUpdatedAt: safeNow,
  };

  return {
    state: {
      ...state,
      founderGifts: giftStep.state,
      executiveInbox: nextInbox,
    },
    deliveredGifts: giftStep.delivered,
  };
}

function buildAutoReplyBody(contact: ExecutiveContactProfile, subject: string): string {
  switch (contact.id) {
    case 'founder':
      return `Thank you for your note regarding "${subject}". I value hearing from you directly—keep your eye on the vault as new pieces arrive.\n\n${contact.signatureLine}`;
    case 'curator':
      return `Received with thanks. I have logged your note on "${subject}" in the vault ledger and will annotate provenance accordingly on the next dispatch.\n\n${contact.signatureLine}`;
    case 'cfo':
      return `Acknowledged. Treasury has noted your message on "${subject}". Both personal holdings and corporate liquidity remain reconciled and clearly separated.\n\n${contact.signatureLine}`;
    case 'coo':
      return `Thank you for flagging "${subject}". My desk has logged it into the operating review cadence and will monitor execution closely.\n\n${contact.signatureLine}`;
    case 'counsel':
      return `Received. Governance and legal counsel have archived your correspondence on "${subject}" for formal reference.\n\n${contact.signatureLine}`;
    case 'cso':
      return `Appreciated. Strategy has folded your perspective on "${subject}" into our upcoming portfolio allocation briefing.\n\n${contact.signatureLine}`;
    case 'txt-md':
      return `Always good to hear from you regarding "${subject}". Keep compounding your track record—doors open quickly for disciplined operators.\n\n${contact.signatureLine}`;
    case 'txt-hr':
    case 'txt-hr-ops':
      return `Thank you for your correspondence regarding "${subject}". HR has logged your inquiry against your employment file and will respond through official records where policy action is required.\n\n${contact.signatureLine}`;
    case 'txt-ops':
      return `Operations has received your note regarding "${subject}". Any shift or schedule updates remain subject to your assigned corporate calendar and formal confirmation.\n\n${contact.signatureLine}`;
    case 'txt-finance':
      return `Finance has logged your inquiry regarding "${subject}". All payroll records and Personal Savings disbursements remain reconciled against the corporate ledger.\n\n${contact.signatureLine}`;
    case 'txt-mgmt':
      return `Management acknowledges receipt of your note regarding "${subject}". Progression and evaluation records remain governed by verified employment history.\n\n${contact.signatureLine}`;
    case 'txt-comms':
      return `Corporate Communications has logged your note regarding "${subject}". Official policy notices remain available in your Corporate Mail archive.\n\n${contact.signatureLine}`;
    default:
      return `Thank you for writing on "${subject}". I have noted your direction and aligned the executive team accordingly.\n\n${contact.signatureLine}`;
  }
}

export function markExecutiveMessageRead(
  state: GameState,
  messageId: string,
  read: boolean,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, now);
  if (!inbox.messages.some((m) => m.id === messageId)) {
    return { ok: false, message: 'Message not found.', state };
  }
  const nextMessages = inbox.messages.map((m) => (m.id === messageId ? { ...m, read } : m));
  return {
    ok: true,
    message: read ? 'Marked as read.' : 'Marked as unread.',
    state: { ...state, executiveInbox: { ...inbox, messages: nextMessages, lastUpdatedAt: Math.floor(now) } },
  };
}

export function markAllExecutiveMessagesRead(
  state: GameState,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, now);
  const nextMessages = inbox.messages.map((m) => ({ ...m, read: true }));
  return {
    ok: true,
    message: 'All messages marked as read.',
    state: { ...state, executiveInbox: { ...inbox, messages: nextMessages, lastUpdatedAt: Math.floor(now) } },
  };
}

export function toggleExecutiveMessageStar(
  state: GameState,
  messageId: string,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, now);
  const target = inbox.messages.find((m) => m.id === messageId);
  if (!target) {
    return { ok: false, message: 'Message not found.', state };
  }
  const nextStarred = !target.starred;
  const nextMessages = inbox.messages.map((m) => (m.id === messageId ? { ...m, starred: nextStarred } : m));
  return {
    ok: true,
    message: nextStarred ? 'Added to starred.' : 'Removed from starred.',
    state: { ...state, executiveInbox: { ...inbox, messages: nextMessages, lastUpdatedAt: Math.floor(now) } },
  };
}

export function archiveExecutiveMessage(
  state: GameState,
  messageId: string,
  archived: boolean,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, now);
  if (!inbox.messages.some((m) => m.id === messageId)) {
    return { ok: false, message: 'Message not found.', state };
  }
  const nextMessages = inbox.messages.map((m) => (m.id === messageId ? { ...m, archived, read: true } : m));
  return {
    ok: true,
    message: archived ? 'Moved to archive.' : 'Restored to inbox.',
    state: { ...state, executiveInbox: { ...inbox, messages: nextMessages, lastUpdatedAt: Math.floor(now) } },
  };
}

export function deleteExecutiveMessage(
  state: GameState,
  messageId: string,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, now);
  const nextMessages = inbox.messages.filter((m) => m.id !== messageId);
  if (nextMessages.length === inbox.messages.length) {
    return { ok: false, message: 'Message not found.', state };
  }
  return {
    ok: true,
    message: 'Correspondence deleted.',
    state: { ...state, executiveInbox: { ...inbox, messages: nextMessages, lastUpdatedAt: Math.floor(now) } },
  };
}

export function replyToExecutiveMessage(
  state: GameState,
  messageId: string,
  rawBody: string,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const safeNow = Math.floor(now);
  const body = rawBody.trim().slice(0, 2000);
  if (!body) {
    return { ok: false, message: 'Write a message before sending.', state };
  }
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, safeNow);
  const target = inbox.messages.find((m) => m.id === messageId);
  if (!target) {
    return { ok: false, message: 'Message not found.', state };
  }

  const contacts = resolveExecutiveContacts(state);
  const contact = contacts.find((c) => c.id === target.contactId) ?? contacts[0];
  const playerName = state.playerProfile?.displayName?.trim() || 'You';

  const playerReply: ExecutiveMessageReply = {
    id: `reply-p-${safeNow}-${target.replies.length + 1}`,
    sender: 'player',
    senderName: playerName,
    body,
    sentAt: safeNow,
  };

  const executiveReply: ExecutiveMessageReply = {
    id: `reply-c-${safeNow}-${target.replies.length + 2}`,
    sender: 'contact',
    senderName: contact.name,
    body: buildAutoReplyBody(contact, target.subject),
    sentAt: safeNow + 1500,
  };

  const nextMessages = inbox.messages.map((m) =>
    m.id === messageId
      ? {
          ...m,
          read: true,
          preview: makePreview(body),
          replies: [...m.replies, playerReply, executiveReply].slice(-40),
        }
      : m
  );

  return {
    ok: true,
    message: `Reply delivered to ${contact.name}.`,
    state: {
      ...state,
      executiveInbox: {
        ...inbox,
        messages: nextMessages,
        lastUpdatedAt: safeNow,
      },
    },
  };
}

export function composeExecutiveMessage(
  state: GameState,
  contactId: string,
  rawSubject: string,
  rawBody: string,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const safeNow = Math.floor(now);
  const subject = rawSubject.trim().slice(0, 140);
  const body = rawBody.trim().slice(0, 2000);
  if (!subject || !body) {
    return { ok: false, message: 'Subject and message body are required.', state };
  }
  const contacts = resolveExecutiveContacts(state);
  const contact = contacts.find((c) => c.id === contactId);
  if (!contact) {
    return { ok: false, message: 'Selected contact could not be found.', state };
  }

  const inbox = normalizeExecutiveInboxState(state.executiveInbox, safeNow);
  const playerName = state.playerProfile?.displayName?.trim() || 'You';
  const msgId = `msg-out-${safeNow}-${inbox.messages.length + 1}`;
  const category: ExecutiveMessageCategory =
    contact.id === 'founder' ? 'Founder'
      : contact.id === 'cfo' ? 'Treasury'
      : contact.id === 'coo' || contact.id === 'txt-ops' ? 'Operations'
      : contact.id === 'txt-md' ? 'Career'
      : contact.id === 'txt-hr' ? 'Human Resources'
      : contact.id === 'txt-hr-ops' ? 'HR Operations'
      : contact.id === 'txt-finance' ? 'Finance'
      : contact.id === 'txt-mgmt' ? 'Management'
      : contact.id === 'txt-comms' ? 'Corporate Communications'
      : 'Executive';

  const newMessage: ExecutiveMessage = {
    id: msgId,
    contactId: contact.id,
    senderName: contact.name,
    senderRole: contact.role,
    senderOrg: contact.organization,
    recipientName: contact.name,
    subject,
    preview: makePreview(body),
    body: `Direct correspondence opened with ${contact.name} (${contact.role}).`,
    category,
    sentAt: safeNow,
    read: true,
    starred: false,
    archived: false,
    folder: 'sent',
    replies: [
      {
        id: `reply-p-${safeNow}-1`,
        sender: 'player',
        senderName: playerName,
        body,
        sentAt: safeNow,
      },
      {
        id: `reply-c-${safeNow}-2`,
        sender: 'contact',
        senderName: contact.name,
        body: buildAutoReplyBody(contact, subject),
        sentAt: safeNow + 1500,
      },
    ],
  };

  return {
    ok: true,
    createdMessageId: msgId,
    message: `Dispatch sent to ${contact.name}.`,
    state: {
      ...state,
      executiveInbox: {
        ...inbox,
        messages: [newMessage, ...inbox.messages].slice(0, MAX_EXECUTIVE_MESSAGES),
        lastUpdatedAt: safeNow,
      },
    },
  };
}

export function saveExecutiveDraft(
  state: GameState,
  draftInput: { id?: string; contactId: string; subject: string; body: string },
  now: number = Date.now()
): ExecutiveInboxActionResult & { draftId?: string } {
  const safeNow = Math.floor(now);
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, safeNow);
  const contactId = draftInput.contactId?.trim() || 'txt-hr';
  const subject = draftInput.subject.slice(0, 140);
  const body = draftInput.body.slice(0, 2000);
  if (!subject.trim() && !body.trim()) {
    return { ok: false, message: 'Enter a subject or message before saving a draft.', state };
  }
  const existingDrafts = inbox.drafts ?? [];
  const draftId = draftInput.id?.trim() || `draft-${safeNow}-${existingDrafts.length + 1}`;
  const updated: ExecutiveMailDraft = {
    id: draftId,
    contactId,
    subject,
    body,
    updatedAt: safeNow,
  };
  const nextDrafts = [updated, ...existingDrafts.filter((d) => d.id !== draftId)]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_EXECUTIVE_DRAFTS);

  return {
    ok: true,
    draftId,
    message: 'Draft saved.',
    state: {
      ...state,
      executiveInbox: {
        ...inbox,
        drafts: nextDrafts,
        lastUpdatedAt: safeNow,
      },
    },
  };
}

export function deleteExecutiveDraft(
  state: GameState,
  draftId: string,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const safeNow = Math.floor(now);
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, safeNow);
  const existingDrafts = inbox.drafts ?? [];
  const nextDrafts = existingDrafts.filter((d) => d.id !== draftId);
  if (nextDrafts.length === existingDrafts.length) {
    return { ok: false, message: 'Draft not found.', state };
  }
  return {
    ok: true,
    message: 'Draft deleted.',
    state: {
      ...state,
      executiveInbox: {
        ...inbox,
        drafts: nextDrafts,
        lastUpdatedAt: safeNow,
      },
    },
  };
}

export function sendExecutiveDraft(
  state: GameState,
  draftId: string,
  now: number = Date.now()
): ExecutiveInboxActionResult {
  const safeNow = Math.floor(now);
  const inbox = normalizeExecutiveInboxState(state.executiveInbox, safeNow);
  const draft = (inbox.drafts ?? []).find((d) => d.id === draftId);
  if (!draft) {
    return { ok: false, message: 'Draft not found.', state };
  }
  const sent = composeExecutiveMessage(state, draft.contactId, draft.subject, draft.body, safeNow);
  if (!sent.ok) return sent;
  const sentInbox = normalizeExecutiveInboxState(sent.state.executiveInbox, safeNow);
  return {
    ...sent,
    state: {
      ...sent.state,
      executiveInbox: {
        ...sentInbox,
        drafts: (sentInbox.drafts ?? []).filter((d) => d.id !== draftId),
        lastUpdatedAt: safeNow,
      },
    },
  };
}

export interface CorporateLifecycleEmailInput {
  eventKey: string;
  contactId: 'txt-hr' | 'txt-hr-ops' | 'txt-ops' | 'txt-finance' | 'txt-mgmt' | 'txt-comms';
  category: ExecutiveMessageCategory;
  subject: string;
  body: string;
  recipientName: string;
  sentAtUtc: number;
  entityRef?: string;
  attachments?: ExecutiveMessageAttachment[];
  actionType?: ExecutiveMessage['actionType'];
  starred?: boolean;
}

function makeStableEmailId(eventKey: string): string {
  return `msg-txt-${eventKey.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 120)}`;
}

/**
 * Deterministic, idempotent corporate email dispatcher.
 * Deduplicates strictly by eventKey and stable message ID so reload/re-execution
 * never creates duplicate official HR/Operations/Finance records.
 */
export function dispatchCorporateLifecycleEmail(
  inbox: ExecutiveInboxState | undefined,
  input: CorporateLifecycleEmailInput,
  now: number = Date.now()
): { inbox: ExecutiveInboxState; dispatched: boolean; messageId: string } {
  const safeNow = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
  const baseInbox = normalizeExecutiveInboxState(inbox, safeNow);
  const messageId = makeStableEmailId(input.eventKey);
  const existing = baseInbox.messages.find(
    (m) => m.eventKey === input.eventKey || m.id === messageId
  );
  if (existing) {
    return { inbox: baseInbox, dispatched: false, messageId: existing.id };
  }

  const contact = DEFAULT_EXECUTIVE_CONTACTS.find((c) => c.id === input.contactId)
    ?? DEFAULT_EXECUTIVE_CONTACTS.find((c) => c.id === 'txt-hr')!;
  const sentAt = Number.isFinite(input.sentAtUtc) && input.sentAtUtc > 0
    ? Math.floor(input.sentAtUtc)
    : safeNow;

  const message: ExecutiveMessage = {
    id: messageId,
    contactId: contact.id,
    senderName: contact.name,
    senderRole: contact.role,
    senderOrg: contact.organization,
    recipientName: input.recipientName,
    subject: input.subject.slice(0, 140),
    preview: makePreview(input.body),
    body: input.body.slice(0, 4000),
    category: input.category,
    sentAt,
    read: false,
    starred: Boolean(input.starred),
    archived: false,
    folder: 'inbox',
    eventKey: input.eventKey,
    ...(input.entityRef ? { entityRef: input.entityRef } : {}),
    ...(input.attachments && input.attachments.length > 0 ? { attachments: input.attachments } : {}),
    ...(input.actionType ? { actionType: input.actionType } : {}),
    replies: [],
  };

  return {
    inbox: {
      ...baseInbox,
      messages: pruneInboxMessages([message, ...baseInbox.messages]),
      lastUpdatedAt: safeNow,
    },
    dispatched: true,
    messageId,
  };
}

function formatUtcDateTime(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function buildOfferCreatedEmail(params: {
  employmentId: string;
  offerReferenceNumber: string;
  offerVersion: string;
  recipientName: string;
  positionTitle: string;
  departmentName: string;
  issuedAtUtc: number;
  shiftWindowLabel: string;
  timeZone: string;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:employment:${params.employmentId}:offer-created:${params.offerVersion}`;
  return {
    eventKey,
    contactId: 'txt-hr',
    category: 'Human Resources',
    recipientName: params.recipientName,
    subject: 'Official Offer of Appointment — TWENTY 8 (TXT)',
    starred: true,
    sentAtUtc: params.issuedAtUtc,
    entityRef: params.offerReferenceNumber,
    actionType: 'OPEN_EMPLOYMENT_OFFER',
    attachments: [
      {
        id: `att-${params.offerReferenceNumber}-${params.offerVersion}`,
        documentId: params.offerReferenceNumber,
        documentType: 'EMPLOYMENT_OFFER',
        title: `Official Offer of Appointment (${params.offerVersion})`,
        version: params.offerVersion,
        issuedAtUtc: params.issuedAtUtc,
        immutable: true,
        referenceNumber: params.offerReferenceNumber,
        summarySnapshot: `${params.positionTitle} · ${params.departmentName} · Standard window ${params.shiftWindowLabel} (${params.timeZone}). Reading this message does not accept the offer.`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `We are pleased to extend an official offer of appointment for the position of ${params.positionTitle} in the ${params.departmentName} Department at TWENTY 8 (TXT).`,
      '',
      `Offer Reference: ${params.offerReferenceNumber}`,
      `Document Version: ${params.offerVersion}`,
      `Issued At: ${formatUtcDateTime(params.issuedAtUtc)}`,
      `Standard Clock-In Window: ${params.shiftWindowLabel} (${params.timeZone})`,
      '',
      `This letter is delivered for your formal review. Opening or reading this message does not constitute acceptance of employment. No salary, bonus, or payout is issued upon receipt or acceptance of an offer.`,
      '',
      `To review the full terms and make a formal acceptance decision, please use the "Review Employment Offer" action attached to this notice.`,
      '',
      `Sincerely,`,
      `Human Resources — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildOfferAcceptedEmail(params: {
  employmentId: string;
  employeeId: string;
  offerReferenceNumber: string;
  offerVersion: string;
  recipientName: string;
  positionTitle: string;
  level: number;
  departmentName: string;
  effectiveDateIso: string;
  acceptedAtUtc: number;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:employment:${params.employmentId}:offer-accepted`;
  return {
    eventKey,
    contactId: 'txt-hr-ops',
    category: 'HR Operations',
    recipientName: params.recipientName,
    subject: 'Employment Offer Accepted — Appointment Confirmation',
    starred: true,
    sentAtUtc: params.acceptedAtUtc,
    entityRef: params.employeeId,
    actionType: 'OPEN_CAREER_CONTRACT',
    attachments: [
      {
        id: `att-conf-${params.employeeId}`,
        documentId: `CONF-${params.employeeId}`,
        documentType: 'EMPLOYMENT_CONFIRMATION',
        title: 'Employment Acceptance Confirmation',
        version: params.offerVersion,
        issuedAtUtc: params.acceptedAtUtc,
        immutable: true,
        referenceNumber: `CONF-${params.employeeId}`,
        summarySnapshot: `Employee ID ${params.employeeId} · ${params.positionTitle} (Level ${params.level}) · Effective ${params.effectiveDateIso} · Offer ${params.offerReferenceNumber}.`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Your formal acceptance of the TWENTY 8 (TXT) Offer of Appointment has been recorded.`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Position: ${params.positionTitle}`,
      `Grade / Level: Level ${params.level}`,
      `Department: ${params.departmentName}`,
      `Employment Effective Date: ${params.effectiveDateIso}`,
      `Acceptance Timestamp: ${formatUtcDateTime(params.acceptedAtUtc)}`,
      `Employment Status: ACTIVE EMPLOYEE`,
      `Offer Reference: ${params.offerReferenceNumber} (${params.offerVersion})`,
      '',
      `Offer acceptance is recorded separately from onboarding, first shift attendance, and payroll disbursement. No compensation is credited upon acceptance; all earned pay is administered strictly after completed shifts and payroll approval.`,
      '',
      `Regards,`,
      `HR Operations — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildOnboardingScheduledEmail(params: {
  employmentId: string;
  eventId: string;
  employeeId: string;
  recipientName: string;
  scheduledDateIso: string;
  scheduledStartTime: string;
  scheduledEndTime: string;
  timeZone: string;
  issuedAtUtc: number;
  acceptedOnHolidayNote?: string;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:employment:${params.employmentId}:onboarding:${params.eventId}`;
  return {
    eventKey,
    contactId: 'txt-hr',
    category: 'Human Resources',
    recipientName: params.recipientName,
    subject: 'Employee Onboarding Scheduled — TWENTY 8',
    sentAtUtc: params.issuedAtUtc,
    entityRef: params.eventId,
    actionType: 'OPEN_CAREER_CONTRACT',
    attachments: [
      {
        id: `att-onb-${params.eventId}`,
        documentId: params.eventId,
        documentType: 'ONBOARDING_SCHEDULE',
        title: 'Onboarding Session Schedule',
        version: 'v1.0',
        issuedAtUtc: params.issuedAtUtc,
        immutable: true,
        referenceNumber: params.eventId,
        summarySnapshot: `${params.scheduledDateIso} · ${params.scheduledStartTime}–${params.scheduledEndTime} (${params.timeZone}).`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Your official onboarding orientation with TWENTY 8 (TXT) has been scheduled on the next eligible corporate working day:`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Calendar Event ID: ${params.eventId}`,
      `Scheduled Date: ${params.scheduledDateIso}`,
      `Session Window: ${params.scheduledStartTime} – ${params.scheduledEndTime}`,
      `Corporate Timezone: ${params.timeZone}`,
      ...(params.acceptedOnHolidayNote ? ['', params.acceptedOnHolidayNote] : []),
      '',
      `Please review your Contract & Roster details prior to orientation.`,
      '',
      `Sincerely,`,
      `Human Resources — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildFirstShiftScheduledEmail(params: {
  employmentId: string;
  shiftId: string;
  employeeId: string;
  recipientName: string;
  shiftDateIso: string;
  windowLabel: string;
  shiftEndTime: string;
  timeZone: string;
  supervisorName: string;
  issuedAtUtc: number;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:employment:${params.employmentId}:first-shift:${params.shiftId}`;
  return {
    eventKey,
    contactId: 'txt-ops',
    category: 'Operations',
    recipientName: params.recipientName,
    subject: 'First Shift Assignment — Operations',
    sentAtUtc: params.issuedAtUtc,
    entityRef: params.shiftId,
    actionType: 'OPEN_CAREER_FLOOR',
    attachments: [
      {
        id: `att-fs-${params.shiftId}`,
        documentId: params.shiftId,
        documentType: 'FIRST_SHIFT_NOTICE',
        title: 'First Shift Roster Notice',
        version: 'v1.0',
        issuedAtUtc: params.issuedAtUtc,
        immutable: true,
        referenceNumber: params.shiftId,
        summarySnapshot: `${params.shiftDateIso} · Clock-in window ${params.windowLabel} · Ends ${params.shiftEndTime} (${params.timeZone}).`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Your first eligible scheduled shift with TWENTY 8 (TXT) Operations has been assigned:`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Shift Reference: ${params.shiftId}`,
      `Scheduled Date: ${params.shiftDateIso}`,
      `Clock-In Window: ${params.windowLabel}`,
      `Scheduled Shift End: ${params.shiftEndTime} (8h work + 30m rest break)`,
      `Corporate Timezone: ${params.timeZone}`,
      `Reporting Supervisor: ${params.supervisorName}`,
      '',
      `Clock-in is permitted strictly inside the contracted clock-in window unless backed by a formal Authorized Off-Schedule Assignment.`,
      '',
      `Regards,`,
      `Operations — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildPayrollProcessedEmail(params: {
  payrollEntryId: string;
  employeeId: string;
  recipientName: string;
  periodLabel: string;
  grossFormatted: string;
  deductionsFormatted: string;
  netFormatted: string;
  disbursedAtUtc: number;
  financialTransactionId?: string;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:payroll:${params.payrollEntryId}:processed`;
  return {
    eventKey,
    contactId: 'txt-finance',
    category: 'Finance',
    recipientName: params.recipientName,
    subject: `Payroll Disbursed — ${params.periodLabel}`,
    sentAtUtc: params.disbursedAtUtc,
    entityRef: params.payrollEntryId,
    actionType: 'OPEN_CAREER_CONTRACT',
    attachments: [
      {
        id: `att-pay-${params.payrollEntryId}`,
        documentId: params.payrollEntryId,
        documentType: 'PAYSLIP',
        title: `Payslip Statement (${params.periodLabel})`,
        version: 'v1.0',
        issuedAtUtc: params.disbursedAtUtc,
        immutable: true,
        referenceNumber: params.financialTransactionId || params.payrollEntryId,
        summarySnapshot: `Gross ${params.grossFormatted} · Deductions ${params.deductionsFormatted} · Net disbursed ${params.netFormatted}.`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Approved payroll compensation has been processed and disbursed to your Personal Savings account.`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Payroll Entry ID: ${params.payrollEntryId}`,
      `Reference Period: ${params.periodLabel}`,
      `Gross Earned: ${params.grossFormatted}`,
      `Modeled Deductions: ${params.deductionsFormatted}`,
      `Net Disbursed: ${params.netFormatted}`,
      ...(params.financialTransactionId ? [`Ledger Transaction ID: ${params.financialTransactionId}`] : []),
      `Disbursed At: ${formatUtcDateTime(params.disbursedAtUtc)}`,
      '',
      `These funds are held strictly in your Personal Savings ledger, separate from corporate operating accounts.`,
      '',
      `Regards,`,
      `Finance — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildLeaveDecisionEmail(params: {
  leaveRequestId: string;
  employeeId: string;
  recipientName: string;
  leaveTypeLabel: string;
  decision: 'APPROVED' | 'REJECTED';
  days: number;
  reason?: string;
  decidedAtUtc: number;
}): CorporateLifecycleEmailInput {
  const decisionSlug = params.decision === 'APPROVED' ? 'approved' : 'rejected';
  const eventKey = `txt:leave:${params.leaveRequestId}:${decisionSlug}`;
  return {
    eventKey,
    contactId: 'txt-hr-ops',
    category: 'HR Operations',
    recipientName: params.recipientName,
    subject: `Leave Request ${params.decision === 'APPROVED' ? 'Approved' : 'Declined'} — ${params.leaveTypeLabel}`,
    sentAtUtc: params.decidedAtUtc,
    entityRef: params.leaveRequestId,
    actionType: 'OPEN_CAREER_LEAVE',
    attachments: [
      {
        id: `att-leave-${params.leaveRequestId}-${decisionSlug}`,
        documentId: params.leaveRequestId,
        documentType: 'LEAVE_DECISION',
        title: `Leave Determination (${params.decision})`,
        version: 'v1.0',
        issuedAtUtc: params.decidedAtUtc,
        immutable: true,
        referenceNumber: params.leaveRequestId,
        summarySnapshot: `${params.leaveTypeLabel} · ${params.days} day(s) · Status: ${params.decision}.`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Your leave request has been reviewed by HR Operations.`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Request Reference: ${params.leaveRequestId}`,
      `Leave Type: ${params.leaveTypeLabel}`,
      `Duration: ${params.days} day(s)`,
      `Decision: ${params.decision}`,
      `Recorded At: ${formatUtcDateTime(params.decidedAtUtc)}`,
      ...(params.reason ? [`Notes: ${params.reason}`] : []),
      '',
      `Regards,`,
      `HR Operations — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildShiftNoticeEmail(params: {
  shiftKey: string;
  action: 'RESCHEDULED' | 'CANCELLED';
  employeeId: string;
  recipientName: string;
  previousWindow: string;
  newWindow: string;
  effectiveDateIso: string;
  timeZone: string;
  issuedAtUtc: number;
}): CorporateLifecycleEmailInput {
  const slug = params.action === 'RESCHEDULED' ? 'rescheduled' : 'cancelled';
  const eventKey = `txt:shift:${params.shiftKey}:${slug}`;
  return {
    eventKey,
    contactId: 'txt-ops',
    category: 'Operations',
    recipientName: params.recipientName,
    subject: `Shift ${params.action === 'RESCHEDULED' ? 'Rescheduled' : 'Cancelled'} — Operations Notice`,
    sentAtUtc: params.issuedAtUtc,
    entityRef: params.shiftKey,
    actionType: 'OPEN_CAREER_CONTRACT',
    attachments: [
      {
        id: `att-shift-${params.shiftKey}-${slug}`,
        documentId: params.shiftKey,
        documentType: 'SHIFT_NOTICE',
        title: `Shift Notice (${params.action})`,
        version: 'v1.0',
        issuedAtUtc: params.issuedAtUtc,
        immutable: true,
        referenceNumber: params.shiftKey,
        summarySnapshot: `Effective ${params.effectiveDateIso}: ${params.previousWindow} -> ${params.newWindow} (${params.timeZone}).`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Operations has updated your contracted shift schedule.`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Notice Reference: ${params.shiftKey}`,
      `Status: ${params.action}`,
      `Previous Window: ${params.previousWindow}`,
      `Updated Window: ${params.newWindow}`,
      `Effective Date: ${params.effectiveDateIso} (${params.timeZone})`,
      '',
      `Regards,`,
      `Operations — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildPromotionApprovedEmail(params: {
  employeeId: string;
  recipientName: string;
  newLevel: number;
  newTitle: string;
  approvedAtUtc: number;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:promotion:${params.employeeId}:level-${params.newLevel}`;
  return {
    eventKey,
    contactId: 'txt-mgmt',
    category: 'Management',
    recipientName: params.recipientName,
    subject: `Promotion Approved — ${params.newTitle} (Level ${params.newLevel})`,
    starred: true,
    sentAtUtc: params.approvedAtUtc,
    entityRef: `PROMO-${params.employeeId}-L${params.newLevel}`,
    actionType: 'OPEN_CAREER_FLOOR',
    attachments: [
      {
        id: `att-promo-${params.employeeId}-l${params.newLevel}`,
        documentId: `PROMO-${params.employeeId}-L${params.newLevel}`,
        documentType: 'PROMOTION_LETTER',
        title: `Promotion Letter — Level ${params.newLevel}`,
        version: 'v1.0',
        issuedAtUtc: params.approvedAtUtc,
        immutable: true,
        referenceNumber: `PROMO-${params.employeeId}-L${params.newLevel}`,
        summarySnapshot: `Promoted to ${params.newTitle} (Level ${params.newLevel}).`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Congratulations. Based on your verified shift record and accumulated experience, TWENTY 8 Management has approved your promotion.`,
      '',
      `Employee ID: ${params.employeeId}`,
      `New Position: ${params.newTitle}`,
      `New Grade: Level ${params.newLevel}`,
      `Effective Timestamp: ${formatUtcDateTime(params.approvedAtUtc)}`,
      '',
      `Regards,`,
      `Management — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildPerformanceReviewScheduledEmail(params: {
  reviewId: string;
  employeeId: string;
  recipientName: string;
  scheduledDateIso: string;
  timeZone: string;
  reviewerName: string;
  issuedAtUtc: number;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:review:${params.reviewId}:scheduled`;
  return {
    eventKey,
    contactId: 'txt-mgmt',
    category: 'Management',
    recipientName: params.recipientName,
    subject: 'Performance Review Scheduled — TWENTY 8',
    sentAtUtc: params.issuedAtUtc,
    entityRef: params.reviewId,
    actionType: 'OPEN_CAREER_FLOOR',
    attachments: [
      {
        id: `att-rev-${params.reviewId}`,
        documentId: params.reviewId,
        documentType: 'PERFORMANCE_EVALUATION',
        title: 'Performance Evaluation Schedule',
        version: 'v1.0',
        issuedAtUtc: params.issuedAtUtc,
        immutable: true,
        referenceNumber: params.reviewId,
        summarySnapshot: `Scheduled ${params.scheduledDateIso} (${params.timeZone}) with ${params.reviewerName}.`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `Your performance evaluation session has been scheduled.`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Review Reference: ${params.reviewId}`,
      `Scheduled Date: ${params.scheduledDateIso} (${params.timeZone})`,
      `Reviewer: ${params.reviewerName}`,
      '',
      `Regards,`,
      `Management — TWENTY 8`,
    ].join('\n'),
  };
}

export function buildResignationConfirmedEmail(params: {
  employeeId: string;
  recipientName: string;
  resignedAtUtc: number;
  lastPositionTitle: string;
  completedShifts: number;
}): CorporateLifecycleEmailInput {
  const eventKey = `txt:employment:${params.employeeId}:resignation-confirmed:${params.resignedAtUtc}`;
  return {
    eventKey,
    contactId: 'txt-hr-ops',
    category: 'HR Operations',
    recipientName: params.recipientName,
    subject: 'Resignation Confirmed — Separation Record',
    sentAtUtc: params.resignedAtUtc,
    entityRef: params.employeeId,
    actionType: 'OPEN_CAREER_CONTRACT',
    attachments: [
      {
        id: `att-resign-${params.employeeId}-${params.resignedAtUtc}`,
        documentId: `SEP-${params.employeeId}`,
        documentType: 'RESIGNATION_CONFIRMATION',
        title: 'Official Resignation Confirmation',
        version: 'v1.0',
        issuedAtUtc: params.resignedAtUtc,
        immutable: true,
        referenceNumber: `SEP-${params.employeeId}`,
        summarySnapshot: `Final role ${params.lastPositionTitle} · ${params.completedShifts} completed shift(s).`,
      },
    ],
    body: [
      `Dear ${params.recipientName},`,
      '',
      `This confirms that your resignation from TWENTY 8 (TXT) has been formally recorded.`,
      '',
      `Employee ID: ${params.employeeId}`,
      `Final Position: ${params.lastPositionTitle}`,
      `Completed Shifts Recorded: ${params.completedShifts}`,
      `Effective Separation Timestamp: ${formatUtcDateTime(params.resignedAtUtc)}`,
      '',
      `Your previously disbursed Personal Savings remain completely separate and unaffected.`,
      '',
      `Regards,`,
      `HR Operations — TWENTY 8`,
    ].join('\n'),
  };
}
