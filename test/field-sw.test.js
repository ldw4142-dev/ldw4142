// field/sw.js 시험: 다른 도구의 옛 저장본을 쓰지 않는지, 인터넷 되면 최신, 안 되면 자기 저장본
const fs = require('fs'); const assert = require('assert');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'field', 'sw.js'), 'utf8');
function setup(netMode) {
  const stores = new Map(); // name -> Map(url->body)
  const mk = (name) => { if (!stores.has(name)) stores.set(name, new Map()); const m = stores.get(name);
    return { match: async (req) => { const u = (req.url || req).split('?')[0]; return m.has(u) ? { ok: true, body: m.get(u), from: name } : undefined; },
      put: async (req, r) => m.set((req.url || req).split('?')[0], r.body), addAll: async () => {} }; };
  const caches = { open: async (n) => mk(n), keys: async () => [...stores.keys()],
    match: async (req) => { for (const n of stores.keys()) { const h = await mk(n).match(req); if (h) return h; } } };
  const L = {}; const self = { location: { origin: 'https://x' }, addEventListener: (t, f) => { L[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const fetch = async (req) => { if (netMode === 'off') throw new TypeError('offline'); if (netMode === 'slow') await new Promise((r) => setTimeout(r, 6000)); return { ok: true, body: 'NEW', clone() { return this; } }; };
  global.Response = { error: () => ({ ok: false, body: 'ERR' }) };
  new Function('self', 'caches', 'fetch', 'Request', 'setTimeout', 'clearTimeout', src)(self, caches, fetch, function (u) { return { url: u }; }, setTimeout, clearTimeout);
  return { L, stores, mk };
}
async function run(netMode, seed) {
  const { L, mk } = setup(netMode);
  for (const [n, body] of seed) await mk(n).put({ url: 'https://x/site.js' }, { body });
  let p; L.fetch({ request: { method: 'GET', url: 'https://x/site.js?v=1' }, respondWith: (x) => { p = x; } });
  return (await p).body;
}
(async () => {
  const V = src.match(/const V = '([^']+)'/)[1];
  assert.equal(await run('on', [['rp-v5', 'OLD']]), 'NEW', '인터넷 되면 최신');
  assert.equal(await run('off', [['rp-v5', 'OLD'], [V, 'MINE']]), 'MINE', '오프라인이면 자기 저장본(다른 도구 옛것 아님)');
  assert.equal(await run('off', [['rp-v5', 'OLD']]), 'ERR', '자기 저장본 없으면 다른 도구 옛것을 쓰지 않음');
  assert.equal(await run('slow', [[V, 'MINE']]), 'MINE', '느리면 4초 뒤 저장본');
  console.log('field sw 시험 4개 통과', V);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
