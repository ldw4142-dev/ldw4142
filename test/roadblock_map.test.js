// 도로차단계획 지도 화면 시험(jsdom, 가짜 지도·가짜 오픈스트리트맵 응답). node test/roadblock_map.test.js
const fs = require('fs'), path = require('path');
const { JSDOM } = (() => { try { return require('jsdom'); } catch (e) { console.log('jsdom이 없어 건너뜀 (npm i jsdom 후 실행)'); process.exit(0); } })();
const ROOT = path.resolve(__dirname, '..'); const RB = path.join(ROOT, 'roadblock');
const RP = require(path.join(RB, 'roadpath.js'));
const html = fs.readFileSync(path.join(RB, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { url: 'https://ldw4142-ten.vercel.app/roadblock/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
// 가짜 OSM: 남→북 곧은 국도(편도 2차로 80), 기준 37.5,127
const P = RP._t.proj(37.5, 127.0); let nid = 1; const ids = {};
const way = (id, pts, tags) => ({ type: 'way', id, nodes: pts.map((p) => ids[p] || (ids[p] = nid++)), geometry: pts.map((p) => { const [la, lo] = P.bw(p[0], p[1]); return { lat: la, lon: lo }; }), tags });
const pts = []; for (let y = -3000; y <= 1000; y += 100) pts.push([0, y]);
const OSMJSON = { elements: [way(1, pts, { highway: 'primary', ref: '3', lanes: '4', maxspeed: '80', name: '시험대로' })] };
const reqs = [];
w.fetch = async (u) => {
  u = String(u); reqs.push(u);
  if (u.includes('overpass')) return { ok: true, json: async () => OSMJSON };
  const f = path.join(RB, u.replace(/\?.*$/, ''));
  return { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) };
};
w.navigator.serviceWorker && (w.navigator.serviceWorker.register = async () => {});
const calls = []; let HD = null;
const fake = { name: 'osm', setView: () => {}, setMarker: () => {}, clear: () => calls.push(['clear']), line: () => {}, dot: (p, k) => calls.push(['dot', k]), path: (pts, c, wd, tip, cb) => calls.push(['path', c, tip, cb, pts]), pin: (p, l, cls, tip, cb) => calls.push(['pin', l, tip, cb, p]), ab: (k, p) => calls.push(['ab', k, p]), fit: () => calls.push(['fit']) };
const run = (f) => w.eval(fs.readFileSync(f, 'utf8'));
run(path.join(RB, 'engine.js')); run(path.join(RB, 'maps.js')); run(path.join(RB, 'roadpath.js'));
w.RBMaps.create = async (kind, K, el, init, hd) => { HD = hd; return fake; };
const errs = []; w.addEventListener('error', (e) => errs.push(e.message));
run(path.join(RB, 'app.js'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => w.document.getElementById(id);
const txt = (id) => $(id).textContent;
const assert = require('assert');
(async () => {
  for (let i = 0; i < 50 && !HD; i++) await sleep(20);
  assert(HD, '지도 어댑터가 만들어지지 않음');
  assert(txt('pickBar').includes('A를 누르세요'), txt('pickBar'));
  assert(txt('pinInfo').includes('양 끝을 찍으세요'));
  // 속도 80, 2차로, 2차로 차단
  const set = (k, v) => { const el = w.document.querySelector(`[data-k="${k}"]`); el.value = v; el.dispatchEvent(new w.Event('input')); };
  set('speed', '60'); set('lanes', '2');
  // A=(0,-300), B=(0,-240) 북쪽 진행
  const ll = (x, y) => P.bw(x, y);
  HD.onPick(...ll(4, -300)); assert(txt('pickBar').includes('B를 누르세요'), txt('pickBar'));
  HD.onPick(...ll(-3, -240));
  await sleep(100);
  assert(reqs.some((u) => u.includes('overpass-api.de') && u.includes('data=')), '오픈스트리트맵 요청 없음');
  const val = (k) => w.document.querySelector(`[data-k="${k}"]`).value;
  assert.strictEqual(val('workLen'), '60', 'workLen ' + val('workLen'));
  assert(Math.abs(parseFloat(val('bearing'))) < 1 || parseFloat(val('bearing')) > 359, 'bearing ' + val('bearing'));
  assert(txt('workNote').includes('도로 따라 잰 값'), txt('workNote'));
  assert(txt('osmInfo').includes('편도 2차로') && txt('osmInfo').includes('80 km/h') && txt('osmInfo').includes('확인 필요'), txt('osmInfo'));
  assert(txt('pinInfo').includes('도로 따라 잰 A~B 60 m') && txt('pinInfo').includes('3.2.1 다'), txt('pinInfo'));
  const pins = calls.filter((c) => c[0] === 'pin'); const paths = calls.filter((c) => c[0] === 'path');
  const lastClear = calls.map((c) => c[0]).lastIndexOf('clear'); const after = calls.slice(lastClear);
  console.log('핀', after.filter((c) => c[0] === 'pin').length, '구간선', after.filter((c) => c[0] === 'path').length, '콘', after.filter((c) => c[0] === 'dot').length);
  assert.strictEqual(after.filter((c) => c[0] === 'pin').length, 4);
  // 도로 확인 전에는 시안이 나오지 않음 → 맞아요 → 시안 4개
  const btnOf = (id, t) => [...$(id).querySelectorAll('button')].find((b) => b.textContent === t);
  assert(txt('planBox').includes('이 도로가 맞나요?') && !$('planBox').querySelector('.plan'), txt('planBox'));
  assert(txt('pickBar').includes('도로 확인'), txt('pickBar'));
  btnOf('osmInfo', '맞아요').click();
  assert(txt('osmInfo').includes('도로 확인함: 시험대로'), txt('osmInfo'));
  let cards = [...$('planBox').querySelectorAll('.plan')]; assert.strictEqual(cards.length, 4, '시안 4개');
  assert(cards[0].textContent.includes('2차로 막기 (바깥 차로)') && cards[0].textContent.includes('추천'), cards[0].textContent);
  assert(cards[2].textContent.includes('갓길만 막기') && cards[3].textContent.includes('단시간'), cards[3].textContent);
  assert(cards[3].textContent.includes('보호차') && cards[3].textContent.includes('표 3.8'), cards[3].textContent);
  // 3번 시안(갓길) 쓰기 → ③ 차단 방식·④ 결과에 들어감
  [...cards[2].querySelectorAll('button')].find((b) => b.textContent === '이 시안 쓰기').click();
  assert(txt('resBox').includes('갓길 차단'), txt('resBox').slice(0, 200));
  assert($('closureSeg').querySelector('button.on').textContent === '갓길');
  cards = [...$('planBox').querySelectorAll('.plan')]; assert(cards[2].textContent.includes('지금 쓰는 시안'));
  // 1번으로 되돌림
  [...cards[0].querySelectorAll('button')].find((b) => b.textContent === '이 시안 쓰기').click();
  assert(txt('resBox').includes('2차로 차단'), txt('resBox').slice(0, 200));
  // 이 값 넣기 → 속도 80
  const btn = [...$('osmInfo').querySelectorAll('button')].find((b) => b.textContent === '이 값 넣기'); assert(btn, '이 값 넣기 없음'); btn.click();
  assert.strictEqual(val('speed'), '80'); assert.strictEqual(val('routeName'), '시험대로');
  assert(!$('osmInfo').textContent.includes('이 값 넣기'));
  // 주의구간 80 km/h 지방부 = 1000 m. 1번 핀은 A에서 뒤로 C+T+B-? 위치: 완화구간 시점 전방 1000 → A에서 뒤로 1000+T+B
  const a2 = calls.slice(calls.map((c) => c[0]).lastIndexOf('clear'));
  const pin1 = a2.find((c) => c[0] === 'pin' && c[1] === '1');
  const xy = P.fw(pin1[4][0], pin1[4][1]);
  console.log('1번 핀 평면좌표', xy.map((v) => v.toFixed(1)).join(','), pin1[2]);
  // 지방부 80: T(1차로 3.5m, 표3.4) + B(30) — 1번 표지는 A 뒤 1000+T+B, 오른쪽 길가(2차로*3.5+2.5=9.5m)
  const zone = a2.find((c) => c[0] === 'path' && c[2] && c[2].startsWith('주의구간'));
  zone[3](); assert(txt('pinInfo').includes('주의구간') && txt('pinInfo').includes('표 3.2'), txt('pinInfo'));
  pin1[3](); assert(txt('pinInfo').includes('완화구간 시점 전방 1,000 m') && txt('pinInfo').includes('표 3.3'), txt('pinInfo'));
  const links = [...$('pinInfo').querySelectorAll('a')].map((a) => a.href); console.log(links.join('\n'));
  assert(links[0].startsWith('https://map.kakao.com/link/map/'));
  // 양방향
  const both = [...$('pickBar').querySelectorAll('button')].find((b) => b.textContent === '양방향'); both.click();
  const a3 = calls.slice(calls.map((c) => c[0]).lastIndexOf('clear'));
  assert.strictEqual(a3.filter((c) => c[0] === 'pin').length, 8, '양방향 핀');
  assert(!$('planBox').querySelector('.plan'), '방향 바꾸면 다시 확인 ' + txt('planBox').slice(0,80) + ' / ' + txt('osmInfo').slice(0,80));
  // B→A
  [...$('pickBar').querySelectorAll('button')].find((b) => b.textContent === 'B→A로 진행').click();
  assert.strictEqual(val('workLen'), '60');
  const sel = $('pickBar').querySelector('select'); sel.value = '하행'; sel.dispatchEvent(new w.Event('change'));
  // 계획서
  w.print = () => {}; $('pdfBtn').click();
  const rep = txt('report'); assert(rep.includes('작업구간 양 끝(A·B)') && rep.includes('B→A로 진행 (하행)') && rep.includes('도로 따라 잰 값'), rep.slice(0, 600));
  // 좌표 직접 고치면 A·B 지움 → 곧게
  set('lat', '37.6'); assert(txt('pickBar').includes('A를 누르세요')); assert(txt('pinInfo').includes('좌표와 방향으로 곧게'), txt('pinInfo'));
  // 실패: 오픈스트리트맵 안 될 때
  w.fetch = async (u) => { if (String(u).includes('overpass')) throw new Error('blocked'); return { ok: true, json: async () => ({}) }; };
  HD.onPick(...ll(9000, -300)); HD.onPick(...ll(9000, -200)); await sleep(300);
  assert(txt('osmInfo').includes('도로선을 받지 못해'), txt('osmInfo')); assert.strictEqual(val('workLen'), '100'); assert(txt('workNote').includes('곧게 잰'));
  // 서버가 바쁠 때(429): 이유를 보여 줌
  w.fetch = async (u) => (String(u).includes('overpass') ? { ok: false, status: 429, json: async () => ({}) } : { ok: true, json: async () => ({}) });
  [...$('pickBar').querySelectorAll('button')].find((b) => b.textContent === 'A·B 다시 찍기').click();
  HD.onPick(...ll(20000, -300)); HD.onPick(...ll(20000, -200)); await sleep(300);
  assert(txt('osmInfo').includes('요청이 몰려'), txt('osmInfo')); assert(txt('pinInfo').includes('도로선을 받지 못해 곧게'), txt('pinInfo'));
  // 나란한 두 도로: 맞출 도로 고르기
  const hw = [], lr = []; for (let y = -3000; y <= 1000; y += 100) { hw.push([30000, y]); lr.push([30030, y]); }
  const two = { elements: [way(30, hw, { highway: 'motorway', ref: '1', name: '경부고속도로', oneway: 'yes', lanes: '4' }), way(31, lr, { highway: 'secondary', ref: '23', name: '망향로', lanes: '2', maxspeed: '60' })] };
  w.fetch = async (u) => (String(u).includes('overpass') ? { ok: true, json: async () => two } : { ok: true, json: async () => ({}) });
  [...$('pickBar').querySelectorAll('button')].find((b) => b.textContent === 'A·B 다시 찍기').click();
  HD.onPick(...ll(30012, -300)); HD.onPick(...ll(30012, -200)); await sleep(300);
  [...$('pickBar').querySelectorAll('button')].find((b) => b.textContent === 'A→B로 진행').click();
  assert(txt('osmInfo').includes('이 도로가 맞나요? 경부고속도로'), txt('osmInfo'));
  assert(txt('pinInfo').includes('도로가 2개'), txt('pinInfo'));
  const rsel = $('osmInfo').querySelector('select'); const opt = [...rsel.options].find((o) => o.text.includes('망향로'));
  btnOf('osmInfo', '맞아요').click(); assert.strictEqual($('planBox').querySelectorAll('.plan').length, 4);
  rsel.value = opt.value; rsel.dispatchEvent(new w.Event('change'));
  assert(!$('planBox').querySelector('.plan'), '도로 바꾸면 다시 확인');
  assert(txt('osmInfo').includes('이 도로가 맞나요? 망향로'), txt('osmInfo'));
  assert(txt('osmInfo').includes('60 km/h'), txt('osmInfo'));
  assert(!errs.length, errs.join('\n'));
  console.log('화면 시험 통과');
  process.exit(0);
})().catch((e) => { console.error(e); console.error(errs); process.exit(1); });
