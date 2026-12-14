// 과업 범위표 계산 (브라우저·node 공용). 화면 없이 시험할 수 있게 순수 함수만 둡니다.
(function (root) {
  'use strict';
  const MODES = { same: '좌동', reduce: '축소', add: '추가' };
  const keyOf = (part, gi, ii) => part + '.' + gi + '.' + ii;

  // rule: kinds[kind], st: { basic: {key: {mode, why}}, opt: {key: {on, cost, why}}, extra: [{g,t,why}] }
  function build(rule, st) {
    st = st || {}; const basic = st.basic || {}; const opt = st.opt || {};
    const rows = []; const problems = [];
    rule.basic.forEach((grp, gi) => grp.items.forEach((t, ii) => {
      const k = keyOf('b', gi, ii); const v = basic[k] || {}; const mode = MODES[v.mode] ? v.mode : 'same';
      const why = String(v.why || '').trim();
      if (mode !== 'same' && !why) problems.push({ key: k, t, msg: '사유 없음' });
      rows.push({ part: '기본', g: grp.g, t, now: mode === 'same' ? '◦좌동' : MODES[mode] + (why ? ': ' + why : ''), cost: '', key: k });
    }));
    rule.opt.forEach((grp, gi) => grp.items.forEach((t, ii) => {
      const k = keyOf('o', gi, ii); const v = opt[k] || {};
      if (!v.on) return;
      const why = String(v.why || '').trim();
      rows.push({ part: '선택', g: grp.g, t, now: why || '실시', cost: v.cost === false ? '미반영' : '반영', key: k });
    }));
    (st.extra || []).forEach((x, i) => {
      const t = String(x.t || '').trim(); if (!t) return;
      const why = String(x.why || '').trim();
      if (!why) problems.push({ key: 'x.' + i, t, msg: '사유 없음' });
      rows.push({ part: '추가', g: String(x.g || '기타').trim() || '기타', t, now: why || '', cost: '', key: 'x.' + i });
    });
    const count = { basic: rows.filter((r) => r.part === '기본').length, changed: rows.filter((r) => r.part === '기본' && r.now !== '◦좌동').length, opt: rows.filter((r) => r.part === '선택').length, extra: rows.filter((r) => r.part === '추가').length };
    return { rows, problems, count };
  }

  const safe = (s) => { s = String(s ?? ''); return /^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) ? "'" + s : s; };
  const COLS = [['part', '구분'], ['g', '과업항목'], ['t', '지침상 과업'], ['now', '금회 과업 내용'], ['cost', '비용 반영']];
  function toCsv(rows) {
    const q = (s) => { s = safe(s); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return '﻿' + [COLS.map((c) => c[1]).join(',')].concat(rows.map((r) => COLS.map((c) => q(r[c[0]])).join(','))).join('\r\n') + '\r\n';
  }
  function toTsv(rows) {
    const c = (s) => safe(s).replace(/[\t\r\n]+/g, ' ');
    return [COLS.map((x) => x[1]).join('\t')].concat(rows.map((r) => COLS.map((x) => c(r[x[0]])).join('\t'))).join('\n');
  }
  const api = { build, toCsv, toTsv, MODES, COLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ScopeEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
