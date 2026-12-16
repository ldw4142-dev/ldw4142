// 지도에서 찍은 A·B를 도로선에 맞추는 계산 시험 (node test/roadpath.test.js)
const assert = require('assert');
const RP = require('../roadblock/roadpath.js');
// 가짜 OpenStreetMap 자료: 위경도 0.001° ≈ 111 m(위도 37.5 기준 경도 0.001° ≈ 88 m)
const lat0 = 37.5, lon0 = 127.0;
const P = RP._t.proj(lat0, lon0);
let nid = 1; const ids = {};
function way(id, pts, tags) { // pts: 평면 m 좌표
  const nodes = pts.map((p) => { const k = p.join(','); if (!ids[k]) ids[k] = nid++; return ids[k]; });
  return { type: 'way', id, nodes, geometry: pts.map((p) => { const [la, lo] = P.bw(p[0], p[1]); return { lat: la, lon: lo }; }), tags };
}
const ll = (x, y) => P.bw(x, y);
// 계산 결과(r 자체 평면좌표)를 시험 평면좌표로
const T = (r, d) => { const k = r.line.at(d); const g = r.P.bw(k.p[0], k.p[1]); return { p: P.fw(g[0], g[1]), h: k.h }; };

// 1) 양방향 국도: 남→북 2 km 곧은 길, 북쪽 끝에서 동쪽으로 꺾임. 편도 2차로(lanes=4), 80 km/h
const road = [];
for (let y = -2000; y <= 0; y += 100) road.push([0, y]);
for (let x = 100; x <= 800; x += 100) road.push([x, 0]);
const osm1 = { elements: [way(1, road, { highway: 'primary', ref: '3', lanes: '4', maxspeed: '80' }), way(2, [[0, -1500], [-600, -1500]], { highway: 'residential', name: '마을길' })] };
// A=(0,-300), B=(0,-240): 북쪽으로 진행(하행이라 가정)
let r = RP.make(osm1, ll(3, -300), ll(-2, -240), 1300, 500);
assert.strictEqual(r.mode, 'road', r.why);
assert(Math.abs(r.ab - 60) < 0.5, 'AB ' + r.ab);
assert.strictEqual(r.info.lanes, 2); assert.strictEqual(r.info.speed, 80); assert.strictEqual(r.info.ref, '3');
// A에서 1,000 m 뒤 = (0,-1300) 근처, 진행 방향 북(0°)
let k = T(r, -1000); assert(Math.abs(k.p[0]) < 1 && Math.abs(k.p[1] + 1300) < 1, JSON.stringify(k.p));
assert(Math.abs(RP.headingDeg(r, -1000)) < 1 || Math.abs(RP.headingDeg(r, -1000) - 360) < 1);
// 오른쪽(동쪽) 5 m 오프셋
const off = RP.pointAt(r, -1000, 5); const po = P.fw(off[0], off[1]); assert(Math.abs(po[0] - 5) < 0.5, 'off ' + po);
// 마을길 갈림(-1500)에서 꺾이지 않고 곧게 감
k = T(r, -1250); assert(Math.abs(k.p[0]) < 1 && Math.abs(k.p[1] + 1550) < 1, JSON.stringify(k.p));
// B 뒤로는 꺾인 길을 따라 동쪽으로
k = T(r, 60 + 240 + 50); assert(Math.abs(k.p[1]) < 1 && Math.abs(k.p[0] - 50) < 1, 'down ' + JSON.stringify(k.p));

// 2) 반대 방향(B→A로 진행): A와 B를 바꿔 넣으면 남쪽 진행, 오른쪽은 서쪽
r = RP.make(osm1, ll(-2, -240), ll(3, -300), 500, 50);
assert.strictEqual(r.mode, 'road');
// 북쪽 끝에서 꺾인 길을 따라 올라감: A 뒤 400 m = 동쪽 길 (160, 0)
k = T(r, -400); assert(Math.abs(k.p[0] - 160) < 1 && Math.abs(k.p[1]) < 1, 'rev ' + JSON.stringify(k.p));
const off2 = P.fw(...RP.pointAt(r, -200, 5)); assert(off2[0] < -4 && Math.abs(off2[1] + 40) < 1, 'right side west ' + off2);

// 3) 분리 도로(일방통행 두 줄, 12 m 떨어짐): A·B를 서쪽(북행) 줄 근처에 찍어도 동쪽 줄 방향이 맞으면 동쪽 줄을 찾음
const nb = [], sb = [];
for (let y = -1000; y <= 0; y += 100) nb.push([6, y]);
for (let y = 0; y >= -1000; y -= 100) sb.push([-6, y]);
const osm2 = { elements: [way(10, nb, { highway: 'trunk', oneway: 'yes', lanes: '2', maxspeed: '70' }), way(11, sb, { highway: 'trunk', oneway: 'yes', lanes: '3' })] };
// 남쪽으로 진행(A 북쪽, B 남쪽): 남행 줄(서쪽 x=-6)을 써야 함. 점은 가운데(x=0)에 찍음
r = RP.make(osm2, ll(0, -300), ll(0, -380), 400, 50);
assert.strictEqual(r.mode, 'road', r.why);
k = T(r, -100); assert(Math.abs(k.p[0] + 6) < 0.5, 'sb ' + JSON.stringify(k.p));
assert.strictEqual(r.info.lanes, 3); assert.strictEqual(r.info.speed, null);
// 북쪽으로 진행이면 동쪽 줄
r = RP.make(osm2, ll(0, -380), ll(0, -300), 400, 50);
k = T(r, -100); assert(Math.abs(k.p[0] - 6) < 0.5, 'nb ' + JSON.stringify(k.p));
assert.strictEqual(r.info.lanes, 2); assert.strictEqual(r.info.speed, 70);

// 4) 자료가 없으면 직선으로 늘림
r = RP.make(null, ll(0, 0), ll(0, 100), 1000, 50);
assert.strictEqual(r.mode, 'straight'); assert(Math.abs(r.ab - 100) < 0.5);
k = T(r, -1000); assert(Math.abs(k.p[1] + 1000) < 1);
// 도로가 멀면 직선
r = RP.make(osm1, ll(500, -500), ll(500, -400), 300, 50);
assert.strictEqual(r.mode, 'straight'); assert(r.why.includes('40 m'));
// 자료가 짧으면 표시
r = RP.make(osm2, ll(0, -900), ll(0, -800), 1000, 50);
assert.strictEqual(r.mode, 'road'); assert(r.why.includes('직선으로 늘림'), r.why);
k = T(r, -1000); assert(Math.abs(k.p[1] + 1900) < 2, 'ext ' + JSON.stringify(k.p));
// 질의문
assert(RP.query(37.5, 127, 1500).includes('around:1500,37.500000,127.000000'));
// 5) 나란한 두 도로(고속도로와 국도, 30 m 떨어짐): 후보 둘, 고른 도로로 맞춤
const hw = [], lr = [];
for (let y = -2000; y <= 200; y += 100) { hw.push([0, y]); lr.push([30, y]); }
const osm3 = { elements: [way(20, hw, { highway: 'motorway', ref: '1', name: '경부고속도로', oneway: 'yes', lanes: '4' }), way(21, lr, { highway: 'secondary', ref: '23', name: '망향로', lanes: '2', maxspeed: '60' })] };
r = RP.make(osm3, ll(12, -300), ll(12, -200), 500, 50);
assert.strictEqual(r.mode, 'road'); assert.strictEqual(r.cands.length, 2, JSON.stringify(r.cands));
assert(r.usedLabel.includes('경부고속도로'), r.usedLabel);
const lk = r.cands.find((c) => c.label.includes('망향로')).key;
r = RP.make(osm3, ll(12, -300), ll(12, -200), 500, 50, { only: lk });
assert.strictEqual(r.mode, 'road'); assert(r.usedLabel.includes('망향로') && r.usedLabel.includes('23'), r.usedLabel);
k = T(r, -400); assert(Math.abs(k.p[0] - 30) < 0.5, 'lr ' + JSON.stringify(k.p));
assert.strictEqual(r.info.speed, 60);
// 고른 도로가 멀면 직선 + 후보는 남김
r = RP.make(osm3, ll(-25, -300), ll(-25, -200), 500, 50, { only: lk });
assert.strictEqual(r.mode, 'straight'); assert(r.why.includes('고른 도로') && r.cands.length === 1, r.why);
// 6) 자료가 짧으면 모자란 끝(위치·방향·길이)을 알려 줌
r = RP.make(osm2, ll(0, -900), ll(0, -800), 1000, 50);
assert.strictEqual(r.short.length, 1); const sh = r.short[0]; const shp = P.fw(sh.at[0], sh.at[1]);
assert(Math.abs(shp[1] + 1000) < 1 && Math.abs(sh.h - 180) < 1 && Math.abs(sh.len - 900) < 1, JSON.stringify([shp, sh.h, sh.len]));
// 띠 질의: A 뒤·B 앞으로 늘린 네 점
const cq = RP.corridor(ll(0, 0), ll(0, 100), 500, 300, 300);
assert(cq.includes('around:300,') && (cq.match(/,/g) || []).length >= 7, cq);
const aq = RP.ahead(sh.at, sh.h, 1100, 300); assert(aq.includes('around:300,'), aq);
// 7) 서버가 노드 번호 없이 좌표만 줘도(out tags geom) 도로를 잇는다
const bare = { elements: osm1.elements.map((e) => { const c = Object.assign({}, e); delete c.nodes; return c; }) };
r = RP.make(bare, ll(3, -300), ll(-2, -240), 1300, 500);
assert.strictEqual(r.mode, 'road', r.why); assert(Math.abs(r.ab - 60) < 0.5);
k = T(r, -1000); assert(Math.abs(k.p[1] + 1300) < 1, JSON.stringify(k.p));
// 질의는 노드 번호와 좌표를 함께 받는다
assert(RP.query(37.5, 127, 100).includes('out body geom;') && !RP.query(37.5, 127, 100).includes('tags'));
console.log('roadpath ok');
