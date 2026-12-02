/* Korredor — Service Worker (Cache-First Offline).
 * - App shell pré-cacheado na instalação usando apenas caminhos relativos (compatível com GitHub Pages).
 * - Cache-First para navegação e assets locais: abre instantaneamente mesmo sem sinal no mercado.
 * - Cache-First para CDNs de UI (Tailwind, Lucide, Google Fonts) após o primeiro carregamento.
 * - Requisições de API/tempo real (Supabase) não são cacheadas.
 */
const VERSION = 'v2.1.0';
const CACHE = `korredor-${VERSION}`;
const CDN_CACHE = 'korredor-cdn-v1';
const CDN_HOSTS = new Set(['cdn.tailwindcss.com', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com']);

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-maskable.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/types.js',
  './js/core/categorizer.js',
  './js/core/dictionary.js',
  './js/core/listing.js',
  './js/core/money.js',
  './js/core/parser.js',
  './js/core/priceHistory.js',
  './js/core/shareLink.js',
  './js/core/store.js',
  './js/core/suggestions.js',
  './js/core/sync-merge.js',
  './js/core/text.js',
  './js/sync/supabase.js',
  './js/ui/composer.js',
  './js/ui/dom.js',
  './js/ui/historyView.js',
  './js/ui/labelMode.js',
  './js/ui/listView.js',
  './js/ui/settingsView.js',
  './js/ui/summaryView.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => (k.startsWith('korredor-') || k.startsWith('mercadofacil-')) && k !== CACHE && k !== CDN_CACHE)
        .map((k) => caches.delete(k)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Cache-First para CDNs de UI (Tailwind, Lucide, Google Fonts)
  if (url.origin !== self.location.origin) {
    if (!CDN_HOSTS.has(url.hostname)) return;
    event.respondWith((async () => {
      const cache = await caches.open(CDN_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const fresh = await fetch(request);
        if (fresh.ok || fresh.type === 'opaque') cache.put(request, fresh.clone());
        return fresh;
      } catch {
        return Response.error();
      }
    })());
    return;
  }

  // Cache-First: navegação serve ./index.html do cache imediatamente
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = (await cache.match('./index.html')) || (await cache.match('./'));
      if (cached) return cached;
      try {
        const fresh = await fetch(request);
        if (fresh.ok) cache.put('./index.html', fresh.clone());
        return fresh;
      } catch {
        return Response.error();
      }
    })());
    return;
  }

  // Cache-First para assets locais
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const fresh = await fetch(request);
      if (fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    } catch {
      return Response.error();
    }
  })());
});
