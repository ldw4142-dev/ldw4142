/* 23·24·14·30 내구성 시험 계산(반발경도·탄산화·염화물·철근부식). 순수 함수만 있습니다(화면 없음, node 시험 가능).
   근거 표기: 'doc' 원문 확인, 'chk' 원문 대조 전·식 일부 판독 불가(확인 필요), 'none' 근거 없음(실무 기본값). */
(function (root) {
  'use strict';
  const SRC = {
    rbProc: { lv: 'doc', b: '세부지침(안전점검·진단 편) 공통편 부록 2.1.2 가. 보정반발경도의 계산 ①~⑥, p.67' },
    rbAnvil: { lv: 'chk', b: '공통편 부록 2.1.1 다. 측정기의 점검 및 교정 p.65~66(앤빌 80±2, 가능하면 80±1; 보정식 R×80/Ra는 원문 식 일부 판독 불가로 확인 필요)' },
    rbDelta: { lv: 'chk', b: '공통편 부록 2.1.2 다. 영향인자 p.67~68(보정값 Δ 표는 지침에 없음, KS F 2730 확인 필요)' },
    rbFormula: { lv: 'doc', b: '공통편 부록 2.1.3 나. [표 4] 기존의 비파괴강도 추정 제안식, p.69' },
    rbAge: { lv: 'doc', b: '공통편 부록 2.1.3 다. [표 5] 재령보정계수 α, p.69~70' },
    rbAgeBetween: { lv: 'none', b: '표의 재령 사이 값은 지침에 없음(실무 기본값: 직선 보간, 선택으로 안전측)' },
    rbCore: { lv: 'doc', b: '공통편 부록 2.1.3 라. 코어강도 보정계수 Ct=Σ(코어/추정)/k, p.70' },
    cbProc: { lv: 'doc', b: '공통편 부록 2.6.3 나. 탄산화깊이 측정(0.5㎜ 단위, 평균 소수 첫째), p.93~94' },
    cbRate: { lv: 'doc', b: '공통편 부록 2.6.4 탄산화속도계수 C=A√t, p.93~94' },
    cbLife: { lv: 'chk', b: '세부지침(성능평가 편) 공통편 2.6.4 잔여피복이 모두 탄산화되는 시간 T, p.91~92(식 판독 불가, T=(피복/A)² 확인 필요)' },
    cbGrade: { lv: 'chk', b: '세부지침 교량편 [표 1.28] 탄산화 잔여깊이 상태평가 기준(쪽수 확인 필요)' },
    clGrade: { lv: 'chk', b: '세부지침 교량편 [표 1.29] 전염화물 이온량 상태평가 기준(쪽수 확인 필요)' },
    corr: { lv: 'doc', b: '공통편 부록 2.5.3 [표 8] 철근부식 유무 판정기준(자연전위 CSE, KS F 2712), p.89~90' }
  };
  const r1 = (x) => Math.round(x * 10 + 1e-9) / 10;
  const r2 = (x) => Math.round(x * 100 + 1e-9) / 100;
  const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(String(v).replace(/,/g, '').trim()); return Number.isFinite(n) ? n : null; };
  const list = (s) => (Array.isArray(s) ? s : String(s || '').split(/[\s,;/]+/)).map(num).filter((x) => x !== null);
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

  // [표 4] 제안식(MPa). t는 재령(년).
  const FORMULAS = [
    { id: 'jsms', name: '일본재료학회', f: (R) => -18.0 + 1.27 * R, src: SRC.rbFormula },
    { id: 'tokyo', name: '동경 건축재료 검사소', f: (R) => (10 * R - 110) * 0.098, src: SRC.rbFormula },
    { id: 'aij', name: '일본건축학회', f: (R) => (7.3 * R + 100) * 0.098, src: SRC.rbFormula },
    { id: 'army', name: 'U.S Army', f: (R) => (-120.6 + 8.0 * R + 0.0932 * R * R) * 0.098, src: SRC.rbFormula },
    { id: 'kimura', name: '木村(재령 반영)', f: (R, t) => (9.37 * Math.pow(0.987, t) * R + (1.3 * t - 109)) * 0.098, needT: true, src: { lv: 'chk', b: '[표 4] 木村 식은 원문 판독이 불완전해 확인 필요, p.69' } },
    { id: 'kalis', name: 'KALIS(고강도 40MPa 이상)', f: (R) => 1.3343 * R + 8.1977, src: SRC.rbFormula, note: '고강도(40MPa 이상)용' }
  ];
  const DEFAULT_FORMULAS = ['jsms', 'tokyo', 'aij']; // 실무 기본 선택(근거 없음). 지침은 '시험 방법·조건에 맞는 제안식 선정'(p.69)
  const AGE = [[28, 1.0], [100, 0.78], [300, 0.70], [500, 0.67], [1000, 0.65], [3000, 0.63]];

  function ageFactor(days, mode) {
    const d = num(days);
    if (d === null) return { a: 1, note: '재령 없음: α=1.0', src: SRC.rbAge };
    if (d <= 28) return { a: 1.0, note: '28일 이하: α=1.0', src: SRC.rbAge };
    if (d >= 3000) return { a: 0.63, note: '3000일 이상: α=0.63(표 마지막 값)', src: SRC.rbAge };
    const hit = AGE.find((x) => x[0] === d); if (hit) return { a: hit[1], note: `${d}일: 표 값`, src: SRC.rbAge };
    const i = AGE.findIndex((x) => x[0] > d); const [d0, a0] = AGE[i - 1]; const [d1, a1] = AGE[i];
    if (mode === 'safe') return { a: a1, note: `${d0}~${d1}일 사이: 안전측으로 ${d1}일 값`, src: SRC.rbAgeBetween };
    const a = Math.round((a0 + (a1 - a0) * (d - d0) / (d1 - d0)) * 1000) / 1000;
    return { a, note: `${d0}~${d1}일 사이 직선 보간`, src: SRC.rbAgeBetween };
  }

  // 반발경도: readings(20 또는 25개) → ±20% 기각 → Rm → 앤빌 보정 → Δ 가감 → R0(소수 첫째)
  function rebound(inp) {
    const xs = list(inp.readings); const warn = [];
    const out = { n: xs.length, warn, src: [SRC.rbProc] };
    if (xs.length < 5) { out.ok = false; out.reason = '측정값이 부족합니다(지침은 20점 또는 25점)'; return out; }
    if (xs.length !== 20 && xs.length !== 25) warn.push(`측정값이 ${xs.length}개입니다. 지침은 20점(또는 25점) 평균입니다(p.65~66 [그림 9]).`);
    const m1 = avg(xs);
    const dropped = []; const kept = [];
    xs.forEach((x, i) => { if (Math.abs(x - m1) >= 0.2 * m1) dropped.push({ i: i + 1, v: x }); else kept.push(x); });
    Object.assign(out, { mean1: r2(m1), lo: r2(m1 * 0.8), hi: r2(m1 * 1.2), dropped, kept: kept.length });
    if (dropped.length >= 4) { out.ok = false; out.reason = `버린 값이 ${dropped.length}개(4개 이상)라 이 시험값 군 전체를 무시합니다(p.67 ③). 다른 곳에서 다시 측정하세요.`; return out; }
    const Rm = avg(kept); out.Rm = r2(Rm);
    const Ra = num(inp.anvil);
    let R = Rm;
    if (Ra !== null) {
      out.src.push(SRC.rbAnvil);
      if (Ra < 72) warn.push(`앤빌 값 ${Ra}: 72보다 낮으면 보정보다 측정기 수리·교체를 권합니다(p.65~66).`);
      else if (Math.abs(Ra - 80) > 2) warn.push(`앤빌 값 ${Ra}: 정상 범위 80±2를 벗어나 보정합니다.`);
      R = Rm * 80 / Ra; out.anvilK = r2(80 / Ra); out.R = r2(R);
    }
    const D = num(inp.delta) || 0; if (D) out.src.push(SRC.rbDelta);
    out.delta = D;
    out.R0 = r1(R + D); out.ok = true;
    // 강도
    const tYears = num(inp.ageDays) !== null ? num(inp.ageDays) / 365 : null;
    const age = ageFactor(inp.ageDays, inp.ageMode); out.alpha = age.a; out.alphaNote = age.note; out.src.push(age.src);
    const pick = (inp.formulas && inp.formulas.length ? inp.formulas : DEFAULT_FORMULAS);
    out.fc = FORMULAS.map((F) => {
      if (F.needT && tYears === null) return { id: F.id, name: F.name, v: null, note: '재령 필요' };
      const f28 = F.f(out.R0, tYears || 0);
      return { id: F.id, name: F.name, f28: r2(f28), v: r2(F.needT ? f28 : f28 * age.a), used: pick.includes(F.id), note: F.needT ? '식 안에 재령 반영(α 곱하지 않음)' : '', src: F.src };
    });
    out.src.push(SRC.rbFormula);
    const used = out.fc.filter((x) => x.used && x.v !== null);
    let fc = used.length ? avg(used.map((x) => x.v)) : null;
    const Ct = num(inp.ct); if (Ct) { out.ct = Ct; out.src.push(SRC.rbCore); if (fc !== null) fc *= Ct; }
    out.fcAvg = fc === null ? null : r2(fc);
    const fck = num(inp.fck);
    if (fck && fc !== null) { out.fck = fck; out.ratio = r2(fc / fck); }
    return out;
  }
  // 코어 보정계수 Ct = Σ(코어강도/추정강도)/k
  function coreFactor(pairs) {
    const ok = (pairs || []).map((p) => [num(p[0]), num(p[1])]).filter((p) => p[0] && p[1]);
    if (!ok.length) return null;
    return Math.round(ok.reduce((s, p) => s + p[0] / p[1], 0) / ok.length * 1000) / 1000;
  }

  // 철근 자연전위(mV, CSE) → [표 8]
  function corrosion(mv) {
    const E = num(mv); if (E === null) return null;
    if (E > -200) return { cls: 'Ⅰ', text: '90% 이상 확률로 부식 없음', corroded: false, src: SRC.corr };
    if (E > -350) return { cls: 'Ⅱ', text: '불명확', corroded: null, src: SRC.corr };
    return { cls: 'Ⅲ', text: '90% 이상 확률로 부식 있음', corroded: true, src: SRC.corr };
  }
  // 부식 확인: 'yes' | 'no' | 'auto'(자연전위로)
  function corrodedOf(inp) {
    if (inp.corr === 'yes') return true; if (inp.corr === 'no') return false;
    const c = corrosion(inp.potential); return c ? c.corroded === true : false;
  }

  // 탄산화
  function carbonation(inp) {
    const xs = list(inp.readings); const warn = []; const out = { n: xs.length, warn, src: [SRC.cbProc] };
    if (!xs.length) { out.ok = false; out.reason = '측정값이 없습니다'; return out; }
    if (xs.some((x) => Math.abs(x * 2 - Math.round(x * 2)) > 1e-9)) warn.push('지침은 0.5㎜ 단위로 측정합니다(p.93~94).');
    if (xs.length < 4) warn.push('깎아낸 면에서는 크기에 따라 4~8곳 정도 측정합니다(p.93~94).');
    out.avg = r1(avg(xs)); out.max = Math.max(...xs);
    const basis = inp.use === 'max' ? out.max : out.avg; out.use = inp.use === 'max' ? '최대' : '평균';
    const t = num(inp.years);
    if (t && t > 0) { out.A = r2(basis / Math.sqrt(t)); out.src.push(SRC.cbRate); }
    const cov = num(inp.coverMeasured) !== null ? num(inp.coverMeasured) : num(inp.coverDesign);
    out.coverFrom = num(inp.coverMeasured) !== null ? '측정 피복' : num(inp.coverDesign) !== null ? '설계 피복' : '';
    if (cov !== null) {
      out.cover = cov; out.remain = r1(cov - basis);
      out.grade = carbGrade(out.remain, corrodedOf(inp)); out.src.push(SRC.cbGrade);
      const cd = num(inp.coverDesign);
      if (out.A && cd) { out.T = r1(Math.pow(cd / out.A, 2)); out.life = r1(out.T - t); out.src.push(SRC.cbLife); }
      else if (out.A === 0) { out.T = null; out.life = null; warn.push('탄산화 깊이가 0이라 진행 시간을 계산하지 않습니다.'); }
    } else warn.push('피복두께가 없어 잔여깊이와 등급을 내지 않았습니다.');
    out.ok = true; return out;
  }
  // [표 1.28] 잔여깊이(㎜) → a~e. 경계값 포함 방향은 원문 대조 필요.
  function carbGrade(rem, corroded) {
    if (rem === null || rem === undefined) return '';
    if (rem >= 30) return 'a'; if (rem >= 10) return 'b'; if (rem >= 0) return 'c';
    return corroded ? 'e' : 'd';
  }
  // [표 1.29] 전염화물 이온량(kg/㎥) → a~e
  function chlorGrade(kg, corroded) {
    if (kg === null || kg === undefined) return '';
    if (kg <= 0.3) return 'a'; if (kg <= 1.2) return 'b'; if (kg < 2.5) return 'c';
    return corroded ? 'e' : 'd';
  }
  function chloride(inp) {
    const warn = []; const out = { warn, src: [SRC.clGrade] };
    let kg = num(inp.kg);
    const pct = num(inp.pct); const uw = num(inp.unitWeight) || 2300;
    if (kg === null && pct !== null) { kg = r2(pct / 100 * uw); out.conv = `질량비 ${pct}% × 단위질량 ${uw}㎏/㎥`; warn.push('질량비를 ㎏/㎥로 바꿀 때 쓴 단위질량은 실무 기본값입니다(근거 없음). 배합 자료가 있으면 고치세요.'); }
    if (kg === null) { out.ok = false; out.reason = '염화물량이 없습니다'; return out; }
    out.kg = kg; out.grade = chlorGrade(kg, corrodedOf(inp)); out.ok = true; return out;
  }
  const GR = ['a', 'b', 'c', 'd', 'e'];
  const worst = (gs) => gs.filter(Boolean).reduce((w, g) => (GR.indexOf(g) > GR.indexOf(w) ? g : w), '') || '';

  const api = { SRC, FORMULAS, DEFAULT_FORMULAS, AGE, ageFactor, rebound, coreFactor, corrosion, carbonation, carbGrade, chloride, chlorGrade, worst, num, list, r1, r2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Dura = api;
})(typeof window !== 'undefined' ? window : globalThis);
