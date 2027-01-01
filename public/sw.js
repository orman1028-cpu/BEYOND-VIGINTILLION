/* Beyond Vigintillion offline-first service worker.
 * The production build injects a content fingerprint into CACHE_VERSION so fixed-URL assets refresh safely.
 */
const CACHE_PREFIX = 'beyond-vigintillion-';
const CACHE_VERSION = 'v3';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${CACHE_VERSION}`;
const FONT_CACHE = `${CACHE_PREFIX}fonts-v1`;
const BUILD_ASSETS = [];
const APP_SCOPE = new URL(self.registration.scope);
const scopedUrl = (path) => new URL(path, APP_SCOPE).toString();
const APP_SHELL = [
  scopedUrl(''),
  scopedUrl('index.html'),
  scopedUrl('manifest.webmanifest'),
  scopedUrl('icons/app-icon.svg'),
  scopedUrl('icons/app-icon-maskable.svg'),
  scopedUrl('icons/apple-touch-icon.png'),
  scopedUrl('icons/favicon-32x32.png'),
  scopedUrl('icons/pwa-192x192.png'),
  scopedUrl('icons/pwa-512x512.png'),
  scopedUrl('icons/pwa-maskable-512x512.png'),
  ...BUILD_ASSETS.map((assetPath) => scopedUrl(assetPath)),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && ![SHELL_CACHE, RUNTIME_CACHE, FONT_CACHE].includes(key))
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  if (
    requestUrl.origin === 'https://fonts.googleapis.com' ||
    requestUrl.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith((async () => {
      const fontCache = await caches.open(FONT_CACHE);
      const cached = await fontCache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) {
          await fontCache.put(request, response.clone());
        }
        return response;
      } catch {
        return cached || Response.error();
      }
    })());
    return;
  }

  const scopePath = APP_SCOPE.pathname;
  if (requestUrl.origin !== self.location.origin || !requestUrl.pathname.startsWith(scopePath)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && (requestUrl.pathname === scopePath || requestUrl.pathname === new URL(scopedUrl('index.html')).pathname)) {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put(scopedUrl('index.html'), response.clone());
        }
        return response;
      } catch {
        const cachedPage = await caches.match(request);
        if (cachedPage) return cachedPage;
        const appShell = await caches.match(scopedUrl('index.html'));
        if (appShell) return appShell;
        return new Response('Beyond Vigintillion is currently unavailable offline.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })());
    return;
  }

  const isStaticAsset = ['script', 'style', 'image', 'font'].includes(request.destination)
    || requestUrl.pathname.endsWith('/manifest.webmanifest');

  if (!isStaticAsset) return;

  event.respondWith((async () => {
    const shellCache = await caches.open(SHELL_CACHE);
    const runtimeCache = await caches.open(RUNTIME_CACHE);
    const cachedResponse = await shellCache.match(request) || await runtimeCache.match(request);
    if (cachedResponse) return cachedResponse;

    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        await runtimeCache.put(request, response.clone());
        const keys = await runtimeCache.keys();
        if (keys.length > 120) await runtimeCache.delete(keys[0]);
      }
      return response;
    } catch {
      return cachedResponse || Response.error();
    }
  })());
});
