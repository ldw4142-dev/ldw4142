// 도로차단계획 계산 엔진 시험 (node test/roadblock.test.js)
const assert = require('assert');
const E = require('../roadblock/engine.js');
const G = require('../roadblock/rules/guideline.json');
const base = { road: 'national', area: 'rural', speed: 60, lanes: 2, laneW: 3.5, closure: 'lane1', workLen: 100, signGap: 100 };
let r = E.compute(base, G);
assert(r.ok);
assert.deepStrictEqual([r.C, r.T, r.B, r.W, r.Tm], [500, 85, 20, 100, 10]);
assert.strictEqual(r.counts.coneTaper, 10); assert.strictEqual(r.counts.coneWork, 4); assert.strictEqual(r.counts.coneTerm, 1);
assert.strictEqual(r.counts.cone, 15); assert.strictEqual(r.counts.sign, 4);
// 입력 간격(100)이 표 3.3 값(지방 60km/h 150 m)과 다르면 입력값을 쓰고 안내
assert.strictEqual(r.signPlan.gap, 100); assert(r.assumptions.some((s) => s.includes('표 3.3 값은 150')));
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
// 표지 간격 비우면 표 3.3 값, 배치는 지침 그림 3.2·3.3과 같아야 함
r = E.compute({ ...base, signGap: '' }, G);
assert.deepStrictEqual(r.signPlan.list.map((x) => x.d), [500, 350, 200, 50]); assert.strictEqual(r.missing.length, 0);
r = E.compute({ ...base, road: 'expressway', speed: 100, signGap: '' }, G);
assert.deepStrictEqual(r.signPlan.list.map((x) => x.d), [1500, 1000, 700, 400, 100]); // 그림 3.2
r = E.compute({ ...base, road: 'city', area: 'urban', speed: 60, signGap: '' }, G);
assert.deepStrictEqual(r.signPlan.list.map((x) => x.d), [350, 250, 150, 50]); // 그림 3.3
r = E.compute({ ...base, area: 'rural', speed: 70, signGap: '' }, G); assert.strictEqual(r.signPlan.gap, 200);
r = E.compute({ ...base, road: 'city', area: 'urban', speed: 40, signGap: '' }, G); assert.strictEqual(r.signPlan.gap, 50);
// 표지는 모두 주의구간 안
r.items.filter((i) => i.k === 'sign').forEach((i) => assert(i.s >= 0 && i.s <= r.C));
// 단시간 공사(표 3.8·3.9)
r = E.compute({ ...base, workType: 'short', speed: 70 }, G); assert.strictEqual(r.guard.protect, '작업보호자동차 1대 이상'); assert.strictEqual(r.guard.crash, 45);
r = E.compute({ ...base, workType: 'short', speed: 50 }, G); assert.strictEqual(r.guard.protect, '작업보호자동차만 배치'); assert.strictEqual(r.guard.crash, 30);
r = E.compute({ ...base, road: 'expressway', workType: 'short', speed: 100 }, G); assert.strictEqual(r.guard.protect, '작업보호자동차 2대 이상'); assert.strictEqual(r.guard.crash, 60);
// 이동 공사(표 3.10)
r = E.compute({ ...base, road: 'expressway', workType: 'mobile', speed: 100 }, G); assert.strictEqual(r.guard.crash, 85); assert.strictEqual(r.guard.protect, '작업보호자동차 2대');
r = E.compute({ ...base, workType: 'mobile', speed: 80 }, G); assert.strictEqual(r.guard.crash, 60); assert.strictEqual(r.guard.protect, '작업보호자동차 1대');
r = E.compute(base, G); assert.strictEqual(r.guard, null);
// 2차로 차단인데 1차로 도로 → 계산 거부
r = E.compute({ ...base, lanes: 1, closure: 'lane2' }, G); assert(!r.ok);
// 전면 차단은 시설 수를 만들지 않음
r = E.compute({ ...base, closure: 'full' }, G); assert(r.ok && r.counts.cone === null && r.counts.sign === 4);
// 도시부 시군도 40km/h
r = E.compute({ ...base, road: 'city', area: 'urban', speed: 40 }, G); assert.strictEqual(r.C, 200);
// 도식 문자열
assert(E.svg(E.compute(base, G), 0, 800, 360, 120).startsWith('<svg'));
console.log('도로차단계획 엔진 시험 통과');
