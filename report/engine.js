// 보고서 구성 · 원본 자료: 화면과 분리한 순수 로직(node에서도 시험, test/report.test.js).
(function (root) {
  'use strict';
  // 목차 항목: 지침 7.2.x 목차를 그대로 펼침. only3(3종만) 묶음은 class3일 때만.
  function toc(R, kind, opt) {
    const K = R.kinds[kind]; if (!K) return [];
    const out = [];
    K.sections.forEach((s, gi) => {
      if (s.only3 && !(opt && opt.class3)) return;
      s.items.forEach((it, ii) => out.push({ id: 's.' + gi + '.' + ii, g: s.g, t: it.t, f: it.f || '', cite: s.cite, opt: !!(s.opt || it.opt) }));
    });
    return out;
  }
  // 원본 자료: 목차 중 e-보고서 폴더에 들어가는 것 + 7.3.2 추가 수록 자료 + 관리주체 보존 자료.
  function materials(R, kind, opt) {
    const src = (R.kinds[kind] || {}).src || 'G';
    const list = toc(R, kind, opt).filter((x) => x.f);
    const seen = new Set(list.map((x) => x.f + '|' + x.t));
    R.ereport.extra.forEach((x, i) => {
      if (seen.has(x.f + '|' + x.t)) return;
      list.push({ id: 'x.' + i, g: '전자문서(e-보고서) 추가 수록', t: x.t, f: x.f, cite: src + ' ' + x.cite + ' (' + R.ereport[src].p732 + ')', opt: !!x.opt });
    });
    if (R.keep.kinds.indexOf(kind) >= 0) {
      R.keep.groups.forEach((g, gi) => g.items.forEach((t, ii) => list.push({ id: 'k.' + gi + '.' + ii, g: '관리주체 보존 자료 · ' + g.g, t, f: 'F5', cite: R.keep.cite, keep: true, opt: false })));
    }
    return list;
  }
  // 'G 7.2.3 …' → '안전점검·진단 공통편 7.2.3 …' (G·P 약호를 편 이름으로)
  function cite(R, c) { return String(c || '').replace(/(^|· |→ )([GP]) /g, (m, a, k) => a + (R.citeNames && R.citeNames[k] ? R.citeNames[k] : k) + ' '); }
  function count(list, map) {
    const need = list.filter((x) => !x.opt);
    return { done: need.filter((x) => map && map[x.id] && (map[x.id] === true || map[x.id].on)).length, total: need.length };
  }
  function folderName(R, f) { const x = R.folders.find((y) => y.id === f); return x ? x.name : f; }
  // 한글·엑셀 붙여넣기용 목차(탭 구분)
  function tocText(R, kind, st, opt) {
    const rows = [['구분', '목차 항목', '근거', '작성']];
    toc(R, kind, opt).forEach((x) => rows.push([x.g, x.t + (x.opt ? ' (필요 시)' : ''), cite(R, x.cite), st && st.toc && st.toc[x.id] ? '작성함' : '']));
    return rows.map((r) => r.join('\t')).join('\n');
  }
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function csv(R, kind, st, opt) {
    const rows = [['구분', '자료', 'e-보고서 폴더', '근거', '확보', '파일명·위치 메모']];
    materials(R, kind, opt).forEach((x) => {
      const v = (st && st.src && st.src[x.id]) || {};
      rows.push([x.g, x.t, folderName(R, x.f), cite(R, x.cite), v.on ? '확보함' : '', v.memo || '']);
    });
    return '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n');
  }
  // 폴더 틀: 폴더 5개마다 '필요한 파일.txt'
  function folderFiles(R, kind, st, opt, title) {
    const K = R.kinds[kind]; const src = K.src;
    const mats = materials(R, kind, opt);
    const head = (title ? title + ' · ' : '') + K.label + ' 전자문서(e-보고서) 폴더\n근거: ' + cite(R, R.ereport[src].cite) + ' · ' + R.sources[src].name + ' (' + R.sources[src].ed + ')\n';
    return R.folders.map((f, i) => {
      const lines = [head, '[' + f.name + '] 파일 형식: ' + f.type, ''];
      if (f.id === 'F3') lines.push('※ ' + R.ereport[src].resultFolderNote, '');
      mats.filter((x) => x.f === f.id).forEach((x) => {
        const v = (st && st.src && st.src[x.id]) || {};
        lines.push((v.on ? '[확보] ' : '[ 　] ') + x.t + (x.opt ? ' (해당 시)' : '') + (v.memo ? '  → ' + v.memo : '') + '   〔' + cite(R, x.cite) + '〕');
      });
      lines.push('', '공통 규칙:');
      R.ereport.rules.forEach((r) => lines.push('- ' + r.t + ' 〔' + cite(R, r.cite) + '〕'));
      return { dir: (i + 1) + '_' + f.name.replace(/^[①-⑤]\s*/, '').replace(/\s+/g, ''), name: '필요한 파일.txt', text: lines.join('\r\n') + '\r\n' };
    });
  }
  // 규칙 점검: 모든 항목에 근거, 폴더 id 유효, 출처 키 유효
  function validate(R) {
    const errs = []; const fids = new Set(R.folders.map((f) => f.id));
    Object.entries(R.kinds).forEach(([k, K]) => {
      if (!R.sources[K.src]) errs.push(k + ': 출처 없음');
      if (!K.how || !K.how.cite) errs.push(k + ': 작성 방법 근거 없음');
      if (!K.resultMust || !K.resultMust.cite || !K.resultMust.items.length) errs.push(k + ': 결과표 참고사항 근거 없음');
      if (!K.forms || !K.forms.cite || !K.forms.items.length) errs.push(k + ': 서식 근거 없음');
      K.sections.forEach((s) => {
        if (!s.cite || !/p\.\d/.test(s.cite)) errs.push(k + ' ' + s.g + ': 쪽수 근거 없음');
        s.items.forEach((it) => { if (!it.t) errs.push(k + ' ' + s.g + ': 빈 항목'); if (it.f && !fids.has(it.f)) errs.push(k + ' ' + it.t + ': 폴더 ' + it.f); });
      });
    });
    R.ereport.extra.forEach((x) => { if (!fids.has(x.f)) errs.push('추가 자료 폴더 ' + x.f); if (!x.cite) errs.push('추가 자료 근거 없음: ' + x.t); });
    R.ereport.rules.forEach((x) => { if (!x.cite) errs.push('규칙 근거 없음: ' + x.t); });
    if (!R.keep.cite || !/p\.\d/.test(R.keep.cite)) errs.push('보존 자료 쪽수 근거 없음');
    ['G', 'P'].forEach((s) => { if (!R.ereport[s] || !R.ereport[s].cite) errs.push('e-보고서 근거 없음 ' + s); });
    return errs;
  }
  const api = { cite, toc, materials, count, tocText, csv, folderFiles, folderName, validate };
  root.ReportEngine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
