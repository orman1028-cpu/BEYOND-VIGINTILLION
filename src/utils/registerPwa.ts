export const PWA_UPDATE_EVENT = 'bv:pwa-update-available';

let waitingWorker: ServiceWorker | null = null;
let reloadListening = false;

function notifyUpdateAvailable(worker: ServiceWorker | null): void {
  if (!worker) return;
  waitingWorker = worker;
  window.dispatchEvent(new CustomEvent(PWA_UPDATE_EVENT));
}

export function hasPendingPwaUpdate(): boolean {
  return waitingWorker !== null;
}

export function applyPwaUpdate(): boolean {
  if (!waitingWorker) return false;
  if ('serviceWorker' in navigator && !reloadListening) {
    reloadListening = true;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  waitingWorker = null;
  return true;
}

export function registerPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const register = (): void => {
    const baseUrl = import.meta.env.BASE_URL;
    void navigator.serviceWorker
      .register(`${baseUrl}sw.js`, { scope: baseUrl })
      .then((registration) => {
        if (registration.waiting) {
          notifyUpdateAvailable(registration.waiting);
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateAvailable(registration.waiting ?? installing);
            }
          });
        });
      })
      .catch((error: unknown) => {
        console.error('Beyond Vigintillion service worker registration failed:', error);
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
