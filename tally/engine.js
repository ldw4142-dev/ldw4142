/* 손상 현황표·외관조사 집계(21·28번). 현장 기록을 부재·(경간)·손상종류로 묶어 합칩니다. 화면과 분리해 node에서 시험합니다.
   근거: 묶는 방식(같은 부재·손상종류 합산)은 실무. 표준서식 열 순서는 세부지침 부록 3 p.145(확인 필요).
   균열 환산면적 = 길이 × 0.25m 는 교량편 바닥판 기준표 주석(쪽수 확인 필요)이라 따로 '확인 필요' 열로만 보입니다. */
(function (root) {
  const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const isCrack = (k) => /균열/.test(k || '');
  // opts.bySpan: 경간별로 나누기
  function tally(records, opts) {
    opts = opts || {};
    const map = new Map();
    for (const r of records) {
      if (r.상태 === '삭제' || r.상태 === '보수완료') continue; // 지운 표시·보수 끝난 손상은 금회 물량에서 뺀다(손상목록에는 비고로 남김)
      const key = [r.구조물명 || '', r.부재 || '(부재 없음)', opts.bySpan ? (r.경간 || '-') : '', r.손상종류 || '(종류 없음)'].join('\u0001');
      let g = map.get(key);
      if (!g) { g = { 구조물명: r.구조물명 || '', 부재: r.부재 || '(부재 없음)', 경간: opts.bySpan ? (r.경간 || '-') : '', 손상종류: r.손상종류 || '(종류 없음)', 개소: 0, 신규: 0, 기존: 0, 길이: 0, 면적: 0, 최대폭: null, 환산면적: null, 사진번호: [] }; map.set(key, g); }
      g.개소 += 1;
      if (r.신규기존 === '신규') g.신규 += 1; else if (r.신규기존 === '기존') g.기존 += 1;
      const L = num(r.길이_m), A = num(r.면적_m2), W = num(r.균열폭_mm);
      if (L !== null) g.길이 += L;
      if (A !== null) g.면적 += A;
      if (W !== null) g.최대폭 = g.최대폭 === null ? W : Math.max(g.최대폭, W);
      if (isCrack(g.손상종류) && A === null && L !== null) g.환산면적 = (g.환산면적 || 0) + L * 0.25;
      if (r.사진번호 !== undefined && r.사진번호 !== '') g.사진번호.push(String(r.사진번호));
    }
    const rows = [...map.values()].map((g) => Object.assign(g, { 길이: r3(g.길이), 면적: r3(g.면적), 환산면적: g.환산면적 === null ? null : r3(g.환산면적) }));
    rows.sort((a, b) => a.구조물명.localeCompare(b.구조물명, 'ko') || a.부재.localeCompare(b.부재, 'ko') || String(a.경간).localeCompare(String(b.경간), 'ko', { numeric: true }) || a.손상종류.localeCompare(b.손상종류, 'ko'));
    return rows;
  }
  // 시설물별 합계
  function totals(rows) {
    const t = new Map();
    for (const g of rows) {
      let x = t.get(g.구조물명); if (!x) { x = { 구조물명: g.구조물명, 개소: 0, 신규: 0, 기존: 0, 길이: 0, 면적: 0 }; t.set(g.구조물명, x); }
      x.개소 += g.개소; x.신규 += g.신규; x.기존 += g.기존; x.길이 = r3(x.길이 + g.길이); x.면적 = r3(x.면적 + g.면적);
    }
    return [...t.values()];
  }
  const HEAD = ['시설물', '부재', '경간', '손상종류', '개소', '신규', '기존', '길이 합(m)', '면적 합(㎡)', '최대 균열폭(㎜)', '균열 환산면적(㎡, L×0.25 확인 필요)', '사진번호'];
  function sheetRows(rows, bySpan) {
    const head = bySpan ? HEAD : HEAD.filter((h) => h !== '경간');
    const out = [head];
    rows.forEach((g) => {
      const r = [g.구조물명, g.부재, g.경간, g.손상종류, g.개소, g.신규, g.기존, g.길이 || null, g.면적 || null, g.최대폭, g.환산면적, g.사진번호.join(', ')];
      if (!bySpan) r.splice(2, 1);
      out.push(r);
    });
    return out;
  }
  function totalRows(rows) { return [['시설물', '개소', '신규', '기존', '길이 합(m)', '면적 합(㎡)'], ...totals(rows).map((x) => [x.구조물명, x.개소, x.신규, x.기존, x.길이 || null, x.면적 || null])]; }
  const api = { num, tally, totals, sheetRows, totalRows, HEAD };
  root.Tally = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
