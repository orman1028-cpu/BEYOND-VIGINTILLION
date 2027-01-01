import { AlertTriangle, RefreshCw, ShieldAlert, ArrowRight } from 'lucide-react';
import type { UiCausalReadiness } from '../../engine/causal/types';

export interface CausalReadinessNoticeProps {
  readiness: UiCausalReadiness;
  isStale?: boolean;
  staleReason?: string;
  onRevalidate?: () => void;
  onSelectAlternative?: (actionId: string) => void;
  compact?: boolean;
}

function statusHeading(status: UiCausalReadiness['status']): string {
  switch (status) {
    case 'AVAILABLE':
      return 'Operational';
    case 'TEMPORARILY_UNAVAILABLE':
      return 'Temporarily Unavailable';
    case 'REQUIRES_APPROVAL':
      return 'Compliance / Approval Required';
    case 'REQUIRES_ACTION':
      return 'Prerequisite Action Required';
    case 'CONDITIONALLY_AVAILABLE':
      return 'Conditionally Available';
    case 'BLOCKED':
    default:
      return 'Action Blocked';
  }
}

export function CausalReadinessNotice({
  readiness,
  isStale = false,
  staleReason,
  onRevalidate,
  onSelectAlternative,
  compact = false,
}: CausalReadinessNoticeProps) {
  if (readiness.allowed && !isStale) {
    return null;
  }

  const isSevere =
    readiness.status === 'BLOCKED' || readiness.status === 'REQUIRES_APPROVAL';
  const accentBorder = isSevere ? 'border-l-[#FFFFFF]' : 'border-l-[#D4AF37]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-lg border border-[#3F3F46] bg-[#101114]/95 p-3.5 text-left border-l-2 ${accentBorder}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          {isSevere ? (
            <ShieldAlert className="h-4 w-4 text-[#FFFFFF] mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-[#E8C875] mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#D4AF37]">
              {statusHeading(readiness.status)} · v{readiness.contextVersion}
            </p>
            <p className="mt-1 text-xs sm:text-sm text-[#FFFFFF] leading-snug">
              {isStale
                ? staleReason ?? 'World conditions changed since this panel opened.'
                : readiness.whyBlocked ?? readiness.summary}
            </p>
          </div>
        </div>

        {isStale && onRevalidate && (
          <button
            type="button"
            onClick={onRevalidate}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[#735D24] bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-medium text-[#E8C875] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Revalidate</span>
          </button>
        )}
      </div>

      {!compact && readiness.missingPrerequisites.length > 0 && (
        <div className="mt-3 border-t border-[#292929] pt-2.5 space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.12em] text-[#71717A]">
            Missing Prerequisites
          </p>
          <ul className="space-y-1 text-xs text-[#A1A1AA]">
            {readiness.missingPrerequisites.slice(0, 3).map((item) => (
              <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-[#FFFFFF] font-medium">{item.label}</span>
                <span className="font-mono text-[11px] text-[#71717A]">
                  {item.actual} / {item.required}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!compact && readiness.recoveryPath.length > 0 && (
        <div className="mt-2.5 border-t border-[#292929] pt-2">
          <p className="text-[11px] uppercase tracking-[0.12em] text-[#71717A]">
            Recovery Path
          </p>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            {readiness.recoveryPath.join(' · ')}
          </p>
        </div>
      )}

      {readiness.alternativeActions.length > 0 && onSelectAlternative && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {readiness.alternativeActions.map((alt) => (
            <button
              key={alt.actionId}
              type="button"
              onClick={() => onSelectAlternative(alt.actionId)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[#3F3F46] bg-[#1C1C1E] px-3 py-1.5 text-xs text-[#FFFFFF] hover:border-[#735D24] hover:bg-[#27272A] transition-colors cursor-pointer"
            >
              <span>{alt.label}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
