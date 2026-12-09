// GPS 측점 계획표·CSV (브라우저와 node 모두에서 사용)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.GpsEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(String(v).replace(',', '.').trim()); return Number.isFinite(n) ? n : null; };
  const pad = (n, w) => String(n).padStart(w, '0');
  // 연장 L(m), 간격 d(m), 위치 코드들 → 시점(0)부터 d마다, 마지막은 종점(L). 값이 없거나 이상하면 null.
  function plan(L, d, codes) {
    L = num(L); d = num(d);
    if (!(L > 0) || !(d > 0) || !codes || !codes.length) return null;
    const n = Math.ceil(L / d - 1e-9) + 1; // 지점 수
    if (n > 500) return { error: '측점이 너무 많습니다(500개 초과). 연장·간격을 확인하세요.' };
    const chains = [];
    for (let i = 0; i < n - 1; i++) chains.push(Math.round(i * d * 1000) / 1000);
    chains.push(Math.round(L * 1000) / 1000);
    const w = Math.max(2, String(chains.length).length);
    const rows = [];
    chains.forEach((ch, i) => codes.forEach((c) => rows.push({ name: c + pad(i + 1, w), code: c, chain: ch, label: i === 0 ? '시점' : i === chains.length - 1 ? '종점' : '' })));
    return { rows, points: chains.length };
  }
  // CSV: 엑셀에서 한글이 깨지지 않게 BOM을 붙이고, 수식으로 읽히는 셀(=,+,-,@로 시작)은 앞에 ' 를 붙입니다.
  function toCsv(cols, rows) {
    const cell = (v) => {
      let s = v === null || v === undefined ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '﻿' + [cols.map((c) => cell(c[1])).join(',')].concat(rows.map((r) => cols.map((c) => cell(r[c[0]])).join(','))).join('\r\n') + '\r\n';
  }
  return { plan, toCsv, num };
});
