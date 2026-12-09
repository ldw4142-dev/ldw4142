// 도로차단계획 계산 엔진 시험 (node test/roadblock.test.js)
const assert = require('assert');
const E = require('../roadblock/engine.js');
const G = require('../roadblock/rules/guideline.json');
const base = { road: 'national', area: 'rural', speed: 60, lanes: 2, laneW: 3.5, closure: 'lane1', workLen: 100, signGap: 100 };
let r = E.compute(base, G);
assert(r.ok);
assert.deepStrictEqual([r.C, r.T, r.B, r.W, r.Tm], [500, 85, 20, 100, 10]);
assert.strictEqual(r.counts.coneTaper, 10); assert.strictEqual(r.counts.coneWork, 4); assert.strictEqual(r.counts.coneTerm, 1);
assert.strictEqual(r.counts.cone, 15); assert.strictEqual(r.counts.sign, 6);
assert.strictEqual(r.total, 500 + 85 + 20 + 100 + 10);
// 콘은 모두 도로 안, 위치는 구간 안
r.items.forEach((i) => { assert(i.s >= 0 && i.s <= r.total + 1e-9, 's ' + i.s); });
// 고속도로 100km/h
r = E.compute({ ...base, road: 'expressway', speed: 100, laneW: 3.5, lanes: 3 }, G);
assert.deepStrictEqual([r.C, r.T, r.B, r.Tm], [1500, 220, 50, 30]);
assert.deepStrictEqual([r.spacing.transition, r.spacing.work], [20, 55]);
// 갓길 70km/h 차로 폭 3.0
r = E.compute({ ...base, speed: 70, laneW: 3.0, closure: 'shoulder' }, G);
assert.strictEqual(r.T, 45); assert.strictEqual(r.C, 700);
// 표에 없는 속도 65 → 70행(안전 쪽)과 안내
r = E.compute({ ...base, speed: 65 }, G);
assert.strictEqual(r.T, 155 === 155 ? E.compute({ ...base, speed: 70 }, G).T : 0);
assert(r.assumptions.some((s) => s.includes('70 km/h 행')));
// 표지판 간격 미입력 → 값 안 만들고 missing에 표시
r = E.compute({ ...base, signGap: '' }, G);
assert.strictEqual(r.counts.sign, null); assert(r.missing.some((m) => m.includes('표 3.3')));
// 2차로 차단인데 1차로 도로 → 계산 거부
r = E.compute({ ...base, lanes: 1, closure: 'lane2' }, G); assert(!r.ok);
// 전면 차단은 시설 수를 만들지 않음
r = E.compute({ ...base, closure: 'full' }, G); assert(r.ok && r.counts.cone === null);
// 도시부 시군도 40km/h
r = E.compute({ ...base, road: 'city', area: 'urban', speed: 40 }, G); assert.strictEqual(r.C, 200);
// 도식 문자열
assert(E.svg(E.compute(base, G), 0, 800, 360, 120).startsWith('<svg'));
console.log('도로차단계획 엔진 시험 통과');
