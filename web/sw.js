/* Service Worker — قشرة التطبيق فقط. لا نُخزّن طلبات الـ API. */
const CACHE = "domains-web-v42";
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/qrcode.js',
  './js/icons.js',
  './js/api.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/logo.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // لا نعترض طلبات الـ API أبداً — دائماً من الشبكة.
  if (url.hostname === 'system.domains-sy.com') return;
  if (e.request.method !== 'GET') return;
  // قشرة التطبيق: الشبكة أولاً ثم الكاش.
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('./index.html')))
  );
});
