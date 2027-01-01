import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Copy,
  Database,
  Download,
  Lock,
  RotateCcw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  TriangleAlert,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useSovereignAudio } from '../audio/useSovereignAudio';
import type { NumberFormatMode } from '../engine/bigNum';
import type { SaveStorageAccess } from '../engine/indexedDbSave';
import type { LocalRivalLeagueState } from '../engine/rivalLeague';
import { importBackupBundle, SAVE_SCHEMA_VERSION } from '../engine/saveManager';
import type { CurrencyDisplay, GameSettings, GameState } from '../engine/types';
import { inspectBackupText } from '../utils/uiLogic';
import { PwaControls } from './PwaControls';
import { OverlayPortal } from './ui/OverlayPortal';
import { ToggleSwitch } from './ui/ToggleSwitch';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

type SettingsTab = 'display' | 'backup' | 'guide';
type MobileDisplayPane = 'format' | 'switches';
type MobileBackupPane = 'snapshot' | 'danger';

interface SettingsViewProps {
  state: GameState;
  lastSavedAt: number;
  saveStorageAccess: SaveStorageAccess;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onManualSave: () => void;
  onExportBackup: () => string | null;
  onRestoreState: (restored: GameState, restoredLeague?: LocalRivalLeagueState | null) => boolean;
  onResetGame: () => boolean | Promise<boolean>;
  onNotify: (msg: string) => void;
  onStartTour?: () => void;
  onOpenManual?: () => void;
  onRestoreOnboarding?: () => void;
}

export function SettingsView({
  state,
  lastSavedAt,
  saveStorageAccess,
  onUpdateSettings,
  onManualSave,
  onExportBackup,
  onRestoreState,
  onResetGame,
  onNotify,
  onStartTour,
  onOpenManual,
  onRestoreOnboarding,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('display');
  const [mobileDisplayPane, setMobileDisplayPane] = useState<MobileDisplayPane>('format');
  const [mobileBackupPane, setMobileBackupPane] = useState<MobileBackupPane>('snapshot');
  const [backupText, setBackupText] = useState('');
  const [importError, setImportError] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const { playTileNav, playSovereignLock } = useSovereignAudio();

  useOverlayFocus({
    open: resetConfirmOpen,
    containerRef: dialogRef,
    onClose: () => setResetConfirmOpen(false),
    trapFocus: true,
    restoreFocus: true,
  });

  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('bv_high_contrast_v1') === '1';
    } catch {
      return false;
    }
  });

  const handleToggleHighContrast = (next: boolean) => {
    setHighContrast(next);
    try {
      window.localStorage.setItem('bv_high_contrast_v1', next ? '1' : '0');
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    document.documentElement.classList.toggle('theme-high-contrast', next);
    window.dispatchEvent(new Event('bv:high-contrast-changed'));
    onNotify(next ? 'High Contrast Mode enabled' : 'High Contrast Mode disabled');
  };

  const backupInfo = useMemo(() => inspectBackupText(backupText), [backupText]);

  useEffect(() => {
    if (!resetConfirmOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResetConfirmOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [resetConfirmOpen]);

  const handleGenerateBackup = () => {
    const code = onExportBackup();
    if (!code) {
      setImportError('The latest progress could not be saved. Backup was not generated.');
      return;
    }
    setBackupText(code);
    setImportError('');
    onNotify('Backup code generated from the latest saved progress');
  };

  const handleCopyBackup = async () => {
    // Always export a fresh checkpoint; never copy an older code left in the text area.
    const code = onExportBackup();
    if (!code) {
      setImportError('The latest progress could not be saved. Backup was not copied.');
      return;
    }
    setBackupText(code);
    setImportError('');
    try {
      await navigator.clipboard.writeText(code);
      onNotify('Latest backup copied to clipboard');
    } catch {
      onNotify('Latest backup generated below — copy manually');
    }
  };

  const handleImport = () => {
    setImportError('');
    const parsed = importBackupBundle(backupText);
    if (!parsed) {
      setImportError('Invalid or corrupted backup code. Nothing was modified.');
      return;
    }
    const restored = onRestoreState(parsed.state, parsed.rivalLeague);
    if (!restored) {
      setImportError('Restore could not be committed to local storage. The previous empire remains active.');
      return;
    }
    onNotify('Empire restored from backup');
  };

  const s = state.settings;
  const savedTimeLabel = new Date(lastSavedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const storageLabel = saveStorageAccess.mode === 'indexeddb' ? 'IndexedDB' : 'Local mirror';

  return (
    <div className="w-full min-w-0 max-w-6xl mx-auto space-y-2.5 sm:space-y-3.5">
      <ModuleBanner
        compact
        minHeightClass="min-h-[72px] sm:min-h-[86px]"
        imageSrc={VISUAL_ASSETS.careerPenthouse}
        imageAlt="Quiet luxury executive study overlooking twilight city lights"
        objectPosition="72% 44%"
        kicker="System Console"
        title="Settings & Data Management"
        description="Display preferences never alter economic balance."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <div className="border border-white/[0.12] bg-black/55 px-2.5 py-1 backdrop-blur-sm">
              <div className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                {storageLabel} · v{SAVE_SCHEMA_VERSION}
              </div>
              <div className="text-[11px] sm:text-xs font-mono tabular-nums text-[var(--accent-champagne)]">
                Saved {savedTimeLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={onManualSave}
              className="inline-flex min-h-[36px] items-center gap-1.5 border border-[#D4AF37]/45 bg-[#D4AF37]/12 px-3 py-1.5 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Save Now</span>
            </button>
          </div>
        }
      />

      {/* 3-Tab Command Bar */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="grid grid-cols-3 gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 min-w-0"
      >
        {(
          [
            {
              id: 'display' as const,
              mobileLabel: 'Display',
              desktopLabel: 'Display & Audio',
              icon: SlidersHorizontal,
            },
            {
              id: 'backup' as const,
              mobileLabel: 'Backup',
              desktopLabel: 'Backup & Reset',
              icon: Database,
            },
            {
              id: 'guide' as const,
              mobileLabel: 'Guide & App',
              desktopLabel: 'Guide & Offline App',
              icon: Compass,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-settings-tab={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-w-0 inline-flex min-h-[38px] items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer border ${
                active
                  ? 'border-[#D4AF37]/55 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.03]'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]'}`}
                aria-hidden="true"
              />
              <span className="sm:hidden truncate">{tab.mobileLabel}</span>
              <span className="hidden sm:inline truncate">{tab.desktopLabel}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DISPLAY, AMOLED OBSIDIAN LOCK & SIMULATION CONTROLS */}
      {activeTab === 'display' && (
        <div role="tabpanel" aria-label="Display and Audio preferences" className="space-y-2.5 min-w-0">
          {/* Mobile Sub-Pane Switcher (<768px keeps vertical height <= 1.00x viewport) */}
          <div className="grid grid-cols-2 gap-1.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileDisplayPane('format')}
              className={`min-h-[34px] border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                mobileDisplayPane === 'format'
                  ? 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              Visual &amp; Formatting
            </button>
            <button
              type="button"
              onClick={() => setMobileDisplayPane('switches')}
              className={`min-h-[34px] border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                mobileDisplayPane === 'switches'
                  ? 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              Simulation Switches (6)
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2 items-start min-w-0">
            {/* Left Panel: Formatting, Surface Theme Lock & Accessibility */}
            <section
              className={`${
                mobileDisplayPane === 'format' ? 'block' : 'hidden'
              } md:block min-w-0 overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 sm:p-4 space-y-2.5`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                <h2
                  className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Formatting &amp; Surface Contrast
                </h2>
                <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--text-muted)] shrink-0">
                  Visual HUD
                </span>
              </div>

              {/* Locked AMOLED Obsidian Canonical Surface */}
              <div
                data-theme-option="amoled"
                data-theme-selected="true"
                className="min-w-0 border border-[#735D24] bg-[#1C1C1E] px-3 py-2 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-4 w-4 border border-[#735D24] bg-[#000000] shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-champagne)]">
                      <span>AMOLED Obsidian</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      Canonical OLED luxury black &amp; gold theme
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--accent-gold-bright)] shrink-0">
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Active</span>
                </span>
              </div>

              {/* High Contrast Mode Toggle */}
              <div className="min-w-0 border border-white/[0.06] bg-[var(--bg-inset)] px-3 py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)]">High Contrast Mode</div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                    Boosts hairline borders and label contrast across OLED panels.
                  </p>
                </div>
                <div className="shrink-0">
                  <ToggleSwitch
                    label="Toggle High Contrast Mode"
                    checked={highContrast}
                    onChange={handleToggleHighContrast}
                  />
                </div>
              </div>

              {/* 2x2 Compact Select Matrix */}
              <div className="grid grid-cols-2 gap-2 min-w-0">
                <div className="min-w-0 border border-white/[0.06] bg-[var(--bg-inset)] p-2 sm:p-2.5 space-y-1">
                  <label
                    htmlFor="setting-format"
                    className="block text-[11px] font-medium text-[var(--text-primary)] truncate"
                  >
                    Number Format
                  </label>
                  <select
                    id="setting-format"
                    value={s.numberFormat}
                    onChange={(e) => onUpdateSettings({ numberFormat: e.target.value as NumberFormatMode })}
                    className="w-full min-w-0 min-h-[36px] bg-[var(--bg-elevated)] border border-white/[0.14] text-xs text-[var(--text-primary)] px-2 py-1 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                  >
                    <option value="standard">Standard (Vg)</option>
                    <option value="scientific">Scientific (eN)</option>
                    <option value="engineering">Engineering (e3n)</option>
                  </select>
                </div>

                <div className="min-w-0 border border-white/[0.06] bg-[var(--bg-inset)] p-2 sm:p-2.5 space-y-1">
                  <label
                    htmlFor="setting-currency"
                    className="block text-[11px] font-medium text-[var(--text-primary)] truncate"
                  >
                    Currency Display
                  </label>
                  <select
                    id="setting-currency"
                    value={s.currencyDisplay}
                    onChange={(e) => onUpdateSettings({ currencyDisplay: e.target.value as CurrencyDisplay })}
                    className="w-full min-w-0 min-h-[36px] bg-[var(--bg-elevated)] border border-white/[0.14] text-xs text-[var(--text-primary)] px-2 py-1 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                  >
                    <option value="USD">US Dollar ($)</option>
                    <option value="CRD">Credits (₵)</option>
                    <option value="GLD">Gold Units (Au)</option>
                  </select>
                </div>

                <div className="min-w-0 border border-white/[0.06] bg-[var(--bg-inset)] p-2 sm:p-2.5 space-y-1">
                  <label
                    htmlFor="setting-anim"
                    className="block text-[11px] font-medium text-[var(--text-primary)] truncate"
                  >
                    Animation Quality
                  </label>
                  <select
                    id="setting-anim"
                    value={s.animationQuality}
                    onChange={(e) =>
                      onUpdateSettings({ animationQuality: e.target.value as GameSettings['animationQuality'] })
                    }
                    className="w-full min-w-0 min-h-[36px] bg-[var(--bg-elevated)] border border-white/[0.14] text-xs text-[var(--text-primary)] px-2 py-1 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                  >
                    <option value="high">High</option>
                    <option value="reduced">Reduced</option>
                  </select>
                </div>

                <div className="min-w-0 border border-white/[0.06] bg-[var(--bg-inset)] p-2 sm:p-2.5 space-y-1">
                  <label
                    htmlFor="setting-offline-hours"
                    className="block text-[11px] font-medium text-[var(--text-primary)] truncate"
                  >
                    Max Offline Cap
                  </label>
                  <select
                    id="setting-offline-hours"
                    value={s.maxOfflineHours}
                    onChange={(e) => onUpdateSettings({ maxOfflineHours: Number(e.target.value) })}
                    className="w-full min-w-0 min-h-[36px] bg-[var(--bg-elevated)] border border-white/[0.14] text-xs font-mono tabular-nums text-[var(--text-primary)] px-2 py-1 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                  >
                    <option value={4}>4 hours</option>
                    <option value={8}>8 hours</option>
                    <option value={12}>12 hours</option>
                    <option value={24}>24 hours</option>
                    <option value={48}>48 hours</option>
                    <option value={72}>72 hours</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Right Panel: Simulation & Feedback Switches */}
            <section
              className={`${
                mobileDisplayPane === 'switches' ? 'block' : 'hidden'
              } md:block min-w-0 overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 sm:p-4 space-y-2.5`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                <h2
                  className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Simulation &amp; Audio Controls
                </h2>
                <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--text-muted)] shrink-0">
                  6 Switches
                </span>
              </div>

              <div className="divide-y divide-white/[0.06] border border-white/[0.06] bg-[var(--bg-inset)] min-w-0">
                {[
                  {
                    key: 'soundEnabled' as const,
                    label: 'Sound Effects',
                    desc: 'Master audio output for tactile strikes, acquisitions, and ascensions.',
                  },
                  {
                    key: 'sovereignAudioEnabled' as const,
                    label: 'Sovereign Modal Acoustics',
                    desc: 'Monolith Vault brass resonance for HUD navigation, Wealth Core, and locks.',
                  },
                  {
                    key: 'autoSaveEnabled' as const,
                    label: 'Automatic Save',
                    desc: 'Persist progress periodically with checksum verification.',
                  },
                  {
                    key: 'showOfflineReport' as const,
                    label: 'Offline Progress Report',
                    desc: 'Show itemized offline earnings when returning.',
                  },
                  {
                    key: 'compactNumbers' as const,
                    label: 'Compact Number Display',
                    desc: 'Use concise abbreviations for large figures.',
                  },
                  {
                    key: 'performanceMode' as const,
                    label: 'Performance Mode',
                    desc: 'Disable extra decorative motion to conserve battery.',
                  },
                ].map((item) => (
                  <div key={item.key} className="px-3 py-2 flex items-center justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)]">{item.label}</div>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{item.desc}</p>
                    </div>
                    <div className="shrink-0">
                      <ToggleSwitch
                        checked={s[item.key]}
                        onChange={(next) => onUpdateSettings({ [item.key]: next })}
                        label={item.label}
                        testId={`setting-toggle-${item.key}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Acoustic Audition Strip */}
              <div className="min-w-0 border border-white/[0.06] bg-[var(--bg-inset)] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  {s.soundEnabled && s.sovereignAudioEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                      {!s.soundEnabled
                        ? 'Audio Output Muted'
                        : s.sovereignAudioEnabled
                          ? 'Monolith Vault Brass Active'
                          : 'Legacy Chime Fallback Active'}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate">
                      {!s.soundEnabled
                        ? 'Enable Sound Effects above to audition acoustic cues.'
                        : !s.sovereignAudioEnabled
                          ? 'Enable Sovereign Modal Acoustics above to test modal brass.'
                          : 'Audition modal strike & magnetic reserve lock cues.'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-testid="audition-tile-nav"
                    disabled={!s.soundEnabled || !s.sovereignAudioEnabled}
                    onPointerDown={() => {
                      if (s.soundEnabled && s.sovereignAudioEnabled) playTileNav();
                    }}
                    onClick={(e) => {
                      if (e.detail === 0 && s.soundEnabled && s.sovereignAudioEnabled) playTileNav();
                    }}
                    className="min-h-[34px] border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-1 text-[11px] font-medium text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Test Tile Nav
                  </button>
                  <button
                    type="button"
                    data-testid="audition-sovereign-lock"
                    disabled={!s.soundEnabled || !s.sovereignAudioEnabled}
                    onPointerDown={() => {
                      if (s.soundEnabled && s.sovereignAudioEnabled) playSovereignLock();
                    }}
                    onClick={(e) => {
                      if (e.detail === 0 && s.soundEnabled && s.sovereignAudioEnabled) playSovereignLock();
                    }}
                    className="min-h-[34px] border border-[#D4AF37]/45 bg-[#D4AF37]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Test Lock
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: BACKUP, RESTORE & RESET DANGER ZONE */}
      {activeTab === 'backup' && (
        <div role="tabpanel" aria-label="Backup and empire reset controls" className="space-y-2.5 min-w-0">
          {/* Mobile Sub-Pane Switcher (<768px) */}
          <div className="grid grid-cols-2 gap-1.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileBackupPane('snapshot')}
              className={`min-h-[34px] border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                mobileBackupPane === 'snapshot'
                  ? 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              Backup &amp; Restore
            </button>
            <button
              type="button"
              onClick={() => setMobileBackupPane('danger')}
              className={`min-h-[34px] border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                mobileBackupPane === 'danger'
                  ? 'border-[#FFFFFF]/55 bg-[#1C1C1E] text-[#FFFFFF]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              Reset Empire
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-12 items-start min-w-0">
            {/* Checksum Backup & Restore */}
            <section
              className={`${
                mobileBackupPane === 'snapshot' ? 'block' : 'hidden'
              } md:block md:col-span-8 min-w-0 overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 sm:p-4 space-y-3`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                <div className="min-w-0">
                  <h2
                    className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Checksum Backup &amp; Restore
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Export a verified snapshot before resetting or moving devices.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onManualSave}
                  className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4AF37]/45 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                  <span>Save Now</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 min-w-0">
                <div className="min-w-0 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-[var(--text-muted)] truncate">
                    Primary storage
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[var(--text-primary)] truncate">
                    {saveStorageAccess.mode === 'indexeddb' ? 'IndexedDB' : 'localStorage'}
                  </p>
                </div>
                <div className="min-w-0 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-[var(--text-muted)] truncate">
                    Save schema
                  </p>
                  <p className="mt-0.5 text-xs font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    v{SAVE_SCHEMA_VERSION}
                  </p>
                </div>
                <div className="min-w-0 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-[var(--text-muted)] truncate">
                    Tab writer
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[var(--text-primary)] truncate">
                    Single active
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <textarea
                  value={backupText}
                  onChange={(e) => {
                    setBackupText(e.target.value);
                    if (importError) setImportError('');
                  }}
                  rows={3}
                  aria-label="Backup save code"
                  aria-describedby="backup-char-counter"
                  placeholder="Click Export Code to generate a backup snapshot, or paste a saved code here to restore."
                  className="w-full min-w-0 bg-[#1C1C1E] border border-[#292929] p-2.5 text-xs font-mono text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                />
                <div
                  id="backup-char-counter"
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <span
                    className={
                      backupInfo.trimmedLength === 0
                        ? 'text-[var(--text-muted)]'
                        : backupInfo.looksFormatted
                          ? 'text-[var(--accent-gold-bright)]'
                          : 'text-[#E8C875]'
                    }
                  >
                    {backupInfo.statusLabel}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {backupInfo.charCount.toLocaleString('en-US')} chars
                  </span>
                </div>
              </div>

              {importError && (
                <div
                  role="alert"
                  className="border border-[#FFFFFF]/40 bg-[#1C1C1E] px-3 py-2 text-xs text-[#FFFFFF]"
                >
                  {importError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateBackup}
                  className="inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/[0.15] text-[var(--text-primary)] hover:bg-white/[0.06] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export Code</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyBackup}
                  className="inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/[0.15] text-[var(--text-primary)] hover:bg-white/[0.06] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy Backup</span>
                </button>
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={!backupText.trim()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restore Code</span>
                </button>
              </div>
            </section>

            {/* Danger Zone: Reset Empire */}
            <section
              className={`${
                mobileBackupPane === 'danger' ? 'block' : 'hidden'
              } md:block md:col-span-4 min-w-0 overflow-hidden bg-[var(--bg-surface)] border border-[#3F3F46] p-3.5 sm:p-4 space-y-3`}
            >
              <div className="flex items-center gap-2 border-b border-[#27272A] pb-2">
                <ShieldAlert className="w-4 h-4 text-[#FFFFFF] shrink-0" aria-hidden="true" />
                <h2
                  className="text-sm sm:text-base font-semibold text-[#FFFFFF]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Reset Empire Data
                </h2>
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Permanently erases local cash, businesses, prestige currencies, and archive slots in this browser.
              </p>

              <div className="border border-white/[0.08] bg-[var(--bg-inset)] px-3 py-2 text-[11px] text-[var(--text-muted)] leading-relaxed">
                IndexedDB stores atomic checkpoints and keeps up to 5 recovery snapshots per slot until you reset.
              </div>

              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                className="w-full inline-flex min-h-[40px] items-center justify-center gap-2 px-4 py-2 text-xs font-semibold border border-[#FFFFFF]/55 bg-[#1C1C1E] text-[#FFFFFF] hover:bg-[#27272A] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Game</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: GUIDED TOUR, MANUAL & OFFLINE PWA */}
      {activeTab === 'guide' && (
        <div
          role="tabpanel"
          aria-label="Guided tour, manual, and offline app controls"
          className="grid gap-3 md:grid-cols-2 items-start min-w-0"
        >
          {(onStartTour || onOpenManual || onRestoreOnboarding) && (
            <section className="min-w-0 overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 sm:p-4 space-y-3">
              <div className="border-b border-white/[0.06] pb-2">
                <h2
                  className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Guided Tour &amp; Mechanics Reference
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Replay the 5-step interactive cockpit tour or open the Empire Field Manual anytime.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {onRestoreOnboarding && (
                  <button
                    type="button"
                    data-testid="restore-onboarding-checklist"
                    onClick={onRestoreOnboarding}
                    className="inline-flex min-h-[38px] items-center gap-2 px-3.5 py-2 text-xs font-medium border border-[#D4AF37]/35 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>Show Checklist</span>
                  </button>
                )}
                {onStartTour && (
                  <button
                    type="button"
                    onClick={onStartTour}
                    className="inline-flex min-h-[38px] items-center gap-2 px-3.5 py-2 text-xs font-medium border border-[#D4AF37]/45 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>Replay Tour</span>
                  </button>
                )}
                {onOpenManual && (
                  <button
                    type="button"
                    onClick={onOpenManual}
                    className="inline-flex min-h-[38px] items-center gap-2 px-3.5 py-2 text-xs font-medium border border-white/[0.15] text-[var(--text-primary)] hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>Field Manual</span>
                  </button>
                )}
              </div>
            </section>
          )}

          <section className="min-w-0 overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 sm:p-4">
            <div className="border-b border-white/[0.06] pb-2 mb-3">
              <h2
                className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Progressive Web App
              </h2>
            </div>
            <PwaControls variant="settings" showInstallButton />
          </section>
        </div>
      )}

      {resetConfirmOpen && (
        <OverlayPortal>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
            role="presentation"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setResetConfirmOpen(false);
            }}
          >
            <div
              ref={dialogRef}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="reset-dialog-title"
              aria-describedby="reset-dialog-desc"
              tabIndex={-1}
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-lg bg-[var(--bg-surface)] border border-[#FFFFFF]/55 p-5 sm:p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <TriangleAlert className="w-5 h-5 text-[#FFFFFF] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 id="reset-dialog-title" className="text-base font-semibold text-[var(--text-primary)]">
                    Confirm Permanent Reset
                  </h3>
                  <p id="reset-dialog-desc" className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                    All cash, businesses, upgrades, achievements, and prestige progress in this
                    browser will be cleared permanently.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(false)}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium border border-white/[0.15] text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={async () => {
                    if (resetting) return;
                    setResetting(true);
                    try {
                      if (await onResetGame()) setResetConfirmOpen(false);
                    } finally {
                      setResetting(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold border border-[#FFFFFF]/70 bg-[#27272A] text-[#FFFFFF] hover:bg-[#3F3F46] disabled:opacity-50 disabled:cursor-wait cursor-pointer"
                >
                  {resetting ? 'Saving new empire…' : 'Erase & Restart'}
                </button>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
}
