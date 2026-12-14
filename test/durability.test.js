const assert = require('assert');
const D = require('../durability/engine.js');
const close = (a, b, e = 0.011) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
// 1) 반발경도: 20타 중 25, 55 기각(평균 ±20% 이상), 나머지 18개 평균
const rs = [40, 42, 38, 41, 39, 40, 43, 37, 41, 40, 39, 42, 40, 41, 38, 40, 25, 55, 41, 40];
let r = D.rebound({ readings: rs.join(' '), ageDays: 3650 });
const m1 = rs.reduce((s, x) => s + x, 0) / 20;
assert.strictEqual(r.ok, true);
assert.deepStrictEqual(r.dropped.map((d) => d.v), [25, 55]);
const kept = rs.filter((x) => Math.abs(x - m1) < 0.2 * m1);
close(r.Rm, kept.reduce((s, x) => s + x, 0) / kept.length);
assert.strictEqual(r.R0, Math.round(r.Rm * 10) / 10);
assert.strictEqual(r.alpha, 0.63);
const jsms = r.fc.find((x) => x.id === 'jsms');
close(jsms.f28, -18 + 1.27 * r.R0); close(jsms.v, (-18 + 1.27 * r.R0) * 0.63);
// 2) 4개 이상 기각이면 군 무시
r = D.rebound({ readings: [40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 10, 10, 70, 70] });
assert.strictEqual(r.ok, false); assert.ok(/4개 이상/.test(r.reason));
// 3) 앤빌 보정과 Δ
r = D.rebound({ readings: Array(20).fill(36).join(','), anvil: 78, delta: 2 });
close(r.R, 36 * 80 / 78); assert.strictEqual(r.R0, Math.round((36 * 80 / 78 + 2) * 10) / 10);
// 4) 재령 보정: 표 값, 보간, 안전측
assert.strictEqual(D.ageFactor(100).a, 0.78);
close(D.ageFactor(200).a, 0.74, 0.001); assert.strictEqual(D.ageFactor(200, 'safe').a, 0.70);
assert.strictEqual(D.ageFactor(5000).a, 0.63); assert.strictEqual(D.ageFactor(14).a, 1.0);
// 5) 코어 보정계수
close(D.coreFactor([[24, 20], [27, 30]]), (1.2 + 0.9) / 2, 0.001);
r = D.rebound({ readings: Array(20).fill(40), ageDays: 28, ct: 1.05, fck: 24, formulas: ['jsms'] });
close(r.fcAvg, (-18 + 1.27 * 40) * 1.05); close(r.ratio, r.fcAvg / 24);
// 6) 탄산화: 평균 소수 첫째, A=C/√t, 잔여 = 피복 − 깊이 → [표 1.28]
let c = D.carbonation({ readings: '12 13.5 11 12.5', years: 25, coverDesign: 40 });
assert.strictEqual(c.avg, 12.3); close(c.A, 12.3 / 5, 0.001); assert.strictEqual(c.remain, 27.7); assert.strictEqual(c.grade, 'b');
close(c.T, Math.pow(40 / c.A, 2), 0.06);
c = D.carbonation({ readings: '42 45', years: 30, coverMeasured: 40, coverDesign: 50 });
assert.strictEqual(c.coverFrom, '측정 피복'); assert.strictEqual(c.grade, 'd');
c = D.carbonation({ readings: '42 45', years: 30, coverMeasured: 40, corr: 'yes' }); assert.strictEqual(c.grade, 'e');
c = D.carbonation({ readings: '42 45', years: 30, coverMeasured: 40, potential: -400 }); assert.strictEqual(c.grade, 'e');
['a', 'b', 'c', 'd'].forEach((g, i) => assert.strictEqual(D.carbGrade([35, 15, 5, -1][i], false), g));
assert.strictEqual(D.carbGrade(30), 'a'); assert.strictEqual(D.carbGrade(10), 'b'); assert.strictEqual(D.carbGrade(0), 'c');
// 7) 염화물 [표 1.29]
assert.strictEqual(D.chloride({ kg: 0.3 }).grade, 'a'); assert.strictEqual(D.chloride({ kg: 0.9 }).grade, 'b');
assert.strictEqual(D.chloride({ kg: 1.5 }).grade, 'c'); assert.strictEqual(D.chloride({ kg: 2.5 }).grade, 'd');
assert.strictEqual(D.chloride({ kg: 3, corr: 'yes' }).grade, 'e');
const cv = D.chloride({ pct: 0.05 }); close(cv.kg, 1.15); assert.strictEqual(cv.grade, 'b');
// 8) 자연전위 [표 8]
assert.strictEqual(D.corrosion(-150).cls, 'Ⅰ'); assert.strictEqual(D.corrosion(-200).cls, 'Ⅱ'); assert.strictEqual(D.corrosion(-350).cls, 'Ⅲ');
assert.strictEqual(D.worst(['b', 'd', '', 'a']), 'd');
console.log('durability ok');
// 9) 저장소 요약: 시설물 공통값(준공일·fck·설계피복)을 시험마다 다시 넣지 않음
const mem = {}; globalThis.localStorage = { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; } };
const S = require('../durability/store.js');
const db = S.load();
db.facs[S.fkey('j1', 'A교')] = { built: '2000-01-01', fck: '24', cover: '40' };
db.items.push({ id: 'a', kind: 'cb', job: 'j1', fac: 'A교', 부재: '바닥판', date: '2025-01-01', inp: { readings: '12 13.5 11 12.5' } });
db.items.push({ id: 'b', kind: 'cb', job: 'j1', fac: 'A교', 부재: '바닥판', date: '2025-01-01', inp: { readings: '35 36' } });
db.items.push({ id: 'c', kind: 'cl', job: 'j1', fac: 'A교', 부재: '교대', date: '2025-01-01', inp: { kg: '1.3' } });
db.items.push({ id: 'd', kind: 'rb', job: 'j1', fac: 'A교', 부재: '교대', date: '2025-01-01', inp: { readings: Array(20).fill(40).join(' ') } });
S.save(db);
const sm = S.summary(S.load(), 'j1', 'A교');
const deck = sm.rows.find((x) => x.부재 === '바닥판'); const abut = sm.rows.find((x) => x.부재 === '교대');
assert.strictEqual(deck.탄산화등급, 'c'); assert.strictEqual(deck.잔여최소, 4.5);
assert.strictEqual(abut.염화물등급, 'c'); assert.strictEqual(abut.반발측점, 1);
assert.strictEqual(S.ageOf(db.facs['j1|A교'], '2025-01-01').days, 9132);
close(abut.강도평균, ((-18 + 1.27 * 40) + (10 * 40 - 110) * 0.098 + (7.3 * 40 + 100) * 0.098) / 3 * 0.63);
console.log('durability store ok');
