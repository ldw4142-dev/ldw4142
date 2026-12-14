const V = 'log-v4';
self.addEventListener('install', (e) => { e.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('log-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// 네트워크 우선, 안 되면(현장 오프라인) 저장해 둔 것을 씁니다
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); } return r; }).catch(() => caches.open(V).then((x) => x.match(e.request))));
});
