export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PwaInstallMode = 'installed' | 'prompt' | 'ios' | 'unavailable';

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

export function isIOSUserAgent(
  userAgent: string,
  maxTouchPoints = 0,
  platform = ''
): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  // iPadOS 13+ Safari identifies as Macintosh / MacIntel while reporting multi-touch support.
  const isMacLike = /macintosh/.test(ua) || platform.toLowerCase() === 'macintel';
  return isMacLike && maxTouchPoints > 1;
}

export function getPwaInstallMode(options: {
  isStandalone: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}): PwaInstallMode {
  if (options.isStandalone) return 'installed';
  if (options.hasDeferredPrompt) return 'prompt';
  if (options.isIOS) return 'ios';
  return 'unavailable';
}

// Module-level prompt store so beforeinstallprompt is never lost between TitleScreen and SettingsView.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersBound = false;
const promptSubscribers = new Set<(prompt: BeforeInstallPromptEvent | null) => void>();

function notifyPromptSubscribers(): void {
  for (const subscriber of promptSubscribers) {
    subscriber(cachedDeferredPrompt);
  }
}

export function bindPwaPromptListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    cachedDeferredPrompt = event as BeforeInstallPromptEvent;
    notifyPromptSubscribers();
  });

  window.addEventListener('appinstalled', () => {
    cachedDeferredPrompt = null;
    notifyPromptSubscribers();
  });
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  bindPwaPromptListeners();
  return cachedDeferredPrompt;
}

export function subscribeDeferredInstallPrompt(
  subscriber: (prompt: BeforeInstallPromptEvent | null) => void
): () => void {
  bindPwaPromptListeners();
  promptSubscribers.add(subscriber);
  return () => {
    promptSubscribers.delete(subscriber);
  };
}

export async function triggerDeferredInstallPrompt(): Promise<boolean> {
  const promptEvent = cachedDeferredPrompt;
  if (!promptEvent) return false;

  // The browser event can only be prompted once. Clear it immediately to prevent
  // rapid repeated taps from trying to reuse the same event.
  cachedDeferredPrompt = null;
  notifyPromptSubscribers();

  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  return choice.outcome === 'accepted';
}
