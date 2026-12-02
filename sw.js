// 예전에 이 주소(맨 위)에 설치됐던 현장 어플의 서비스워커를 정리하는 용도입니다.
// 현장 어플은 /field/ 로 옮겼습니다(저장된 기록은 같은 주소 체계라 그대로 남아 있습니다).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try { const ks = await caches.keys(); await Promise.all(ks.filter((k) => k === 'field-v1').map((k) => caches.delete(k))); } catch (err) { /* 무시 */ }
    try { await self.registration.unregister(); } catch (err) { /* 무시 */ }
    const cs = await self.clients.matchAll({ type: 'window' });
    cs.forEach((c) => { try { c.navigate(c.url); } catch (err) { /* 무시 */ } });
  })());
});
