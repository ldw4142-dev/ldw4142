// 긴 작업구간에서 도식이 납작해지거나 거리 눈금 글자가 겹치지 않는지 확인
const assert = require('assert');
const RB = require('../roadblock/engine.js');
const G = require('../roadblock/rules/guideline.json');
const r = RB.compute({ speed: 80, lanes: 2, laneW: 3.5, shoulderW: 2.5, workLen: 4700, closure: 'lane2', workType: 'fixed', lat: 37.9, lon: 127.2, bearing: 0 }, G);
assert.ok(r.ok);
const [a, b] = RB.startView(r);
assert.ok(a === Math.max(0, r.C - 20) && b < r.total && b > r.C + r.T + r.B, '시작부 범위는 테이퍼·완충구간을 지나 작업구간 앞부분까지');
const [c, d] = RB.endView(r);
assert.ok(d === r.total && c < r.total - r.Tm, '끝부분 범위는 종결구간 끝까지');
for (const [from, to, W] of [[a, b, 360], [0, r.total, 360], [0, r.total, 700]]) {
  const s = RB.svg(r, from, to, W, 130);
  const xs = [...s.matchAll(/<text x="([\d.]+)" y="[\d.]+" font-size="7" text-anchor="middle"/g)].map((m) => +m[1]);
  assert.ok(xs.length >= 2, '눈금 글자 있음');
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 37, `눈금 글자 간격 ${xs[i] - xs[i - 1]}`);
}
// 짧은 구간은 전체를 그대로 그림
const r2 = RB.compute({ speed: 50, lanes: 2, laneW: 3.5, shoulderW: 2.5, workLen: 50, closure: 'lane2', workType: 'fixed', lat: 37.9, lon: 127.2, bearing: 0 }, G);
if (r2.total - Math.max(0, r2.C - 20) <= 400) assert.strictEqual(RB.startView(r2)[1], r2.total);
console.log('roadblock_svg ok');
