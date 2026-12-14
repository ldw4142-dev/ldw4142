// 신축이음·받침 이동량 검토 계산 (브라우저와 node 모두에서 사용). 값은 rules/expansion.json에서 받습니다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.ExpEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(String(v).replace(',', '.').trim()); return Number.isFinite(n) ? n : null; };
  const r1 = (x) => (x === null ? null : Math.round(x * 10) / 10);
  const ORDER = 'abcde';
  const worst = (...gs) => { const l = gs.filter((g) => g && ORDER.includes(g)); return l.length ? l.reduce((w, g) => (ORDER.indexOf(g) > ORDER.indexOf(w) ? g : w)) : null; };
  // "30+30+30" 또는 "30, 30, 30" → 90
  function sumSpans(s) {
    const parts = String(s || '').split(/[+,\s]+/).map(num).filter((x) => x !== null);
    if (!parts.length || parts.some((x) => !(x > 0))) return null;
    return Math.round(parts.reduce((a, b) => a + b, 0) * 1000) / 1000;
  }
  // 온도 범위: 기상청 기록(직접 입력)이 둘 다 있으면 그것, 아니면 [해설 표 1.2.3]
  function tempRange(R, typeK, region, kmaMin, kmaMax) {
    const lo = num(kmaMin), hi = num(kmaMax);
    if (lo !== null && hi !== null) {
      if (!(hi > lo)) return { error: '기상청 최고 기온이 최저 기온보다 높아야 합니다.' };
      return { min: lo, max: hi, src: 'kma', label: '가까운 기상청 관측 기록 (직접 입력)' };
    }
    const t = R.types.find((x) => x.k === typeK); if (!t) return null;
    const pair = region === 'cold' ? t.cold : t.normal;
    return { min: pair[0], max: pair[1], src: 'table', label: R.tempTable.title + ' ' + t.label + ' · ' + (region === 'cold' ? '한랭지방' : '보통지방') };
  }
  function alphaOf(R, typeK, override) {
    const o = num(override); if (o !== null && o > 0) return { v: o, src: 'user', basis: '직접 입력', status: 'user' };
    const t = R.types.find((x) => x.k === typeK); const a = t && R.alpha[t.alpha];
    return a ? { v: a.v, src: 'rule', basis: a.basis, status: a.status, label: a.label } : null;
  }
  // 공통 이동량: 측정 온도 Tm에서 최고 온도까지 늘음, 최저 온도까지 줄음 (mm)
  function movement(alpha, L, tr, Tm) {
    L = num(L); Tm = num(Tm);
    if (!alpha || !(L > 0) || !tr || tr.error || Tm === null) return null;
    const k = alpha * L * 1000; // mm/℃
    const warn = [];
    if (Tm > tr.max || Tm < tr.min) warn.push('측정 온도가 온도 범위 밖입니다. 기상청 기록이나 측정 온도를 다시 확인하세요.');
    return { L, Tm, perDeg: k, exp: r1(Math.max(0, tr.max - Tm) * k), con: r1(Math.max(0, Tm - tr.min) * k), total: r1((tr.max - tr.min) * k), warn };
  }
  // 신축이음: 유간 g(mm)를 측정 온도에서 잼. 늘음 끝에서 남는 유간 = g - 늘음.
  function joint(R, mv, it) {
    const g = num(it.gap), design = num(it.design), maxGap = num(it.maxGap);
    const f = it.flags || {};
    const out = { kind: 'joint', checks: [], grade: null, gradeText: '', notes: [] };
    if (!mv || g === null) { out.notes.push('신축장·측정 온도·유간을 넣으면 계산합니다.'); return out; }
    const left = r1(g - mv.exp);
    const closeOk = left >= 0;
    out.checks.push({ name: '늘음 방향 (최고 온도에서 남는 유간)', calc: `${g} − ${mv.exp} = ${left} mm`, ok: closeOk, need: '0 mm 이상' });
    let openOk = null;
    if (maxGap !== null) {
      const wide = r1(g + mv.con); openOk = wide <= maxGap;
      out.checks.push({ name: '줄음 방향 (최저 온도에서 벌어지는 유간)', calc: `${g} + ${mv.con} = ${wide} mm`, ok: openOk, need: `제품 최대 유간 ${maxGap} mm 이하` });
    } else out.notes.push('줄음 방향(유간 벌어짐)은 신축이음 제품의 최대 유간을 넣으면 봅니다.');
    let designOk = null;
    if (design !== null) { designOk = left >= design; out.checks.push({ name: '설계기준 여유량', calc: `남는 유간 ${left} mm`, ok: designOk, need: `${design} mm 이상 (직접 입력값, 근거 없음)` }); }
    const tempOk = closeOk && openOk !== false;
    let g2;
    if (f.touch || f.stuck || f.wide || g <= 0) g2 = 'd';
    else if (!tempOk) g2 = 'c';
    else if (designOk === false) g2 = 'b';
    else if (designOk === true) g2 = 'a';
    else g2 = 'ab';
    out.grade = g2;
    out.gradeText = g2 === 'ab' ? 'a 또는 b (설계기준 여유량을 넣어야 가를 수 있음)' : (R.jointGrade.rows[g2] || '');
    if (g <= 0 && !f.touch) out.notes.push('측정 유간이 0 이하라 맞닿은 것으로 보고 d로 둡니다.');
    return out;
  }
  // 받침: 늘음 쪽·줄음 쪽 남은 이동 여유(mm)를 잼.
  function bearing(R, mv, it) {
    const re = num(it.remExp), rc = num(it.remCon), disp = num(it.disp), rub = num(it.rubber);
    const f = it.flags || {};
    const out = { kind: 'bearing', checks: [], grade: null, gradeText: '', shear: null, notes: [] };
    let insuff = null;
    if (mv && (re !== null || rc !== null)) {
      insuff = false;
      if (re !== null) { const ok = re >= mv.exp; insuff = insuff || !ok; out.checks.push({ name: '늘음 방향 이동 여유', calc: `남은 ${re} mm / 필요 ${mv.exp} mm`, ok, need: `${mv.exp} mm 이상` }); }
      else out.notes.push('늘음 쪽 남은 이동 여유가 비어 있습니다.');
      if (rc !== null) { const ok = rc >= mv.con; insuff = insuff || !ok; out.checks.push({ name: '줄음 방향 이동 여유', calc: `남은 ${rc} mm / 필요 ${mv.con} mm`, ok, need: `${mv.con} mm 이상` }); }
      else out.notes.push('줄음 쪽 남은 이동 여유가 비어 있습니다.');
    } else out.notes.push('신축장·측정 온도와 남은 이동 여유를 넣으면 계산합니다.');
    let g2 = null;
    if (f.broken) g2 = 'e';
    else if (f.fail) g2 = 'd';
    else if (insuff === true) g2 = mv.L >= R.bearingGrade.split ? 'c' : 'b';
    else if (insuff === false) g2 = 'a';
    out.grade = g2; out.gradeText = g2 ? R.bearingGrade.rows[g2] : '';
    if (disp !== null && rub !== null && rub > 0) {
      const ratio = Math.round((Math.abs(disp) / rub) * 100) / 100;
      const sg = ratio >= R.shear.d ? 'd' : ratio >= R.shear.c ? 'c' : null;
      out.shear = { ratio, grade: sg, calc: `${Math.abs(disp)} ÷ ${rub} = ${ratio}배`, text: sg === 'd' ? '1.5배 이상 (극단상황한계상태) → d' : sg === 'c' ? '0.7배 이상 (사용한계상태) → c' : '0.7배 미만 → 이 항목으로는 c 이하 아님' };
    }
    return out;
  }
  function edge(it) {
    const s = num(it.S), req = num(it.Sreq);
    if (s === null) return null;
    if (req === null) return { S: s, ok: null, text: '기준값을 넣으면 판정합니다 (최소 연단거리 식은 원문 확인 필요).' };
    return { S: s, req, ok: s >= req, text: s >= req ? `O.K (${s} ≥ ${req} mm)` : `N.G (${s} < ${req} mm) → 교좌부 전단 내력 검토` };
  }
  function check(R, head, it) {
    const tr = tempRange(R, head.type, head.region, head.kmaMin, head.kmaMax);
    const a = alphaOf(R, head.type, head.alpha);
    const L = num(it.L) !== null ? num(it.L) : sumSpans(it.spans);
    const mv = tr && !tr.error ? movement(a && a.v, L, tr, it.Tm !== undefined && it.Tm !== '' ? it.Tm : head.Tm) : null;
    const res = it.kind === 'bearing' ? bearing(R, mv, it) : joint(R, mv, it);
    res.mv = mv; res.tr = tr; res.alpha = a; res.L = L;
    res.edge = it.kind === 'bearing' ? edge(it) : null;
    res.ok = res.checks.length ? res.checks.every((c) => c.ok) && !(res.edge && res.edge.ok === false) : null;
    res.final = res.kind === 'bearing' ? worst(res.grade, res.shear && res.shear.grade) : res.grade;
    return res;
  }
  // 보고서 표 한 줄 (엑셀·한글 붙여넣기)
  const COLS = ['위치', '구분', '신축장(m)', '측정온도(℃)', '최저~최고(℃)', '선팽창계수', '늘음 이동량(mm)', '줄음 이동량(mm)', '측정값', '검토', '연단거리', '가동 여유량 등급', '비고'];
  function row(it, res) {
    const mv = res.mv;
    const meas = it.kind === 'bearing' ? [it.remExp !== '' && it.remExp != null ? '늘음쪽 ' + it.remExp : '', it.remCon !== '' && it.remCon != null ? '줄음쪽 ' + it.remCon : ''].filter(Boolean).join(' / ') : (it.gap !== '' && it.gap != null ? '유간 ' + it.gap : '');
    return [it.loc || '', it.kind === 'bearing' ? '받침' : '신축이음', res.L, mv ? mv.Tm : null, res.tr && !res.tr.error ? res.tr.min + '~' + res.tr.max : '', res.alpha ? res.alpha.v.toExponential(1) : '', mv ? mv.exp : null, mv ? mv.con : null, meas,
      res.ok === null ? '' : res.ok ? 'O.K' : 'N.G', res.edge ? (res.edge.ok === null ? res.edge.S : res.edge.ok ? 'O.K' : 'N.G') : '', res.final === 'ab' ? 'a 또는 b' : (res.final || ''), it.memo || ''];
  }
  const tsv = (rows) => rows.map((r) => r.map((v) => (v === null || v === undefined ? '' : String(v).replace(/[\t\r\n]+/g, ' '))).join('\t')).join('\r\n');
  return { num, sumSpans, tempRange, alphaOf, movement, joint, bearing, edge, check, worst, COLS, row, tsv };
});
