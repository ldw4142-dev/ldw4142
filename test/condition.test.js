const assert = require('assert');
const C = require('../condition/engine.js');
const row = (name, s) => { const k = ['바닥판', '거더', '2차부재', '포장', '배수', '난간', '신축이음', '받침', '하부', '기초', '탄산화', '염화물', '여유고']; const v = s.split(' '); const cells = {}; k.forEach((x, i) => { cells[x] = v[i]; }); return { name, cells }; };
// 교량편 1.4.2 나. 예시 1: 강거더교 3경간 → 0.207 B
const steel = { typeKey: 'steel', spans: [row('1', 'b b b c b a c c b q b a a'), row('2', 'b a b c c a x c a q b a a'), row('3', 'a a b c c a c c a q b a a')] };
let r = C.evaluate(steel);
assert.deepStrictEqual([r.avg['바닥판'], r.avg['거더'], r.avg['2차부재'], r.avg['포장'], r.avg['배수'], r.avg['난간'], r.avg['신축이음'], r.avg['받침'], r.avg['하부']], [0.17, 0.13, 0.2, 0.4, 0.33, 0.1, 0.4, 0.4, 0.13]);
assert.strictEqual(r.items['내구성'], 0.2);
assert.strictEqual(r.sumW, 117);
assert.strictEqual(r.contrib['하부'], 0.041);
assert.strictEqual(r.weighted, 0.207); assert.strictEqual(r.grade, 'B');
// 예시 2: 하부 d, 조정 불가 중대한 결함 → 0.261 C 이지만 하부 지수 0.700 D
const steel2 = JSON.parse(JSON.stringify(steel)); steel2.spans[0].cells['하부'] = 'd';
r = C.evaluate(steel2);
assert.strictEqual(r.weighted, 0.261); assert.strictEqual(r.weightedGrade, 'C'); assert.strictEqual(r.grade, 'C');
assert.ok(r.flags.some((f) => f.col === '하부' && f.fixed));
steel2.crit = { 하부: true }; r = C.evaluate(steel2);
assert.strictEqual(r.score, 0.7); assert.strictEqual(r.grade, 'D');
// 예시 3: 라멘교 6경간(가로보 종·횡 여러 값) → 0.292 C
const R = (n, s) => { const v = s.split(' '); return { name: n, cells: { 바닥판: v[0], 거더: v[1], '2차부재': [v[2], v[3], v[4]].join(','), 포장: v[5], 배수: v[6], 난간: v[7], 신축이음: v[8], 받침: v[9], 하부: v[10], 기초: v[11], 탄산화: v[12], 염화물: v[13], 여유고: v[14] } }; };
const ram = { typeKey: 'rahmen', spans: [R('11', 'b c c c c c b a c c b c b a a'), R('12', 'b b c c b c c b c b b c b a a'), R('13', 'c c b b c b c b c c b b b a a'), R('21', 'b b c b c c b b c b b b b a a'), R('22', 'c c b b b c b b c c a c b a a'), R('23', 'c c c c d c c a c c c b b a a')] };
// 원문 표의 가로보 셋째 칸 d가 2차부재 차등범위(a~d) 안이므로 오류 없음
r = C.evaluate(ram);
assert.deepStrictEqual(r.errors, []);
assert.deepStrictEqual([r.avg['바닥판'], r.avg['거더'], r.avg['2차부재'], r.avg['포장'], r.avg['배수'], r.avg['난간'], r.avg['신축이음'], r.avg['받침'], r.avg['하부'], r.avg['기초']], [0.3, 0.33, 0.34, 0.37, 0.3, 0.17, 0.4, 0.33, 0.22, 0.3]);
assert.strictEqual(r.weighted, 0.292); assert.strictEqual(r.grade, 'C');
const ram2 = JSON.parse(JSON.stringify(ram)); ram2.spans[3].cells['하부'] = 'd'; ram2.crit = { 하부: true };
r = C.evaluate(ram2);
assert.strictEqual(r.weighted, 0.308); assert.strictEqual(r.grade, 'D'); assert.strictEqual(r.score, 0.7);
// 3단계 본교: 0.246 B / 중대한 결함 형식이 있으면 0.645 < 0.700 → D
let c = C.combine([{ name: '강거더교', score: 0.207, grade: 'B', len: 2000 }, { name: '라멘교', score: 0.292, grade: 'C', len: 1000 }, { name: 'PSC 박스교', score: 0.312, grade: 'C', len: 500 }]);
assert.strictEqual(c.score, 0.246); assert.strictEqual(c.grade, 'B'); assert.deepStrictEqual(c.rows.map((x) => x.ratio), [0.571, 0.286, 0.143]);
c = C.combine([{ name: '강거더교', score: 0.7, grade: 'D', len: 2000, crit: true }, { name: '라멘교', score: 0.7, grade: 'D', len: 1000, crit: true }, { name: 'PSC 박스교', score: 0.312, grade: 'C', len: 500 }]);
assert.strictEqual(c.weighted, 0.645); assert.strictEqual(c.grade, 'D'); assert.strictEqual(c.score, 0.7);
// 차로 × 연장 (예시 전체 시설물 0.256 B, 본교 D면 0.483 → D)
const ramps = [['접속교', 0.266, 'C', 3000, 4], ['B 램프교', 0.187, 'B', 200, 2], ['C 램프교', 0.236, 'B', 100, 2], ['D 램프교', 0.625, 'D', 100, 2], ['E 램프교', 0.285, 'C', 300, 2], ['N 램프교', 0.176, 'B', 200, 2], ['O 램프교', 0.294, 'C', 100, 2]].map(([name, score, grade, len, lanes]) => ({ name, score, grade, len, lanes }));
c = C.combine([{ name: '본교', score: 0.246, grade: 'B', len: 3500, lanes: 4 }].concat(ramps));
// 예시 표는 0.256(본교 항 0.124로 적힘). 표의 숫자로 다시 곱하면 7183.2/28000 = 0.2565라 셋째 자리가 갈림 → ±0.001 허용
assert.ok(Math.abs(c.score - 0.256) < 0.0015); assert.strictEqual(c.grade, 'B');
c = C.combine([{ name: '본교', score: 0.7, grade: 'D', len: 3500, lanes: 4, crit: true }].concat(ramps));
// 예시 0.483: 표의 숫자로 다시 계산하면 13539.2/28000 = 0.4835 → 셋째 자리 ±0.001
assert.ok(Math.abs(c.weighted - 0.483) < 0.0015); assert.strictEqual(c.grade, 'D');
// [표 1.33] 경계
assert.deepStrictEqual([0.129, 0.13, 0.259, 0.26, 0.489, 0.49, 0.789, 0.79].map(C.gradeOf), ['A', 'B', 'B', 'C', 'C', 'D', 'D', 'E']);
// 차등 적용범위: 2차부재 e는 오류
r = C.evaluate({ typeKey: 'steel', spans: [{ name: '1', cells: { '2차부재': 'e', 바닥판: 'z' } }] });
assert.strictEqual(r.errors.length, 2);
// 안전성·종합
assert.deepStrictEqual([1.2, 0.95, 0.8, 0.7].map((x) => C.safetyGrade(x, false)), ['A', 'C', 'D', 'E']);
assert.strictEqual(C.safetyGrade(0.95, true), 'B');
assert.strictEqual(C.overall('B', 'C'), 'C');
// 현장 기록 → 후보
const s = C.suggest([{ 부재: '바닥판', 경간: 'S1', 손상종류: '균열', 균열폭_mm: '0.35' }, { 부재: '바닥판', 경간: 'S1', 손상종류: '균열', 균열폭_mm: '0.2' }, { 부재: 'P1 교각', 경간: 'S1', 손상종류: '철근노출' }, { 부재: '거더', 경간: 'S2', 손상종류: '균열', 균열폭_mm: '0.25' }], 'psc');
assert.strictEqual(s.S1['바닥판'].g, 'c'); assert.strictEqual(s.S1['하부'].g, 'c'); assert.strictEqual(s.S2['거더'].g, 'c');
console.log('condition ok');
