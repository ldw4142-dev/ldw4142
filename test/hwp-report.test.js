// 32 보고서 만들기: 장별 hwpx가 zip 구조·XML 형식을 지키고, 앞 단계 자료가 표에 들어가는지
const assert = require('assert'); const zlib = require('zlib');
global.Repair = require('../tally/repair.js'); global.ExpEngine = require('../expansion/engine.js');
const H = require('../lib/hwpx.js'); const RS = require('../hwp/sections.js'); const RD = require('../lib/xlsxread.js');
const fs = require('fs');
const recs = [
  { 과업: 'j1', 구조물명: '가람교', 사진번호: '1', 부재: '바닥판', 경간: 'A1-P1', 손상종류: '균열', 균열폭_mm: 0.2, 길이_m: 12.7, 신규기존: '신규' },
  { 과업: 'j1', 구조물명: '가람교', 사진번호: '2', 부재: '바닥판', 경간: 'A1-P1', 손상종류: '백태', 면적_m2: 4.09, 신규기존: '기존' },
  { 과업: 'j1', 구조물명: '가람교', 사진번호: '3', 부재: '교각', 경간: 'P2', 손상종류: '철근노출 <A&B>', 면적_m2: 0.3, 신규기존: '신규' }];
const cond = { typeName: '일반 거더교', cols: ['바닥판', '거더'], rows: [['A1-P1', 'c', 'b*']], avg: [0.4, 0.2], score: 0.21, grade: 'B', condScore: 0.7, condGrade: 'D', sg: '', total: 'D', governed: '교대·교각 최저 d' };
const exp = { facility: '가람교', date: '2026-12-10', type: 'conc', region: 'normal', Tm: '5', items: [{ kind: 'joint', loc: 'A1', L: '60', gap: '40' }] };
const expR = JSON.parse(fs.readFileSync(__dirname + '/../expansion/rules/expansion.json', 'utf8'));
const ctx = { job: { id: 'j1', name: '가상 과업', kind: 'precise-check', client: '○○시', facilities: '가람교', spans: { 가람교: 'A1-P1, P1-P2' } }, fac: '가람교', kinds: { 'precise-check': '정밀안전점검' },
  recs, ovw: { ov: { 시설물명: '가람교', 준공일: '2001-01-01', '상부구조 형식': 'PSC I형' }, hist: [{ 구분: '정밀안전점검', 기관: '△△', 기간: '2023-01-01 ~ 2023-02-28', 결과: '균열', 등급: 'B' }] }, dura: { fv: {}, rows: [{ 부재: '바닥판', 반발측점: 2, 강도평균: 27.5, 탄산화등급: 'b' }], items: [] }, cond, rep: { 단가: { '표면처리|㎡': 62000 }, f: {} }, exp, expR };
RS.S.forEach((s) => assert.ok(s.ready(ctx).ok, s.no + '장 준비됨이어야 함: ' + s.ready(ctx).text));
assert.strictEqual(RS.S[1].ready(ctx).text, '준비됨 · 손상 3행');
assert.ok(!RS.S[3].ready(Object.assign({}, ctx, { cond: null })).ok);
const bytes = RS.build(H, RS.S, ctx);
fs.writeFileSync('/tmp/report-test.hwpx', bytes);
// zip 읽기(로컬 헤더 순서, 첫 항목 mimetype 무압축)
function entries(b) { const out = []; let o = 0; const dv = new DataView(b.buffer, b.byteOffset); while (dv.getUint32(o, true) === 0x04034b50) { const m = dv.getUint16(o + 8, true), sz = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true), xl = dv.getUint16(o + 28, true); const name = Buffer.from(b.slice(o + 30, o + 30 + nl)).toString(); const data = b.slice(o + 30 + nl + xl, o + 30 + nl + xl + sz); out.push({ name, m, data: m ? zlib.inflateRawSync(data) : Buffer.from(data) }); o += 30 + nl + xl + sz; } return out; }
const E = entries(bytes);
assert.strictEqual(E[0].name, 'mimetype'); assert.strictEqual(E[0].m, 0); assert.strictEqual(E[0].data.toString(), 'application/hwp+zip');
const names = E.map((x) => x.name);
['version.xml', 'Contents/header.xml', 'Contents/section0.xml', 'Contents/content.hpf', 'META-INF/container.xml', 'settings.xml', 'Preview/PrvText.txt'].forEach((n) => assert.ok(names.includes(n), n));
const sec = E.find((x) => x.name === 'Contents/section0.xml').data.toString();
const hdr = E.find((x) => x.name === 'Contents/header.xml').data.toString();
// XML 형식: 태그 짝 맞추기(간이 파서)
function wellFormed(x) { const st = []; const re = /<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>/g; let m; x = x.replace(/<\?[^>]*\?>/g, ''); while ((m = re.exec(x))) { if (m[1]) { if (st.pop() !== m[2]) return 'mismatch ' + m[2] + ' @' + m.index; } else if (!m[4]) st.push(m[2]); } return st.length ? 'open ' + st.join(',') : 'ok'; }
assert.strictEqual(wellFormed(sec), 'ok'); assert.strictEqual(wellFormed(hdr), 'ok');
assert.ok(!/<[^>]*&(?!amp;|lt;|gt;|quot;)/.test(sec.replace(/<hp:t>[^<]*<\/hp:t>/g, '')), '속성 이스케이프');
assert.ok(sec.includes('철근노출 &lt;A&amp;B&gt;'), '본문 이스케이프');
assert.ok(/<hh:borderFills itemCnt="4">/.test(hdr) && /<hh:charProperties itemCnt="10">/.test(hdr) && /<hh:paraProperties itemCnt="22">/.test(hdr), 'itemCnt');
['id="3"', 'id="4"'].forEach((i) => assert.ok(hdr.includes('<hh:borderFill ' + i)));
assert.strictEqual((hdr.match(/<hh:borderFill /g) || []).length, 4); assert.strictEqual((hdr.match(/<hh:charPr /g) || []).length, 10); assert.strictEqual((hdr.match(/<hh:paraPr /g) || []).length, 22);
// 표: rowCnt와 실제 tr 수, 칸 주소
const tbls = sec.match(/<hp:tbl [\s\S]*?<\/hp:tbl>/g); assert.ok(tbls.length >= 8, '표 수 ' + tbls.length);
tbls.forEach((t) => { const rc = +/rowCnt="(\d+)"/.exec(t)[1], cc = +/colCnt="(\d+)"/.exec(t)[1]; assert.strictEqual((t.match(/<hp:tr>/g) || []).length, rc); assert.strictEqual((t.match(/<hp:tc /g) || []).length, rc * cc);
  const ws = [...t.matchAll(/<hp:cellSz width="(\d+)"/g)].slice(0, cc).reduce((s, m) => s + +m[1], 0); assert.strictEqual(ws, 42520); });
// 문단 id 겹침 없음
const ids = [...sec.matchAll(/<hp:p id="(\d+)"/g)].map((m) => m[1]); assert.strictEqual(new Set(ids).size, ids.length);
// 앞 단계 자료가 들어감
['가상 과업', '정밀안전점검', 'A1-P1, P1-P2', '균열(0.3㎜ 미만)', '12.7', '4.09', '62000'.replace(/\B(?=(\d{3})+$)/g, ','), '상태평가 등급 D', '27.5', 'O.K', 'PSC I형', '2023-01-01 ~ 2023-02-28'].forEach((w) => assert.ok(sec.includes(w) || sec.includes(w.replace(/,/g, '')), '들어가야 함: ' + w));
// 부록 엑셀
const sh = []; RS.S.forEach((s) => { sh.push(...s.sheets(ctx)); });
assert.deepStrictEqual(sh.map((x) => x.name), ['외관조사총괄표', '내구성요약', '내구성측점', '상태평가', '보수물량', '이동량']);
console.log('hwp-report ok', bytes.length, 'bytes,', tbls.length, 'tables');
