import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Building2,
  Compass,
  FlaskConical,
  LayoutGrid,
  Save,
  Search,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useSovereignAudio } from '../audio/useSovereignAudio';
import type { NavTab, SectorId } from '../engine/types';
import type { NavigationItem } from '../navigation/registry';
import { OverlayPortal } from './ui';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { VISUAL_ASSETS } from './visuals/visualAssets';

export type HudPillarId = 'hq' | 'empire' | 'capital' | 'rd' | 'legacy';

interface HudPillarDefinition {
  id: HudPillarId;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  defaultTab: NavTab;
  moduleIds: readonly NavTab[];
}

export const HUD_PILLARS: readonly HudPillarDefinition[] = [
  {
    id: 'hq',
    label: 'HQ',
    shortLabel: 'HQ',
    description: 'Core command, correspondence, gifts & identity',
    icon: Shield,
    defaultTab: 'dashboard',
    moduleIds: ['dashboard', 'inbox', 'npc-contacts', 'gifts', 'profile', 'career', 'freelance', 'creator-economy'],
  },
  {
    id: 'empire',
    label: 'Empire',
    shortLabel: 'Empire',
    description: 'Companies, operations, workforce & global reach',
    icon: Building2,
    defaultTab: 'empire',
    moduleIds: ['empire', 'operations', 'inventory', 'asset-empire', 'workforce', 'organization', 'infrastructure', 'map', 'global-corporate'],
  },
  {
    id: 'capital',
    label: 'Capital',
    shortLabel: 'Capital',
    description: 'Banking, treasury, markets, upgrades & shop',
    icon: TrendingUp,
    defaultTab: 'corporate',
    moduleIds: ['banking', 'corporate', 'markets', 'upgrades', 'expansion', 'shop'],
  },
  {
    id: 'rd',
    label: 'R&D',
    shortLabel: 'R&D',
    description: 'Research tree, dependency graph & strategy lab',
    icon: FlaskConical,
    defaultTab: 'research',
    moduleIds: ['research', 'industries', 'taxonomy'],
  },
  {
    id: 'legacy',
    label: 'Legacy',
    shortLabel: 'Legacy',
    description: 'Prestige, milestones, rankings & preferences',
    icon: Sparkles,
    defaultTab: 'prestige',
    moduleIds: ['prestige', 'achievements', 'statistics', 'leaderboard', 'settings'],
  },
];

function getActivePillarId(tab: NavTab): HudPillarId {
  for (const pillar of HUD_PILLARS) {
    if (pillar.moduleIds.includes(tab)) return pillar.id;
  }
  return 'hq';
}

const BRAND_LOGO_PATH = `${import.meta.env.BASE_URL}assets/aistudio/1798801220608_08cb02c3.png`;

interface HudCommandDockProps {
  items: readonly NavigationItem[];
  activeTab: NavTab;
  hubOpen: boolean;
  netWealthText: string;
  cashFlowText: string;
  cashFlowNegative: boolean;
  savedTimeText: string;
  scrolledDown: boolean;
  unreadInboxCount: number;
  availableGiftsCount: number;
  newlyUnlockedSectorsCount: number;
  onNavigate: (tab: NavTab) => void;
  onToggleHub: () => void;
  onSave: () => void;
  onScrollTop: () => void;
}

export function HudCommandDock({
  items,
  activeTab,
  hubOpen,
  netWealthText,
  cashFlowText,
  cashFlowNegative,
  savedTimeText,
  scrolledDown,
  unreadInboxCount,
  availableGiftsCount,
  newlyUnlockedSectorsCount,
  onNavigate,
  onToggleHub,
  onSave,
  onScrollTop,
}: HudCommandDockProps) {
  const [openPillarId, setOpenPillarId] = useState<HudPillarId | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const { playTileNav } = useSovereignAudio();

  const itemById = useMemo(() => {
    const map = new Map<NavTab, NavigationItem>();
    for (const item of items) map.set(item.id, item);
    return map;
  }, [items]);

  const activePillarId = getActivePillarId(activeTab);

  // Dismiss floating sub-module tray on tab switch, outside click, or Escape.
  useEffect(() => {
    setOpenPillarId(null);
  }, [activeTab, hubOpen]);

  useEffect(() => {
    if (!openPillarId) return;
    const onPointerDown = (event: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(event.target as Node)) {
        setOpenPillarId(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpenPillarId(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [openPillarId]);

  const getPillarModules = (pillar: HudPillarDefinition): NavigationItem[] =>
    pillar.moduleIds
      .map((id) => itemById.get(id))
      .filter((item): item is NavigationItem => Boolean(item));

  const getPillarBadge = (pillarId: HudPillarId): number => {
    if (pillarId === 'empire') return newlyUnlockedSectorsCount;
    return 0;
  };

  const getModuleBadge = (tabId: NavTab): number => {
    if (tabId === 'inbox') return unreadInboxCount;
    if (tabId === 'gifts') return availableGiftsCount;
    if (tabId === 'empire') return newlyUnlockedSectorsCount;
    return 0;
  };

  const openPillar = openPillarId ? HUD_PILLARS.find((p) => p.id === openPillarId) ?? null : null;
  const openPillarModules = openPillar ? getPillarModules(openPillar) : [];

  return (
    <div ref={dockRef} className="bv-hud-dock-wrap relative shrink-0 z-30">
      {/* Contextual Floating Sub-Module Tray */}
      {openPillar && openPillarModules.length > 0 && (
        <div
          role="menu"
          aria-label={`${openPillar.label} modules`}
          className="bv-hud-tray absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-[min(calc(100vw-1rem),42rem)] p-2 shadow-2xl"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 px-2 py-1 border-b border-[var(--border-subtle)]">
            <div className="flex min-w-0 items-center gap-2">
              <openPillar.icon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span
                className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {openPillar.label}
              </span>
              <span className="hidden sm:inline truncate text-[11px] text-[var(--text-muted)]">
                {openPillar.description}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenPillarId(null)}
              aria-label={`Close ${openPillar.label} menu`}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
            {openPillarModules.map((mod) => {
              const Icon = mod.icon;
              const isActive = mod.id === activeTab;
              const badge = getModuleBadge(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  role="menuitem"
                  aria-current={isActive ? 'page' : undefined}
                  onPointerDown={() => playTileNav()}
                  onClick={() => {
                    onNavigate(mod.id);
                    setOpenPillarId(null);
                  }}
                  className={`bv-hud-tray-item group flex min-w-0 items-center gap-2.5 px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    isActive ? 'is-active' : ''
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--accent-gold)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--text-primary)]">
                    {mod.shortLabel}
                  </span>
                  {badge > 0 && (
                    <span className="shrink-0 rounded-full bg-[var(--led-warning-bg)] border border-[var(--led-warning-border)] px-1.5 py-[1px] font-mono text-[9px] font-semibold leading-tight text-[var(--led-warning)] tabular-nums">
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Bottom Command Dock */}
      <nav
        aria-label="Primary HUD command dock"
        data-tour-target="main-nav"
        className="bv-hud-dock safe-pb flex items-center justify-between gap-2 px-2 sm:px-4 lg:px-6"
      >
        {/* Left Live Telemetry (Wide Desktop) */}
        <div className="hidden xl:flex min-w-0 flex-1 items-center gap-4 text-[11px]">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="uppercase tracking-[0.14em] text-[10px] text-[var(--text-muted)]">Net Wealth</span>
            <span className="font-mono tabular-nums font-medium text-[var(--accent-champagne)]">
              {netWealthText}
            </span>
          </div>
          <span aria-hidden="true" className="h-3 w-px bg-[var(--border-subtle)]" />
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="uppercase tracking-[0.14em] text-[10px] text-[var(--text-muted)]">Flow</span>
            <span
              className={`font-mono tabular-nums font-medium ${
                cashFlowNegative ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold)]'
              }`}
            >
              {cashFlowText}
            </span>
          </div>
        </div>

        {/* Center 5-Pillar Command Dock + Tactical Hub */}
        <div className="flex w-full xl:w-auto items-center justify-between sm:justify-center gap-0.5 sm:gap-1">
          {HUD_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            const isActive = activePillarId === pillar.id;
            const isExpanded = openPillarId === pillar.id;
            const badge = getPillarBadge(pillar.id);
            const modules = getPillarModules(pillar);
            if (modules.length === 0) return null;

            return (
              <button
                key={pillar.id}
                type="button"
                aria-expanded={isExpanded}
                aria-haspopup="menu"
                aria-label={`${pillar.label} command pillar`}
                onPointerDown={() => playTileNav()}
                onClick={() => setOpenPillarId((current) => (current === pillar.id ? null : pillar.id))}
                className={`bv-hud-pillar relative flex flex-1 lg:flex-none flex-col lg:flex-row items-center justify-center gap-0.5 lg:gap-2 px-1.5 sm:px-3 lg:px-3.5 py-2 lg:py-2.5 text-[10px] lg:text-xs font-medium tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                  isActive ? 'is-active' : ''
                } ${isExpanded ? 'is-open' : ''}`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon className="h-[17px] w-[17px] lg:h-4 lg:w-4 shrink-0" aria-hidden="true" />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[14px] rounded-full bg-[var(--led-warning)] px-1 text-center font-mono text-[8px] font-bold leading-[14px] text-[#000000] tabular-nums">
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </span>
                <span className="truncate">{pillar.shortLabel}</span>
              </button>
            );
          })}

          <span aria-hidden="true" className="hidden lg:inline-block mx-1 h-5 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            aria-expanded={hubOpen}
            aria-label={hubOpen ? 'Close Command Deck' : 'Open Command Deck'}
            title="All Modules · Command Deck"
            onPointerDown={() => playTileNav()}
            onClick={onToggleHub}
            className={`bv-hud-pillar flex flex-1 lg:flex-none flex-col lg:flex-row items-center justify-center gap-0.5 lg:gap-2 px-1.5 sm:px-3 lg:px-3.5 py-2 lg:py-2.5 text-[10px] lg:text-xs font-medium tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
              hubOpen ? 'is-active is-open' : ''
            }`}
          >
            <LayoutGrid className="h-[17px] w-[17px] lg:h-4 lg:w-4 shrink-0" aria-hidden="true" />
            <span>Deck</span>
          </button>
        </div>

        {/* Right Save & Scroll Status (Wide Desktop) */}
        <div className="hidden xl:flex flex-1 items-center justify-end gap-3 text-[11px] text-[var(--text-muted)]">
          {scrolledDown && (
            <button
              type="button"
              onClick={onScrollTop}
              className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Top</span>
            </button>
          )}
          <span className="font-mono tabular-nums whitespace-nowrap">Saved {savedTimeText}</span>
          <button
            type="button"
            onClick={onSave}
            aria-label="Save game now"
            title="Save game now"
            className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

interface TacticalCommandHubProps {
  open: boolean;
  items: readonly NavigationItem[];
  activeTab: NavTab;
  performanceMode?: boolean;
  unreadInboxCount: number;
  availableGiftsCount: number;
  newlyUnlockedSectors: ReadonlySet<SectorId>;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenSearch: () => void;
  onOpenManual: () => void;
  onStartTour: () => void;
  onSave: () => void;
}

export function TacticalCommandHub({
  open,
  items,
  activeTab,
  performanceMode = false,
  unreadInboxCount,
  availableGiftsCount,
  newlyUnlockedSectors,
  onClose,
  onNavigate,
  onOpenSearch,
  onOpenManual,
  onStartTour,
  onSave,
}: TacticalCommandHubProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [bgFailed, setBgFailed] = useState(false);
  const { playTileNav } = useSovereignAudio();
  useOverlayFocus({
    open,
    containerRef,
    onClose,
  });

  const itemById = useMemo(() => {
    const map = new Map<NavTab, NavigationItem>();
    for (const item of items) map.set(item.id, item);
    return map;
  }, [items]);

  if (!open) return null;

  const getBadge = (tabId: NavTab): number => {
    if (tabId === 'inbox') return unreadInboxCount;
    if (tabId === 'gifts') return availableGiftsCount;
    if (tabId === 'empire') return newlyUnlockedSectors.size;
    return 0;
  };

  return (
    <OverlayPortal>
      <div
        role="presentation"
        className="bv-hud-hub-overlay fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          ref={containerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Command Deck — All Modules"
          tabIndex={-1}
          className="bv-hud-hub relative flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] w-full max-w-6xl flex-col overflow-hidden rounded-lg focus:outline-none safe-pt safe-pb"
        >
          {/* Immersive Sovereign Command Deck Environment Backdrop */}
          <div
            aria-hidden="true"
            data-testid="command-deck-backdrop"
            data-env-asset="commandDeckBridge"
            className="bv-hud-hub-bg pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#000000]"
          >
            {!performanceMode && !bgFailed && (
              <img
                src={VISUAL_ASSETS.commandDeckBridge}
                alt=""
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setBgFailed(true)}
                className="h-full w-full object-cover object-[50%_52%] sm:object-[50%_58%] opacity-80 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 72% 42% at 50% 0%, rgba(232,200,117,0.18), transparent 68%), radial-gradient(ellipse 68% 40% at 50% 96%, rgba(212,175,55,0.16), transparent 70%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.20) 42%, rgba(0,0,0,0.26) 68%, rgba(0,0,0,0.78) 100%)',
              }}
            />
          </div>

          {/* Command Deck Header */}
          <div className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-b border-[rgba(212,175,55,0.22)] bg-[rgba(16,17,20,0.82)] px-4 sm:px-6 py-3.5 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={BRAND_LOGO_PATH}
                alt="Beyond Vigintillion"
                className="h-9 w-9 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <h2
                  className="truncate text-sm sm:text-base font-semibold tracking-[0.1em] uppercase text-[var(--accent-champagne)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Command Deck
                </h2>
                <p className="hidden sm:block text-[11px] text-[var(--text-muted)]">
                  Jump directly to any active system across your empire
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSearch();
                }}
                className="inline-flex min-h-[36px] items-center gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--accent-gold-soft)] transition-colors cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
                <span className="hidden sm:inline font-mono text-[10px] text-[var(--text-muted)]">⌘K</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Command Deck"
                className="inline-flex h-9 w-9 items-center justify-center border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 5-Pillar Command Matrix */}
          <div className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-3.5">
              {HUD_PILLARS.map((pillar) => {
                const PillarIcon = pillar.icon;
                const modules = pillar.moduleIds
                  .map((id) => itemById.get(id))
                  .filter((item): item is NavigationItem => Boolean(item));
                if (modules.length === 0) return null;

                return (
                  <section
                    key={pillar.id}
                    className="min-w-0 space-y-2 rounded-md border border-[rgba(212,175,55,0.20)] bg-[rgba(16,17,20,0.68)] p-3 backdrop-blur-[2px] shadow-[0_10px_28px_rgba(0,0,0,0.42)]"
                  >
                    <div className="flex items-center gap-2 border-b border-[rgba(212,175,55,0.16)] pb-2">
                      <PillarIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                      <h3
                        className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold-bright)]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {pillar.label}
                      </h3>
                    </div>

                    <div className="space-y-1">
                      {modules.map((mod) => {
                        const ModIcon = mod.icon;
                        const isActive = mod.id === activeTab;
                        const badge = getBadge(mod.id);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            aria-current={isActive ? 'page' : undefined}
                            onPointerDown={() => playTileNav()}
                            onClick={() => {
                              onNavigate(mod.id);
                              onClose();
                            }}
                            className={`bv-hud-tray-item flex w-full min-w-0 items-start gap-2.5 rounded-sm px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              isActive ? 'is-active' : ''
                            }`}
                          >
                            <ModIcon
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                isActive ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--accent-gold)]'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                                  {mod.label}
                                </span>
                                {badge > 0 && (
                                  <span className="shrink-0 rounded-full bg-[var(--led-warning-bg)] border border-[var(--led-warning-border)] px-1.5 py-[1px] font-mono text-[9px] font-semibold leading-tight text-[var(--led-warning)] tabular-nums">
                                    {badge > 9 ? '9+' : badge}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 line-clamp-1 text-[10px] text-[var(--text-muted)]">
                                {mod.shortLabel}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>

          {/* Utility Strip */}
          <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[rgba(212,175,55,0.20)] bg-[rgba(16,17,20,0.88)] px-4 sm:px-6 py-2.5 text-xs backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <button
                type="button"
                onPointerDown={() => playTileNav()}
                onClick={() => {
                  onClose();
                  onOpenManual();
                }}
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Field Manual</span>
              </button>
              <button
                type="button"
                onPointerDown={() => playTileNav()}
                onClick={() => {
                  onClose();
                  onStartTour();
                }}
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Guided Tour</span>
              </button>
              <button
                type="button"
                onPointerDown={() => playTileNav()}
                onClick={() => {
                  onClose();
                  onNavigate('settings');
                }}
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Settings</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onSave}
              className="inline-flex items-center gap-1.5 text-[var(--accent-gold)] hover:text-[var(--accent-gold-bright)] font-medium transition-colors cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Checkpoint</span>
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
