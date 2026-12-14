const assert = require('assert');
const T = require('../tally/engine.js');
const recs = [
  { 구조물명: 'A교', 부재: '바닥판', 경간: 'S1', 손상종류: '균열', 균열폭_mm: '0.2', 길이_m: '1.5', 면적_m2: '', 신규기존: '신규', 사진번호: '1' },
  { 구조물명: 'A교', 부재: '바닥판', 경간: 'S2', 손상종류: '균열', 균열폭_mm: '0.3', 길이_m: '2', 면적_m2: '', 신규기존: '기존', 사진번호: '2' },
  { 구조물명: 'A교', 부재: '바닥판', 경간: 'S1', 손상종류: '백태', 균열폭_mm: '', 길이_m: '', 면적_m2: '0.4', 신규기존: '신규', 사진번호: '3' },
  { 구조물명: 'B교', 부재: '교대', 경간: '', 손상종류: '박리', 균열폭_mm: '', 길이_m: '', 면적_m2: '1,2', 신규기존: '', 사진번호: '1' }
];
let g = T.tally(recs);
assert.strictEqual(g.length, 3);
const crack = g.find((x) => x.손상종류 === '균열');
assert.strictEqual(crack.개소, 2); assert.strictEqual(crack.길이, 3.5); assert.strictEqual(crack.최대폭, 0.3);
assert.strictEqual(crack.환산면적, 0.875); assert.strictEqual(crack.신규, 1); assert.strictEqual(crack.기존, 1);
assert.deepStrictEqual(crack.사진번호, ['1', '2']);
assert.strictEqual(g.find((x) => x.손상종류 === '박리').면적, 1.2);
g = T.tally(recs, { bySpan: true });
assert.strictEqual(g.length, 4);
const tot = T.totals(g);
assert.strictEqual(tot.find((x) => x.구조물명 === 'A교').개소, 3);
const sr = T.sheetRows(T.tally(recs), false);
assert.ok(!sr[0].includes('경간')); assert.strictEqual(sr.length, 4);
assert.ok(T.sheetRows(g, true)[0].includes('경간'));
console.log('tally ok');
