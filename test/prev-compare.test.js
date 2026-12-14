const assert = require('assert'); const C = require('../prev/compare.js');
const sh = [['기점검 손상 대장'], ['번호', '부재', '경간', '세부위치', '손상종류', '균열폭(㎜)', '길이(m)', '면적(㎡)'], ['1', '바닥판', 'A1-P1', '중앙부 하면', '균열', '0.2', '15', ''], ['2', '바닥판', 'A1-P1', '좌측 캔틸레버', '균열', '0.3', '5', ''], ['3', '바닥판', 'A1-P1', '', '백태', '', '', '30'], ['4', '교대', 'A1', '전면', '박리', '', '', '1.2'], ['5', '배수구', 'P1-P2', '', '막힘', '', '', '']];
const P = C.fromSheet(sh); assert.strictEqual(P.head, 1); assert.strictEqual(P.rows.length, 5); assert.strictEqual(P.rows[0].폭, '0.2'); assert.strictEqual(P.rows[2].면적, '30');
const cur = [
  { 사진번호: '1', 부재: '바닥판', 경간: 'A1-P1', 세부위치: '중앙부 하면', 손상종류: '균열', 균열폭_mm: '0.3', 길이_m: '15' }, // 진전(폭)
  { 사진번호: '2', 부재: '바닥판', 경간: 'A1-P1', 세부위치: '좌측 캔틸레버부', 손상종류: '균열', 균열폭_mm: '0.3', 길이_m: '5.2' }, // 변화없음(4%)
  { 사진번호: '3', 부재: '바닥판', 경간: 'A1-P1', 손상종류: '백태', 면적_m2: '35' }, // 진전(16.7%)
  { 사진번호: '9', 부재: '교각', 경간: 'P2', 손상종류: '철근노출', 면적_m2: '0.1' }, // 신규
  { 사진번호: '10', 부재: '교대', 경간: 'A1', 손상종류: '박리', 면적_m2: '1.0', 전차사진번호: '4' }, // 번호 짝, 줄어듦
];
const R = C.match(P.rows, cur); const by = (no) => R.find((r) => r.c && r.c.사진번호 === no);
assert.strictEqual(by('1').판정, '진전'); assert.strictEqual(by('1').p.no, '1');
assert.strictEqual(by('2').판정, '변화없음'); assert.strictEqual(by('2').p.no, '2');
assert.strictEqual(by('3').판정, '진전'); assert.strictEqual(by('9').판정, '신규');
assert.strictEqual(by('10').how, '전차 번호'); assert.strictEqual(by('10').판정, '변화없음'); assert(/줄어듦/.test(by('10').why));
const lost = R.filter((r) => !r.c); assert.strictEqual(lost.length, 1); assert.strictEqual(lost[0].판정, '보수됨 후보'); assert.strictEqual(lost[0].p.no, '5');
// 위치 비슷한 것 고르기: 같은 부재·경간·손상 두 줄
const R2 = C.match(P.rows, [{ 사진번호: '7', 부재: '바닥판', 경간: 'A1-P1', 세부위치: '좌측 캔틸레버', 손상종류: '균열', 균열폭_mm: '0.3', 길이_m: '5' }]);
assert.strictEqual(R2[0].p.no, '2'); assert(/후보 2개/.test(R2[0].how));
// 삭제·보수됨 표시
const P2 = P.rows.map((r) => Object.assign({}, r)); P2[4].상태 = '보수됨'; P2[3].상태 = '삭제';
const R3 = C.match(P2, []); assert.strictEqual(R3.length, 4); assert.strictEqual(R3.find((r) => r.p.no === '5').판정, '보수됨');
assert.deepStrictEqual(C.count(R), { 진전: 2, 변화없음: 2, 신규: 1, '보수됨 후보': 1 });
assert.strictEqual(C.table(R)[0].length, 15);
// 기준 바꾸기
assert.strictEqual(C.match(P.rows, [cur[1]], { 비율: 0.03 })[0].판정, '진전');
console.log('prev-compare ok');
