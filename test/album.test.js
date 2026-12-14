const assert = require('assert'); const A = require('../album/layout.js');
const R = [{ 사진번호: '10', photo: 1, 부재: '바닥판', 경간: 'S1', 손상종류: '균열', 균열폭_mm: 0.3, 길이_m: 2.5, 신규기존: '신규' }, { 사진번호: '2', photo: 1 }, { 사진번호: '3' }, { 사진번호: 'P-1', photo: 1, 신규기존: '기존' }];
const p = A.pages(R, 2); assert.deepStrictEqual(p.map((x) => x.map((r) => r.사진번호)), [['P-1', '2'], ['10']]);
assert.deepStrictEqual(A.pages(R, 6, { newOnly: true }).map((x) => x.map((r) => r.사진번호)), [['10']]);
assert.deepStrictEqual(A.caption(R[0]), { no: '10', where: '바닥판 · S1', what: '균열 (0.3㎜, 2.5m) [신규]' });
console.log('album ok');
