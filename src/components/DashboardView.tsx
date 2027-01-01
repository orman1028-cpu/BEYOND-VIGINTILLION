import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Power,
  Sparkles,
  Zap,
} from 'lucide-react';
import { progressRatio } from '../engine/bigNum';
import { SECTORS } from '../engine/data/industries';
import { getNextWealthMilestone } from '../engine/data/milestones';
import { evaluateStrategicAdvice, type StrategicMetricChip } from '../engine/strategicAdvisor';
import type {
  EconomicSummary,
  GameState,
  NavTab,
  ResearchBranchId,
  SectorId,
  SupplyChainId,
} from '../engine/types';
import { buildModuleSnapshot, resolveIvxAiContext } from '../ivx';
import { evaluateOnboardingSteps } from '../utils/uiLogic';
import { formatMoney } from '../utils/format';
import { OnboardingChecklistCard } from './OnboardingGuide';
import { RequirementList } from './RequirementList';
import { IvxAiContextPanel } from './ivx';
import { OrbitalSectorRing } from './core/OrbitalSectorRing';
import { SectorNodeInspector } from './core/SectorNodeInspector';
import { StatusLED } from './ui';
import { WealthLogScaleChart } from './visuals/WealthLogScaleChart';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface FloatingGain {
  id: number;
  x: number;
  y: number;
  text: string;
  hot?: boolean;
}

interface DashboardViewProps {
  state: GameState;
  economy: EconomicSummary;
  onCoreClick: () => void;
  onToggleAutoClicker: () => void;
  onNavigate: (tab: NavTab) => void;
  onNavigateEmpireSector?: (sectorId: SectorId) => void;
  onNavigateEmpireBusiness?: (sectorId: SectorId, businessId: string) => void;
  onNavigateResearchBranch?: (branchId: ResearchBranchId) => void;
  onNavigateOperationsChain?: (chainId: SupplyChainId) => void;
  onNavigateOperationsSection?: (section: 'workforce' | 'overhead' | 'procurement' | 'merger') => void;
  onNavigateOrganizationSection?: (section: 'overview' | 'leadership' | 'recruitment' | 'succession' | 'governance' | 'performance') => void;
  onNavigateInfrastructureSection?: (section: string) => void;
  onNavigateWorkforceSection?: (section: 'overview' | 'planning' | 'recruitment' | 'directory' | 'schedule' | 'leave' | 'individual-payroll' | 'performance' | 'wellbeing' | 'intelligence' | 'compliance') => void;
  onOpenGiftInVault?: (giftId: string) => void;
  onboardingDismissed?: boolean;
  onDismissOnboarding?: () => void;
  onStartTour?: () => void;
}

const CORE_IMAGE_PATH = VISUAL_ASSETS.wealthCore;

export function DashboardView({
  state,
  economy,
  onCoreClick,
  onToggleAutoClicker,
  onNavigate,
  onNavigateEmpireSector,
  onNavigateEmpireBusiness,
  onNavigateResearchBranch,
  onNavigateOperationsChain,
  onNavigateOperationsSection,
  onNavigateOrganizationSection,
  onNavigateInfrastructureSection,
  onNavigateWorkforceSection,
  onOpenGiftInVault,
  onboardingDismissed = true,
  onDismissOnboarding,
  onStartTour,
}: DashboardViewProps) {
  const [floats, setFloats] = useState<FloatingGain[]>([]);
  const [ripples, setRipples] = useState<number[]>([]);
  const [combo, setCombo] = useState(0);
  const [coreImgError, setCoreImgError] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [briefExpanded, setBriefExpanded] = useState(false);
  const [selectedSectorId, setSelectedSectorId] = useState<SectorId | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  const seqRef = useRef(0);
  const comboValueRef = useRef(0);
  const comboTimerRef = useRef<number | null>(null);
  const visualClickCountRef = useRef(0);
  const visualFlushTimerRef = useRef<number | null>(null);
  const cleanupTimersRef = useRef<number[]>([]);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const lastHapticAtRef = useRef(0);
  const coreRef = useRef<HTMLButtonElement | null>(null);
  const briefSectionRef = useRef<HTMLElement | null>(null);

  const reducedMotion = state.settings.animationQuality !== 'high' || state.settings.performanceMode;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const nextMilestone = getNextWealthMilestone(state.lifetimeEarned);
  const milestoneProgress = progressRatio(state.lifetimeEarned, nextMilestone.target, false);
  const strategicReport = useMemo(() => evaluateStrategicAdvice(state, economy), [state, economy]);
  const strategicAdvice = strategicReport.primary;

  // Determine the next recommended sector to highlight on the 15-sector orbital ring
  const recommendedSectorId = useMemo<SectorId | null>(() => {
    if (strategicAdvice.sectorTarget) return strategicAdvice.sectorTarget;
    if (strategicAdvice.chainTarget) {
      const chainRec = economy.supplyChains[strategicAdvice.chainTarget]?.recommendedSectorId;
      if (chainRec) return chainRec;
    }
    const readyUnowned = SECTORS.find((s) => {
      const m = economy.sectors[s.id];
      return m?.unlocked && m.ownedCompanies === 0;
    });
    if (readyUnowned) return readyUnowned.id;
    const nextLocked = SECTORS.find((s) => !economy.sectors[s.id]?.unlocked);
    return nextLocked?.id ?? null;
  }, [economy.sectors, economy.supplyChains, strategicAdvice.sectorTarget, strategicAdvice.chainTarget]);

  const dashboardAiContext = useMemo(() => {
    if (!evidenceOpen) return null;
    const snap = buildModuleSnapshot('dashboard', state, economy);
    return resolveIvxAiContext(state, economy, snap);
  }, [evidenceOpen, state, economy]);

  const flushVisualFeedback = useCallback(() => {
    const clickCount = visualClickCountRef.current;
    visualClickCountRef.current = 0;
    visualFlushTimerRef.current = null;
    if (clickCount <= 0) return;

    const nextCombo = Math.min(99, comboValueRef.current + clickCount);
    comboValueRef.current = nextCombo;
    setCombo(nextCombo);

    if (comboTimerRef.current !== null) window.clearTimeout(comboTimerRef.current);
    comboTimerRef.current = window.setTimeout(() => {
      comboValueRef.current = 0;
      comboTimerRef.current = null;
      setCombo(0);
    }, 1100);

    if (!reducedMotion) {
      const id = ++seqRef.current;
      const rect = coreRef.current?.getBoundingClientRect();
      const x =
        rect && lastPointerRef.current.x
          ? Math.max(24, Math.min(rect.width - 24, lastPointerRef.current.x - rect.left))
          : rect
            ? rect.width / 2
            : 96;
      const y =
        rect && lastPointerRef.current.y
          ? Math.max(16, Math.min(rect.height - 28, lastPointerRef.current.y - rect.top))
          : rect
            ? rect.height / 2 - 20
            : 72;
      const text = `+${formatMoney(economy.clickIncome, state.settings)}`;
      const isHot = nextCombo >= 5;

      setFloats((prev) => [...prev.slice(-3), { id, x, y, text, hot: isHot }]);
      setRipples((prev) => [...prev.slice(-2), id]);

      const cleanupTimer = window.setTimeout(() => {
        setFloats((prev) => prev.filter((f) => f.id !== id));
        setRipples((prev) => prev.filter((r) => r !== id));
        cleanupTimersRef.current = cleanupTimersRef.current.filter((t) => t !== cleanupTimer);
      }, 620);
      cleanupTimersRef.current.push(cleanupTimer);
    }
  }, [economy.clickIncome, reducedMotion, state.settings]);

  const handlePress = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      onCoreClick();
      visualClickCountRef.current += 1;
      if (e.clientX || e.clientY) {
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
      }

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (
        (lastHapticAtRef.current === 0 || now - lastHapticAtRef.current >= 120) &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        lastHapticAtRef.current = now;
        try {
          navigator.vibrate(8);
        } catch {
          // Ignore unsupported vibration permission errors.
        }
      }

      if (visualFlushTimerRef.current === null) {
        visualFlushTimerRef.current = window.setTimeout(flushVisualFeedback, 32);
      }
    },
    [onCoreClick, flushVisualFeedback]
  );

  useEffect(
    () => () => {
      if (visualFlushTimerRef.current !== null) window.clearTimeout(visualFlushTimerRef.current);
      cleanupTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      cleanupTimersRef.current = [];
      if (comboTimerRef.current !== null) window.clearTimeout(comboTimerRef.current);
    },
    []
  );

  const navigateStrategicTarget = (target: {
    target: NavTab;
    sectorTarget?: SectorId | null;
    businessTarget?: string | null;
    giftTarget?: string | null;
    researchBranchTarget?: ResearchBranchId | null;
    chainTarget?: SupplyChainId | null;
    focusSection?: string | null;
  }) => {
    setSelectedSectorId(null);
    if (target.giftTarget && onOpenGiftInVault) {
      onOpenGiftInVault(target.giftTarget);
    } else if (target.target === 'empire' && target.businessTarget && target.sectorTarget && onNavigateEmpireBusiness) {
      onNavigateEmpireBusiness(target.sectorTarget, target.businessTarget);
    } else if (target.target === 'operations' && target.chainTarget && onNavigateOperationsChain) {
      onNavigateOperationsChain(target.chainTarget);
    } else if (
      target.target === 'operations' &&
      (target.focusSection === 'workforce' ||
        target.focusSection === 'overhead' ||
        target.focusSection === 'procurement' ||
        target.focusSection === 'merger') &&
      onNavigateOperationsSection
    ) {
      onNavigateOperationsSection(target.focusSection);
    } else if (
      target.target === 'organization' &&
      (target.focusSection === 'overview' ||
        target.focusSection === 'leadership' ||
        target.focusSection === 'recruitment' ||
        target.focusSection === 'succession' ||
        target.focusSection === 'governance' ||
        target.focusSection === 'performance') &&
      onNavigateOrganizationSection
    ) {
      onNavigateOrganizationSection(target.focusSection);
    } else if (target.target === 'infrastructure' && target.focusSection && onNavigateInfrastructureSection) {
      onNavigateInfrastructureSection(target.focusSection);
    } else if (target.target === 'workforce' && target.focusSection && onNavigateWorkforceSection) {
      onNavigateWorkforceSection(target.focusSection as Parameters<NonNullable<typeof onNavigateWorkforceSection>>[0]);
    } else if (target.target === 'empire' && target.sectorTarget && onNavigateEmpireSector) {
      onNavigateEmpireSector(target.sectorTarget);
    } else if (target.target === 'research' && target.researchBranchTarget && onNavigateResearchBranch) {
      onNavigateResearchBranch(target.researchBranchTarget);
    } else {
      onNavigate(target.target);
    }
  };

  const handleOpenSectorRoute = useCallback(
    (sectorId: SectorId) => {
      setSelectedSectorId(null);
      if (onNavigateEmpireSector) {
        onNavigateEmpireSector(sectorId);
      } else {
        onNavigate('empire');
      }
    },
    [onNavigate, onNavigateEmpireSector]
  );

  const handleSelectSector = useCallback((sectorId: SectorId) => {
    setSelectedSectorId((prev) => (prev === sectorId ? null : sectorId));
  }, []);

  const handleToggleBrief = useCallback(() => {
    setBriefExpanded((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          briefSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
      return next;
    });
  }, []);

  const handleFocusCore = useCallback(() => {
    const coreBtn = coreRef.current;
    if (!coreBtn) return;
    coreBtn.focus({ preventScroll: true });
    coreBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const metricToneClass = (tone?: StrategicMetricChip['tone']) => {
    if (tone === 'danger') return 'text-[var(--led-critical)]';
    if (tone === 'warning') return 'text-[var(--led-warning)]';
    if (tone === 'positive') return 'text-[var(--led-operational)]';
    return 'text-[var(--text-primary)]';
  };

  const onboardingSteps = evaluateOnboardingSteps(state, economy);
  const allOnboardingDone = onboardingSteps.every((s) => s.done);
  const ownedSectorsRatio = `${economy.activeSectorCount}/${SECTORS.length}`;
  const selectedMetrics = selectedSectorId ? economy.sectors[selectedSectorId] : null;

  return (
    <div className="relative min-h-[calc(100dvh-7.5rem)] w-full overflow-x-clip bg-transparent text-[#FFFFFF]">
      {/* Main HUD Foreground floating directly over full-viewport Observatory backdrop */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-col gap-3.5 px-3.5 pt-3 pb-8 sm:gap-4 sm:px-6 sm:pt-4 lg:px-8">
        {/* Layer 1: Compact Era / Milestone Horizon Strip */}
        <section
          aria-label="Wealth Milestone Progress"
          data-tour-target="wealth-milestone"
          className="flex items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-2.5"
        >
          <div className="min-w-0 flex-1 max-w-xl">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E8C875]">
                {nextMilestone.name}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-[10px] text-[#E8C875]">
                {(milestoneProgress * 100).toFixed(0)}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1C1C1E]">
              <div
                className="h-full origin-left bg-gradient-to-r from-[#A88932] via-[#D4AF37] to-[#E8C875] transition-transform duration-300"
                style={{ transform: `scaleX(${Math.max(0.015, milestoneProgress)})` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 font-mono tabular-nums text-[10px] text-neutral-300">
              <span>
                {formatMoney(state.lifetimeEarned, state.settings)} /{' '}
                {formatMoney(nextMilestone.target, state.settings)}
              </span>
              <span className="hidden sm:inline text-neutral-400">
                Scale: {economy.currentScaleName}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleBrief}
            aria-expanded={briefExpanded}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-sm border border-[#D4AF37]/30 bg-black/35 px-3 text-[11px] font-medium text-[#E8C875] hover:border-[#E8C875] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{briefExpanded ? 'Hide Brief' : 'Brief'}</span>
            {briefExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </section>

        {/* Layer 2: Single Active Directive Strip */}
        <section
          aria-label="Active Directive"
          data-testid="strategic-advisor"
          data-tour-target="strategic-advisor"
          className="flex items-center justify-between gap-3 border border-[#D4AF37]/30 bg-[#101114]/72 px-3.5 py-2.5 backdrop-blur-md"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Zap
              className={`h-4 w-4 shrink-0 ${
                strategicAdvice.urgent ? 'text-[#E8C875]' : 'text-[#D4AF37]'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#D4AF37]">
                Active Directive · {strategicAdvice.category}
              </div>
              <div className="truncate text-xs sm:text-sm font-medium text-[#E8C875]">
                {strategicAdvice.title}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateStrategicTarget(strategicAdvice)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-sm bg-[#D4AF37] px-3.5 text-xs font-semibold text-[#000000] hover:bg-[#E8C875] active:scale-[0.985] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer whitespace-nowrap"
          >
            <span>Go</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>

        {/* Layer 3: Full-Bleed Wealth Core + 15-Sector Live Orbital Constellation */}
        <section className="flex flex-col items-center justify-center gap-5 py-1 sm:py-3 lg:flex-row lg:items-center lg:justify-center lg:gap-10">
          <div className="relative flex w-full flex-1 flex-col items-center justify-center">
            <OrbitalSectorRing
              economy={economy}
              settings={state.settings}
              selectedSectorId={selectedSectorId}
              recommendedSectorId={recommendedSectorId}
              onSelectSector={handleSelectSector}
              reducedMotion={reducedMotion}
            >
              <div
                data-tour-target="wealth-core"
                className="relative flex items-center justify-center"
              >
                {/* Expanding golden shockwave ripple */}
                {ripples.map((rId) => (
                  <span
                    key={rId}
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-4 rounded-full border border-[#E8C875]/70 animate-core-ripple"
                  />
                ))}

                {/* Static hairline horology bezel with cardinal micro-ticks */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-3 rounded-full border border-[#735D24]/60"
                >
                  <span className="absolute -top-[3px] left-1/2 h-1.5 w-px -translate-x-1/2 bg-[#E8C875]/70" />
                  <span className="absolute -bottom-[3px] left-1/2 h-1.5 w-px -translate-x-1/2 bg-[#E8C875]/70" />
                  <span className="absolute top-1/2 -left-[3px] h-px w-1.5 -translate-y-1/2 bg-[#E8C875]/70" />
                  <span className="absolute top-1/2 -right-[3px] h-px w-1.5 -translate-y-1/2 bg-[#E8C875]/70" />
                </div>

                <button
                  ref={coreRef}
                  type="button"
                  data-testid="wealth-core-btn"
                  onClick={handlePress}
                  aria-label={`Generate ${formatMoney(economy.clickIncome, state.settings)} cash`}
                  className="relative flex h-[162px] w-[162px] sm:h-[200px] sm:w-[200px] lg:h-[228px] lg:w-[228px] items-center justify-center overflow-hidden rounded-full border border-[#D4AF37]/80 bg-[#000000] transition-[transform,border-color] duration-150 ease-out hover:border-[#E8C875] active:scale-[0.985] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8C875]"
                >
                  {!coreImgError ? (
                    <img
                      src={CORE_IMAGE_PATH}
                      alt="Wealth Core medallion"
                      referrerPolicy="no-referrer"
                      onError={() => setCoreImgError(true)}
                      draggable={false}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85"
                    />
                  ) : (
                    <div className="pointer-events-none absolute inset-0 h-full w-full bg-[#101114]" />
                  )}

                  {/* Measured dark medallion veil so central HUD metrics stay razor-sharp */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 50%, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.68) 54%, rgba(0,0,0,0.34) 80%, rgba(0,0,0,0.58) 100%)',
                    }}
                  />

                  <div className="pointer-events-none relative z-10 flex flex-col items-center justify-center px-3 text-center">
                    <h1
                      className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#E8C875]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Wealth Core
                    </h1>
                    <div className="mt-1 font-mono tabular-nums text-base sm:text-xl font-bold text-[#E8C875]">
                      +{formatMoney(economy.clickIncome, state.settings)}
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-[10px] sm:text-[11px] text-[#A1A1AA]">
                      {economy.clickMultiplier.toFixed(2)}× · {state.totalClicks.toLocaleString('en-US')}
                    </div>
                    <span className="mt-1.5 text-[9px] sm:text-[10px] font-medium uppercase tracking-[0.14em] text-[#E8C875]/85">
                      {combo >= 3 ? `${combo}× Streak` : 'Tap Core'}
                    </span>
                  </div>
                </button>

                {/* Rhythm streak readout */}
                {combo >= 3 && (
                  <div
                    aria-hidden="true"
                    data-testid="click-combo"
                    className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 font-mono tabular-nums text-xs font-bold tracking-[0.1em] text-[#E8C875] whitespace-nowrap animate-fx-combo"
                  >
                    {combo}× RHYTHM
                  </div>
                )}

                {/* Floating numeric hit gains */}
                {floats.map((f) => (
                  <span
                    key={f.id}
                    aria-hidden="true"
                    className={`pointer-events-none absolute font-mono tabular-nums font-semibold animate-float-up whitespace-nowrap ${
                      f.hot ? 'text-base text-[#E8C875]' : 'text-sm text-[#D4AF37]'
                    }`}
                    style={{ left: `${f.x}px`, top: `${f.y}px` }}
                  >
                    {f.text}
                  </span>
                ))}
              </div>
            </OrbitalSectorRing>

            {/* Quiet contextual hint below the ring */}
            <p className="mt-1 text-center text-[11px] text-neutral-300/85">
              {selectedMetrics
                ? `${selectedMetrics.def.shortName} selected · Tap outside or press Esc to close`
                : recommendedSectorId && economy.sectors[recommendedSectorId]?.unlocked
                  ? `${economy.sectors[recommendedSectorId].def.shortName} ready · Tap any orbital node for route & synergies`
                  : 'Tap any orbital sector node to inspect requirements, synergies & route'}
            </p>
          </div>

          {/* Desktop Docked Sector Inspector Panel (progressive disclosure beside core) */}
          {isDesktop && selectedSectorId && (
            <SectorNodeInspector
              variant="desktop"
              sectorId={selectedSectorId}
              economy={economy}
              settings={state.settings}
              onClose={() => setSelectedSectorId(null)}
              onSelectSector={handleSelectSector}
              onOpenSectorRoute={handleOpenSectorRoute}
            />
          )}
        </section>

        {/* Layer 4: Compact Bottom Telemetry Strip (replaces redundant 2×2 SaaS KPI cards) */}
        <section
          aria-label="Empire Totals"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-y border-[#D4AF37]/20 bg-[#101114]/65 px-3 py-2 text-[11px] sm:text-xs backdrop-blur-sm"
        >
          <span className="text-neutral-400">
            Total Wealth{' '}
            <span className="font-mono tabular-nums font-semibold text-[#E8C875]">
              {formatMoney(economy.totalWealth, state.settings)}
            </span>
          </span>
          <span aria-hidden="true" className="text-neutral-600">
            ·
          </span>
          <span className="text-neutral-400">
            Assets{' '}
            <span className="font-mono tabular-nums font-semibold text-[#E8C875]">
              {formatMoney(economy.totalAssets, state.settings)}
            </span>
          </span>
          <span aria-hidden="true" className="text-neutral-600">
            ·
          </span>
          <span className="text-neutral-400">
            Sectors{' '}
            <span className="font-mono tabular-nums font-semibold text-[#E8C875]">
              {ownedSectorsRatio}
            </span>
          </span>
        </section>

        {/* Single Functional Core Control (only shown once Auto Core is unlocked) */}
        {economy.autoClickUnlocked && (
          <section
            aria-label="Wealth Core Automation"
            className="flex justify-center"
          >
            <button
              type="button"
              onClick={onToggleAutoClicker}
              className={`inline-flex h-11 min-w-[168px] items-center justify-center gap-2 rounded-sm border px-5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                state.settings.autoClickerEnabled
                  ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E8C875]'
                  : 'border-white/15 bg-black/45 text-neutral-300 hover:border-[#D4AF37]/45 hover:text-white'
              }`}
            >
              <Power className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Auto Core {state.settings.autoClickerEnabled ? 'On' : 'Off'}
              </span>
            </button>
          </section>
        )}

        {/* Optional compact onboarding checklist below the fold so Wealth Core owns the viewport */}
        {!onboardingDismissed && !allOnboardingDone && onDismissOnboarding && onStartTour && (
          <OnboardingChecklistCard
            steps={onboardingSteps}
            onNavigate={onNavigate}
            onFocusCore={handleFocusCore}
            onStartTour={onStartTour}
            onDismiss={onDismissOnboarding}
          />
        )}

        {/* Layer 5: Progressive Disclosure — Strategic Advisor Queue, Evidence & Wealth Scale */}
        {briefExpanded && (
          <section
            ref={briefSectionRef}
            aria-label="Strategic Brief and Wealth Scale"
            className="mt-2 space-y-5 border border-[#D4AF37]/25 bg-[#101114]/92 p-4 sm:p-6 backdrop-blur-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-neutral-300">
                <StatusLED
                  tone={strategicAdvice.urgent ? 'warning' : 'info'}
                  label={strategicAdvice.category}
                  size="xs"
                />
                <span>Strategic Brief</span>
              </div>
              <button
                type="button"
                onClick={() => setEvidenceOpen(true)}
                className="inline-flex items-center gap-1 border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] font-medium text-[#E8C875] hover:border-[#E8C875] cursor-pointer whitespace-nowrap transition-colors"
              >
                <Sparkles className="h-3 w-3 text-[#E8C875]" aria-hidden="true" />
                <span>Evidence</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <div>
                  <div className="text-sm font-semibold text-[#E8C875]">{strategicAdvice.title}</div>
                  <p className="mt-1 text-xs text-neutral-200 leading-relaxed">
                    {strategicAdvice.reason}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400 leading-relaxed">
                    {strategicAdvice.description}
                  </p>
                </div>

                {strategicAdvice.metrics.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-white/10 border border-white/10">
                    {strategicAdvice.metrics.slice(0, 6).map((metric) => (
                      <div key={metric.label} className="bg-[#1C1C1E] px-2.5 py-2 min-w-0">
                        <div className="text-[10px] text-neutral-400 truncate">{metric.label}</div>
                        <div
                          className={`mt-0.5 font-mono tabular-nums text-xs font-medium truncate ${metricToneClass(metric.tone)}`}
                        >
                          {metric.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {strategicAdvice.evalList && (
                  <div className="pt-2 border-t border-white/10">
                    <RequirementList evaluation={strategicAdvice.evalList} compact />
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigateStrategicTarget(strategicAdvice)}
                    className="inline-flex h-9 items-center gap-2 rounded-sm bg-[#D4AF37] px-4 text-xs font-semibold text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
                  >
                    <span>{strategicAdvice.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateStrategicTarget(strategicReport.secondaryAction)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-white/15 px-3.5 text-xs font-medium text-neutral-300 hover:border-[#D4AF37]/50 hover:text-[#E8C875] transition-colors cursor-pointer"
                  >
                    <span>{strategicReport.secondaryAction.label}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-5">
                {strategicReport.queue.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-neutral-400">
                      Next in Queue
                    </div>
                    <div className="divide-y divide-white/10 border border-white/10">
                      {strategicReport.queue.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateStrategicTarget(item)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[10px] uppercase tracking-wide text-neutral-400">
                              <span className="font-mono mr-1.5">#{idx + 2}</span>
                              <span className={item.urgent ? 'text-[#E8C875]' : 'text-[#D4AF37]'}>
                                {item.category}
                              </span>
                            </div>
                            <div className="text-xs text-[#E8C875] line-clamp-2">{item.title}</div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-px bg-white/10 border border-white/10 text-center">
                  <div className="bg-[#1C1C1E] p-2.5">
                    <div className="text-[10px] text-neutral-400">Lifetime</div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs text-[#E8C875] truncate">
                      {formatMoney(state.lifetimeEarned, state.settings)}
                    </div>
                  </div>
                  <div className="bg-[#1C1C1E] p-2.5">
                    <div className="text-[10px] text-neutral-400">Upgrades</div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs text-[#E8C875]">
                      {state.upgrades.length}
                    </div>
                  </div>
                  <div className="bg-[#1C1C1E] p-2.5">
                    <div className="text-[10px] text-neutral-400">Ascensions</div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs text-[#E8C875]">
                      {state.prestigeCount}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <WealthLogScaleChart state={state} compact />
          </section>
        )}
      </div>

      {/* Mobile Bottom-Sheet Sector Inspector */}
      {!isDesktop && (
        <SectorNodeInspector
          variant="mobile"
          sectorId={selectedSectorId}
          economy={economy}
          settings={state.settings}
          onClose={() => setSelectedSectorId(null)}
          onSelectSector={handleSelectSector}
          onOpenSectorRoute={handleOpenSectorRoute}
        />
      )}

      {dashboardAiContext && (
        <IvxAiContextPanel
          open={evidenceOpen}
          context={dashboardAiContext}
          onClose={() => setEvidenceOpen(false)}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
}
