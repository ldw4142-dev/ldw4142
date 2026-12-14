const assert = require('assert');
const G = require('../survey/geom.js');
const P = require('../lib/pdfout.js');
// 축척: 1000px = 10m → 0.01 m/px
const mpp = G.scaleOf([0, 0], [1000, 0], 10); assert.strictEqual(mpp, 0.01);
assert.deepStrictEqual(G.measure({ t: 'ln', pts: [[0, 0], [300, 400], [300, 500]] }, mpp), { 길이: 6, 면적: null });
assert.deepStrictEqual(G.measure({ t: 'pg', pts: [[0, 0], [200, 0], [200, 100], [0, 100]] }, mpp), { 길이: null, 면적: 2 });
assert.deepStrictEqual(G.measure({ t: 'pg', pts: [[0, 0], [200, 0], [200, 100]] }, null), { 길이: null, 면적: null });
assert.strictEqual(G.colorOf('균열'), '#d62828'); assert.strictEqual(G.colorOf('망상균열'), '#d62828'); assert.strictEqual(G.colorOf('백태'), '#2a9d3f'); assert.strictEqual(G.colorOf('모름'), '#343a40');
assert.strictEqual(G.shapeOf('균열'), 'ln'); assert.strictEqual(G.shapeOf('박락'), 'pg'); assert.strictEqual(G.shapeOf('기타'), 'pt');
assert.strictEqual(G.label({ 사진번호: '12', 손상종류: '균열', 균열폭_mm: '0.3', 길이_m: 1.5 }), '#12 균열 w=0.3 L=1.5');
assert.strictEqual(G.nextNo([{ 과업: 'j', 구조물명: 'A', 사진번호: '7' }, { 과업: 'k', 구조물명: 'A', 사진번호: '30' }, { 과업: 'j', 구조물명: 'B', 사진번호: '9' }], 'j', 'A'), '8');
const sh = [{ id: 1, 도면번호: '10' }, { id: 2, 도면번호: '2' }, { id: 3, 도면번호: 'S-1' }].sort(G.byNo).map((x) => x.도면번호);
assert.deepStrictEqual(sh, ['2', '10', 'S-1']);
assert.deepStrictEqual(G.anchor({ t: 'pg', pts: [[0, 0], [2, 0], [2, 2], [0, 2]] }), [1, 1]);
// PDF: 쪽 수와 xref가 맞는지
const jpeg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xD9]);
const b = Buffer.from(P.pdf([{ jpeg, w: 100, h: 50 }, { jpeg, w: 50, h: 100 }]));
const s = b.toString('latin1');
assert.ok(s.startsWith('%PDF-1.4')); assert.ok(/\/Count 2/.test(s)); assert.ok(s.trim().endsWith('%%EOF'));
const sx = +/startxref\n(\d+)/.exec(s)[1]; assert.strictEqual(s.slice(sx, sx + 4), 'xref');
// 각 객체 위치가 xref와 맞는지
const rows = s.slice(sx).split('\n').slice(3).filter((l) => / 00000 n $/.test(l)).map((l) => +l.slice(0, 10));
rows.forEach((o, i) => assert.ok(s.slice(o).startsWith(`${i + 1} 0 obj`), 'obj ' + (i + 1)));
console.log('survey ok');
