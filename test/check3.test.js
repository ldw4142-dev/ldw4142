// 2 3종 점검표: 매뉴얼 2.2.3 예시 ①·② 그대로
const assert = require('assert'); const C = require('../check3/engine.js');
// 예시 ①: X=(10+5+5+0)/4=5.0, Y=(0+5)/2=2.5, Z=(10+10+5)/3=8.33 → 5.17 C
const t1 = { 1: 'a', 2: 'c', 3: 'c', 4: 'e', 5: 'c', 6: 'na', 7: 'na', 8: 'a', 9: 'a', 10: 'c', 11: 'na', 12: 'na' };
const r = C.calc('tunnel', t1); assert.strictEqual(r.avg.주요, 6.67); assert.strictEqual(r.avg.일반, 2.5); assert.strictEqual(r.avg.부대, 8.33);
assert.strictEqual(r.score, Math.round((6.67 * 60 + 2.5 * 20 + 8.33 * 20) / 100 * 100) / 100);
// 예시 ① 숫자 그대로(옹벽: 주요 4개, 일반 2개, 부대 2개 + na)
const w1 = { 1: 'a', 2: 'c', 3: 'c', 4: 'e', 5: 'na', 6: 'na', 7: 'na', 8: 'na', 9: 'na', 10: 'na', 11: 'na', 12: 'na', 13: 'e', 14: 'c', 15: 'na', 16: 'a', 17: 'a' };
const rw = C.calc('wall', w1); assert.strictEqual(rw.avg.주요, 5); assert.strictEqual(rw.avg.일반, 2.5); assert.strictEqual(rw.avg.부대, 10);
assert.strictEqual(rw.score, 5.5); assert.strictEqual(rw.grade, 'C');
// 예시 ② 부대 없음: X=5.0, Y=(0+0+5+10)/4=3.75 → (5×75+3.75×25)/100=4.69 D
const b2 = { 1: 'a', 2: 'c', 4: 'c', 5: 'e', 3: 'na', 6: 'na', 7: 'e', 8: 'e', 9: 'c', 10: 'a', 11: 'na', 12: 'na', 13: 'na' };
const r2 = C.calc('bridge', b2); assert.strictEqual(r2.avg.주요, 5); assert.strictEqual(r2.avg.일반, 3.75); assert.strictEqual(r2.w.주요, 75); assert.strictEqual(r2.score, 4.69); assert.strictEqual(r2.scoreGrade, 'D');
// 교각·교대 e → E로 조정
assert.strictEqual(r2.grade, 'E'); assert(/교각·교대 e → E/.test(r2.notes[0]));
assert(/1년에 3회/.test(r2.cycle));
// 경계값
assert.strictEqual(C.gradeOf(9), 'A'); assert.strictEqual(C.gradeOf(8.99), 'B'); assert.strictEqual(C.gradeOf(3), 'D'); assert.strictEqual(C.gradeOf(2.99), 'E');
// 미평가 항목 알림, 조정
const r3 = C.calc('bridge', { 1: 'a', 2: 'b' }, { adjust: 'D' }); assert.strictEqual(r3.blank.length, 11); assert.strictEqual(r3.score, 9); assert.strictEqual(r3.grade, 'D');
// 균열폭 제안(4.1)
assert.strictEqual(C.crackSuggest(0.05), 'a'); assert.strictEqual(C.crackSuggest(0.25), 'b'); assert.strictEqual(C.crackSuggest(0.3), 'c'); assert.strictEqual(C.crackSuggest(1.0), 'e');
assert.strictEqual(C.crackSuggest(0.1, true), 'b'); assert.strictEqual(C.crackSuggest(0.25, true), 'c');
const sg = C.suggest('bridge', [{ 부재: '바닥판', 균열폭_mm: '0.35', 손상종류: '균열' }, { 부재: 'P2 교각', 손상종류: '박리' }], false);
assert.strictEqual(sg['2'].mark, 'c'); assert.strictEqual(sg['5'].n, 1); assert.strictEqual(sg['5'].mark, '');
console.log('check3 ok');
