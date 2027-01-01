import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPwaInstallMode,
  isIOSUserAgent,
  isStandaloneDisplayMode,
  type BeforeInstallPromptEvent,
} from './pwa';

test('isStandaloneDisplayMode detects display-mode standalone or iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false), false);
  assert.equal(isStandaloneDisplayMode(false, undefined), false);
});

test('isIOSUserAgent detects iPhone, iPad, iPod, and touch-enabled iPadOS Safari', () => {
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 'MacIntel'),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, 'MacIntel'),
    false
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/123.0.0.0', 5, 'Linux armv81'),
    false
  );
});

test('getPwaInstallMode suppresses install controls in standalone mode and picks platform flow', () => {
  assert.equal(
    getPwaInstallMode({ isStandalone: true, hasDeferredPrompt: true, isIOS: false }),
    'installed'
  );
  assert.equal(
    getPwaInstallMode({ isStandalone: true, hasDeferredPrompt: false, isIOS: true }),
    'installed'
  );
  assert.equal(
    getPwaInstallMode({ isStandalone: false, hasDeferredPrompt: true, isIOS: false }),
    'prompt'
  );
  assert.equal(
    getPwaInstallMode({ isStandalone: false, hasDeferredPrompt: false, isIOS: true }),
    'ios'
  );
  assert.equal(
    getPwaInstallMode({ isStandalone: false, hasDeferredPrompt: false, isIOS: false }),
    'unavailable'
  );
});


test('triggerDeferredInstallPrompt calls each browser event once and consumes it after accept or dismiss', async () => {
  const listeners = new Map<string, EventListener>();
  const fakeWindow = {
    addEventListener: (type: string, listener: EventListenerOrEventListenerObject | null) => {
      if (listener) {
        listeners.set(type, typeof listener === 'function'
          ? listener
          : (event) => listener.handleEvent(event));
      }
    },
    removeEventListener: (type: string) => {
      listeners.delete(type);
    },
  } as unknown as Window;

  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: fakeWindow,
  });

  try {
    const { bindPwaPromptListeners, getDeferredInstallPrompt, subscribeDeferredInstallPrompt, triggerDeferredInstallPrompt } =
      await import('./pwa');
    bindPwaPromptListeners();
    const subscriberUpdates: Array<BeforeInstallPromptEvent | null> = [];
    const unsubscribe = subscribeDeferredInstallPrompt((prompt) => subscriberUpdates.push(prompt));
    const dispatch = listeners.get('beforeinstallprompt');
    assert.ok(dispatch, 'beforeinstallprompt listener should be registered');

    const createPromptEvent = (outcome: 'accepted' | 'dismissed') => {
      let promptCalls = 0;
      const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
      Object.defineProperties(event, {
        prompt: { value: async () => { promptCalls += 1; } },
        userChoice: { value: Promise.resolve({ outcome, platform: 'web' }) },
      });
      return { event, getPromptCalls: () => promptCalls };
    };

    const dismissed = createPromptEvent('dismissed');
    dispatch(dismissed.event);
    assert.equal(dismissed.event.defaultPrevented, true);
    assert.equal(getDeferredInstallPrompt(), dismissed.event);
    assert.equal(await triggerDeferredInstallPrompt(), false);
    assert.equal(dismissed.getPromptCalls(), 1);
    assert.equal(getDeferredInstallPrompt(), null);
    assert.equal(await triggerDeferredInstallPrompt(), false);
    assert.equal(dismissed.getPromptCalls(), 1);

    const accepted = createPromptEvent('accepted');
    dispatch(accepted.event);
    assert.equal(await triggerDeferredInstallPrompt(), true);
    assert.equal(accepted.getPromptCalls(), 1);
    assert.equal(getDeferredInstallPrompt(), null);
    assert.deepEqual(subscriberUpdates, [dismissed.event, null, accepted.event, null]);

    unsubscribe();
  } finally {
    if (previousWindow) {
      Object.defineProperty(globalThis, 'window', previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});
