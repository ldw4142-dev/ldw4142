/* 31번 상태평가(1·2종 교량 결함도 방식). 화면과 분리한 순수 계산이라 node에서 지침 예제로 시험합니다.
   근거(세부지침 안전점검·진단 편 교량편):
   - 1.4.2 상태평가결과 산정 방법 1~4단계: 1-52쪽
   - [표 1.33] 결함도 지수·범위: 1-52쪽 다음(1-54쪽 앞) 쪽
   - 산정 예시(강거더교 0.207 B, 0.261→D, 라멘교 0.292 C, 0.308→D, 본교 0.246 B·0.645→D): 1-54쪽 다음 쪽
   - 1.1.4 중대한 결함, 조정 불가 항목: 1-4쪽
   - 부재 분류 차등 적용범위(2차부재·기타부재 a~d): 1.4절 표(쪽수 확인 필요)
   - 1.5.4 안전성평가결과 = Min(구조, 기초): 1-74쪽 / 종합평가 = 상태·안전성 중 낮은 결과: 1-74쪽 다음 그림(확인 필요) */
(function (root) {
  const IDX = { a: 0.10, b: 0.20, c: 0.40, d: 0.70, e: 1.00 };
  const ORDER = 'abcde';
  const r2 = (x) => Math.round(x * 100 + 1e-9) / 100;
  const r3 = (x) => Math.round(x * 1000 + 1e-9) / 1000;
  const SRC = {
    steps: { lv: 'doc', t: '교량편 1.4.2 상태평가결과 산정 방법 1~3단계, 1-52쪽' },
    t133: { lv: 'doc', t: '교량편 [표 1.33] 결함도 지수·범위(1-52쪽 다음 쪽)' },
    ex: { lv: 'doc', t: '교량편 1.4.2 나. 산정 예시(1-54쪽 다음 쪽)' },
    crit: { lv: 'doc', t: '교량편 1.1.4 가. 중대한 결함, 조정 불가 항목 1-4쪽' },
    range: { lv: 'chk', t: '교량편 부재의 분류 차등 적용범위 표(쪽수 확인 필요)' },
    round: { lv: 'chk', t: '평균 소수 둘째·항목 기여 소수 셋째 반올림은 지침 예시 표의 숫자에 맞춘 것(본문 규정 없음, 확인 필요)' },
    wOther: { lv: 'chk', t: '교량편 부재별 가중치 표: 원문 표가 칸이 합쳐져 있어 강거더교·라멘교 외 형식은 원문과 대조 필요' },
    safety: { lv: 'doc', t: '교량편 [표] 안전성평가기준(SF) 1-60쪽 앞, 1.5.4 1-74쪽' },
    total: { lv: 'chk', t: '종합평가 = 상태평가·안전성평가 중 낮은 결과: 교량편 1-74쪽 다음 그림(쪽수 확인 필요)' },
  };
  // 평가 항목(열). grp: 가중치 묶음, max: 차등 적용범위 최저 등급
  const COLS = [
    { k: '바닥판', w: '바닥판', max: 'e', part: '상부구조' },
    { k: '거더', w: '거더', max: 'e', part: '상부구조' },
    { k: '2차부재', w: '2차부재', max: 'd', part: '2차부재', label: '가로보·세로보' },
    { k: '포장', w: '포장', max: 'd', part: '기타부재', label: '교면포장' },
    { k: '배수', w: '배수', max: 'd', part: '기타부재', label: '배수시설' },
    { k: '난간', w: '난간', max: 'd', part: '기타부재', label: '난간·연석' },
    { k: '신축이음', w: '신축이음', max: 'd', part: '기타부재' },
    { k: '받침', w: '받침', max: 'e', part: '받침', label: '교량받침' },
    { k: '하부', w: '하부', max: 'e', part: '하부구조', label: '교대·교각' },
    { k: '기초', w: '기초', max: 'e', part: '하부구조' },
    { k: '탄산화', w: '내구성', max: 'e', part: '재료시험' },
    { k: '염화물', w: '내구성', max: 'e', part: '재료시험' },
    { k: '여유고', w: '내구성', max: 'e', part: '재료시험', label: '여유고(월류)' },
  ];
  const WKEYS = ['바닥판', '거더', '2차부재', '포장', '배수', '난간', '신축이음', '받침', '하부', '기초', '내구성'];
  // 구조형식별 가중치. 지침 예시에 숫자가 그대로 나온 두 형식만 'doc'.
  const TYPES = {
    steel: { name: '강거더교(일반 거더교)', girder: 'steel', lv: 'doc', src: '교량편 산정 예시 강거더교 가중치(1-54쪽 다음 쪽). 기초를 따로 평가하지 않으면 하부 37(=교대·교각 16 + 기초 21)',
      w: { 바닥판: 20, 거더: 18, '2차부재': 5, 포장: 7, 배수: 3, 난간: 2, 신축이음: 9, 받침: 9, 하부: 37, 기초: 0, 내구성: 7 }, split: { 하부: 16, 기초: 21 } },
    rahmen: { name: '라멘교(거더 있음)', girder: 'rc', lv: 'doc', src: '교량편 산정 예시 라멘교 가중치(1-54쪽 다음 쪽)',
      w: { 바닥판: 20, 거더: 21, '2차부재': 5, 포장: 7, 배수: 3, 난간: 2, 신축이음: 3, 받침: 3, 하부: 22, 기초: 21, 내구성: 7 } },
    girder: { name: '일반 거더교(콘크리트 바닥판)', girder: 'psc', lv: 'chk', src: '교량편 부재별 가중치 표의 거더교 칸을 읽은 값(바닥판 18·거더 20·2차 5·포장 7·배수 3·난간 2·신축 9·받침 9·교대교각 16·기초 21·내구성 7, 합 117). 원문 표 칸이 합쳐져 있어 대조 필요',
      w: { 바닥판: 18, 거더: 20, '2차부재': 5, 포장: 7, 배수: 3, 난간: 2, 신축이음: 9, 받침: 9, 하부: 16, 기초: 21, 내구성: 7 } },
    custom: { name: '직접 입력(원문 가중치표에서 옮겨 적기)', girder: 'rc', lv: 'chk', src: SRC.wOther.t,
      w: { 바닥판: 20, 거더: 18, '2차부재': 5, 포장: 7, 배수: 3, 난간: 2, 신축이음: 9, 받침: 9, 하부: 16, 기초: 21, 내구성: 7 } },
  };
  // [표 1.33]
  function gradeOf(x) {
    if (x === null || x === undefined || !isFinite(x)) return '';
    return x < 0.13 ? 'A' : x < 0.26 ? 'B' : x < 0.49 ? 'C' : x < 0.79 ? 'D' : 'E';
  }
  const INDEX = { A: 0.10, B: 0.20, C: 0.40, D: 0.70, E: 1.00 };
  const worse = (g1, g2) => (!g1 ? g2 : !g2 ? g1 : ('ABCDE'.indexOf(g1) >= 'ABCDE'.indexOf(g2) ? g1 : g2));
  const worstLetter = (arr) => arr.reduce((m, g) => (!m || ORDER.indexOf(g) > ORDER.indexOf(m) ? g : m), '');
  // 칸 글자 읽기: 'b', 'c,b'(같은 경간 안 종·횡 등 여러 값), 'x'·'-'·'q'(해당 없음)
  function parseCell(v) {
    const s = String(v == null ? '' : v).trim().toLowerCase();
    if (!s) return { vals: [], na: false, bad: [] };
    if (/^[xq\-]$|^해당\s*없음$/.test(s)) return { vals: [], na: true, bad: [] };
    const vals = []; const bad = [];
    s.split(/[\s,·/]+/).filter(Boolean).forEach((t) => (/^[a-e]$/.test(t) ? vals.push(t) : bad.push(t)));
    return { vals, na: false, bad };
  }
  // 한 구조형식 계산. t = { typeKey, weights?, spans:[{name, cells:{열:글자}}], crit:{열:true}, footSplit }
  function evaluate(t) {
    const type = TYPES[t.typeKey] || TYPES.custom;
    const W = Object.assign({}, type.w, t.weights || {});
    const errors = []; const notes = [];
    const per = {};
    COLS.forEach((c) => { per[c.k] = { vals: [], spans: 0 }; });
    (t.spans || []).forEach((sp) => {
      COLS.forEach((c) => {
        const p = parseCell((sp.cells || {})[c.k]);
        p.bad.forEach((b) => errors.push(`${sp.name || '?'} 경간 ${c.label || c.k}: '${b}'는 a~e가 아닙니다`));
        p.vals.forEach((g) => { if (ORDER.indexOf(g) > ORDER.indexOf(c.max)) errors.push(`${sp.name || '?'} 경간 ${c.label || c.k}: ${c.part}는 ${c.max}까지만 씁니다(차등 적용범위)`); });
        if (p.vals.length) { per[c.k].vals.push(...p.vals); per[c.k].spans += 1; }
      });
    });
    const avg = {};
    COLS.forEach((c) => { const v = per[c.k].vals; avg[c.k] = v.length ? r2(v.reduce((s, g) => s + IDX[g], 0) / v.length) : null; });
    // 내구성: 탄산화·염화물·여유고 평균 중 가장 나쁜 값 하나 (예시 "0.20(최저)")
    const dura = ['탄산화', '염화물', '여유고'].map((k) => avg[k]).filter((x) => x !== null);
    const items = {};
    WKEYS.forEach((k) => { items[k] = k === '내구성' ? (dura.length ? Math.max(...dura) : null) : avg[k]; });
    // 기초를 평가하지 않은 강거더교: 기초 가중치를 하부에 합침(예시 하부 37, 기초 0)
    if (t.typeKey === 'steel' && items['기초'] !== null && type.split) { W['하부'] = type.split['하부']; W['기초'] = type.split['기초']; notes.push('기초를 평가해 가중치를 하부 16·기초 21로 나눴습니다(가중치표 원문 대조 필요).'); }
    const used = WKEYS.filter((k) => items[k] !== null && (W[k] || 0) > 0);
    WKEYS.filter((k) => items[k] === null && (W[k] || 0) > 0).forEach((k) => notes.push(`${k} 등급이 없어 가중치 ${W[k]}을 빼고 계산했습니다.`));
    const sumW = used.reduce((s, k) => s + W[k], 0);
    const contrib = {};
    used.forEach((k) => { contrib[k] = r3(items[k] * W[k] / sumW); });
    const weighted = used.length ? r3(used.reduce((s, k) => s + contrib[k], 0)) : null;
    let score = weighted; let grade = gradeOf(weighted); let governed = null;
    // 조정 불가 중대한 결함: 그 부재 최젓값 등급의 결함도 지수와 비교해 나쁜 쪽(1.4.2 2단계 ③)
    const crit = Object.keys(t.crit || {}).filter((k) => t.crit[k]);
    crit.forEach((k) => {
      const w = worstLetter(per[k] ? per[k].vals : []);
      if (!w) return;
      const G = w.toUpperCase(); const ix = INDEX[G];
      if (score === null || ix > score) { score = ix; grade = worse(grade, G); governed = { col: k, grade: G, index: ix }; }
    });
    return { typeKey: t.typeKey, name: t.name || type.name, W, sumW, per, avg, items, contrib, weighted, weightedGrade: gradeOf(weighted), score, grade, governed, errors, notes, flags: flags(per) };
  }
  // 중대한 결함 후보(1.1.4 가, 1-4쪽). 조정 가능한 것도 알림으로 보여 주고, 조정 불가 여부는 원인을 아는 사람이 고릅니다.
  function flags(per) {
    const out = [];
    const has = (k, set) => (per[k] ? per[k].vals.some((g) => set.includes(g)) : false);
    if (has('기초', ['d', 'e'])) out.push({ col: '기초', item: '1) 기초세굴', fixed: true, why: '[표 1.21] 지반 안정성 d 이하면 조정 불가' });
    if (has('하부', ['d', 'e'])) out.push({ col: '하부', item: '2) 교각 부등침하 또는 9) 교대·교각 균열', fixed: true, why: '[표 1.19]·[표 1.20] 균열·변위 d 이하가 기초 부등침하 때문이면 조정 불가. 다른 원인이면 6) 균열 심화로 책임기술자가 조정 가능' });
    if (has('탄산화', ['e']) || has('염화물', ['e'])) out.push({ col: has('탄산화', ['e']) ? '탄산화' : '염화물', item: '4) 염해·탄산화 내력손실', fixed: false, why: '[표 1.28]·[표 1.29] e 판정' });
    ['바닥판', '거더'].forEach((k) => { if (has(k, ['d', 'e'])) out.push({ col: k, item: '6) 균열 심화 또는 7) 재료분리', fixed: false, why: `${k} 기준표 균열·열화 d 이하(원인 확인)` }); });
    if (has('받침', ['d', 'e'])) out.push({ col: '받침', item: '3) 교량받침 파손', fixed: false, why: '[표 1.22]. 원문 문구가 "a 이하"로 적혀 있어 확인 필요' });
    return out;
  }
  // 3단계: 구조형식별 환산 결함도 × 연장비 합. 차로가 있으면 연장×차로로 비율(예시 4단계 표).
  function combine(parts) {
    const rows = parts.filter((p) => p.score !== null && p.score !== undefined && Number(p.len) > 0).map((p) => ({ name: p.name, score: p.score, grade: p.grade, crit: !!p.crit, base: Number(p.len) * (Number(p.lanes) > 0 ? Number(p.lanes) : 1) }));
    const total = rows.reduce((s, r) => s + r.base, 0);
    if (!total) return { rows: [], score: null, grade: '' };
    rows.forEach((r) => { r.ratio = r3(r.base / total); r.term = r3(r.score * r.base / total); });
    const weighted = r3(rows.reduce((s, r) => s + r.score * r.base / total, 0));
    let score = weighted; let grade = gradeOf(weighted); let governed = null;
    rows.filter((r) => r.crit).forEach((r) => { if (r.score > score) { score = r.score; grade = worse(grade, r.grade); governed = r.name; } });
    return { rows, weighted, weightedGrade: gradeOf(weighted), score, grade, governed };
  }
  // 안전성평가(SF) 등급과 종합평가
  function safetyGrade(sf, loadOk) {
    const x = Number(sf); if (!isFinite(x) || sf === '' || sf === null) return '';
    if (x > 1.0) return 'A';
    if (x >= 0.9) return loadOk ? 'B' : 'C';
    if (x >= 0.75) return 'D';
    return 'E';
  }
  const overall = (cond, safety) => worse(cond, safety);
  // 현장 손상 기록 한 줄 → 평가 열과 균열폭 등급 후보(기준표 균열 칸만; 면적률 칸은 조사단위면적을 알아야 해서 후보로만)
  function colOf(member) {
    const m = String(member || '');
    if (/가로보|세로보|격벽|브레이싱|브라켓/.test(m)) return '2차부재';
    if (/바닥판|슬래브|상판|데크/.test(m)) return '바닥판';
    if (/거더|주형|주거더|빔/.test(m)) return '거더';
    if (/포장/.test(m)) return '포장';
    if (/배수/.test(m)) return '배수';
    if (/난간|연석|방호/.test(m)) return '난간';
    if (/신축/.test(m)) return '신축이음';
    if (/받침/.test(m)) return '받침';
    if (/기초|말뚝|우물통|케이슨/.test(m)) return '기초';
    if (/교대|교각|코핑|기둥|날개벽|흉벽|벽체/.test(m)) return '하부';
    return '';
  }
  function crackGrade(col, w, girder) {
    if (w === null || w === undefined || !isFinite(w)) return null;
    if (col === '거더' && girder === 'psc') return { g: w < 0.2 ? 'b' : w < 0.3 ? 'c' : w < 0.5 ? 'd' : 'e', src: '[표 1.15] PSC 거더 균열' };
    if (col === '거더' && girder === 'steel') return null;
    if (['바닥판', '거더', '하부'].includes(col)) {
      const t = { 바닥판: '[표 1.11] RC 바닥판 1방향 균열', 거더: '[표 1.14] RC 거더 균열', 하부: '[표 1.19]·[표 1.20] 교대·교각 균열' }[col];
      return { g: w < 0.1 ? 'a' : w < 0.3 ? 'b' : w < 0.5 ? 'c' : w < 1.0 ? 'd' : 'e', src: t };
    }
    if (col === '2차부재') return { g: w < 0.1 ? 'a' : w < 0.3 ? 'b' : w < 0.5 ? 'c' : 'd', src: '철근콘크리트 가로보 기준표 균열' };
    if (col === '기초') return { g: w < 0.3 ? 'b' : 'c', src: '[표 1.21] 직접기초 균열' };
    if (col === '난간') return { g: w < 0.3 ? 'b' : 'c', src: '난간·연석 기준표 콘크리트 균열' };
    return null;
  }
  // 기록들 → {경간: {열: {g, why[]}}}
  function suggest(records, girder) {
    const out = {};
    const num = (v) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return v === '' || v == null || !isFinite(n) ? null : n; };
    records.forEach((r) => {
      const col = colOf(r.부재); if (!col) return;
      const sp = String(r.경간 || '').trim() || '(경간 없음)';
      const kind = String(r.손상종류 || '');
      let s = null;
      if (/균열/.test(kind)) { const c = crackGrade(col, num(r.균열폭_mm), girder); if (c) s = { g: /망상/.test(kind) && col === '바닥판' ? (num(r.균열폭_mm) < 0.1 ? 'a' : num(r.균열폭_mm) < 0.3 ? 'b' : 'd') : c.g, why: `${r.부재} ${kind} ${r.균열폭_mm}㎜ → ${/망상/.test(kind) && col === '바닥판' ? '[표 1.11] 2방향(망상) 균열' : c.src}` }; }
      else if (/철근노출|철근부식/.test(kind) && ['바닥판', '거더', '하부', '2차부재'].includes(col)) s = { g: 'c', why: `${r.부재} ${kind} → 철근부식 손상면적 2% 미만이면 c, 2% 이상이면 d(면적률 확인 필요)` };
      else if (/박리|박락|파손|층분리|재료분리/.test(kind) && ['바닥판', '거더', '하부', '2차부재'].includes(col)) s = { g: 'b', why: `${r.부재} ${kind} → 표면손상 면적 2% 미만 b, 2~10% c, 10% 이상 d(면적률 확인 필요)` };
      else if (/누수|백태/.test(kind) && col === '바닥판') s = { g: 'b', why: `${r.부재} ${kind} → 누수·백태 면적 10% 미만 b, 이상 c(면적률 확인 필요)` };
      if (!s) return;
      out[sp] = out[sp] || {};
      const cur = out[sp][col];
      if (!cur || ORDER.indexOf(s.g) > ORDER.indexOf(cur.g)) out[sp][col] = { g: s.g, why: [s.why].concat(cur ? cur.why : []) };
      else cur.why.push(s.why);
    });
    return out;
  }
  const api = { IDX, INDEX, COLS, WKEYS, TYPES, SRC, r2, r3, gradeOf, parseCell, evaluate, combine, flags, safetyGrade, overall, worse, colOf, crackGrade, suggest };
  root.Cond = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
