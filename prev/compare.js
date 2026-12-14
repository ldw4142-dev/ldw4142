/* 18·19·20 전차 손상 대장과 금회 기록 짝짓기·판정 후보(규칙만, AI 없음). */
(function (root) {
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase();
  const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) && String(v).trim() !== '' ? n : null; };
  const pno = (v) => { const m = /(\d+)\D*$/.exec(String(v == null ? '' : v)); return m ? String(Number(m[1])) : norm(v); };
  // 머리줄 찾기: 번호·부재·경간·손상 열이 있는 줄
  const HEAD = { no: /^(전차)?(사진)?번호$|^no\.?$/i, 부재: /부재/, 경간: /경간|위치\(경간\)/, 세부위치: /세부|상세위치|^위치$/, 손상종류: /손상(종류|내용|명)?$|^손상$|결함/, 폭: /폭|㎜|mm/i, 길이: /길이|\(m\)$/, 면적: /면적|㎡|m2/i };
  function fromSheet(rows) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const r = (rows[i] || []).map((c) => norm(c)); const col = {};
      r.forEach((c, j) => { for (const [k, re] of Object.entries(HEAD)) if (col[k] === undefined && re.test(c)) { col[k] = j; break; } });
      if (col.부재 !== undefined && col.손상종류 !== undefined) {
        const out = [];
        for (let k = i + 1; k < rows.length; k++) {
          const x = rows[k] || []; const g = (n) => (col[n] === undefined ? '' : String(x[col[n]] == null ? '' : x[col[n]]).trim());
          if (!g('부재') && !g('손상종류')) continue;
          out.push({ no: g('no') || String(out.length + 1), 부재: g('부재'), 경간: g('경간'), 세부위치: g('세부위치'), 손상종류: g('손상종류'), 폭: g('폭'), 길이: g('길이'), 면적: g('면적'), 상태: '' });
        }
        return { head: i, rows: out };
      }
    }
    return null;
  }
  const bigr = (s) => { s = norm(s); const o = []; for (let i = 0; i < s.length - 1; i++) o.push(s.slice(i, i + 2)); return o; };
  function sim(a, b) { const A = bigr(a), B = bigr(b); if (!A.length && !B.length) return norm(a) === norm(b) ? 1 : 0; let n = 0; const m = B.slice(); A.forEach((x) => { const j = m.indexOf(x); if (j >= 0) { n++; m.splice(j, 1); } }); return (2 * n) / (A.length + B.length || 1); }
  // 크기 비교: 폭은 차이(㎜), 길이·면적은 비율. 기준값은 화면에서 바꿀 수 있음(근거 없음 기본값).
  const TH = { 폭: 0.05, 비율: 0.1 };
  function grade(p, c, th) {
    th = Object.assign({}, TH, th || {}); const why = [];
    const pw = num(p.폭), cw = num(c.균열폭_mm), pl = num(p.길이), cl = num(c.길이_m), pa = num(p.면적), ca = num(c.면적_m2);
    let up = false, down = false;
    if (pw !== null && cw !== null) { if (cw - pw >= th.폭 - 1e-9) { up = true; why.push(`폭 ${pw}→${cw}㎜`); } else if (pw - cw >= th.폭 - 1e-9) { down = true; why.push(`폭 ${pw}→${cw}㎜ 줄어듦`); } }
    [[pl, cl, '길이', 'm'], [pa, ca, '면적', '㎡']].forEach(([a, b, t, u]) => { if (a && b !== null) { const r = (b - a) / a; if (r >= th.비율 - 1e-9) { up = true; why.push(`${t} ${a}→${b}${u}`); } else if (-r >= th.비율 - 1e-9) { down = true; why.push(`${t} ${a}→${b}${u} 줄어듦`); } } });
    if (up) return { 판정: '진전', why: why.filter((w) => !/줄어듦/.test(w)).join(', ') };
    return { 판정: '변화없음', why: down ? why.join(', ') + ' (측정 차이인지 확인)' : '' };
  }
  function match(prev, cur, th) {
    cur = (cur || []).filter((r) => r.상태 !== '삭제'); // 도면에서 삭제 표시한 손상은 비교하지 않는다
    const P = prev.map((p, i) => ({ p, i, used: false })).filter((x) => x.p.상태 !== '삭제');
    const out = [];
    const byNo = new Map(); P.forEach((x) => byNo.set(pno(x.p.no), x));
    const left = [];
    cur.forEach((c) => {
      const want = String(c.전차사진번호 || '').trim(); const x = want ? byNo.get(pno(want)) : null;
      if (x && !x.used) { x.used = true; out.push(Object.assign({ c, p: x.p, pi: x.i, how: '전차 번호' }, grade(x.p, c, th))); } else left.push(c);
    });
    left.forEach((c) => {
      const cand = P.filter((x) => !x.used && x.p.상태 !== '보수됨' && norm(x.p.부재) === norm(c.부재) && norm(x.p.경간) === norm(c.경간) && norm(x.p.손상종류) === norm(c.손상종류));
      if (!cand.length) { out.push({ c, p: null, pi: -1, how: '', 판정: '신규', why: '같은 부재·경간·손상의 전차 기록 없음' }); return; }
      cand.sort((a, b) => sim(b.p.세부위치, c.세부위치) - sim(a.p.세부위치, c.세부위치)); const x = cand[0]; x.used = true;
      out.push(Object.assign({ c, p: x.p, pi: x.i, how: '부재·경간·손상' + (cand.length > 1 ? ` (후보 ${cand.length}개 중 위치 가장 비슷)` : '') }, grade(x.p, c, th)));
    });
    P.filter((x) => !x.used).forEach((x) => out.push({ c: null, p: x.p, pi: x.i, how: '', 판정: x.p.상태 === '보수됨' ? '보수됨' : '보수됨 후보', why: x.p.상태 === '보수됨' ? '전차 대장에서 보수됨으로 표시' : '금회 기록에 짝이 없음(보수됐는지, 못 본 것인지 현장 확인)' }));
    return out;
  }
  const size = (w, l, a) => [w ? w + '㎜' : '', l ? l + 'm' : '', a ? a + '㎡' : ''].filter(Boolean).join(', ');
  function table(rows) {
    return [['판정', '전차 번호', '전차 부재', '전차 경간', '전차 위치', '전차 손상', '전차 크기', '금회 사진번호', '금회 부재', '금회 경간', '금회 위치', '금회 손상', '금회 크기', '짝 근거', '판단 내용'],
      ...rows.map((r) => [r.판정, r.p ? r.p.no : '', r.p ? r.p.부재 : '', r.p ? r.p.경간 : '', r.p ? r.p.세부위치 : '', r.p ? r.p.손상종류 : '', r.p ? size(r.p.폭, r.p.길이, r.p.면적) : '', r.c ? String(r.c.사진번호 || '') : '', r.c ? r.c.부재 : '', r.c ? r.c.경간 : '', r.c ? r.c.세부위치 || '' : '', r.c ? r.c.손상종류 : '', r.c ? size(r.c.균열폭_mm, r.c.길이_m, r.c.면적_m2) : '', r.how, r.why])];
  }
  const count = (rows) => rows.reduce((o, r) => { o[r.판정] = (o[r.판정] || 0) + 1; return o; }, {});
  const api = { fromSheet, match, grade, table, count, sim, pno, TH };
  root.PrevCmp = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
