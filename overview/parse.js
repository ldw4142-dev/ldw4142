/* 26·27 FMS 시설물관리대장·유지관리실적 엑셀 읽기. 행 배열(readXlsx 결과)만 받는 순수 함수.
   FMS 견본을 아직 받지 못해 항목 이름은 흔히 쓰는 말로 찾습니다(견본 받으면 맞춤: 확인 필요). */
(function (root) {
  const FIELDS = [
    ['시설물명', /^(시설물\s*명|교량\s*명|터널\s*명|시설물\s*이름|명\s*칭)$/],
    ['시설물 종별', /^(시설물\s*)?종\s*별$|^시설물\s*구분$/],
    ['시설물 종류', /^(시설물\s*)?종\s*류$/],
    ['위치', /^(위\s*치|소\s*재\s*지|주\s*소)$/],
    ['관리주체', /^관리\s*(주체|기관)(\s*명)?$/],
    ['준공일', /^준\s*공(\s*(일|일자|년도|연도))?$/],
    ['총연장(m)', /^(총\s*)?(연\s*장|길\s*이)(\s*\(m\))?$/],
    ['총폭(m)', /^(총\s*|유효\s*)?폭(\s*\(m\))?$/],
    ['경간 구성', /^경간\s*(구성|수|분할)?$/],
    ['상부구조 형식', /^상부\s*(구조)?\s*(형식)?$/],
    ['하부구조 형식', /^하부\s*(구조)?\s*(형식)?$/],
    ['기초 형식', /^기초\s*(형식)?$/],
    ['교량받침', /^(교량\s*)?받침\s*(형식|장치)?$/],
    ['신축이음', /^신축\s*(이음)?\s*(형식|장치)?$/],
    ['설계하중', /^(설계\s*하중|하중\s*등급)$/],
    ['안전등급', /^(최근\s*)?안전\s*등급$/]
  ];
  const clean = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const key = (v) => clean(v).replace(/[:：]$/, '').replace(/^[\d.\s·①-⑳-]+/, '');
  const fieldOf = (v) => { const k = key(v); if (!k || k.length > 16) return null; const f = FIELDS.find(([, re]) => re.test(k)); return f ? f[0] : null; };
  // 엑셀 날짜 일련번호 → yyyy-mm-dd
  function dateOf(v) {
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return d.toISOString().slice(0, 10); }
    return clean(v);
  }
  function overview(sheets) {
    const out = {}; const set = (f, v) => { v = f === '준공일' ? dateOf(v) : clean(v); if (v && out[f] === undefined && !fieldOf(v)) out[f] = v; };
    (sheets || []).forEach((sh) => {
      const R = sh.rows || [];
      R.forEach((row, ri) => {
        const hits = []; (row || []).forEach((c, ci) => { const f = fieldOf(c); if (f) hits.push([ci, f]); });
        if (hits.length >= 3 && R[ri + 1] && hits.filter(([ci]) => clean(R[ri + 1][ci]) && !fieldOf(R[ri + 1][ci])).length >= 2) {
          hits.forEach(([ci, f]) => set(f, R[ri + 1][ci])); return; // 머리줄 아래 값줄(가로 표)
        }
        hits.forEach(([ci, f]) => { for (let j = ci + 1; j < row.length; j++) { if (clean(row[j])) { if (!fieldOf(row[j])) set(f, row[j]); break; } } });
      });
    });
    return out;
  }
  const HCOL = { 구분: /구분|종류|점검\s*진단|점검종류/, 기관: /기관|업체|수행|용역사/, 착수: /착수|시작|실시\s*일|점검\s*일|기간/, 완료: /완료|종료|준공/, 결과: /결과|내용|주요|조치/, 등급: /등급/ };
  function history(sheets) {
    for (const sh of sheets || []) {
      const R = sh.rows || [];
      for (let ri = 0; ri < R.length; ri++) {
        const m = {}; (R[ri] || []).forEach((c, ci) => { const k = clean(c); if (!k || k.length > 14) return; Object.keys(HCOL).forEach((h) => { if (m[h] === undefined && HCOL[h].test(k) && !Object.values(m).includes(ci)) m[h] = ci; }); });
        if (Object.keys(m).length < 3 || m.구분 === undefined) continue;
        const out = [];
        for (let rj = ri + 1; rj < R.length; rj++) {
          const r = R[rj] || []; const g = (h) => (m[h] === undefined ? '' : m[h] === m.착수 && h !== '착수' ? '' : r[m[h]]);
          if (!r.some((c) => clean(c))) { if (out.length) break; continue; }
          const a = dateOf(g('착수')), b = m.완료 !== undefined ? dateOf(r[m.완료]) : '';
          const e = { 구분: clean(g('구분')), 기관: clean(g('기관')), 기간: a && b && a !== b ? a + ' ~ ' + b : a || b, 결과: clean(g('결과')), 등급: clean(g('등급')) };
          if (e.구분 || e.기관) out.push(e);
        }
        if (out.length) return { sheet: sh.name, rows: out };
      }
    }
    return { sheet: '', rows: [] };
  }
  const api = { FIELDS: FIELDS.map((f) => f[0]), overview, history, dateOf, fieldOf };
  root.FmsParse = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
