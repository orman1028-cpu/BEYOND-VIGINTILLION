import { ArrowUpRight, Check, Lock } from 'lucide-react';
import type { Requirement, RequirementEvaluation } from '../engine/types';

interface RequirementListProps {
  evaluation: RequirementEvaluation;
  compact?: boolean;
  showProgress?: boolean;
  onJumpTarget?: (req: Requirement) => void;
}

export function RequirementList({
  evaluation,
  compact = false,
  showProgress,
  onJumpTarget,
}: RequirementListProps) {
  if (evaluation.items.length === 0) return null;
  const displayProgress = showProgress ?? !compact;

  return (
    <ul className={`space-y-2 ${compact ? 'text-xs' : 'text-[13px]'}`} aria-label="Requirements">
      {evaluation.items.map((item, idx) => {
        const isJumpable =
          Boolean(onJumpTarget) &&
          (item.requirement.type === 'business_owned' || item.requirement.type === 'business_level') &&
          Boolean(item.requirement.targetId);

        return (
          <li key={`${item.requirement.type}-${item.requirement.targetId ?? idx}`} className="space-y-1">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 min-w-0">
                {item.met ? (
                  <Check className="w-3.5 h-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                )}
                {isJumpable ? (
                  <button
                    type="button"
                    onClick={() => onJumpTarget?.(item.requirement)}
                    className={`inline-flex items-center gap-1 min-w-0 text-left hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer ${
                      item.met
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] underline decoration-[var(--border-default)] underline-offset-2'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <ArrowUpRight className="w-3 h-3 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  </button>
                ) : (
                  <span
                    className={`truncate ${
                      item.met ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.label}
                  </span>
                )}
              </span>
              <span
                className={`font-mono tabular-nums shrink-0 ${
                  item.met ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {item.actualFormatted} / {item.targetFormatted}
              </span>
            </div>
            {displayProgress && !item.met && (
              <div className="h-1 w-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-gold)] transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, item.progress)})` }}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
