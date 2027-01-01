import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCheck,
  Gift,
  Mail,
  MailOpen,
  PenSquare,
  Search,
  Send,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  getUnreadExecutiveMessageCount,
  resolveExecutiveContacts,
  type ExecutiveContactProfile,
} from '../engine/executiveInbox';
import { getAvailableFounderGifts } from '../engine/founderGifts';
import type {
  ExecutiveMailDraft,
  ExecutiveMessage,
  ExecutiveMessageCategory,
  GameState,
  NavTab,
} from '../engine/types';
import { getFounderGiftImage } from './founderGiftVisuals';
import { LuxuryButton } from './ui/LuxuryButton';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface ExecutiveInboxViewProps {
  state: GameState;
  focusedMessageId?: string | null;
  onMarkRead: (messageId: string, read: boolean) => void;
  onMarkAllRead: () => void;
  onToggleStar: (messageId: string) => void;
  onArchive: (messageId: string, archived: boolean) => void;
  onDelete: (messageId: string) => void;
  onReply: (messageId: string, body: string) => void;
  onCompose: (contactId: string, subject: string, body: string) => void;
  onSaveDraft?: (draft: { id?: string; contactId: string; subject: string; body: string }) => void;
  onDeleteDraft?: (draftId: string) => void;
  onSendDraft?: (draftId: string) => void;
  onOpenEmploymentOffer?: () => void;
  onOpenCareerSection?: (tab: 'floor' | 'contract' | 'leave-overtime') => void;
  onRedeemGift: (giftId: string) => void;
  onOpenGiftInVault: (giftId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

type InboxSection = 'inbox' | 'sent' | 'drafts' | 'contacts' | 'archive';
type MailFilter = 'ALL' | 'UNREAD' | 'STARRED' | ExecutiveMessageCategory;

const MAIL_FILTERS: readonly MailFilter[] = [
  'ALL',
  'UNREAD',
  'STARRED',
  'Human Resources',
  'HR Operations',
  'Operations',
  'Finance',
  'Management',
  'Corporate Communications',
  'Founder',
  'Gift Dispatch',
  'Executive',
  'Treasury',
  'Career',
];

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  try {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Earlier';
  }
}

function formatFullDateTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recent';
  }
}

function formatUsd(value: number): string {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

function MonogramSeal({
  monogram,
  principal = false,
  size = 'md',
}: {
  monogram: string;
  principal?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dimensions =
    size === 'sm' ? 'h-9 w-9 text-xs' : size === 'lg' ? 'h-12 w-12 text-sm sm:h-14 sm:w-14 sm:text-base' : 'h-10 w-10 text-xs sm:h-11 sm:w-11';
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full border tracking-wider ${dimensions} ${
        principal
          ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-gold-bright)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-primary)]'
      }`}
      style={{ fontFamily: 'var(--font-display)' }}
      aria-hidden="true"
    >
      {monogram}
    </div>
  );
}

export function ExecutiveInboxView({
  state,
  focusedMessageId,
  onMarkRead,
  onMarkAllRead,
  onToggleStar,
  onArchive,
  onDelete,
  onReply,
  onCompose,
  onSaveDraft,
  onDeleteDraft,
  onSendDraft,
  onOpenEmploymentOffer,
  onOpenCareerSection,
  onRedeemGift,
  onOpenGiftInVault,
  onNavigate,
}: ExecutiveInboxViewProps) {
  const [section, setSection] = useState<InboxSection>('inbox');
  const [mailFilter, setMailFilter] = useState<MailFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(focusedMessageId ?? null);
  const [mobileShowReader, setMobileShowReader] = useState(Boolean(focusedMessageId));
  const [mobileShowContactDossier, setMobileShowContactDossier] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [selectedContactId, setSelectedContactId] = useState<string>('founder');
  const [composeOpen, setComposeOpen] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | undefined>(undefined);
  const [composeContactId, setComposeContactId] = useState<string>('founder');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');

  const contacts = useMemo(() => resolveExecutiveContacts(state), [state.organization]);
  const allMessages = useMemo(
    () => state.executiveInbox?.messages ?? [],
    [state.executiveInbox?.messages]
  );
  const allDrafts = useMemo(
    () => state.executiveInbox?.drafts ?? [],
    [state.executiveInbox?.drafts]
  );
  const unreadCount = getUnreadExecutiveMessageCount(state.executiveInbox);
  const availableGiftsCount = getAvailableFounderGifts(state.founderGifts).length;

  useEffect(() => {
    if (!focusedMessageId) return;
    const match = allMessages.find((msg) => msg.id === focusedMessageId);
    if (!match) return;
    setSection(match.archived ? 'archive' : 'inbox');
    setMailFilter('ALL');
    setSearchQuery('');
    setSelectedMessageId(match.id);
    setMobileShowReader(true);
    if (!match.read) onMarkRead(match.id, true);
  }, [focusedMessageId, allMessages, onMarkRead]);

  useEffect(() => {
    if (!composeOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setComposeOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composeOpen]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMessages.filter((msg) => {
      if (section === 'archive') {
        if (!msg.archived) return false;
      } else if (section === 'sent') {
        if (msg.archived || msg.folder !== 'sent') return false;
      } else {
        if (msg.archived || msg.folder === 'sent') return false;
      }
      if (section === 'inbox') {
        if (mailFilter === 'UNREAD' && msg.read) return false;
        if (mailFilter === 'STARRED' && !msg.starred) return false;
        if (
          mailFilter !== 'ALL' &&
          mailFilter !== 'UNREAD' &&
          mailFilter !== 'STARRED' &&
          msg.category !== mailFilter
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        msg.subject.toLowerCase().includes(q) ||
        msg.senderName.toLowerCase().includes(q) ||
        msg.senderRole.toLowerCase().includes(q) ||
        msg.body.toLowerCase().includes(q) ||
        (msg.eventKey?.toLowerCase().includes(q) ?? false) ||
        (msg.entityRef?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allMessages, mailFilter, searchQuery, section]);

  const activeMessage: ExecutiveMessage | null = useMemo(() => {
    if (selectedMessageId) {
      const exact = filteredMessages.find((m) => m.id === selectedMessageId);
      if (exact) return exact;
    }
    return filteredMessages[0] ?? null;
  }, [filteredMessages, selectedMessageId]);

  const linkedGift = useMemo(() => {
    if (!activeMessage?.relatedGiftId) return null;
    return state.founderGifts?.items.find((g) => g.id === activeMessage.relatedGiftId) ?? null;
  }, [activeMessage?.relatedGiftId, state.founderGifts?.items]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.organization.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q)
    );
  }, [contacts, searchQuery]);

  const activeContact: ExecutiveContactProfile =
    contacts.find((c) => c.id === selectedContactId) ?? contacts[0];

  const contactMessages = useMemo(
    () => allMessages.filter((m) => m.contactId === activeContact.id),
    [allMessages, activeContact.id]
  );

  const handleSelectMessage = (msg: ExecutiveMessage) => {
    setSelectedMessageId(msg.id);
    setMobileShowReader(true);
    setReplyDraft('');
    if (!msg.read) {
      onMarkRead(msg.id, true);
    }
  };

  const handleOpenComposeFor = (contactId: string, draft?: ExecutiveMailDraft) => {
    setEditingDraftId(draft?.id);
    setComposeContactId(draft?.contactId ?? contactId);
    setComposeSubject(draft?.subject ?? '');
    setComposeBody(draft?.body ?? '');
    setComposeOpen(true);
  };

  const handleSendReply = () => {
    if (!activeMessage || !replyDraft.trim()) return;
    onReply(activeMessage.id, replyDraft);
    setReplyDraft('');
  };

  const handleSaveDraft = () => {
    if (!onSaveDraft) return;
    if (!composeSubject.trim() && !composeBody.trim()) return;
    onSaveDraft({
      id: editingDraftId,
      contactId: composeContactId,
      subject: composeSubject,
      body: composeBody,
    });
    setComposeOpen(false);
    setEditingDraftId(undefined);
    setComposeSubject('');
    setComposeBody('');
    setSection('drafts');
  };

  const handleSendCompose = () => {
    if (!composeSubject.trim() || !composeBody.trim()) return;
    if (editingDraftId && onSendDraft && onSaveDraft) {
      onSaveDraft({
        id: editingDraftId,
        contactId: composeContactId,
        subject: composeSubject,
        body: composeBody,
      });
      onSendDraft(editingDraftId);
    } else {
      onCompose(composeContactId, composeSubject, composeBody);
    }
    setComposeOpen(false);
    setEditingDraftId(undefined);
    setComposeSubject('');
    setComposeBody('');
    setSection('sent');
    setMailFilter('ALL');
  };

  const hideMobileChromeForDetail =
    (section !== 'contacts' && mobileShowReader) ||
    (section === 'contacts' && mobileShowContactDossier);

  return (
    <div className="mx-auto w-full max-w-[1260px] space-y-4 pb-6 sm:space-y-5">
      {/* Header (collapses cleanly on mobile when inspecting a letter/contact dossier) */}
      <LuxuryGlassCard
        as="header"
        variant="obsidian"
        className={`relative overflow-hidden border-[var(--border-gold)] ${hideMobileChromeForDetail ? 'hidden lg:block' : 'block'}`}
        contentClassName="p-3.5 sm:p-5"
      >
        <img
          src={VISUAL_ASSETS.inboxCorrespondenceStudy}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[72%_52%] opacity-78"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.74) 50%, rgba(0,0,0,0.30) 100%), linear-gradient(180deg, rgba(0,0,0,0.16) 0%, rgba(0,0,0,0.82) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-[#D4AF37]/55 via-[#E8C875]/22 to-transparent"
        />
        <div className="relative flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
              Direct Correspondence Desk
            </p>
            <h1
              className="text-2xl font-medium tracking-wide text-[var(--accent-champagne)] [text-wrap:balance] sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Executive Mail
            </h1>
            <p className="hidden max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:block sm:text-sm">
              Private correspondence with the Founder, Group CEO, executive officers, and advisors—synchronized with every arrival in your Gift Vault.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 shrink-0 sm:flex sm:items-center">
            <LuxuryButton
              type="button"
              variant="obsidian"
              size="sm"
              onClick={() => onNavigate('gifts')}
              className="w-full sm:w-auto"
            >
              <Gift className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Gift Vault</span>
              {availableGiftsCount > 0 && (
                <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">({availableGiftsCount})</span>
              )}
            </LuxuryButton>

            <LuxuryButton
              type="button"
              variant="gold"
              size="sm"
              onClick={() => handleOpenComposeFor(section === 'contacts' ? activeContact.id : 'founder')}
              className="w-full sm:w-auto"
            >
              <PenSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Compose</span>
            </LuxuryButton>
          </div>
        </div>

        {/* Section Switch & Search */}
        <div className="relative mt-3.5 flex flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1 sm:w-auto sm:items-center">
            {([
              { id: 'inbox', label: unreadCount > 0 ? `Inbox (${unreadCount})` : 'Inbox', shortLabel: unreadCount > 0 ? `Inbox (${unreadCount})` : 'Inbox', icon: Mail },
              { id: 'sent', label: 'Sent', shortLabel: 'Sent', icon: Send },
              { id: 'drafts', label: allDrafts.length > 0 ? `Drafts (${allDrafts.length})` : 'Drafts', shortLabel: allDrafts.length > 0 ? `Drafts (${allDrafts.length})` : 'Drafts', icon: PenSquare },
              { id: 'contacts', label: `Contacts (${contacts.length})`, shortLabel: 'Contacts', icon: Users },
              { id: 'archive', label: 'Archive', shortLabel: 'Archive', icon: Archive },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSection(tab.id);
                    setMobileShowReader(false);
                    setMobileShowContactDossier(false);
                  }}
                  className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:px-3 ${
                    active
                      ? 'border border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-champagne)]'
                      : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={section === 'contacts' ? 'Search leaders...' : 'Search correspondence...'}
                aria-label="Search correspondence"
                className="min-h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] py-1.5 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-gold)] focus:outline-none"
              />
            </div>

            {section === 'inbox' && unreadCount > 0 && (
              <LuxuryButton
                type="button"
                variant="outline"
                size="sm"
                onClick={onMarkAllRead}
                aria-label="Mark all messages as read"
                title="Mark all as read"
                className="shrink-0"
              >
                <CheckCheck className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span className="hidden sm:inline">Mark all read</span>
              </LuxuryButton>
            )}
          </div>
        </div>
      </LuxuryGlassCard>

      {/* CONTACTS DIRECTORY */}
      {section === 'contacts' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-5">
          <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${mobileShowContactDossier ? 'hidden lg:grid' : 'grid'}`}>
            {filteredContacts.length === 0 ? (
              <div className="col-span-full flex flex-col items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-10 text-center">
                <Users className="h-8 w-8 stroke-[1.25] text-[var(--accent-gold)]" aria-hidden="true" />
                <p className="mt-3 text-sm text-[var(--text-secondary)]">No executive contacts match your search.</p>
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const selected = activeContact.id === contact.id;
                const messageCount = allMessages.filter((m) => m.contactId === contact.id).length;
                return (
                  <button
                    key={contact.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setSelectedContactId(contact.id);
                      setMobileShowContactDossier(true);
                    }}
                    className={`flex cursor-pointer flex-col items-start gap-2.5 rounded-[8px] border p-3.5 text-left transition-colors sm:p-4 ${
                      selected
                        ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-gold)]'
                    }`}
                  >
                    <div className="flex w-full items-center gap-3">
                      <MonogramSeal monogram={contact.monogram} principal={contact.priority === 'Principal'} />
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-medium text-[var(--accent-champagne)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {contact.name}
                        </p>
                        <p className="truncate text-xs text-[var(--text-muted)]">{contact.role}</p>
                      </div>
                    </div>
                    <div className="flex w-full items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-xs text-[var(--text-muted)]">
                      <span className="truncate">{contact.organization}</span>
                      <span className="shrink-0 font-mono tabular-nums">
                        {messageCount} {messageCount === 1 ? 'note' : 'notes'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Contact Dossier */}
          <aside
            className={`flex flex-col gap-4 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 ${
              mobileShowContactDossier ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileShowContactDossier(false)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-champagne)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to Contacts</span>
              </button>
              <span className="text-[11px] uppercase tracking-[0.14em] text-[var(--accent-gold)]">Dossier</span>
            </div>

            <div className="flex items-center gap-3.5 border-b border-[var(--border-subtle)] pb-4">
              <MonogramSeal
                monogram={activeContact.monogram}
                principal={activeContact.priority === 'Principal'}
                size="lg"
              />
              <div className="min-w-0 space-y-0.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                  {activeContact.priority}
                </p>
                <h2
                  className="truncate text-lg font-medium text-[var(--accent-champagne)] sm:text-xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {activeContact.name}
                </h2>
                <p className="truncate text-xs text-[var(--text-muted)]">{activeContact.role}</p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">{activeContact.bio}</p>

            <dl className="space-y-2 border-y border-[var(--border-subtle)] py-3 text-xs">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[var(--text-muted)]">Organization</dt>
                <dd className="text-right text-[var(--text-primary)]">{activeContact.organization}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[var(--text-muted)]">Office</dt>
                <dd className="text-right text-[var(--text-primary)]">{activeContact.department}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[var(--text-muted)]">Location</dt>
                <dd className="text-right text-[var(--text-primary)]">{activeContact.location}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[var(--text-muted)]">Direct Desk</dt>
                <dd className="truncate text-right font-mono text-[11px] text-[var(--text-secondary)]">
                  {activeContact.email}
                </dd>
              </div>
            </dl>

            <LuxuryButton
              type="button"
              variant="gold"
              size="md"
              onClick={() => handleOpenComposeFor(activeContact.id)}
              className="w-full"
            >
              <PenSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Write to {activeContact.name}</span>
            </LuxuryButton>

            {contactMessages.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Recent Correspondence</p>
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {contactMessages.slice(0, 4).map((msg) => (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => {
                        setSection(msg.archived ? 'archive' : 'inbox');
                        setMailFilter('ALL');
                        setMobileShowContactDossier(false);
                        handleSelectMessage(msg);
                      }}
                      className="flex min-h-10 w-full cursor-pointer items-baseline justify-between gap-3 py-2 text-left transition-colors hover:text-[var(--accent-champagne)]"
                    >
                      <span className="truncate text-xs text-[var(--text-primary)]">{msg.subject}</span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {formatRelativeTime(msg.sentAt)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      ) : section === 'drafts' ? (
        /* DRAFTS FOLDER */
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          {allDrafts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <PenSquare className="h-8 w-8 stroke-[1.2] text-[var(--accent-gold)]" aria-hidden="true" />
              <p className="mt-3 text-sm text-[var(--text-secondary)]">No saved drafts yet.</p>
              <LuxuryButton
                type="button"
                variant="outline"
                size="xs"
                className="mt-3"
                onClick={() => handleOpenComposeFor('txt-hr')}
              >
                Start a draft
              </LuxuryButton>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {allDrafts.map((draft) => {
                const contact = contacts.find((c) => c.id === draft.contactId);
                return (
                  <li key={draft.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium text-[var(--accent-champagne)]">
                        {draft.subject || '(Untitled Draft)'}
                      </p>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        To: {contact?.name ?? draft.contactId} · Updated {formatRelativeTime(draft.updatedAt)}
                      </p>
                      {draft.body && (
                        <p className="line-clamp-1 text-xs text-[var(--text-secondary)]">{draft.body}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <LuxuryButton
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => handleOpenComposeFor(draft.contactId, draft)}
                      >
                        Edit
                      </LuxuryButton>
                      {onSendDraft && (
                        <LuxuryButton
                          type="button"
                          variant="gold"
                          size="xs"
                          disabled={!draft.subject.trim() || !draft.body.trim()}
                          onClick={() => onSendDraft(draft.id)}
                        >
                          Send
                        </LuxuryButton>
                      )}
                      {onDeleteDraft && (
                        <button
                          type="button"
                          aria-label="Delete draft"
                          onClick={() => onDeleteDraft(draft.id)}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--led-critical)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        /* INBOX / SENT / ARCHIVE MASTER-DETAIL */
        <div className="space-y-3">
          {section === 'inbox' && (
            <div
              className={`items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0 ${
                mobileShowReader ? 'hidden lg:flex' : 'flex'
              }`}
              role="group"
              aria-label="Filter inbox messages"
            >
              {MAIL_FILTERS.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={mailFilter === filter}
                  onClick={() => setMailFilter(filter)}
                  className={`min-h-9 shrink-0 cursor-pointer rounded-[6px] border px-3 py-1 text-xs whitespace-nowrap transition-colors ${
                    mailFilter === filter
                      ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {filter === 'ALL'
                    ? 'All Mail'
                    : filter === 'UNREAD'
                      ? 'Unread'
                      : filter === 'STARRED'
                        ? 'Starred'
                        : filter}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:h-[clamp(360px,calc(100vh-460px),640px)] lg:grid-cols-[minmax(0,360px)_1fr]">
            {/* Message List */}
            <div
              className={`flex min-h-0 flex-col overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
                mobileShowReader ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {filteredMessages.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
                  <MailOpen className="h-8 w-8 stroke-[1.2] text-[var(--accent-gold)]" aria-hidden="true" />
                  <p className="mt-3 text-sm text-[var(--text-secondary)]">
                    {section === 'archive' ? 'No archived messages yet.' : 'No correspondence matches this view.'}
                  </p>
                  {(mailFilter !== 'ALL' || searchQuery.trim()) && (
                    <LuxuryButton
                      type="button"
                      variant="outline"
                      size="xs"
                      className="mt-3"
                      onClick={() => {
                        setMailFilter('ALL');
                        setSearchQuery('');
                      }}
                    >
                      Clear filters
                    </LuxuryButton>
                  )}
                </div>
              ) : (
                <ul className="max-h-[62vh] flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto lg:max-h-none">
                  {filteredMessages.map((msg) => {
                    const selected = activeMessage?.id === msg.id;
                    const contact = contacts.find((c) => c.id === msg.contactId);
                    return (
                      <li key={msg.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectMessage(msg)}
                          className={`flex w-full cursor-pointer gap-3 px-3.5 py-3 text-left transition-colors sm:px-4 sm:py-3.5 ${
                            selected ? 'bg-[var(--nav-active-bg)]' : 'hover:bg-[var(--bg-inset)]'
                          }`}
                        >
                          <MonogramSeal
                            monogram={contact?.monogram ?? 'EX'}
                            principal={msg.contactId === 'founder'}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`truncate text-xs ${
                                  !msg.read ? 'font-semibold text-[var(--accent-champagne)]' : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                {contact?.name ?? msg.senderName}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                                {formatRelativeTime(msg.sentAt)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {!msg.read && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-gold)]"
                                  aria-label="Unread"
                                />
                              )}
                              <p
                                className={`truncate text-sm ${
                                  !msg.read ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                {msg.subject}
                              </p>
                            </div>

                            <p className="line-clamp-1 text-xs text-[var(--text-muted)]">{msg.preview}</p>

                            <div className="flex items-center justify-between pt-0.5 text-[11px] text-[var(--text-muted)]">
                              <span>{msg.category}</span>
                              {msg.starred && (
                                <Star className="h-3 w-3 fill-[var(--accent-gold)] text-[var(--accent-gold)]" aria-label="Starred" />
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Letter Reader */}
            <article
              className={`flex min-h-0 flex-col overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
                mobileShowReader ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {!activeMessage ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
                  <Mail className="h-9 w-9 stroke-[1.2] text-[var(--accent-gold)]" aria-hidden="true" />
                  <p
                    className="mt-4 text-lg text-[var(--accent-champagne)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Select a letter to read
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Dispatches from the Founder and your executive team appear here.
                  </p>
                </div>
              ) : (
                <>
                  {/* Reader Toolbar */}
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5 sm:px-6">
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMobileShowReader(false)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 pr-1 text-xs font-medium text-[var(--accent-gold)] hover:text-[var(--accent-champagne)] lg:hidden"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Inbox</span>
                      </button>

                      <div className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span className="truncate">{activeMessage.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate font-mono tabular-nums">{formatFullDateTime(activeMessage.sentAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleStar(activeMessage.id)}
                        aria-label={activeMessage.starred ? 'Remove star' : 'Star message'}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--accent-gold)]"
                      >
                        <Star
                          className={`h-4 w-4 ${activeMessage.starred ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkRead(activeMessage.id, !activeMessage.read)}
                        aria-label={activeMessage.read ? 'Mark unread' : 'Mark read'}
                        title={activeMessage.read ? 'Mark unread' : 'Mark read'}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--accent-champagne)]"
                      >
                        <MailOpen className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchive(activeMessage.id, !activeMessage.archived)}
                        aria-label={activeMessage.archived ? 'Restore from archive' : 'Archive message'}
                        title={activeMessage.archived ? 'Restore' : 'Archive'}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--accent-champagne)]"
                      >
                        {activeMessage.archived ? (
                          <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Archive className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(activeMessage.id);
                          setMobileShowReader(false);
                        }}
                        aria-label="Delete message"
                        title="Delete"
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--led-critical)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Letter Body (internally scrollable on desktop so Attached Gift + Quick Reply remain immediately reachable) */}
                  <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
                    <div className="space-y-3">
                      <h2
                        className="text-xl font-medium leading-snug text-[var(--accent-champagne)] [text-wrap:balance] sm:text-2xl"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {activeMessage.subject}
                      </h2>

                      <div className="flex items-center gap-3">
                        <MonogramSeal
                          monogram={contacts.find((c) => c.id === activeMessage.contactId)?.monogram ?? 'EX'}
                          principal={activeMessage.contactId === 'founder'}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {contacts.find((c) => c.id === activeMessage.contactId)?.name ??
                              activeMessage.senderName}
                          </p>
                          <p className="truncate text-xs text-[var(--text-muted)]">
                            {activeMessage.senderRole} · {activeMessage.senderOrg}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="max-w-2xl whitespace-pre-line border-t border-[var(--border-subtle)] pt-4 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
                      {activeMessage.body}
                    </div>

                    {/* Immutable Official Attachments & Safe Domain Action */}
                    {activeMessage.attachments && activeMessage.attachments.length > 0 && (
                      <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                          Official Attachments (Immutable)
                        </p>
                        <div className="space-y-2">
                          {activeMessage.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="flex flex-col gap-2 rounded-[8px] border border-[var(--border-gold)] bg-[var(--bg-inset)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="truncate text-sm font-medium text-[var(--accent-champagne)]">{att.title}</p>
                                <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                                  Ref: {att.referenceNumber} · Version {att.version} · {formatFullDateTime(att.issuedAtUtc)}
                                </p>
                                {att.summarySnapshot && (
                                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{att.summarySnapshot}</p>
                                )}
                              </div>
                              <span className="shrink-0 self-start rounded-[4px] border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] sm:self-center">
                                Immutable
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeMessage.actionType && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        {activeMessage.actionType === 'OPEN_EMPLOYMENT_OFFER' && onOpenEmploymentOffer && (
                          <LuxuryButton
                            type="button"
                            variant="gold"
                            size="sm"
                            onClick={onOpenEmploymentOffer}
                          >
                            <span>Review Employment Offer</span>
                          </LuxuryButton>
                        )}
                        {activeMessage.actionType === 'OPEN_CAREER_FLOOR' && onOpenCareerSection && (
                          <LuxuryButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onOpenCareerSection('floor')}
                          >
                            <span>Open Operations Floor</span>
                          </LuxuryButton>
                        )}
                        {activeMessage.actionType === 'OPEN_CAREER_CONTRACT' && onOpenCareerSection && (
                          <LuxuryButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onOpenCareerSection('contract')}
                          >
                            <span>Open Contract &amp; Roster</span>
                          </LuxuryButton>
                        )}
                        {activeMessage.actionType === 'OPEN_CAREER_LEAVE' && onOpenCareerSection && (
                          <LuxuryButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onOpenCareerSection('leave-overtime')}
                          >
                            <span>Open Leave &amp; Overtime</span>
                          </LuxuryButton>
                        )}
                      </div>
                    )}

                    {(activeMessage.eventKey || activeMessage.entityRef) && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--border-subtle)] pt-3 font-mono text-[10px] text-[var(--text-muted)]">
                        {activeMessage.entityRef && <span>Entity Ref: {activeMessage.entityRef}</span>}
                        {activeMessage.eventKey && <span>Event Key: {activeMessage.eventKey}</span>}
                      </div>
                    )}

                    {/* Attached Founder Gift Card */}
                    {linkedGift && (
                      <div className="flex flex-col gap-3.5 rounded-[8px] border border-[var(--border-gold)] bg-[var(--nav-active-bg)] p-3.5 sm:flex-row sm:items-center sm:p-4">
                        <div className="flex items-center gap-3 sm:contents">
                          <img
                            src={getFounderGiftImage(linkedGift.visualKey)}
                            alt={linkedGift.name}
                            referrerPolicy="no-referrer"
                            className="h-16 w-16 shrink-0 rounded-[6px] border border-[var(--border-gold)] object-cover sm:h-20 sm:w-20"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-[11px] font-medium text-[var(--accent-gold)]">
                              {linkedGift.accessionNumber} · {linkedGift.category}
                            </p>
                            <h3
                              className="truncate text-sm text-[var(--accent-champagne)] sm:text-base"
                              style={{ fontFamily: 'var(--font-display)' }}
                            >
                              {linkedGift.name}
                            </h3>
                            <p className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                              Acq. {formatUsd(linkedGift.acquisitionValueUsd)} · Value{' '}
                              <span className="font-semibold text-[var(--accent-gold-bright)]">{formatUsd(linkedGift.originalValueUsd)}</span>
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-col">
                          {linkedGift.status === 'AVAILABLE' && (
                            <LuxuryButton
                              type="button"
                              variant="gold"
                              size="xs"
                              onClick={() => onRedeemGift(linkedGift.id)}
                              className="w-full"
                            >
                              Redeem {formatUsd(linkedGift.originalValueUsd)}
                            </LuxuryButton>
                          )}
                          <LuxuryButton
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => onOpenGiftInVault(linkedGift.id)}
                            className={linkedGift.status === 'AVAILABLE' ? 'w-full' : 'col-span-2 w-full'}
                          >
                            {linkedGift.status === 'AVAILABLE' ? 'Inspect in Vault' : 'View Receipt'}
                          </LuxuryButton>
                        </div>
                      </div>
                    )}

                    {/* Thread Replies */}
                    {activeMessage.replies.length > 0 && (
                      <div className="space-y-3.5 border-t border-[var(--border-subtle)] pt-4">
                        {activeMessage.replies.map((reply) => (
                          <div key={reply.id} className="space-y-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span
                                className={
                                  reply.sender === 'player'
                                    ? 'font-semibold text-[var(--accent-gold-bright)]'
                                    : 'font-semibold text-[var(--text-primary)]'
                                }
                              >
                                {reply.senderName}
                              </span>
                              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                                {formatFullDateTime(reply.sentAt)}
                              </span>
                            </div>
                            <p className="max-w-2xl whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                              {reply.body}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Reply Box */}
                  <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 sm:px-6 sm:py-3.5">
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                      <textarea
                        rows={2}
                        value={replyDraft}
                        onChange={(event) => setReplyDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                            handleSendReply();
                          }
                        }}
                        placeholder={`Reply to ${contacts.find((c) => c.id === activeMessage.contactId)?.name ?? activeMessage.senderName}...`}
                        className="min-h-[54px] flex-1 resize-none rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-gold)] focus:outline-none"
                      />
                      <LuxuryButton
                        type="button"
                        variant="gold"
                        size="sm"
                        disabled={!replyDraft.trim()}
                        onClick={handleSendReply}
                        className="w-full sm:w-auto"
                      >
                        <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Send Reply</span>
                      </LuxuryButton>
                    </div>
                  </div>
                </>
              )}
            </article>
          </div>
        </div>
      )}

      {/* Compose Modal */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Compose executive message"
          onClick={() => setComposeOpen(false)}
        >
          <div
            className="max-h-[calc(100vh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-[10px] border border-[var(--border-gold)] bg-[var(--bg-surface)] p-5 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
              <h2
                className="text-lg font-medium text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                New Executive Dispatch
              </h2>
              <button
                type="button"
                aria-label="Close compose dialog"
                onClick={() => setComposeOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--accent-champagne)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3.5">
              <label className="block space-y-1.5 text-xs text-[var(--text-muted)]">
                <span>Recipient</span>
                <select
                  value={composeContactId}
                  onChange={(event) => setComposeContactId(event.target.value)}
                  className="min-h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--border-gold)] focus:outline-none"
                >
                  {contacts.map((contact) => (
                    <option key={contact.id} value={contact.id}>
                      {contact.name} — {contact.role}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5 text-xs text-[var(--text-muted)]">
                <span>Subject</span>
                <input
                  type="text"
                  value={composeSubject}
                  onChange={(event) => setComposeSubject(event.target.value)}
                  placeholder="Subject line"
                  className="min-h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-gold)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 text-xs text-[var(--text-muted)]">
                <span>Message</span>
                <textarea
                  rows={4}
                  value={composeBody}
                  onChange={(event) => setComposeBody(event.target.value)}
                  placeholder="Write your note..."
                  className="w-full resize-none rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-gold)] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-[var(--border-subtle)] pt-3.5 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <LuxuryButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setComposeOpen(false)}
                className="w-full sm:w-auto"
              >
                Cancel
              </LuxuryButton>
              {onSaveDraft && (
                <LuxuryButton
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!composeSubject.trim() && !composeBody.trim()}
                  onClick={handleSaveDraft}
                  className="w-full sm:w-auto"
                >
                  <span>Save Draft</span>
                </LuxuryButton>
              )}
              <LuxuryButton
                type="button"
                variant="gold"
                size="sm"
                disabled={!composeSubject.trim() || !composeBody.trim()}
                onClick={handleSendCompose}
                className="w-full sm:w-auto"
              >
                <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Send Dispatch</span>
              </LuxuryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
