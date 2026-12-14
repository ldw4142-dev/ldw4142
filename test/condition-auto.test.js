const assert = require('assert');
global.Cond = require('../condition/engine.js');
const A = require('../condition/auto.js');
const rows = [{ label: 'A1-P1', L: 30, B: 10 }, { label: 'P1-P2', L: 30, B: 10 }, { label: 'P2-A2', L: 30, B: 10, areas: { 하부: 40 } }];
const recs = [
  { id: 1, 부재: '바닥판', 경간: 'A1-P1', 손상종류: '균열', 균열폭_mm: '0.2', 길이_m: '20' }, // 5㎡ / 300 = 1.67% → b, 폭 b
  { id: 2, 부재: '바닥판', 경간: 'A1-P1', 손상종류: '균열', 균열폭_mm: '0.35', 길이_m: '20' }, // 합 10㎡ 3.33% → c, 폭 c
  { id: 3, 부재: '바닥판', 경간: 'A1-P1', 손상종류: '백태', 면적_m2: '35' }, // 11.67% → c
  { id: 4, 부재: '바닥판', 경간: 'P1-P2', 손상종류: '박리', 면적_m2: '3' }, // 1% → b
  { id: 5, 부재: '바닥판', 경간: 'P1-P2', 손상종류: '철근노출', 면적_m2: '7' }, // 2.33% → d
  { id: 6, 부재: 'P2 교각', 경간: 'P2', 손상종류: '균열', 균열폭_mm: '0.6', 길이_m: '2' }, // 'P2' → P2-A2, 폭 d
  { id: 7, 부재: '거더', 경간: 'P1-P2', 손상종류: '균열', 균열폭_mm: '0.25', 길이_m: '1' },
  { id: 8, 부재: '배수구', 경간: 'P1-P2', 손상종류: '막힘' },
  { id: 9, 부재: '모름', 경간: 'P1-P2', 손상종류: '균열' },
];
let b = A.build(recs, { rows, mat: { girder: 'psc' } });
const g = (r, c) => b.grid.find((x) => x.label === r).cells[c];
assert.strictEqual(g('A1-P1', '바닥판').auto, 'c');
assert.deepStrictEqual(g('A1-P1', '바닥판').crits.map((x) => x.crit + x.grade), ['1방향 균열c', '누수·백태c']);
assert.strictEqual(g('P1-P2', '바닥판').auto, 'd');
assert.strictEqual(g('P2-A2', '하부').auto, 'd');
assert.strictEqual(g('P1-P2', '거더').auto, 'c'); // PSC 0.2~0.3 c
assert.strictEqual(g('P1-P2', '배수').manualOnly, true);
assert.strictEqual(g('P2-A2', '바닥판').auto, 'a'); // 손상 없음 → a
assert.strictEqual(g('P2-A2', '신축이음').auto, '');
assert.strictEqual(b.unused.length, 1); // 부재 모름
// 사람이 옮김·제외
b = A.build(recs, { rows, mat: {}, ov: { 5: { off: true }, 9: { col: '바닥판', row: 'P2-A2' } } });
assert.strictEqual(b.grid[1].cells['바닥판'].auto, 'b');
assert.deepStrictEqual(b.unused.map((x) => x.id), [5]); // 끈 손상은 평가 미반영으로
assert.strictEqual(b.grid[2].cells['바닥판'].auto, ''); // 폭 없는 균열 → 등급 못 냄
// RC 거더 0.25 → b
b = A.build(recs, { rows, mat: { girder: 'rc' } });
assert.strictEqual(b.grid[1].cells['거더'].auto, 'b');
// 2차부재 차등 적용: 균열 1.2㎜ → d
b = A.build([{ id: 1, 부재: '가로보', 경간: 'A1-P1', 손상종류: '균열', 균열폭_mm: '1.2' }], { rows, mat: {} });
assert.strictEqual(b.grid[0].cells['2차부재'].auto, 'd');
assert.strictEqual(A.critOf('망상균열'), '2방향 균열');
console.log('condition auto ok');
