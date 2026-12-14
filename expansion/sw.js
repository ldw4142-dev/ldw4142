const V = 'ex-v1';
const SHELL = ['./', '../site.js', '../lib/zip.js', '../lib/xlsx.js', './index.html', './style.css', './app.js', './engine.js', './rules/expansion.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('ex-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// 항상 최신을 먼저 가져오고, 인터넷이 안 될 때만 이 도구의 저장본을 씀(다른 도구 저장본은 보지 않음).
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); } return r; })
    .catch(() => caches.open(V).then((x) => x.match(e.request, { ignoreSearch: true }))));
});
