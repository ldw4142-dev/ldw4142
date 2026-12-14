const assert = require('assert');
const R = require('../tally/repair.js');
const recs = [
  { 부재: '바닥판', 손상종류: '균열', 균열폭_mm: '0.2', 길이_m: '10', 사진번호: 1 },
  { 부재: '바닥판', 손상종류: '균열', 균열폭_mm: '0.1', 길이_m: '2.7', 사진번호: 2 },
  { 부재: '바닥판', 손상종류: '균열', 균열폭_mm: '0.4', 길이_m: '3' },
  { 부재: '바닥판', 손상종류: '백태', 면적_m2: '4.09' },
  { 부재: '바닥판', 손상종류: '철근노출', 면적_m2: '0.3' },
  { 부재: '교각', 손상종류: '박리', 면적_m2: '0.5' },
  { 부재: '교각', 손상종류: '박리', 길이_m: '1' },
  { 부재: '신축이음', 손상종류: '토사퇴적' },
];
const s = R.summary(recs);
const f = (b, d) => s.find((x) => x.부재 === b && x.손상 === d);
assert.deepStrictEqual([f('바닥판', '균열(0.3㎜ 미만)').물량, f('바닥판', '균열(0.3㎜ 미만)').단위, f('바닥판', '균열(0.3㎜ 미만)').개소], [12.7, 'm', 2]);
assert.strictEqual(f('바닥판', '균열(0.3㎜ 이상)').물량, 3);
assert.strictEqual(f('교각', '박리').단위, '㎡'); assert.ok(/1건/.test(f('교각', '박리').메모));
assert.deepStrictEqual([f('신축이음', '토사퇴적').단위, f('신축이음', '토사퇴적').물량], ['개소', 1]);
// 증감
const d = R.diff([{ 부재: '바닥판', 손상: '백태', 단위: '㎡', 물량: 8.4 }, { 부재: '교대', 손상: '박락', 단위: '㎡', 물량: 1 }], s);
assert.strictEqual(d.find((x) => x.손상 === '백태').증감, -4.31);
assert.strictEqual(d.find((x) => x.손상 === '박락').금회, null);
assert.strictEqual(d.find((x) => x.손상 === '철근노출').전회, null);
// 전회 엑셀
const pv = R.prevFromSheet([['제목'], ['부재명', '손상내용', '단위', '금회 물량'], ['바닥판', '백태', 'm2', '8.4'], ['', '', '', ''], ['교대', '박락', '㎡', 1]]);
assert.strictEqual(pv.rows.length, 2); assert.strictEqual(pv.rows[0].단위, '㎡');
const pv2 = R.prevFromSheet([['시설물', '부재', '손상종류', '개소', '길이 합(m)', '면적 합(㎡)'], ['가람교', '바닥판', '균열', 3, 12.7, null]]);
assert.deepStrictEqual(pv2.rows[0], { 부재: '바닥판', 손상: '균열', 단위: 'm', 물량: 12.7 });
// 보수물량: 균열 표면처리 = L×0.25×1.2, 주입 = L×1.2, ㎡×1.2, 개소 그대로
const rep = R.repair(s, { 할증: 20, 단가: { '표면처리|㎡': 62000, '주입보수|m': 50000 } });
const g = (d2) => rep.find((x) => x.손상 === d2);
assert.deepStrictEqual([g('균열(0.3㎜ 미만)').방안, g('균열(0.3㎜ 미만)').보수단위, g('균열(0.3㎜ 미만)').보수물량, g('균열(0.3㎜ 미만)').공사비], ['표면처리', '㎡', 3.81, 236220]);
assert.deepStrictEqual([g('균열(0.3㎜ 이상)').방안, g('균열(0.3㎜ 이상)').보수물량, g('균열(0.3㎜ 이상)').공사비], ['주입보수', 3.6, 180000]);
assert.strictEqual(g('백태').보수물량, 4.91); assert.strictEqual(g('철근노출').방안, '단면보수(방청)'); assert.strictEqual(g('철근노출').우선, 1);
assert.strictEqual(g('토사퇴적').방안, '신축이음 정비'); assert.strictEqual(g('토사퇴적').보수물량, 1);
// 사람이 바꿈
const rep2 = R.repair(s, { 할증: 0, 방안: { '바닥판\u0001백태': '주입보수' } });
assert.deepStrictEqual([rep2.find((x) => x.손상 === '백태').방안, rep2.find((x) => x.손상 === '백태').보수물량], ['주입보수', 4.09]);
const c = R.cost(rep);
assert.strictEqual(c.rows.find((x) => x.방안 === '표면처리').공사비, 236220 + Math.round(4.91 * 62000));
assert.strictEqual(c.rows[0].방안, '단면보수(방청)');
assert.ok(c.missing >= 1);
console.log('repair ok');
