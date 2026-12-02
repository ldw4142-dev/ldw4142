// 비파괴 수량산출 시험: node test/nde.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const NDE = require('../nde/engine.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../nde/rules/2026.json'), 'utf8'));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok  ', name); };
const row = (res, test, part) => res.rows.find((r) => r.test === test && (!part || r.part.includes(part)));

t('규칙 무결성: id 중복 없음·원문 구절 있음·계산 노드 정상', () => {
  const ids = new Set();
  data.rules.forEach((r) => {
    assert(!ids.has(r.id), 'id 중복 ' + r.id); ids.add(r.id);
    assert(r.cite.quotes.length > 0, r.id + ' 근거 구절 없음');
    assert(r.cite.file && r.cite.table, r.id + ' 근거 파일/표 없음');
    assert(data.facilities.find((f) => f.key === r.fac && f.registered), r.id + ' 시설물 미등록');
    NDE.compute(data, { facility: r.fac, struct: data.facilities.find((f) => f.key === r.fac).structs[0].key, level: r.level === '공통' ? '점검' : r.level, inputs: {}, choices: {} });
  });
});

t('교량 RC교 진단: 상부 2개소/50m, 하부는 두 기준 중 큰 값', () => {
  const s = { facility: '교량', struct: 'RC교', level: '진단', inputs: { L: 300, spans: 3, n_sub50: 8 }, choices: {} };
  const r = NDE.compute(data, s);
  assert.strictEqual(row(r, '반발경도시험', '상부').guide, 12);
  assert.strictEqual(row(r, '반발경도시험', '하부').guide, 8);   // max(⌈300/50⌉=6, 8)
  assert.strictEqual(row(r, '탄산화 깊이 측정').guide, 6);        // 5경간 이내 4~6 → 상한
  assert.strictEqual(row(r, '염화물함유량시험').guide, 3);
  s.inputs.n_sub50 = 3; // 연장 기준이 더 큼
  assert.strictEqual(row(NDE.compute(data, s), '반발경도시험', '하부').guide, 6);
});

t('교량 경간수 5는 큰 쪽(5경간 이상) 적용', () => {
  const s = { facility: '교량', struct: 'RC교', level: '점검', inputs: { L: 200, spans: 5, n_sub50: 0 }, choices: {} };
  assert.strictEqual(row(NDE.compute(data, s), '탄산화 깊이 측정').guide, 6);
  s.inputs.spans = 4;
  assert.strictEqual(row(NDE.compute(data, s), '탄산화 깊이 측정').guide, 3);
});

t('PSC교: 선택(바닥판 하면/거더 상부) 모두 RC 기준, 선택이 비고에 기록됨', () => {
  const base = { facility: '교량', struct: 'PSC교', level: '진단', inputs: { L: 300, spans: 3, n_sub50: 8 } };
  for (const v of ['deck_under', 'girder_top']) {
    const r = NDE.compute(data, Object.assign({ choices: { psc_view: v } }, base));
    assert.strictEqual(row(r, '반발경도시험', '상부').guide, 12);
    assert(row(r, '반발경도시험', '상부').notes.join(' ').includes('PSC 해석 선택'));
  }
});

t('강합성교: 상부 1개소/50m, 용접부 초음파 플레이트/박스', () => {
  const mk = (g) => ({ facility: '교량', struct: '강합성교', level: '진단', inputs: { L: 300, spans: 4, girders: 3, n_sub50: 2, girder_type: g }, choices: {} });
  const a = NDE.compute(data, mk('플레이트거더')), b = NDE.compute(data, mk('박스거더'));
  assert.strictEqual(row(a, '반발경도시험', '상부').guide, 6);
  assert.strictEqual(row(a, '강재용접부 초음파탐상시험').guide, 12);
  assert.strictEqual(row(b, '강재용접부 초음파탐상시험').guide, 24);
});

t('터널: 1,000m 미만/이상, 추가분은 올림(기본)·내림(설정)', () => {
  const mk = (L, level) => ({ facility: '터널', struct: 'tunnel', level, inputs: { L }, choices: {} });
  assert.strictEqual(row(NDE.compute(data, mk(999, '점검')), '탄산화 깊이 측정').guide, 2);
  assert.strictEqual(row(NDE.compute(data, mk(1500, '점검')), '탄산화 깊이 측정').guide, 4);
  assert.strictEqual(row(NDE.compute(data, mk(1500, '점검')), '탄산화 깊이 측정').guide, 4);
  assert.strictEqual(row(NDE.compute(data, mk(1500, '점검'), { add_rounding: 'floor' }), '탄산화 깊이 측정').guide, 3);
  assert.strictEqual(row(NDE.compute(data, mk(1500, '진단')), '철근탐사시험').guide, 7);
  assert.strictEqual(row(NDE.compute(data, mk(1500, '진단')), '반발경도시험').guide, 30);
  assert.strictEqual(row(NDE.compute(data, mk(1500, '점검')), '반발경도시험').guide, 5);
});

t('옹벽: 반발경도·탄산화 산식', () => {
  const mk = (L) => ({ facility: '옹벽', struct: 'RC옹벽', level: '점검', inputs: { L, units: 3 }, choices: {} });
  assert.strictEqual(row(NDE.compute(data, mk(250)), '반발경도시험').guide, 5);
  assert.strictEqual(row(NDE.compute(data, mk(250)), '탄산화 깊이 측정').guide, 5);
  assert.strictEqual(row(NDE.compute(data, mk(80)), '탄산화 깊이 측정').guide, 2);
  const d = NDE.compute(data, Object.assign(mk(250), { level: '진단' }));
  assert.strictEqual(row(d, '반발경도시험').guide, 3);
  assert.strictEqual(row(d, '철근부식도시험').guide, 7);
});

t('방음시설: 중분대 기둥이 있을 때만 중분대 행이 생김', () => {
  const mk = (c) => ({ facility: '방음시설', struct: 'bs', level: '점검', inputs: { L: 450, has_center: c }, choices: {} });
  const a = NDE.compute(data, mk(false)), b = NDE.compute(data, mk(true));
  assert(!a.rows.some((r) => r.part.includes('중분대')));
  assert.strictEqual(row(b, '반발경도시험', '중분대').guide, 3);
  assert.strictEqual(row(b, '반발경도시험', '측벽').guide, 6);
});

t('하수처리장·배수펌프장: 시설물 수 곱, 최소값, 반올림', () => {
  const h = (n) => NDE.compute(data, { facility: '하수처리장', struct: 'hs', level: '진단', inputs: { n_fac: n, n_rep: 2 }, choices: {} });
  assert.strictEqual(row(h(7), '염화물 함유량시험').guide, 3);
  assert.strictEqual(row(h(7), '철근탐사시험').guide, 14);
  const p = NDE.compute(data, { facility: '배수펌프장', struct: 'pp', level: '점검', inputs: { n_fac: 2 }, choices: {} });
  assert.strictEqual(row(p, '반발경도시험').guide, 3); // 최소 3개소
});


t('라멘식 하부구조: 교대·교각 개소수 대신 경간수 기준', () => {
  const mk = (sub) => ({ facility: '교량', struct: 'RC교', level: '진단', inputs: { L: 300, spans: 3, n_sub50: 8, sub_type: sub }, choices: {} });
  const a = NDE.compute(data, mk('일반')), b = NDE.compute(data, mk('라멘식'));
  assert.strictEqual(row(a, '반발경도시험', '하부').guide, 8);
  assert.strictEqual(row(b, '반발경도시험', '하부').guide, 6);       // max(⌈300/50⌉=6, 경간수 3)
  assert(row(b, '반발경도시험', '하부').notes.join(' ').includes('경간수'));
  const c = mk('라멘식'); c.inputs.spans = 9;
  assert.strictEqual(row(NDE.compute(data, c), '철근탐사시험', '하부').guide, 9);
  const d = mk(undefined); delete d.inputs.sub_type;                  // 예전 저장값은 '일반'으로 처리
  assert.strictEqual(row(NDE.compute(data, d), '반발경도시험', '하부').guide, 8);
});

t('연장별 조정비: 기본은 미적용, 켜면 300m 이상에서만 비율 적용(올림)', () => {
  const mk = (extra) => ({ facility: '교량', struct: '강합성교', level: '진단', inputs: Object.assign({ L: 600, spans: 4, girders: 3, n_sub50: 8, girder_type: '플레이트거더' }, extra), choices: {} });
  const off = NDE.compute(data, mk({}));
  assert.strictEqual(row(off, '강재용접부 초음파탐상시험').guide, 12);
  assert.strictEqual(row(off, '반발경도시험', '상부').guide, 12);
  const sp = NDE.compute(data, mk({ adj_on: true, adj_ratio: '80' }));   // 경간·거더당 항목만
  assert.strictEqual(row(sp, '강재용접부 초음파탐상시험').guide, 10);       // ⌈12×0.8⌉
  assert.strictEqual(row(sp, '반발경도시험', '상부').guide, 12);            // 연장 50m당은 그대로
  assert(row(sp, '강재용접부 초음파탐상시험').notes.join(' ').includes('연장별 조정비 80%'));
  const al = NDE.compute(data, mk({ adj_on: true, adj_ratio: '60', adj_scope: 'all' }));
  assert.strictEqual(row(al, '반발경도시험', '상부').guide, 8);            // ⌈12×0.6⌉
  assert.strictEqual(row(al, '반발경도시험', '하부').guide, 8);            // max(⌈⌈12⌉×0.6⌉=8, 8)
  assert.strictEqual(row(al, '탄산화 깊이 측정').guide, 6);                // 경간수 기준 항목은 조정 대상 아님
  const short = NDE.compute(data, mk({ L: 250, adj_on: true, adj_ratio: '40', adj_scope: 'all' }));
  assert.strictEqual(row(short, '반발경도시험', '상부').guide, 5);          // 300m 미만은 적용 안 함
  const cc = NDE.compute(data, mk({ adj_on: true, adj_ratio: '80', adj_scope: 'all' }));
  const lo = row(cc, '반발경도시험', '하부'); assert.strictEqual(lo.guide, 10);   // max(⌈12×0.8⌉=10, 8)
  assert(lo.expr.includes('[조정비]'));
  // 점검(정밀안전점검) 기본과업에도 같은 규정이 적용됨
  const pj = NDE.compute(data, Object.assign(mk({ adj_on: true, adj_ratio: '80', adj_scope: 'all' }), { level: '점검' }));
  assert.strictEqual(row(pj, '반발경도시험', '상부').guide, 10);
});

t('네 자료 중 가장 큰 값 채택, 없는 자료 표시', () => {
  const s = { facility: '터널', struct: 'tunnel', level: '점검', inputs: { L: 900 }, choices: {} };
  const r0 = row(NDE.compute(data, s), '반발경도시험');
  assert.strictEqual(r0.final, 3); assert.deepStrictEqual(r0.finalSrc, ['세부지침']);
  assert.deepStrictEqual(r0.missing, ['과업지시서', '과업수행계획서', '설계내역서']);
  s.over = { [r0.id]: { task: 5, plan: '', bill: 4 } };
  const r1 = row(NDE.compute(data, s), '반발경도시험');
  assert.strictEqual(r1.final, 5); assert.deepStrictEqual(r1.finalSrc, ['과업지시서']);
  s.over = { [r0.id]: { bill: 3 } };
  assert.deepStrictEqual(row(NDE.compute(data, s), '반발경도시험').finalSrc, ['세부지침', '설계내역서']);
});

t('지침이 수량을 정하지 않은 항목은 비어 있다가 입력하면 채택', () => {
  const s = { facility: '터널', struct: 'tunnel', level: '진단', inputs: { L: 500 }, choices: {} };
  const r0 = row(NDE.compute(data, s), '균열깊이 조사');
  assert.strictEqual(r0.guide, null); assert.strictEqual(r0.final, null);
  s.over = { [r0.id]: { plan: 10 } };
  const r1 = row(NDE.compute(data, s), '균열깊이 조사');
  assert.strictEqual(r1.final, 10); assert.deepStrictEqual(r1.finalSrc, ['과업수행계획서']);
});

t('입력이 빠지면 숫자를 지어내지 않고 입력 필요로 표시', () => {
  const r = NDE.compute(data, { facility: '터널', struct: 'tunnel', level: '점검', inputs: {}, choices: {} });
  const x = row(r, '반발경도시험');
  assert.strictEqual(x.guide, null); assert.deepStrictEqual(x.need, ['연장']);
});

t('기준 미등록 시설물·구조형식은 계산하지 않음', () => {
  assert.strictEqual(NDE.compute(data, { facility: '댐', struct: '', level: '점검', inputs: {}, choices: {} }).registered, false);
  assert.strictEqual(NDE.compute(data, { facility: '옹벽', struct: '보강토', level: '점검', inputs: { L: 100 }, choices: {} }).registered, false);
});

t('엑셀 시트: 열 수·근거·선택 기록', () => {
  const p = { name: 'x', structures: [{ name: 'A교', facility: '교량', struct: 'PSC교', level: '진단', inputs: { L: 300, spans: 3, n_sub50: 8 }, choices: { psc_view: 'girder_top' } }] };
  const sh = NDE.toSheets(data, p, NDE.compute);
  assert.strictEqual(sh[0].rows[0].length, 21);
  assert(sh[0].rows.length > 5);
  assert(sh[0].rows.slice(1).every((r) => r.length === 21 || r.length === 5));
  assert(sh[1].rows.some((r) => String(r[2]).includes('콘크리트(RC) 구조로 해석')));
  const xl = require('../lib/xlsx.js').xlsx(sh);
  assert(xl.length > 500);
});

console.log(`\n${n}개 시험 통과`);
