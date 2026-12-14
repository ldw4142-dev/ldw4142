const assert = require('assert'); const P = require('../overview/parse.js');
// 항목·값 세로 대장
const a = P.overview([{ name: '대장', rows: [['시설물관리대장'], ['시설물명', '가람교', '', '종별', '2종'], ['위치', '○○시 ○○동'], ['준공일', 36892], ['연장(m)', 85.5, '폭(m)', 12], ['상부구조 형식', 'PSC I형 거더'], ['하부구조', '라멘식 교대, T형 교각'], ['관리주체', '○○시청'], ['비고', '시설물명']] }]);
assert.strictEqual(a.시설물명, '가람교'); assert.strictEqual(a['시설물 종별'], '2종'); assert.strictEqual(a.준공일, '2001-01-01');
assert.strictEqual(a['총연장(m)'], '85.5'); assert.strictEqual(a['총폭(m)'], '12'); assert.strictEqual(a['상부구조 형식'], 'PSC I형 거더'); assert.strictEqual(a['하부구조 형식'], '라멘식 교대, T형 교각'); assert.strictEqual(a.관리주체, '○○시청');
// 가로 머리줄 + 값줄
const b = P.overview([{ name: 's', rows: [['교량명', '연장', '폭', '준공년도', '설계하중'], ['다리교', '40', '9.5', '1998', 'DB-24']] }]);
assert.deepStrictEqual([b.시설물명, b['총연장(m)'], b['총폭(m)'], b.준공일, b.설계하중], ['다리교', '40', '9.5', '1998', 'DB-24']);
// 실적표
const h = P.history([{ name: '실적', rows: [['유지관리 실적'], [], ['No', '점검진단구분', '수행기관', '착수일', '완료일', '주요결과', '안전등급'], [1, '정밀안전점검', '△△엔지니어링', 44927, 44985, '바닥판 균열', 'B'], [2, '정기안전점검', '□□안전', '2024-03-02', '2024-03-02', '이상 없음', 'B'], [], ['합계']] }]);
assert.strictEqual(h.rows.length, 2); assert.deepStrictEqual(h.rows[0], { 구분: '정밀안전점검', 기관: '△△엔지니어링', 기간: '2023-01-01 ~ 2023-02-28', 결과: '바닥판 균열', 등급: 'B' });
assert.strictEqual(h.rows[1].기간, '2024-03-02');
assert.deepStrictEqual(P.history([{ name: 'x', rows: [['a', 'b']] }]).rows, []);
console.log('overview-parse ok');
