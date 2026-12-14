// 도면 보수·삭제 표시: 금회 물량에서 빠지고, 망도 글자에 표시가 붙고, 전차 비교에서 빠지는지
const assert = require('assert');
const T = require('../tally/engine.js'); const G = require('../survey/geom.js'); const P = require('../prev/compare.js');
const recs = [
  { 구조물명: 'A교', 부재: '바닥판', 경간: 'S1', 손상종류: '균열', 길이_m: '2', 사진번호: '1' },
  { 구조물명: 'A교', 부재: '바닥판', 경간: 'S1', 손상종류: '균열', 길이_m: '3', 사진번호: '2', 상태: '보수완료' },
  { 구조물명: 'A교', 부재: '바닥판', 경간: 'S1', 손상종류: '균열', 길이_m: '4', 사진번호: '3', 상태: '삭제' }
];
const g = T.tally(recs, { bySpan: true });
assert.strictEqual(g.length, 1); assert.strictEqual(g[0].개소, 1); assert.strictEqual(g[0].길이, 2);
assert.ok(/\(보수완료\)$/.test(G.label(recs[1]))); assert.ok(/\(삭제\)$/.test(G.label(recs[2])));
const m = P.match([], recs, P.TH); const n = m.filter((x) => x.c).length;
assert.strictEqual(n, 2, '삭제 표시한 기록은 비교에서 빠짐');
console.log('state ok');
