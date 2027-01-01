import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { clearSaveStorage } from '../engine/saveManager';
import { clearLocalRivalLeague } from '../engine/rivalLeague';
import { clearOnboardingDismissed } from '../utils/onboarding';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { OverlayPortal } from './ui/OverlayPortal';
import {
  getDeferredInstallPrompt,
  getPwaInstallMode,
  isIOSUserAgent,
  isStandaloneDisplayMode,
  subscribeDeferredInstallPrompt,
  triggerDeferredInstallPrompt,
  type BeforeInstallPromptEvent,
} from '../utils/pwa';
import {
  applyPwaUpdate,
  hasPendingPwaUpdate,
  PWA_UPDATE_EVENT,
} from '../utils/registerPwa';

interface PwaControlsProps {
  showInstallButton?: boolean;
  variant?: 'inline' | 'settings';
}

export function PwaControls({
  showInstallButton = false,
  variant = 'inline',
}: PwaControlsProps) {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getDeferredInstallPrompt()
  );
  const [isStandalone, setIsStandalone] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isStandaloneDisplayMode(
      window.matchMedia('(display-mode: standalone)').matches,
      (window.navigator as { standalone?: boolean }).standalone
    );
  });
  const [isIOS] = useState(() => {
    if (typeof navigator === 'undefined') return false;
    return isIOSUserAgent(navigator.userAgent, navigator.maxTouchPoints, navigator.platform);
  });
  const [showCustomInstallModal, setShowCustomInstallModal] = useState(false);
  const [showUninstallModal, setShowUninstallModal] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(() => hasPendingPwaUpdate());

  const installModalRef = useRef<HTMLDivElement | null>(null);
  const uninstallModalRef = useRef<HTMLDivElement | null>(null);
  const iosGuideRef = useRef<HTMLDivElement | null>(null);

  useOverlayFocus({
    open: showCustomInstallModal,
    containerRef: installModalRef,
    onClose: () => setShowCustomInstallModal(false),
    trapFocus: true,
    restoreFocus: true,
  });

  useOverlayFocus({
    open: showUninstallModal,
    containerRef: uninstallModalRef,
    onClose: () => setShowUninstallModal(false),
    trapFocus: true,
    restoreFocus: true,
  });

  useOverlayFocus({
    open: showIOSGuide,
    containerRef: iosGuideRef,
    onClose: () => setShowIOSGuide(false),
    trapFocus: true,
    restoreFocus: true,
  });

  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const updateStandalone = () => {
      setIsStandalone(
        isStandaloneDisplayMode(
          mediaQuery.matches,
          (window.navigator as { standalone?: boolean }).standalone
        )
      );
    };
    const onAppInstalled = () => setIsStandalone(true);
    const onUpdateAvailable = () => setUpdateAvailable(true);

    const unsubscribePrompt = subscribeDeferredInstallPrompt(setInstallPrompt);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener(PWA_UPDATE_EVENT, onUpdateAvailable);
    mediaQuery.addEventListener('change', updateStandalone);

    return () => {
      unsubscribePrompt();
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener(PWA_UPDATE_EVENT, onUpdateAvailable);
      mediaQuery.removeEventListener('change', updateStandalone);
    };
  }, []);

  useEffect(() => {
    if (!showIOSGuide && !showCustomInstallModal && !showUninstallModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowIOSGuide(false);
        setShowCustomInstallModal(false);
        setShowUninstallModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide, showCustomInstallModal, showUninstallModal]);

  const installMode = getPwaInstallMode({
    isStandalone,
    hasDeferredPrompt: Boolean(installPrompt),
    isIOS,
  });

  // Step 1: show the Obsidian-Gold install introduction.
  const handleInstall = () => {
    setShowCustomInstallModal(true);
  };

  // Step 2: invoke the browser prompt directly from the confirmation click.
  const handleConfirmInstall = () => {
    const installPromise = triggerDeferredInstallPrompt();
    setShowCustomInstallModal(false);
    void installPromise.catch((error: unknown) => {
      console.error('Beyond Vigintillion install prompt failed:', error);
    });
  };

  const customInstallModal = showCustomInstallModal && (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/85 p-4"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowCustomInstallModal(false);
        }}
      >
        <div
          ref={installModalRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          aria-describedby="pwa-install-description"
          tabIndex={-1}
          className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-5 overflow-y-auto overscroll-contain border border-[#D4AF37]/50 bg-[var(--bg-surface)] p-5 shadow-2xl sm:p-6"
        >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/Gemini_Generated_Image_2f67c4c1.png`}
              alt="Beyond Vigintillion"
              className="h-14 w-14 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--accent-gold)]">
                Standalone Progressive Web App
              </span>
              <h2
                id="pwa-install-title"
                className="text-lg font-semibold text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Beyond Vigintillion
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCustomInstallModal(false)}
            aria-label="Close installation introduction"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-[var(--text-secondary)] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p id="pwa-install-description" className="text-xs leading-relaxed text-[var(--text-secondary)]">
          Install <strong className="text-[var(--accent-champagne)]">Beyond Vigintillion</strong> directly onto your device for a focused, full-screen empire simulation experience.
        </p>

        <ul className="space-y-2 border-y border-[var(--border-subtle)] py-3 text-xs text-[var(--text-secondary)]">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Full-screen standalone app window without the browser address bar.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Offline launch and background session persistence.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Cached assets and locally stored game progress.</span>
          </li>
        </ul>

        <div className="border border-[#D4AF37]/20 bg-[var(--bg-inset)] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--accent-gold-bright)]">Next step:</span> Android or Chrome will show its own installation confirmation. Confirm there to finish installing the app.
        </div>

        <div className="flex flex-col-reverse items-stretch justify-end gap-3 pt-1 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => setShowCustomInstallModal(false)}
            className="min-h-[44px] border border-white/[0.15] px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-white"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={handleConfirmInstall}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#000000] transition-colors hover:bg-[#E8C875]"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Continue to Install</span>
          </button>
        </div>
      </div>
    </div>
  </OverlayPortal>
);

  const handleUninstallData = async () => {
    if (typeof window === 'undefined') return;

    // Clear only Beyond Vigintillion-owned persistence. Never erase localStorage
    // entries belonging to other apps hosted on the same origin.
    clearSaveStorage();
    clearLocalRivalLeague();
    clearOnboardingDismissed();
    try {
      window.localStorage.removeItem('bv_high_contrast_v1');
    } catch {
      // Continue with cache cleanup when storage access is restricted.
    }

    try {
      if ('caches' in window) {
        const cacheNames = await window.caches.keys();
        await Promise.all(
          cacheNames
            .filter((name) => name.startsWith('beyond-vigintillion-'))
            .map((name) => window.caches.delete(name))
        );
      }
    } catch {
      // Local game data has already been removed; cache cleanup is best-effort.
    }

    window.location.reload();
  };

  const uninstallModal = showUninstallModal && (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowUninstallModal(false);
        }}
      >
        <div
          ref={uninstallModalRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-uninstall-title"
          tabIndex={-1}
          className="w-full max-w-md border border-[#D4AF37]/50 bg-[var(--bg-surface)] p-6 shadow-2xl space-y-5"
        >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/Gemini_Generated_Image_2f67c4c1.png`}
              alt="Beyond Vigintillion"
              className="h-14 w-14 shrink-0 object-contain"
            />
            <div>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--accent-gold)]">
                Application Management
              </span>
              <h2
                id="pwa-uninstall-title"
                className="text-lg font-semibold text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Uninstall &ldquo;Beyond Vigintillion&rdquo;
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowUninstallModal(false)}
            aria-label="Close uninstallation dialog"
            className="inline-flex min-h-[44px] min-w-[44px] -m-2 items-center justify-center text-[var(--text-secondary)] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          &ldquo;Beyond Vigintillion&rdquo; is installed as a Progressive Web Application. You can clear local offline cache and app storage or remove the home screen shortcut from your device launcher.
        </p>

        <div className="border border-[#D4AF37]/20 bg-[var(--bg-inset)] p-3.5 text-[11px] text-[var(--text-secondary)] space-y-2">
          <div className="text-[var(--accent-champagne)] font-medium flex items-center gap-2">
            <Smartphone className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Removing from Device Launcher</span>
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            To remove the home screen shortcut on Android or iOS, long-press the <strong className="text-[var(--accent-champagne)]">Beyond Vigintillion</strong> icon on your launcher and select <strong className="text-[#FFFFFF]">Uninstall</strong> or <strong className="text-[#FFFFFF]">Delete Bookmark</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleUninstallData}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-[#FFFFFF]/40 bg-[#1C1C1E] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#27272A] transition-colors cursor-pointer"
          >
            <span>Clear Cache &amp; Reset App Data</span>
          </button>
          <button
            type="button"
            onClick={() => setShowUninstallModal(false)}
            className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  </OverlayPortal>
);

  const iosGuideModal = showIOSGuide && (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowIOSGuide(false);
        }}
      >
        <div
          ref={iosGuideRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          tabIndex={-1}
          className="w-full max-w-sm border border-[#D4AF37]/40 bg-[var(--bg-surface)] p-6 shadow-2xl space-y-4"
        >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
            <h2
              id="ios-install-title"
              className="text-base font-semibold text-[var(--accent-champagne)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Install on iPhone &amp; iPad
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            aria-label="Close installation instructions"
            className="inline-flex min-h-[44px] min-w-[44px] -m-2 items-center justify-center text-[var(--text-secondary)] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <li className="flex items-start gap-2.5">
            <Share className="h-4 w-4 text-[var(--accent-gold)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Tap the <strong className="text-[var(--text-primary)]">Share</strong> button in Safari&apos;s
              toolbar.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <PlusSquare className="h-4 w-4 text-[var(--accent-gold)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Scroll down and tap <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="w-full min-h-[44px] bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  </OverlayPortal>
);

  if (variant === 'settings') {
    return (
      <>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
              {isOnline ? (
                <Wifi className="h-4 w-4 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="h-4 w-4 text-[#E8C875] shrink-0" aria-hidden="true" />
              )}
              <span>Installable App &amp; Offline Support</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {installMode === 'installed'
                ? 'Running in standalone app mode with local offline shell caching enabled.'
                : !isOnline
                  ? 'Currently offline — your empire simulation and local save continue uninterrupted.'
                  : 'Install Beyond Vigintillion for full-screen standalone launch and instant offline play.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {updateAvailable && (
              <button
                type="button"
                onClick={() => applyPwaUpdate()}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[#D4AF37]/50 bg-[#D4AF37]/12 px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Update App</span>
              </button>
            )}

            {showInstallButton && installMode === 'installed' && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-2 text-xs font-medium text-[var(--accent-gold-bright)] whitespace-nowrap">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Installed</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowUninstallModal(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#FFFFFF]/40 bg-[#1C1C1E] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#27272A] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Manage / Uninstall</span>
                </button>
              </div>
            )}

            {showInstallButton && installMode === 'prompt' && (
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex min-h-[44px] items-center gap-2 bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}

            {showInstallButton && installMode === 'ios' && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Install on iOS</span>
              </button>
            )}

            {showInstallButton && installMode === 'unavailable' && (
              <span className="text-[11px] text-[var(--text-muted)]">
                Use browser menu &rarr; Install app when available
              </span>
            )}
          </div>
        </div>
        {customInstallModal}
        {iosGuideModal}
        {uninstallModal}
      </>
    );
  }

  return (
    <>
      {showInstallButton && installMode === 'prompt' && (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-sm border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-6 text-sm font-semibold tracking-[0.03em] text-[var(--accent-champagne)] transition-colors hover:bg-[#D4AF37]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8C875] cursor-pointer whitespace-nowrap"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Install App</span>
        </button>
      )}

      {showInstallButton && installMode === 'ios' && (
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-sm border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-6 text-sm font-semibold tracking-[0.03em] text-[var(--accent-champagne)] transition-colors hover:bg-[#D4AF37]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8C875] cursor-pointer whitespace-nowrap"
        >
          <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Install on iOS</span>
        </button>
      )}

      {showInstallButton && installMode === 'installed' && (
        <button
          type="button"
          onClick={() => setShowUninstallModal(true)}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-sm border border-[#FFFFFF]/40 bg-[#1C1C1E] px-6 text-sm font-semibold tracking-[0.01em] text-[#FFFFFF] transition-colors hover:bg-[#27272A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFFFFF] cursor-pointer whitespace-nowrap"
        >
          <span>Manage / Uninstall</span>
        </button>
      )}

      {!showInstallButton && updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[4.75rem] lg:bottom-[4.5rem] left-3 z-[89] inline-flex max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-sm border border-[#D4AF37]/45 bg-[#101114]/95 px-3 py-2 text-[11px] font-medium text-[var(--accent-champagne)] shadow-xl backdrop-blur"
        >
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          <span>New version ready</span>
          <button
            type="button"
            onClick={() => applyPwaUpdate()}
            className="border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/25 cursor-pointer"
          >
            Reload
          </button>
        </div>
      )}

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-3 z-[90] inline-flex max-w-[calc(100vw-24px)] items-center gap-2 rounded-sm border border-[#735D24] bg-[#101114]/95 px-3 py-2 text-[11px] font-medium text-[#E8C875] shadow-xl backdrop-blur ${
            !showInstallButton && updateAvailable ? 'bottom-[7.75rem] lg:bottom-[7.5rem]' : 'bottom-[4.75rem] lg:bottom-[4.5rem]'
          }`}
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#E8C875]" aria-hidden="true" />
          <span>Offline mode · progress stays on this device</span>
        </div>
      )}

      {customInstallModal}
      {iosGuideModal}
      {uninstallModal}
    </>
  );
}
