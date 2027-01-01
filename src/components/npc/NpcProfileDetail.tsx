import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Clock,
  MessageSquare,
  Send,
  Star,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {
  NPC_CATEGORY_MAP,
  NPC_RELATIONSHIP_STAGE_LABELS,
  type NpcContactCategory,
  type NpcInteractionKind,
  type NpcMasterProfile,
  type NpcRelationshipRecord,
} from '../../engine/npc/socialTypes';
import {
  NPC_INTERACTION_ACTIONS,
  getRelationshipStageIndex,
  isNpcAvailableAtHour,
} from '../../engine/npc/socialEngine';
import { NpcPortrait } from './NpcPortrait';

interface NpcProfileDetailProps {
  profile: NpcMasterProfile;
  record: NpcRelationshipRecord;
  worldHour: number;
  nowMs: number;
  onBack: () => void;
  onSaveContact: (npcId: string) => void;
  onRemoveContact: (npcId: string) => void;
  onToggleFavorite: (npcId: string) => void;
  onChangeContactCategory: (npcId: string, category: Exclude<NpcContactCategory, 'all'>) => void;
  onInteract: (npcId: string, kind: NpcInteractionKind, customMessage?: string) => void;
  onRespondAgency: (npcId: string, decision: 'accepted' | 'deferred' | 'declined') => void;
  onUpdateNote: (npcId: string, note: string) => void;
}

const CONTACT_CATEGORIES: ReadonlyArray<{ id: Exclude<NpcContactCategory, 'all'>; label: string }> = [
  { id: 'personal', label: 'Personal' },
  { id: 'business', label: 'Business' },
  { id: 'finance', label: 'Finance' },
  { id: 'advisory', label: 'Advisory' },
  { id: 'operations', label: 'Operations' },
  { id: 'community', label: 'Community' },
  { id: 'rival', label: 'Rival' },
];

function formatRelativeTime(ts: number | null, nowMs: number): string {
  if (!ts) return 'Never';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function NpcProfileDetail({
  profile,
  record,
  worldHour,
  nowMs,
  onBack,
  onSaveContact,
  onRemoveContact,
  onToggleFavorite,
  onChangeContactCategory,
  onInteract,
  onRespondAgency,
  onUpdateNote,
}: NpcProfileDetailProps) {
  const [customMessage, setCustomMessage] = useState('');
  const [noteDraft, setNoteDraft] = useState(record.playerNote);
  const [activePanel, setActivePanel] = useState<'conversation' | 'about' | 'history'>('conversation');

  useEffect(() => {
    setNoteDraft(record.playerNote);
    setCustomMessage('');
  }, [profile.id, record.playerNote]);

  const stageIndex = getRelationshipStageIndex(record.stage);
  const available = isNpcAvailableAtHour(profile, worldHour);
  const categoryMeta = NPC_CATEGORY_MAP[profile.category];
  const isFriend = record.stage === 'FRIEND' || record.stage === 'CLOSE_FRIEND';

  const handleSendCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customMessage.trim();
    if (!trimmed) return;
    onInteract(profile.id, stageIndex === 0 ? 'start_conversation' : 'check_in', trimmed);
    setCustomMessage('');
  };

  return (
    <div className="space-y-6">
      {/* Return action */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#292929]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to list
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {record.savedAsContact ? (
            <>
              <button
                type="button"
                onClick={() => onToggleFavorite(profile.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  record.favorite
                    ? 'border-[#735D24] bg-[#D4AF37]/15 text-[#E8C875]'
                    : 'border-[#3F3F46] bg-[#101114] text-[#A1A1AA] hover:text-[#FFFFFF]'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${record.favorite ? 'fill-[#E8C875]' : ''}`} aria-hidden="true" />
                {record.favorite ? 'Favorited' : 'Favorite'}
              </button>
              <button
                type="button"
                onClick={() => onRemoveContact(profile.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-sm border border-[#3F3F46] bg-[#101114] text-[#A1A1AA] hover:text-[var(--status-danger)] hover:border-[var(--status-danger-border)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                Remove Contact
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onSaveContact(profile.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-sm bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Save to Contacts
            </button>
          )}
        </div>
      </div>

      {/* Header identity block with pure borderless square portrait */}
      <div className="grid grid-cols-1 md:grid-cols-[176px_1fr] gap-6 items-start">
        <div className="w-36 sm:w-44 shrink-0">
          <NpcPortrait profile={profile} eager />
        </div>

        <div className="space-y-4 min-w-0">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AA]">
              <span className="font-mono tabular-nums text-[#D4AF37]">{profile.id}</span>
              <span aria-hidden="true">·</span>
              <span>{categoryMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.portrait.status === 'verified' ? 'Portrait Verified' : 'Portrait Pending'}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#FFFFFF] tracking-tight">
              {profile.fullName}
            </h2>
            <p className="text-sm text-[#E8C875]">{profile.occupation}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AA]">
              <span>{profile.organization}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.city}, {profile.region}</span>
              <span aria-hidden="true">·</span>
              <span>Age {profile.ageRange}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.genderPresentation}</span>
            </div>
          </div>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            {profile.biography}
          </p>

          {/* Relationship summary line — unboxed clean metadata */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-[#292929] text-xs">
            <div>
              <span className="text-[#71717A]">Stage </span>
              <span className={`font-medium ${isFriend ? 'text-[#E8C875]' : 'text-[#FFFFFF]'}`}>
                {NPC_RELATIONSHIP_STAGE_LABELS[record.stage]}
              </span>
            </div>
            <div>
              <span className="text-[#71717A]">Bond Type </span>
              <span className="text-[#FFFFFF]">
                {isFriend && record.professionalConnection
                  ? 'Personal & Professional'
                  : isFriend
                  ? 'Personal Friend'
                  : record.professionalConnection
                  ? 'Professional Tie'
                  : record.savedAsContact
                  ? 'Saved Contact'
                  : 'Not Connected'}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
              <Clock className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
              <span>{available ? 'Usually reachable now' : 'Outside active hours'}</span>
            </div>
            <div>
              <span className="text-[#71717A]">Last talk </span>
              <span className="font-mono tabular-nums text-[#FFFFFF]">
                {formatRelativeTime(record.lastInteractionAt, nowMs)}
              </span>
            </div>
          </div>

          {/* 4-column relationship dimensions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {[
              { label: 'Trust', value: record.trust },
              { label: 'Familiarity', value: record.familiarity },
              { label: 'Reliability', value: record.reliability },
              { label: 'Mutual Interest', value: record.mutualInterest },
            ].map((metric) => (
              <div key={metric.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#A1A1AA]">{metric.label}</span>
                  <span className="font-mono tabular-nums text-[#FFFFFF]">{metric.value}</span>
                </div>
                <div className="h-1 bg-[#1C1C1E] overflow-hidden">
                  <div
                    className="h-full bg-[#D4AF37] transition-all duration-200"
                    style={{ width: `${metric.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {record.savedAsContact && (
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
              <label htmlFor="npc-contact-category" className="text-[#71717A] flex items-center gap-1.5">
                {record.favorite ? (
                  <BookmarkCheck className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Contact Group
              </label>
              <select
                id="npc-contact-category"
                value={record.contactCategory}
                onChange={(e) =>
                  onChangeContactCategory(profile.id, e.target.value as Exclude<NpcContactCategory, 'all'>)
                }
                className="bg-[#101114] border border-[#3F3F46] rounded-sm px-2.5 py-1.5 text-xs text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]"
              >
                {CONTACT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Inbound NPC social agency prompt */}
      {record.pendingAgencyPrompt && !record.pendingAgencyPrompt.resolved && (
        <div className="bg-[#101114] border border-[#735D24] p-4 space-y-3">
          <div className="space-y-1">
            <p className="text-xs text-[#E8C875] font-medium">
              Incoming message · {record.pendingAgencyPrompt.headline}
            </p>
            <p className="text-sm text-[#FFFFFF] leading-relaxed">
              {record.pendingAgencyPrompt.message}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onRespondAgency(profile.id, 'accepted')}
              className="px-3.5 py-2 text-xs font-semibold rounded-sm bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => onRespondAgency(profile.id, 'deferred')}
              className="px-3.5 py-2 text-xs font-medium rounded-sm border border-[#3F3F46] text-[var(--text-secondary)] hover:text-[#FFFFFF] transition-colors cursor-pointer"
            >
              Ask Later
            </button>
            <button
              type="button"
              onClick={() => onRespondAgency(profile.id, 'declined')}
              className="px-3.5 py-2 text-xs font-medium rounded-sm border border-[#3F3F46] text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors cursor-pointer"
            >
              Decline Politely
            </button>
          </div>
        </div>
      )}

      {/* Detail sub-navigation */}
      <div className="flex items-center gap-6 border-b border-[#292929] overflow-x-auto">
        {(
          [
            { id: 'conversation', label: 'Conversation & Actions' },
            { id: 'about', label: 'Background & Personality' },
            { id: 'history', label: `History & Memory (${record.history.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActivePanel(tab.id)}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activePanel === tab.id
                ? 'border-[#D4AF37] text-[#FFFFFF]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#FFFFFF]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Conversation & Actions */}
      {activePanel === 'conversation' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="space-y-4">
            <div className="bg-[#101114] border border-[#292929] p-4 space-y-4 max-h-[380px] overflow-y-auto">
              {record.messages.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <MessageSquare className="h-5 w-5 text-[#71717A] mx-auto" aria-hidden="true" />
                  <p className="text-sm text-[#A1A1AA]">
                    No conversations yet with {profile.displayName}.
                  </p>
                  <p className="text-xs text-[#71717A]">
                    Start with an introduction on the right or send a brief message below.
                  </p>
                </div>
              ) : (
                [...record.messages].reverse().map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === 'player' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed ${
                        msg.sender === 'player'
                          ? 'bg-[#1C1C1E] border border-[#735D24]/60 text-[#FFFFFF]'
                          : 'bg-[#09090B] border border-[#292929] text-[var(--text-primary)]'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="mt-1 text-[11px] text-[#71717A] font-mono tabular-nums">
                      {msg.sender === 'player' ? 'You' : profile.displayName} ·{' '}
                      {formatRelativeTime(msg.timestamp, nowMs)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendCustom} className="flex items-center gap-2">
              <label htmlFor="npc-custom-message" className="sr-only">
                Write a message to {profile.displayName}
              </label>
              <input
                id="npc-custom-message"
                type="text"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder={`Write a message to ${profile.displayName}...`}
                maxLength={240}
                className="flex-1 bg-[#101114] border border-[#3F3F46] rounded-sm px-3.5 py-2.5 text-sm text-[#FFFFFF] placeholder:text-[#71717A] focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="submit"
                disabled={!customMessage.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-sm bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Send
              </button>
            </form>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#FFFFFF]">Interaction Options</h3>
            <p className="text-xs text-[#71717A] leading-relaxed">
              Relationships grow through consistency and varied exchanges—never through saving a contact alone.
              Responses reflect {profile.displayName}&apos;s personality and memory.
            </p>
            <div className="divide-y divide-[#292929] border-y border-[#292929]">
              {NPC_INTERACTION_ACTIONS.map((action) => {
                const locked = stageIndex < action.minStageIndex;
                const lastRun = record.lastActionAtByKind[action.kind] ?? 0;
                const remainingSec =
                  lastRun > 0 ? Math.max(0, Math.ceil((lastRun + action.cooldownMs - nowMs) / 1000)) : 0;

                return (
                  <button
                    key={action.kind}
                    type="button"
                    onClick={() => onInteract(profile.id, action.kind)}
                    className="w-full py-2.5 flex items-start justify-between gap-3 text-left hover:bg-[#101114] px-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className={`text-xs font-medium ${locked ? 'text-[#71717A]' : 'text-[#FFFFFF]'}`}>
                        {action.label}
                      </div>
                      <div className="text-[11px] text-[#71717A] line-clamp-1">
                        {action.shortDescription}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA] whitespace-nowrap shrink-0 pt-0.5">
                      {locked
                        ? 'Later stage'
                        : remainingSec > 0
                        ? `${remainingSec}s`
                        : action.personal
                        ? 'Personal'
                        : 'Work'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Background & Personality */}
      {activePanel === 'about' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-[#FFFFFF]">Professional Profile</h3>
              <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-xs">
                <dt className="text-[#71717A]">Industry</dt>
                <dd className="text-[var(--text-primary)]">{profile.industryLabel}</dd>
                <dt className="text-[#71717A]">Level</dt>
                <dd className="text-[var(--text-primary)]">{profile.professionalLevel}</dd>
                <dt className="text-[#71717A]">Organization</dt>
                <dd className="text-[var(--text-primary)]">{profile.organization}</dd>
                <dt className="text-[#71717A]">Economic Role</dt>
                <dd className="text-[var(--text-primary)]">{profile.economicRole}</dd>
                <dt className="text-[#71717A]">Skills</dt>
                <dd className="text-[var(--text-primary)]">{profile.skills.join(' · ')}</dd>
              </dl>
            </section>

            <section className="space-y-2 pt-4 border-t border-[#292929]">
              <h3 className="text-sm font-semibold text-[#FFFFFF]">Personal Background</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{profile.background}</p>
              <p className="text-xs text-[#A1A1AA]">
                <span className="text-[#71717A]">Ambition: </span>
                {profile.personalAmbitions}
              </p>
              <p className="text-xs text-[#A1A1AA]">
                <span className="text-[#71717A]">Interests: </span>
                {profile.interests.join(' · ')}
              </p>
              <p className="text-xs text-[#A1A1AA]">
                <span className="text-[#71717A]">Hobbies: </span>
                {profile.hobbies.join(' · ')}
              </p>
            </section>
          </div>

          <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-[#FFFFFF]">Personality & Boundaries</h3>
              <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-xs">
                <dt className="text-[#71717A]">Traits</dt>
                <dd className="text-[var(--text-primary)]">{profile.personalityTraits.join(' · ')}</dd>
                <dt className="text-[#71717A]">Communication</dt>
                <dd className="text-[var(--text-primary)]">{profile.communicationStyle}</dd>
                <dt className="text-[#71717A]">Social Preference</dt>
                <dd className="text-[var(--text-primary)]">{profile.socialPreference}</dd>
                <dt className="text-[#71717A]">Strengths</dt>
                <dd className="text-[var(--text-primary)]">{profile.strengths.join(' · ')}</dd>
                <dt className="text-[#71717A]">Weaknesses</dt>
                <dd className="text-[var(--text-primary)]">{profile.weaknesses.join(' · ')}</dd>
              </dl>
              <p className="text-xs text-[#A1A1AA] pt-1">{profile.boundaryNote}</p>
            </section>

            <section className="space-y-2 pt-4 border-t border-[#292929]">
              <h3 className="text-sm font-semibold text-[#FFFFFF]">Daily Routine & Schedule</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{profile.schedule.routineSummary}</p>
              <p className="text-xs text-[#A1A1AA] font-mono tabular-nums">
                {profile.schedule.preferredDays} · {String(profile.schedule.activeHoursStart).padStart(2, '0')}:00–
                {String(profile.schedule.activeHoursEnd).padStart(2, '0')}:00 ({profile.schedule.timezoneLabel})
              </p>
            </section>

            <section className="space-y-2 pt-4 border-t border-[#292929]">
              <label htmlFor="npc-player-note" className="text-sm font-semibold text-[#FFFFFF] block">
                Personal Note
              </label>
              <textarea
                id="npc-player-note"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onBlur={() => onUpdateNote(profile.id, noteDraft)}
                rows={3}
                maxLength={500}
                placeholder="Keep private notes about conversations, favors, or topics to revisit..."
                className="w-full bg-[#101114] border border-[#3F3F46] rounded-sm px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#71717A] focus:outline-none focus:border-[#D4AF37]"
              />
            </section>
          </div>
        </div>
      )}

      {/* History & Memory */}
      {activePanel === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[#FFFFFF]">Interaction Log</h3>
            {record.history.length === 0 ? (
              <p className="text-xs text-[#71717A]">No recorded interactions yet.</p>
            ) : (
              <div className="divide-y divide-[#292929] border-y border-[#292929]">
                {record.history.map((evt) => (
                  <div key={evt.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#FFFFFF]">{evt.label}</span>
                      <span className="font-mono tabular-nums text-[#71717A]">
                        {formatRelativeTime(evt.timestamp, nowMs)}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1AA]">{evt.summary}</p>
                    <div className="text-[11px] font-mono tabular-nums text-[#71717A]">
                      {evt.outcome.charAt(0).toUpperCase() + evt.outcome.slice(1)} · Trust{' '}
                      {evt.trustDelta >= 0 ? `+${evt.trustDelta}` : evt.trustDelta} · Familiarity{' '}
                      {evt.familiarityDelta >= 0 ? `+${evt.familiarityDelta}` : evt.familiarityDelta}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[#FFFFFF]">Relationship Memory</h3>
            {record.memoryNotes.length === 0 ? (
              <p className="text-xs text-[#71717A]">
                Shared memories appear here after meaningful conversations and milestones.
              </p>
            ) : (
              <div className="divide-y divide-[#292929] border-y border-[#292929]">
                {record.memoryNotes.map((mem) => (
                  <div key={mem.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#E8C875] capitalize">{mem.tag.replace(/_/g, ' ')}</span>
                      <span className="font-mono tabular-nums text-[#71717A]">
                        {formatRelativeTime(mem.timestamp, nowMs)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{mem.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
