const V = 'field-v10';
const SHELL = ['./', './index.html', './style.css', './app.js', '../lib/zip.js', '../lib/xlsx.js', '../lib/model.js', '../site.js', './config.sample.json', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('field-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// 인터넷이 되면 항상 최신 파일을 쓰고, 안 되거나 4초 안에 답이 없으면(현장) 이 어플이 저장해 둔 것을 씀.
// 저장본은 이 어플 것(V)만 찾음: 다른 도구가 저장해 둔 옛 공용 파일(site.js 등)을 잘못 쓰지 않도록.
const own = (req) => caches.open(V).then((c) => c.match(req, { ignoreSearch: true }));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(new Promise((resolve) => {
    let done = false; const give = (r) => { if (!done && r) { done = true; resolve(r); } };
    const net = fetch(req, { cache: 'no-cache' }).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(req, c)); } return r; });
    const fallback = () => own(req).then((hit) => { if (hit) give(hit); return hit; });
    const t = setTimeout(() => { fallback(); }, 4000);
    net.then((r) => { clearTimeout(t); if (r.ok || done) give(r); else fallback().then((h) => { if (!h) give(r); }); })
      .catch(() => { clearTimeout(t); fallback().then((h) => { if (!h) give(Response.error()); }); });
  }));
});
