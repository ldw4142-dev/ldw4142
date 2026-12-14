// 신축이음·받침 이동량 검토 시험 (node test/expansion.test.js)
const assert = require('assert');
const E = require('../expansion/engine.js');
const R = require('../expansion/rules/expansion.json');

// 1) 해설서 p.1-67 예시: 신축장 160m, 10℃ → 30℃, 강교 1.2×10⁻⁵ → 38.4mm
const mv0 = E.movement(R.alpha.steel.v, 160, { min: 10, max: 30 }, 10);
assert.strictEqual(mv0.exp, 38.4);
assert.strictEqual(mv0.con, 0);
// 2) 온도 범위 표 [해설 표 1.2.3]
assert.deepStrictEqual([E.tempRange(R, 'conc', 'normal').min, E.tempRange(R, 'conc', 'normal').max], [-5, 35]);
assert.deepStrictEqual([E.tempRange(R, 'steelDeck', 'cold').min, E.tempRange(R, 'steelDeck', 'cold').max], [-20, 40]);
assert.deepStrictEqual([E.tempRange(R, 'steelThrough', 'normal').min, E.tempRange(R, 'steelThrough', 'normal').max], [-10, 50]);
assert.strictEqual(E.tempRange(R, 'conc', 'normal', '-12.3', '36.1').src, 'kma');
assert.ok(E.tempRange(R, 'conc', 'normal', '30', '10').error);
// 3) 경간 합
assert.strictEqual(E.sumSpans('30+30+30'), 90);
assert.strictEqual(E.sumSpans('25, 35'), 60);
assert.strictEqual(E.sumSpans('30+-1'), null);
// 4) 신축이음: PSC 보통지방(-5~35), 신축장 90m, 측정 15℃, α 1.0×10⁻⁵ → 늘음 18mm, 줄음 18mm
const head = { type: 'conc', region: 'normal', Tm: 15 };
let r = E.check(R, head, { kind: 'joint', L: 90, gap: 40 });
assert.strictEqual(r.mv.exp, 18); assert.strictEqual(r.mv.con, 18);
assert.strictEqual(r.ok, true); assert.strictEqual(r.final, 'ab'); // 설계기준 여유량 없으면 a/b 못 가름
r = E.check(R, head, { kind: 'joint', L: 90, gap: 40, design: 20 });
assert.strictEqual(r.final, 'a');
r = E.check(R, head, { kind: 'joint', L: 90, gap: 30, design: 20 });
assert.strictEqual(r.final, 'b'); // 온도 만족, 설계기준 미확보
r = E.check(R, head, { kind: 'joint', L: 90, gap: 10 });
assert.strictEqual(r.ok, false); assert.strictEqual(r.final, 'c'); // 온도 고려 여유량 부족
r = E.check(R, head, { kind: 'joint', L: 90, gap: 40, maxGap: 50 });
assert.strictEqual(r.final, 'c'); // 줄음 쪽 58mm > 50mm
r = E.check(R, head, { kind: 'joint', L: 90, gap: 0 });
assert.strictEqual(r.final, 'd');
r = E.check(R, head, { kind: 'joint', L: 90, gap: 40, flags: { wide: true } });
assert.strictEqual(r.final, 'd');
// 5) 받침: 신축장 100m 기준으로 b/c
r = E.check(R, head, { kind: 'bearing', L: 90, remExp: 30, remCon: 30 });
assert.strictEqual(r.final, 'a');
r = E.check(R, head, { kind: 'bearing', L: 90, remExp: 10, remCon: 30 });
assert.strictEqual(r.final, 'b');
r = E.check(R, head, { kind: 'bearing', L: 120, remExp: 10, remCon: 30 });
assert.strictEqual(r.final, 'c');
r = E.check(R, head, { kind: 'bearing', L: 90, remExp: 30, remCon: 30, flags: { fail: true } });
assert.strictEqual(r.final, 'd');
r = E.check(R, head, { kind: 'bearing', L: 90, flags: { broken: true } });
assert.strictEqual(r.final, 'e');
r = E.check(R, head, { kind: 'bearing', L: 90 });
assert.strictEqual(r.final, null); assert.strictEqual(r.ok, null); // 값 없으면 등급 없음
// 6) 탄성받침 전단변형: 0.7배 c, 1.5배 d
r = E.check(R, head, { kind: 'bearing', L: 90, remExp: 30, remCon: 30, disp: 35, rubber: 50 });
assert.strictEqual(r.shear.ratio, 0.7); assert.strictEqual(r.final, 'c');
r = E.check(R, head, { kind: 'bearing', L: 90, remExp: 30, remCon: 30, disp: -80, rubber: 50 });
assert.strictEqual(r.shear.grade, 'd'); assert.strictEqual(r.final, 'd');
// 7) 연단거리: 기준값 없으면 판정 안 함
r = E.check(R, head, { kind: 'bearing', L: 90, remExp: 30, remCon: 30, S: 400 });
assert.strictEqual(r.edge.ok, null); assert.strictEqual(r.ok, true);
r = E.check(R, head, { kind: 'bearing', L: 90, remExp: 30, remCon: 30, S: 400, Sreq: 450 });
assert.strictEqual(r.edge.ok, false); assert.strictEqual(r.ok, false);
// 8) 선팽창계수 직접 입력이 우선
r = E.check(R, Object.assign({}, head, { alpha: '0.000012' }), { kind: 'joint', L: 100, gap: 40 });
assert.strictEqual(r.mv.exp, 24); assert.strictEqual(r.alpha.src, 'user');
// 9) 표 한 줄·TSV
const line = E.row({ kind: 'joint', loc: 'A1', gap: 40 }, E.check(R, head, { kind: 'joint', L: 90, gap: 40 }));
assert.strictEqual(line.length, E.COLS.length); assert.strictEqual(line[0], 'A1'); assert.strictEqual(line[11], 'a 또는 b');
assert.ok(!E.tsv([['a\tb', 'c\nd']]).includes('\n'));
// 10) 근거 문구: 모든 기준에 근거가 있고, 원문 대조 전은 check 표시
['formula', 'tempTable', 'region', 'measure', 'bearingGrade', 'shear', 'jointGrade', 'designMargin', 'edge'].forEach((k) => assert.ok(R[k].basis && R[k].status, k));
assert.strictEqual(R.designMargin.status, 'none');
console.log('신축이음·받침 이동량 시험 통과');
