/* 31번 상태평가 ①: 손상 대장(현장 어플·도면 조사 기록) → 부재별 상태평가표 칸 → 경간·부재 등급 자동 산정.
   칸(1방향 균열·2방향 균열·누수·백태·표면손상·철근부식)과 등급 구간은 세부지침 교량편 부재별 기준표에서 옮겼습니다.
   기준표 번호: [표 1.11] RC 바닥판, [표 1.14] RC 거더, [표 1.15] PSC 거더, [표 1.19] 교대, [표 1.20] 교각, [표 1.21] 기초,
   2차부재·난간·포장은 같은 절의 기준표(표 번호·쪽수 확인 필요). 균열 면적 = 길이 × 0.25m([표 1.11] 주석).
   폭과 균열률(면적률)이 같이 있는 칸은 둘 중 나쁜 쪽(실무 기본값, 확인 필요). */
(function (root) {
  const C = root.Cond || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const ORDER = 'abcde';
  const worst = (gs) => gs.filter(Boolean).reduce((m, g) => (!m || ORDER.indexOf(g) > ORDER.indexOf(m) ? g : m), '');
  const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const r2 = (x) => Math.round(x * 100) / 100;
  const band = (x, cuts, grades) => { for (let i = 0; i < cuts.length; i++) if (x < cuts[i]) return grades[i]; return grades[grades.length - 1]; };
  const CRITS = ['1방향 균열', '2방향 균열', '누수·백태', '표면손상', '철근부식'];
  function critOf(kind) {
    const k = String(kind || '');
    if (/망상|2방향|거북/.test(k)) return '2방향 균열';
    if (/균열/.test(k)) return '1방향 균열';
    if (/누수|백태|유리석회/.test(k)) return '누수·백태';
    if (/철근노출|철근부식|강선노출/.test(k)) return '철근부식';
    if (/박리|박락|파손|층분리|재료분리|들뜸|공동|마모|탈락|침식|세굴|부식|도장/.test(k)) return '표면손상';
    return '';
  }
  // 열·재질별 기준표: crack(폭), crackRate(균열률 %), leak(%), surf(%), rebar(%)
  function table(col, mat) {
    const T = {
      rcSlab: { name: '[표 1.11] 철근콘크리트 바닥판', crack: [[0.1, 0.3, 0.5, 1.0], 'abcde'], crackRate: [[2, 10, 20], 'bcde'], net: [[0.1, 0.3], 'abd'], leak: [[10], 'bc'], surf: [[2, 10], 'bcd'], rebar: [[2], 'cd'] },
      rcGirder: { name: '[표 1.14] 철근콘크리트 거더', crack: [[0.1, 0.3, 0.5, 1.0], 'abcde'], surf: [[2, 10], 'bcd'], rebar: [[2], 'cd'] },
      pscGirder: { name: '[표 1.15] 프리스트레스트 콘크리트 거더', crack: [[0.2, 0.3, 0.5], 'bcde'], surf: [[2, 10], 'bcd'], rebar: [[2], 'cd'] },
      rcSecondary: { name: '철근콘크리트 가로보 기준표(표 번호 확인 필요)', crack: [[0.1, 0.3, 0.5], 'abcd'], surf: [[2, 10], 'bcd'], rebar: [[2], 'cd'] },
      sub: { name: col === '하부' ? '[표 1.19] 교대·[표 1.20] 교각' : '', crack: [[0.1, 0.3, 0.5, 1.0], 'abcde'], surf: [[2, 10], 'bcd'], rebar: [[2], 'cd'] },
      found: { name: '[표 1.21] 기초', crack: [[0.3], 'bc'], rebarFixed: 'd' },
      rail: { name: '난간·연석 기준표(콘크리트, 표 번호 확인 필요)', crack: [[0.3], 'bc'], surf: [[10], 'cd'] },
      pave1: { name: '교면포장 기준표 첫째(불량률 5%·10%, 포장 종류 대응 확인 필요)', paveRate: [[5, 10], 'bcd'] },
      pave2: { name: '교면포장 기준표 둘째(불량률 10%·30%, 포장 종류 대응 확인 필요)', paveRate: [[10, 30], 'bcd'] },
    };
    if (col === '바닥판') return mat.slab === 'steel' ? null : T.rcSlab;
    if (col === '거더') return mat.girder === 'psc' ? T.pscGirder : mat.girder === 'steel' ? null : T.rcGirder;
    if (col === '2차부재') return mat.secondary === 'steel' ? null : T.rcSecondary;
    if (col === '하부') return T.sub;
    if (col === '기초') return T.found;
    if (col === '난간') return mat.rail === 'steel' ? null : T.rail;
    if (col === '포장') return mat.pave === 'pave2' ? T.pave2 : T.pave1;
    return null; // 배수·신축이음·받침·강재 부재: 기준표가 서술형이라 사람이 고릅니다
  }
  // 경간 행 찾기: 기록의 경간이 행 이름과 같거나, 행 이름이 그 지점으로 시작(예: 'P1' → 'P1-P2', 'S2(P1)')
  function rowFor(rows, sp) {
    const s = String(sp || '').trim(); if (!s) return null;
    return rows.find((r) => r.label === s) || rows.find((r) => r.label.includes('(' + s + ')')) || rows.find((r) => r.label.split(/[-~(]/)[0].trim() === s) || rows.find((r) => r.label.startsWith(s)) || null;
  }
  // 손상 → 칸 배정(사람이 바꾼 것 우선)
  function match(records, rows, ov) {
    ov = ov || {};
    return records.map((r) => {
      const o = ov[r.id] || {};
      const col = o.col || C.colOf(r.부재);
      const crit = o.crit || critOf(r.손상종류);
      const row = o.row ? rows.find((x) => x.label === o.row) || null : rowFor(rows, r.경간);
      const L = num(r.길이_m); const A = num(r.면적_m2); const W = num(r.균열폭_mm);
      return { id: r.id, rec: r, col, crit, row: row ? row.label : '', on: o.off ? false : true, moved: !!(o.col || o.crit || o.row), W, L, A, qty: A !== null ? A : (crit.includes('균열') && L !== null ? r2(L * 0.25 * 1000) / 1000 : null) };
    });
  }
  // 경간·부재 하나의 칸별 결과
  function gradeCell(items, col, area, mat) {
    const t = table(col, mat);
    const out = { col, items, crits: [], grade: '', manualOnly: !t, why: [] };
    if (!items.length) return out;
    if (!t) { out.why.push('기준표가 서술형이라 손상 목록을 보고 등급을 고르세요'); return out; }
    const by = {}; items.forEach((m) => { (by[m.crit] = by[m.crit] || []).push(m); });
    const pct = (q) => (area > 0 ? r2(q / area * 100) : null);
    const push = (crit, g, why) => { out.crits.push({ crit, grade: g, why }); };
    const cr = by['1방향 균열'] || [];
    if (cr.length) {
      if (t.paveRate) { /* 포장 균열은 불량률로 함께 */ } else {
        const ws = cr.map((m) => m.W).filter((x) => x !== null);
        const gs = []; const wy = [];
        if (ws.length && t.crack) { const w = Math.max(...ws); gs.push(band(w, t.crack[0], t.crack[1])); wy.push(`최대 균열폭 ${w}㎜ → ${gs[gs.length - 1]}`); }
        if (t.crackRate && cr.some((m) => m.qty !== null)) { const q = cr.reduce((s, m) => s + (m.qty || 0), 0); const p = pct(q); if (p !== null) { gs.push(band(p, t.crackRate[0], t.crackRate[1])); wy.push(`균열률 ${p}% (균열면적 ${r2(q)}㎡ ÷ 점검면적 ${area}㎡) → ${gs[gs.length - 1]}`); } else wy.push('점검면적이 없어 균열률은 빼고 봤습니다'); }
        else if (t.crackRate) wy.push('균열 길이가 없어 균열률은 빼고 봤습니다');
        if (!ws.length) wy.push('균열폭이 없어 폭 기준은 못 봤습니다');
        push('1방향 균열', worst(gs), wy.join(', '));
      }
    }
    const net = by['2방향 균열'] || [];
    if (net.length && t.net) { const ws = net.map((m) => m.W).filter((x) => x !== null); if (ws.length) { const w = Math.max(...ws); push('2방향 균열', band(w, t.net[0], t.net[1]), `망상균열폭 ${w}㎜`); } else push('2방향 균열', '', '망상균열폭이 없어 등급을 못 냈습니다'); }
    else if (net.length && t.crack && !t.paveRate) { const ws = net.map((m) => m.W).filter((x) => x !== null); if (ws.length) push('2방향 균열', band(Math.max(...ws), t.crack[0], t.crack[1]), `균열폭 ${Math.max(...ws)}㎜(이 부재 기준표는 균열 칸 하나)`); }
    const lk = by['누수·백태'] || [];
    if (lk.length && t.leak) { const q = lk.reduce((s, m) => s + (m.qty || 0), 0); const p = pct(q); push('누수·백태', p === null ? '' : band(p, t.leak[0], t.leak[1]), p === null ? '점검면적이 없어 면적률을 못 냈습니다' : `누수·백태 면적률 ${p}% (${r2(q)}㎡)`); }
    const sf = by['표면손상'] || [];
    if (sf.length && t.surf) { const q = sf.reduce((s, m) => s + (m.qty || 0), 0); const p = pct(q); push('표면손상', p === null ? '' : band(p, t.surf[0], t.surf[1]), p === null ? '점검면적이 없어 면적률을 못 냈습니다' : `표면손상 면적률 ${p}% (${r2(q)}㎡)`); }
    const rb = by['철근부식'] || [];
    if (rb.length && t.rebarFixed) push('철근부식', t.rebarFixed, '기초 철근노출 → d');
    else if (rb.length && t.rebar) { const q = rb.reduce((s, m) => s + (m.qty || 0), 0); const p = pct(q); push('철근부식', p === null ? '' : band(p, t.rebar[0], t.rebar[1]), p === null ? '점검면적이 없어 면적률을 못 냈습니다' : `철근부식 손상면적률 ${p}% (${r2(q)}㎡)`); }
    if (t.paveRate) { const q = items.reduce((s, m) => s + (m.qty || 0), 0); const p = pct(q); push('포장불량', p === null ? '' : band(p, t.paveRate[0], t.paveRate[1]), p === null ? '포장면적이 없어 불량률을 못 냈습니다' : `포장불량률 ${p}% (${r2(q)}㎡)`); }
    out.grade = worst(out.crits.map((c) => c.grade));
    out.src = t.name;
    return out;
  }
  // 전체: rows[{label, L, B, areas:{열:㎡}}], 손상 배정 → 경간×부재 결과 + 평가 미반영 목록
  const DEFAULT_EMPTY = { 바닥판: 'a', 거더: 'a', '2차부재': 'a', 포장: 'a', 배수: 'a', 난간: 'a', 신축이음: '', 받침: 'a', 하부: 'a', 기초: '' };
  function areaOf(row, col) {
    const a = row.areas && num(row.areas[col]);
    if (a !== null && a > 0) return a;
    const L = num(row.L), B = num(row.B);
    if ((col === '바닥판' || col === '포장') && L && B) return r2(L * B);
    return null;
  }
  function build(records, cfg) {
    const rows = cfg.rows || []; const mat = cfg.mat || {};
    const m = match(records, rows, cfg.ov);
    const cells = {}; const unused = [];
    m.forEach((x) => { if (!x.on || !x.col || !x.row || (!x.crit && !['배수', '신축이음', '받침'].includes(x.col))) { unused.push(x); return; } (cells[x.row + '\u0001' + x.col] = cells[x.row + '\u0001' + x.col] || []).push(x); });
    const grid = rows.map((row) => {
      const out = { label: row.label, cells: {} };
      C.COLS.filter((c) => c.w !== '내구성').forEach((c) => {
        const items = cells[row.label + '\u0001' + c.k] || [];
        const area = areaOf(row, c.k);
        const g = gradeCell(items, c.k, area, mat);
        g.area = area;
        const defEmpty = (cfg.emptyGrade || DEFAULT_EMPTY)[c.k];
        g.auto = items.length ? g.grade : (defEmpty || '');
        if (!items.length) g.why = defEmpty ? ['기록된 손상 없음 → ' + defEmpty] : ['기록된 손상 없음(이 칸은 해당 경간에 있을 때만 적으세요)'];
        // 차등 적용범위 넘으면 최저 등급으로 묶음
        const max = C.COLS.find((q) => q.k === c.k).max;
        if (g.auto && ORDER.indexOf(g.auto) > ORDER.indexOf(max)) { g.why.push(`${c.k}는 ${max}까지만 써서 ${max}로 둡니다`); g.auto = max; }
        out.cells[c.k] = g;
      });
      return out;
    });
    return { matched: m, grid, unused };
  }
  const api = { CRITS, critOf, table, rowFor, match, gradeCell, build, areaOf, worst, DEFAULT_EMPTY };
  root.CondAuto = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
