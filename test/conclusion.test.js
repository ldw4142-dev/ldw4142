// 4 종합 결론 초안: 앞 단계 자료로 규칙 문장 만들기
const assert = require('assert'); const fs = require('fs');
global.Repair = require('../tally/repair.js'); global.ExpEngine = require('../expansion/engine.js');
const C = require('../hwp/conclusion.js');
const recs = [
  { 사진번호: '1', 부재: '바닥판', 경간: 'A1-P1', 손상종류: '균열', 균열폭_mm: 0.35, 길이_m: 12.7, 신규기존: '기존', 판정: '진전' },
  { 사진번호: '2', 부재: '바닥판', 경간: 'A1-P1', 손상종류: '백태', 면적_m2: 4.09, 신규기존: '기존', 판정: '변화없음' },
  { 사진번호: '3', 부재: '교각', 경간: 'P2', 손상종류: '철근노출', 면적_m2: 0.3, 신규기존: '신규', 판정: '신규' }];
const cond = { condScore: 0.41, condGrade: 'C', total: 'C', governed: '', sg: '' };
const expR = JSON.parse(fs.readFileSync(__dirname + '/../expansion/rules/expansion.json', 'utf8'));
const c = { job: { id: 'j1', kind: 'precise-check', siteDate: '2026-12-10' }, fac: '가람교', kinds: { 'precise-check': '정밀안전점검' }, recs, cond,
  ovw: { ov: { 안전등급: 'B' } }, dura: { rows: [{ 부재: '바닥판', 강도평균: 27.5, 강도최소: 25.1, 탄산화최대: 12, 탄산화등급: 'b', 염화물최대: null }] },
  rep: { 단가: {}, f: {} }, exp: { facility: '가람교', type: 'conc', region: 'normal', Tm: '5', items: [{ kind: 'joint', loc: 'A1', L: '60', gap: '40' }] }, expR };
const t = C.draft(c).text; console.log(t);
assert(/가람교에 대하여 정밀안전점검\(현장조사 2026-12-10\)을 실시/.test(t));
assert(/손상 3건\(신규 1건, 진전 1건, 변화없음 1건\)/.test(t));
assert(/폭 0.3㎜ 이상 균열이 1건/.test(t)); assert(/진전된 손상 1건/.test(t));
assert(/27.5MPa/.test(t) && /탄산화 깊이는 최대 12㎜/.test(t));
assert(/C 등급이다./.test(t)); assert(/전회 B 등급에서 C 등급으로 낮아졌다/.test(t)); assert(/2년에 1회 이상/.test(t));
assert(/신축이음·받침 1개소/.test(t));
const t2 = C.draft({ fac: '나교', recs: [], cond: null }).text; assert(/손상 기록이 아직 없다/.test(t2) && /상태평가가 아직/.test(t2));
console.log('conclusion ok');
// 3종: 상태평가 대신 점검표 결과
const RS = require('../hwp/sections.js'); const H = require('../lib/hwpx.js');
const k3 = { fac: '작은교', recs: [], cond: null, chk3: { score: 4.69, scoreGrade: 'D', grade: 'E', avg: { 주요: 5, 일반: 3.75, 부대: null }, notes: ['교각·교대 e → E(종합점수 등급 D보다 나쁨)'] } };
const t3 = C.draft(k3).text; assert(/종합점수 4.69점\(D 등급\)이며/.test(t3) && /E 등급으로 판단/.test(t3) && /1년에 3회/.test(t3));
assert(RS.S[4].ready(k3).ok); const b3 = RS.build(H, [RS.S[4]], k3); assert(b3.length > 1000);
console.log('conclusion 3종 ok');
