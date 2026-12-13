// node test/jobs.test.js
const assert = require('assert');
const J = require('../jobs.js');
const cfg = require('../tiles.json');
// 차기 시기: 완료한 달의 마지막 날 + 주기
assert.deepStrictEqual(J.nextDue('periodic', 'B', '2026-08-28', cfg.cycles), { base: '2026-08-31', due: '2027-02-28', months: 6 });
assert.deepStrictEqual(J.nextDue('precise-check', 'C', '2026-12-05', cfg.cycles), { base: '2026-12-31', due: '2028-12-31', months: 24 });
assert.strictEqual(J.nextDue('diagnosis', 'A', '2026-01-31', cfg.cycles).due, '2032-01-31');
assert.strictEqual(J.nextDue('periodic', '', '2026-01-31', cfg.cycles), null);
// 진행률: 업무에 해당하는 항목만
const j = J.blank('periodic');
const p0 = J.progress(j, cfg.stages);
const all = cfg.stages.reduce((n, s) => n + s.items.length, 0);
assert.ok(p0.total < all && p0.total > 0 && p0.pct === 0 && p0.stage.id === 's1');
cfg.stages[0].items.forEach((it) => { j.done[it.id] = '2026-12-14'; });
assert.strictEqual(J.progress(j, cfg.stages).stage.id, 's2');
const d = J.blank('diagnosis'); assert.ok(J.progress(d, cfg.stages).total > p0.total);
// D-day
assert.strictEqual(J.dday('2026-12-20', new Date(2026, 11, 14)), 6);
assert.strictEqual(J.ddayText(-2), 'D+2');
// 백업 왕복
const db = { jobs: [j], active: j.id };
const db2 = { jobs: [], active: '' };
assert.deepStrictEqual(J.importText(J.exportText(db), db2), { added: 1, updated: 0 });
assert.deepStrictEqual(J.importText(J.exportText(db), db2), { added: 0, updated: 1 });
assert.throws(() => J.importText('{"x":1}', db2));
console.log('jobs ok');
