// 과업 범위표 시험 (node test/scope.test.js)
const assert = require('assert');
const E = require('../scope/engine.js');
const R = require('../scope/rules/scope.json');
const pc = R.kinds['precise-check']; const dg = R.kinds.diagnosis;
let o = E.build(pc, {});
const nb = pc.basic.reduce((a, g) => a + g.items.length, 0);
assert.strictEqual(o.rows.length, nb); assert.strictEqual(o.problems.length, 0);
assert(o.rows.every((r) => r.part === '기본' && r.now === '◦좌동'));
// 축소에 사유가 없으면 문제로 잡음
o = E.build(pc, { basic: { 'b.1.2': { mode: 'reduce', why: '' } } });
assert.strictEqual(o.problems.length, 1); assert.strictEqual(o.count.changed, 1);
o = E.build(pc, { basic: { 'b.1.2': { mode: 'reduce', why: '탄산화 시험 위치 접근 불가' } } });
assert.strictEqual(o.problems.length, 0); assert(o.rows.find((r) => r.key === 'b.1.2').now.startsWith('축소: '));
// 선택과업은 체크한 것만, 비용 반영 표시
o = E.build(dg, { opt: { 'o.1.3': { on: true, cost: true, why: '' }, 'o.1.0': { on: false } } });
assert.strictEqual(o.count.opt, 1); const sr = o.rows.find((r) => r.part === '선택'); assert(sr.t.startsWith('수중조사')); assert.strictEqual(sr.now, '실시'); assert.strictEqual(sr.cost, '반영');
// 추가 과업: 사유 없으면 문제
o = E.build(dg, { extra: [{ g: '현장조사', t: '드론 촬영', why: '' }, { t: '' }] });
assert.strictEqual(o.count.extra, 1); assert.strictEqual(o.problems.length, 1);
// 진단 기본과업에는 안전성평가·종합평가 그룹이 있음 (공통편 3.8.3 가)
assert(dg.basic.some((g) => g.g === '종합평가')); assert(!pc.basic.some((g) => g.g === '안전성평가'));
// CSV·TSV: BOM, 수식 주입 방지, 탭·줄바꿈 정리
const rows = [{ part: '추가', g: '=1+1', t: 'a,b', now: '줄\n바꿈\t탭', cost: '' }];
const csv = E.toCsv(rows); assert(csv.startsWith('﻿구분,과업항목')); assert(csv.includes("'=1+1")); assert(csv.includes('"a,b"'));
const tsv = E.toTsv(rows); assert.strictEqual(tsv.split('\n').length, 2); assert(tsv.includes('줄 바꿈 탭'));
console.log('과업 범위표 시험 통과');
