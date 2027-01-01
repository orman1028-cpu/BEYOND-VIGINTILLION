import type { RegisteredNpcProfile } from '../../engine/npc/registry';

interface BpeNpcBannerProps {
  officer: Pick<RegisteredNpcProfile, 'name' | 'role' | 'initials' | 'greeting'>;
  secondaryOfficer?: Pick<RegisteredNpcProfile, 'name' | 'role' | 'initials' | 'greeting'>;
  customMessage?: string;
  secondaryNote?: string;
  wrapText?: boolean;
}

export function BpeNpcBanner({ officer, secondaryOfficer, customMessage, secondaryNote, wrapText = false }: BpeNpcBannerProps) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-gold)] bg-[var(--bg-surface)] px-2.5 py-2 sm:items-center sm:px-3">
      <div
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/15 text-[11px] font-bold tracking-wider text-[var(--accent-gold)]"
      >
        {officer.initials}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-xs font-semibold text-[var(--text-primary)]">{officer.name}</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--accent-gold)]">
            {officer.role}
          </span>
          {secondaryOfficer && (
            <span className="hidden items-center gap-1.5 border-l border-[var(--border-subtle)] pl-2 text-[10px] text-[var(--text-secondary)] sm:inline-flex">
              <span className="font-semibold text-[var(--text-primary)]">{secondaryOfficer.name}</span>
              <span className="uppercase tracking-[0.08em] text-[var(--text-muted)]">· {secondaryOfficer.role}</span>
            </span>
          )}
        </div>
        <p
          className={
            'mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)] ' +
            (wrapText ? '' : 'line-clamp-2 sm:truncate')
          }
          title={customMessage ?? officer.greeting}
        >
          &ldquo;{customMessage ?? officer.greeting}&rdquo;
        </p>
        {secondaryNote && (
          <p
            className={
              'mt-0.5 text-[10px] leading-snug text-[var(--text-muted)] ' +
              (wrapText ? '' : 'line-clamp-1 sm:truncate')
            }
            title={secondaryNote}
          >
            {secondaryNote}
          </p>
        )}
      </div>
    </div>
  );
}

