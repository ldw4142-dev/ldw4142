const V = 'nde-v2';
const SHELL = ['./', './index.html', './style.css', './app.js', './engine.js', './rules/2026.json', '../lib/zip.js', '../lib/xlsx.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('nde-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// 규칙 파일은 개정되면 바로 반영되도록 네트워크 우선, 나머지는 캐시 우선
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.pathname.endsWith('/rules/2026.json')) {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((h) => h || fetch(e.request)));
});
