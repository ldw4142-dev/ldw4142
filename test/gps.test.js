// GPS 측점 계획·CSV 시험 (node test/gps.test.js)
const assert = require('assert');
const E = require('../gps/engine.js');
let p = E.plan(100, 20, ['T', 'B']);
assert.strictEqual(p.points, 6); assert.strictEqual(p.rows.length, 12);
assert.deepStrictEqual(p.rows.slice(0, 4).map((r) => r.name), ['T01', 'B01', 'T02', 'B02']);
assert.deepStrictEqual(p.rows.filter((r) => r.code === 'T').map((r) => r.chain), [0, 20, 40, 60, 80, 100]);
assert.strictEqual(p.rows[0].label, '시점'); assert.strictEqual(p.rows[p.rows.length - 1].label, '종점');
// 나누어떨어지지 않으면 마지막 지점은 종점(연장 끝)
p = E.plan(90, 20, ['T']); assert.deepStrictEqual(p.rows.map((r) => r.chain), [0, 20, 40, 60, 80, 90]);
// 쉼표 소수, 입력 없음·0·음수·위치 없음 → null
assert.strictEqual(E.plan('45,5', '15', ['T']).rows.pop().chain, 45.5);
[['', '20'], ['100', ''], ['0', '20'], ['100', '-5'], ['abc', '20']].forEach((a) => assert.strictEqual(E.plan(a[0], a[1], ['T']), null, a.join()));
assert.strictEqual(E.plan(100, 20, []), null);
// 너무 많으면 오류 안내
assert(E.plan(100000, 1, ['T']).error);
// 100개 넘으면 번호 자리수 3
p = E.plan(1000, 5, ['T']); assert.strictEqual(p.rows[0].name, 'T001');
// CSV: BOM, 따옴표·쉼표 처리, 수식 주입 방지(문자만), 숫자 음수는 그대로
const csv = E.toCsv([['a', '이름'], ['b', '값']], [{ a: 'T,1', b: '=1+1' }, { a: '그 "큰" 점', b: '-12.5' }, { a: '@x', b: '' }]);
assert(csv.startsWith('﻿이름,값\r\n'));
assert(csv.includes('"T,1",\'=1+1')); assert(csv.includes('"그 ""큰"" 점",-12.5')); assert(csv.includes("'@x,"));
console.log('GPS 엔진 시험 통과');
