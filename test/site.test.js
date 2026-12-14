// node test/site.test.js — 오늘 현장 도우미(site.js)
const assert = require('assert');
const W = require('../site.js');
const st1 = { name: '○○시 교량 정밀점검', facility: '가람교 (2종, PSC)', date: '2026-11-16' };
const st2 = { name: '○○시 교량 정밀점검', facility: '나래교 (2종, RC)', date: '2026-11-17' };
// 빈 칸은 채움, date 칸이 없는 화면은 건드리지 않음
let S = { project: '', facility: '' };
W.fill(S, null, st1); assert.deepStrictEqual([S.project, S.facility, 'date' in S], [st1.name, st1.facility, false]);
// 자동으로 넣은 값을 그대로 두었으면 오늘 현장이 바뀔 때 따라감
W.fill(S, null, st2); assert.strictEqual(S.facility, st2.facility);
// 직접 고친 값은 그대로 두고, 다르다고만 알려 줌
S.facility = '나래교 A2 교대'; W.fill(S, null, st1); assert.strictEqual(S.facility, '나래교 A2 교대');
assert.deepStrictEqual(W.diff(S, null, st1).map((d) => d.k), ['facility']);
// 예전에 잘려 저장된 값(자동 기록 없음)도 알려 주고, 버튼으로 바꾸면 그 뒤로는 따라감
S = { project: st1.name, facility: '가람교 (2종', date: '' };
W.fill(S, null, st1); assert.strictEqual(S.facility, '가람교 (2종'); assert.strictEqual(S.date, st1.date);
assert.strictEqual(W.diff(S, null, st1).length, 1);
W.apply(S, null, st1); assert.strictEqual(S.facility, st1.facility);
W.fill(S, null, st2); assert.deepStrictEqual([S.facility, S.date], [st2.facility, st2.date]);
assert.strictEqual(W.diff(S, null, st2).length, 0);
// 이미 오늘 현장과 같은 값이면 그 뒤로 따라감(예전 버전에서 넘어온 값)
S = { project: st1.name, facility: st1.facility };
W.fill(S, null, st1); W.fill(S, null, { name: '다른 과업', facility: st2.facility });
assert.deepStrictEqual([S.project, S.facility], ['다른 과업', st2.facility]);
// 비파괴 수량산출·데이터 정리의 과업별 칸: 주소 ?job= 우선, 빈 값은 과업 없음, 없는 과업도 과업 없음, 그 밖에는 오늘 과업
const db = { jobs: [{ id: 'ja', facilities: '가람교 (2종, PSC I형 거더교, L=120m)\n나래교 (2종, RC 슬래브교, L=36m)\n' }, { id: 'jb', facilities: '' }], active: 'ja' };
assert.strictEqual(W.pickJob('', db).id, 'ja');
assert.strictEqual(W.pickJob('?job=jb', db).id, 'jb');
assert.strictEqual(W.pickJob('?job=', db).id, '');
assert.strictEqual(W.pickJob('?job=zz', db).id, '');
assert.strictEqual(W.pickJob('', { jobs: [] }).id, '');
assert.strictEqual(W.jobKey('nde-project-v1', 'ja'), 'nde-project-v1:ja');
assert.strictEqual(W.jobKey('nde-project-v1', ''), 'nde-project-v1'); // 예전 칸 그대로
assert.deepStrictEqual(W.facNames(db.jobs[0]), ['가람교', '나래교']);
assert.deepStrictEqual(W.facNames(db.jobs[1]), []);
assert.deepStrictEqual(W.facNames(null), []);
console.log('site ok');
