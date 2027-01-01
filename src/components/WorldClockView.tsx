import { useEffect, useMemo, useState } from 'react';
import { Globe2, Eye, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { useSovereignAudio } from '../audio/useSovereignAudio';
import { getDeviceWorldTimeSnapshot } from '../engine/worldTime';
import { TXT_CAREER_LEVELS } from '../engine/data/career';
import type { EconomicSummary, GameState, NavTab } from '../engine/types';
import {
  buildModuleSnapshot,
  getIvxAsset,
  IVX_SCENE_REGISTRY,
  resolveIvxAiContext,
  resolveIvxCapabilities,
} from '../ivx';
import { IVX_MODULE_EXPERIENCES } from '../ivx/presentation';
import { NAVIGATION_ITEMS } from '../navigation/registry';
import { IvxAiContextPanel } from './ivx';

interface WorldClockViewProps {
  state: GameState;
  economy: EconomicSummary;
  moduleId: NavTab;
  variant?: 'desktop' | 'mobile' | 'full';
  evidenceOpen?: boolean;
  onEvidenceOpenChange?: (open: boolean) => void;
  onNavigate?: (tab: NavTab) => void;
}

const MODULES_WITH_EXISTING_SCENE = new Set<NavTab>([
  'dashboard',
  'operations',
  'corporate',
  'markets',
  'global-corporate',
  'infrastructure',
  'research',
  'prestige',
]);

const PHASE_LABELS = {
  dawn: 'Dawn',
  day: 'Day',
  dusk: 'Dusk',
  night: 'Night',
} as const;

export function WorldClockView({
  state,
  economy,
  moduleId,
  variant = 'desktop',
  evidenceOpen: controlledEvidenceOpen,
  onEvidenceOpenChange,
  onNavigate,
}: WorldClockViewProps) {
  const [nowTimestamp, setNowTimestamp] = useState(() => Date.now());
  const [uncontrolledEvidenceOpen, setUncontrolledEvidenceOpen] = useState(false);
  const { playTileNav } = useSovereignAudio();
  const evidenceOpen = controlledEvidenceOpen ?? uncontrolledEvidenceOpen;
  const setEvidenceOpen = (next: boolean) => {
    if (onEvidenceOpenChange) {
      onEvidenceOpenChange(next);
    } else {
      setUncontrolledEvidenceOpen(next);
    }
  };

  useEffect(() => {
    let timeoutId: number | undefined;

    const syncClock = () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      const now = Date.now();
      setNowTimestamp(now);
      // Align updates to device-clock second boundaries instead of accumulating interval drift.
      timeoutId = window.setTimeout(syncClock, 1000 - (now % 1000));
    };

    const onVisibilityChange = () => {
      if (!document.hidden) syncClock();
    };

    syncClock();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', syncClock);
    window.addEventListener('pageshow', syncClock);

    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', syncClock);
      window.removeEventListener('pageshow', syncClock);
    };
  }, []);

  const snapshot = getDeviceWorldTimeSnapshot(state.worldTime, nowTimestamp);
  const date = new Date(snapshot.calendarTimestamp);
  const clock = [snapshot.hour, snapshot.minute, snapshot.second]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  const PhaseIcon =
    snapshot.phase === 'dawn' ? Sunrise
      : snapshot.phase === 'day' ? Sun
        : snapshot.phase === 'dusk' ? Sunset
          : Moon;

  const navigationItem = NAVIGATION_ITEMS.find((item) => item.id === moduleId);
  const environment = IVX_MODULE_EXPERIENCES[moduleId] ?? {
    environment: navigationItem?.label ?? 'Application Module',
    description: 'Module environment details are not yet registered. The main application remains available.',
  };
  const contract = IVX_SCENE_REGISTRY[moduleId];
  const EnvironmentIcon = navigationItem?.icon ?? Globe2;
  const capabilities = resolveIvxCapabilities(
    state.settings,
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const showEnvironment = moduleId !== 'settings';
  const environmentAsset = variant === 'full' && showEnvironment && capabilities.allowRichImagery && !MODULES_WITH_EXISTING_SCENE.has(moduleId)
    ? getIvxAsset(contract?.assetKey)
    : null;
  const careerPosition = moduleId === 'career' && state.career
    ? TXT_CAREER_LEVELS.find((level) => level.id === state.career?.positionId)
    : undefined;

  useEffect(() => {
    if (controlledEvidenceOpen === undefined) {
      setUncontrolledEvidenceOpen(false);
    }
  }, [moduleId, controlledEvidenceOpen]);

  const showEvidence = moduleId !== 'dashboard' && moduleId !== 'operations' && moduleId !== 'settings' && moduleId !== 'shop';
  const evidenceContext = useMemo(() => {
    if (!evidenceOpen) return null;
    return resolveIvxAiContext(state, economy, buildModuleSnapshot(moduleId, state, economy));
  }, [evidenceOpen, moduleId, state, economy]);

  const evidenceModal = showEvidence && evidenceContext && (
    <IvxAiContextPanel
      open={evidenceOpen}
      context={evidenceContext}
      onClose={() => setEvidenceOpen(false)}
      onNavigate={onNavigate}
    />
  );

  if (variant === 'desktop') {
    return (
      <>
        <div
          className="inline-flex shrink-0 items-center gap-2"
          aria-label="Simulation clock and cycle"
        >
          <div
            className="inline-flex min-h-[36px] items-center gap-2 rounded-[2px] border border-[rgba(212,175,55,0.16)] bg-transparent px-2.5 py-1 whitespace-nowrap"
            title={`${environment.environment} · ${dateLabel} · World Day ${snapshot.dayNumber} · ${PHASE_LABELS[snapshot.phase]}`}
          >
            <PhaseIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span
              data-testid="world-clock-time"
              className="font-mono tabular-nums text-xs font-medium tracking-[0.04em] text-[var(--text-primary)]"
            >
              {clock}
            </span>
            <span aria-hidden="true" className="hidden xl:inline-block h-3 w-px bg-[var(--border-subtle)]" />
            <span className="hidden xl:inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.11em] text-[var(--text-muted)]">
              <span>Day</span>
              <strong className="font-mono tabular-nums font-semibold text-[var(--accent-champagne)]">
                {snapshot.dayNumber}
              </strong>
            </span>
            <span aria-hidden="true" className="hidden xl:inline-block h-3 w-px bg-[var(--border-subtle)]" />
            <span className="hidden xl:inline text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
              {PHASE_LABELS[snapshot.phase]}
            </span>
          </div>

          {showEvidence && (
            <button
              type="button"
              onPointerDown={() => playTileNav()}
              onClick={() => setEvidenceOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={evidenceOpen}
              aria-label="Open module evidence"
              title={`Evidence · ${environment.environment}`}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border border-[#D4AF37]/30 bg-transparent px-2.5 py-1.5 text-xs font-medium text-[var(--accent-champagne)] hover:border-[var(--border-gold)] hover:bg-[#D4AF37]/12 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span className="hidden xl:inline">Evidence</span>
            </button>
          )}
        </div>
        {evidenceModal}
      </>
    );
  }

  if (variant === 'mobile') {
    return (
      <>
        <div
          className="flex w-full min-w-0 items-center justify-between gap-2 text-[11px]"
          aria-label="Simulation clock and cycle"
        >
          <div
            className="flex min-w-0 items-center gap-2 whitespace-nowrap overflow-hidden"
            title={`${dateLabel} · World Day ${snapshot.dayNumber} · ${PHASE_LABELS[snapshot.phase]}`}
          >
            <PhaseIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span
              data-testid="world-clock-time"
              className="font-mono tabular-nums font-medium tracking-[0.03em] text-[var(--text-primary)]"
            >
              {clock}
            </span>
            <span aria-hidden="true" className="h-2.5 w-px shrink-0 bg-[var(--border-subtle)]" />
            <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              <span className="hidden min-[390px]:inline">Day </span>
              <span className="min-[390px]:hidden">D</span>
              <strong className="font-mono tabular-nums font-semibold text-[var(--accent-champagne)]">
                {snapshot.dayNumber}
              </strong>
            </span>
            <span aria-hidden="true" className="h-2.5 w-px shrink-0 bg-[var(--border-subtle)]" />
            <span className="truncate text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)]">
              {PHASE_LABELS[snapshot.phase]}
            </span>
          </div>

          {showEvidence && (
            <button
              type="button"
              onPointerDown={() => playTileNav()}
              onClick={() => setEvidenceOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={evidenceOpen}
              aria-label="Open module evidence"
              className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-[2px] border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)] hover:border-[var(--border-gold)] hover:bg-[#D4AF37]/18 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="h-3 w-3 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Evidence</span>
            </button>
          )}
        </div>
        {evidenceModal}
      </>
    );
  }

  return (
    <>
      <section
        className={`bv-world-hud mb-4 ${showEnvironment ? '' : 'bv-world-hud--quiet'}`}
        aria-label={showEnvironment ? 'World environment and simulation clock' : 'Simulation clock'}
      >
        {showEnvironment && <div className="bv-world-hud__environment">
          <div className="bv-world-hud__visual" aria-hidden="true">
            {environmentAsset ? (
              <img src={environmentAsset.src} alt="" loading="lazy" decoding="async" />
            ) : (
              <div className="bv-world-hud__schematic">
                <EnvironmentIcon />
              </div>
            )}
          </div>
          <div className="bv-world-hud__identity">
            <div className="bv-world-hud__eyebrow">Simulation Environment</div>
            <div className="bv-world-hud__title">{environment.environment}</div>
            <p className="bv-world-hud__description">{environment.description}</p>
            {careerPosition && (
              <span className="bv-world-hud__role">
                Current role · {careerPosition.title}
              </span>
            )}
          </div>
        </div>}

        <div className="bv-world-hud__telemetry">
          <div className="bv-world-hud__clock">
            <div className="bv-world-hud__phase" aria-hidden="true">
              <PhaseIcon />
            </div>
            <div className="min-w-0">
              <div className="bv-world-hud__time" data-testid="world-clock-time">{clock}</div>
              <div className="bv-world-hud__date">{dateLabel}</div>
            </div>
          </div>

          <div className="bv-world-hud__stat">
            <span>World Day</span>
            <strong>{snapshot.dayNumber}</strong>
          </div>
          <div className="bv-world-hud__stat">
            <span>Cycle</span>
            <strong>{PHASE_LABELS[snapshot.phase]}</strong>
          </div>
          {showEvidence && (
            <button
              type="button"
              className="bv-world-hud__evidence"
              onPointerDown={() => playTileNav()}
              onClick={() => setEvidenceOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={evidenceOpen}
            >
              <Eye aria-hidden="true" />
              <span>Evidence</span>
            </button>
          )}
        </div>
      </section>

      {evidenceModal}
    </>
  );
}
