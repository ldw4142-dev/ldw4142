// 첫 화면 시설물 카드(home-facs.js) 계산 시험
const assert = require('assert');
const J = require('../jobs.js'); const F = require('../home-facs.js');
const cfg = require('../tiles.json');
const today = new Date(2026, 11, 15);
const job = (o) => Object.assign(J.blank(o.kind), o);
const db = { jobs: [
  job({ id: 'a', kind: 'precise-check', name: '가람교 정밀', facilities: '가람교 (2종, PSC)', grade: 'B', due: '2027-01-31', done: {} }),
  job({ id: 'b', kind: 'periodic', name: '솔뫼 하반기', facilities: '솔뫼터널', grade: 'C', due: '2026-12-31', done: {} }),
  job({ id: 'c', kind: 'periodic', name: '두 곳', facilities: '한내교\n새말터널', grades: { 새말터널: 'D' }, grade: 'A', completed: '2026-11-20' }),
  job({ id: 'd', kind: 'periodic', name: '옹벽', facilities: '기상대 옹벽' })
], active: '' };
const ovw = { 'd|기상대 옹벽': { ov: { '시설물 종류': '옹벽' } } };
const cs = F.facCards(J, db, cfg, ovw, today);
assert.strictEqual(cs.length, 5);
const g = cs.find((c) => c.name === '가람교');
assert.strictEqual(g.type, '교량'); assert.strictEqual(g.cls, '2종'); assert.strictEqual(g.grade, 'B'); assert.strictEqual(g.dd, 47); assert.strictEqual(g.stageNo, 1); assert.strictEqual(g.detail, '(2종, PSC)');
assert.strictEqual(cs.find((c) => c.name === '솔뫼터널').type, '터널');
assert.strictEqual(cs.find((c) => c.name === '새말터널').grade, 'D');
assert.strictEqual(cs.find((c) => c.name === '한내교').grade, 'A');
// 정기 A: 11월 완료 → 다음 반기 말일, D: 다음 해빙기 전(2~3월)
assert.strictEqual(cs.find((c) => c.name === '한내교').legal.due, '2027-06-30');
assert.deepStrictEqual([cs.find((c) => c.name === '새말터널').legal.from, cs.find((c) => c.name === '새말터널').legal.due], ['2027-02-01', '2027-03-31']);
assert.strictEqual(cs.find((c) => c.name === '기상대 옹벽').type, '');
// 걸러내기·정렬
assert.strictEqual(F.filterCards(cs, '교량').length, 2);
assert.strictEqual(F.filterCards(cs, '터널').length, 2);
assert.deepStrictEqual(F.filterCards(cs, '', '솔뫼').map((c) => c.name), ['솔뫼터널']);
assert.deepStrictEqual(F.sortCards(cs, 'due').slice(0, 2).map((c) => c.name), ['솔뫼터널', '가람교']);
assert.strictEqual(F.sortCards(cs, 'name')[0].name, '가람교');
// 새 시설물: 교량·터널만, 이름 필수
const mem = {}; global.localStorage = { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; } };
const d2 = { jobs: [], active: '' };
assert.strictEqual(F.newJob(J, d2, '옹벽', 'periodic', 'x', cfg.kinds), null);
assert.strictEqual(F.newJob(J, d2, '교량', 'periodic', '  ', cfg.kinds), null);
const n = F.newJob(J, d2, '터널', 'precise-check', '새말터널', cfg.kinds);
assert.strictEqual(n.facType, '터널'); assert.strictEqual(n.facilities, '새말터널'); assert.strictEqual(n.name, '새말터널 정밀안전점검');
assert.strictEqual(d2.active, n.id); assert.strictEqual(JSON.parse(mem['jobs.v1']).jobs.length, 1);
assert.strictEqual(F.facCards(J, d2, cfg, {}, today)[0].type, '터널');
console.log('home-facs 시험 통과');
