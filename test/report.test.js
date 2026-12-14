// 보고서 구성 · 원본 자료 시험 (node test/report.test.js)
const assert = require('assert');
const E = require('../report/engine.js');
const R = require('../report/rules/report.json');
// 모든 항목에 근거(쪽수)가 있고 폴더가 맞는지
assert.deepStrictEqual(E.validate(R), []);
// 종류 4개, 성능평가는 성능평가 편 출처
assert.deepStrictEqual(Object.keys(R.kinds), ['periodic', 'precise-check', 'diagnosis', 'perf']);
assert.strictEqual(R.kinds.perf.src, 'P'); assert(/성능평가 편/.test(R.sources.P.name));
// 정기 '다. 안전등급 지정'은 3종일 때만
const n1 = E.toc(R, 'periodic').length, n3 = E.toc(R, 'periodic', { class3: true }).length;
assert.strictEqual(n3, n1 + 1);
// 진단 목차에 안전성평가·보수보강 방법, 성능평가에 종합성능등급
assert(E.toc(R, 'diagnosis').some((x) => x.t === '시설물의 안전성평가 결정'));
assert(E.toc(R, 'diagnosis').some((x) => /보수·보강방법에 대한 개요/.test(x.t)));
assert(E.toc(R, 'perf').some((x) => x.t === '시설물의 종합성능등급 지정'));
// 원본 자료: 7.3.2 추가 자료 + 부록5 보존 자료, 중복 없음
const m = E.materials(R, 'precise-check');
assert(m.some((x) => x.t === '외관조사망도에 의한 손상평가도'));
assert(m.some((x) => x.keep && /교량받침 상세도/.test(x.t)));
assert.strictEqual(new Set(m.map((x) => x.id)).size, m.length);
assert(m.every((x) => /^F[1-5]$/.test(x.f)));
assert(m.find((x) => x.id.startsWith('x.')).cite.includes('(p.54~55)'));
assert(E.materials(R, 'perf').find((x) => x.id.startsWith('x.')).cite.includes('(p.45~46)'));
// 필요 시 항목은 개수에서 빠짐
const c = E.count(E.toc(R, 'precise-check'), { 's.0.0': true });
assert.strictEqual(c.done, 1); assert(c.total < E.toc(R, 'precise-check').length);
// 근거 약호 풀기
assert.strictEqual(E.cite(R, 'G 7.2.2 가 (p.49)'), '안전점검·진단 공통편 7.2.2 가 (p.49)');
assert.strictEqual(E.cite(R, 'P 7.1.1 가 (p.41) · 7.1.2 가 (p.41~42)'), '성능평가 공통편 7.1.1 가 (p.41) · 7.1.2 가 (p.41~42)');
// 폴더 틀 5개, 메모·확보 표시 반영
const st = { src: { [m[0].id]: { on: true, memo: '드라이브/설계도면' } } };
const ff = E.folderFiles(R, 'precise-check', st, {}, '운중교');
assert.strictEqual(ff.length, 5); assert.deepStrictEqual(ff.map((x) => x.dir.slice(0, 2)), ['1_', '2_', '3_', '4_', '5_']);
assert(ff.some((x) => x.text.includes('[확보] ') && x.text.includes('드라이브/설계도면')));
assert(ff[2].text.includes('결과표만'));
// CSV·목차 복사
const csv = E.csv(R, 'precise-check', st);
assert(csv.startsWith('﻿"구분"') && csv.includes('"확보함","드라이브/설계도면"'));
const tsv = E.tocText(R, 'diagnosis', { toc: { 's.0.0': true } });
assert(tsv.split('\n')[1].endsWith('\t작성함'));
console.log('report tests ok', Object.keys(R.kinds).map((k) => k + ' ' + E.toc(R, k).length + '/' + E.materials(R, k).length).join(', '));
