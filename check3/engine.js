/* 2 3종 시설물 체크리스트 → 종합점수 → 안전등급. 근거: 「제3종시설물 정기안전점검 매뉴얼」(2026.4.) 2.2.3, 표 2-2~2-6, 표 3-2~3-4, 4.1
   (사용자 드라이브의 '쉽게 이해하기' 정리본 기준, 원문 쪽수 대조 전 → 확인 필요) */
(function (root) {
  const PT = { a: 10, b: 8, c: 5, d: 2, e: 0 };
  const W = { 주요: 60, 일반: 20, 부대: 20 };
  const TYPES = {
    bridge: { name: '교량·육교', table: '표 3-2', items: [
      ['1', '거더', '주요', /거더|주형/], ['2', '바닥판', '주요', /바닥판|슬래브/], ['3', '케이블·정착부', '주요', /케이블|정착/], ['4', '교량받침', '주요', /받침|교좌/], ['5', '교각·교대', '주요', /교각|교대|코핑/], ['6', '기초의 세굴·침하', '주요', /기초|세굴/],
      ['7', '교면포장', '일반', /포장/], ['8', '신축이음', '일반', /신축/], ['9', '가로보·세로보', '일반', /가로보|세로보|격벽/], ['10', '배수시설', '일반', /배수/], ['11', '난간·연석', '일반', /난간|연석|방호/],
      ['12', '옹벽·석축', '부대', /옹벽|석축|날개벽/], ['13', '안전 및 기타시설 등', '부대', /안전시설|방음|점검로/]], force: ['5', '6'] },
    tunnel: { name: '터널·지하차도', table: '표 3-3', items: [
      ['1', '라이닝', '주요', /라이닝|아치|측벽/], ['2', '갱문', '주요', /갱문/], ['3', '주요강재', '주요', /강재|강지보/],
      ['4', '노면', '일반', /노면|포장/], ['5', '배수시설', '일반', /배수/], ['6', '기계·전기설비', '일반', /기계|전기/], ['7', '조명', '일반', /조명/],
      ['8', '옹벽·석축', '부대', /옹벽|석축/], ['9', '비탈면', '부대', /비탈|사면/], ['10', '안전시설', '부대', /안전시설/], ['11', '환기구', '부대', /환기/], ['12', '점검로', '부대', /점검로/]], force: [] },
    wall: { name: '옹벽', table: '표 3-4', items: [
      ['1', '전면부 파손', '주요', /파손/], ['2', '철근노출', '주요', /철근/], ['3', '이격', '주요', /이격/], ['4', '배수공', '주요', /배수공/], ['5', '누수', '주요', /누수/], ['6', '뒷채움 유실', '주요', /뒷채움/], ['7', '철망', '주요', /철망/], ['8', '채움재', '주요', /채움재/], ['9', '채움콘크리트', '주요', /채움콘/], ['10', '기초 세굴·침하', '주요', /세굴|침하/], ['11', '진행성 배부름', '주요', /배부름/], ['12', '전도·경사', '주요', /전도|경사/],
      ['13', '배수로', '일반', /배수로/], ['14', '비탈면', '일반', /비탈|사면/], ['15', '옹벽 배면', '일반', /배면/], ['16', '안전시설', '부대', /안전시설/], ['17', '보호시설', '부대', /보호/]], force: ['11'] }
  };
  const r2 = (v) => Math.round(v * 100 + 1e-9) / 100;
  const gradeOf = (s) => (s >= 9 ? 'A' : s >= 7 ? 'B' : s >= 5 ? 'C' : s >= 3 ? 'D' : 'E');
  const ORD = ['A', 'B', 'C', 'D', 'E']; const worse = (a, b) => (ORD.indexOf(a) >= ORD.indexOf(b) ? a : b);
  // marks: {항목번호: 'a'~'e' | 'na' | ''}
  function calc(type, marks, opt) {
    opt = opt || {}; const T = TYPES[type]; const g = { 주요: [], 일반: [], 부대: [] }; const blank = [];
    T.items.forEach(([no, nm, grp]) => { const m = marks[no] || ''; if (m === 'na') return; if (!PT.hasOwnProperty(m)) { blank.push(nm); return; } g[grp].push(PT[m]); });
    const avg = {}; Object.keys(g).forEach((k) => { avg[k] = g[k].length ? r2(g[k].reduce((s, v) => s + v, 0) / g[k].length) : null; });
    const present = Object.keys(W).filter((k) => avg[k] !== null);
    if (!present.length) return { ok: false, blank, text: '평가한 항목이 없습니다.' };
    // 없는 구분의 가중치는 있는 구분의 가중치 비율대로 나눔(2.2.3 예시 ②)
    const base = present.reduce((s, k) => s + W[k], 0); const w = {}; present.forEach((k) => { w[k] = (W[k] * 100) / base; });
    const score = r2(present.reduce((s, k) => s + avg[k] * w[k], 0) / 100);
    let grade = gradeOf(score); const notes = [];
    (T.force || []).forEach((no) => { const m = marks[no]; if (m === 'd' || m === 'e') { const it = T.items.find((x) => x[0] === no); const G = m.toUpperCase(); if (worse(G, grade) !== grade) notes.push(`${it[1]} ${m} → ${G}(종합점수 등급 ${grade}보다 나쁨)`); else notes.push(`${it[1]} ${m}(종합점수 등급이 더 나쁘거나 같음)`); grade = worse(grade, G); } });
    if (opt.adjust && ORD.includes(opt.adjust)) { if (worse(opt.adjust, grade) !== grade) notes.push(`책임기술자 조정 ${opt.adjust}(심각한 손상·위험요인)`); grade = worse(grade, opt.adjust); }
    return { ok: true, avg, w, score, scoreGrade: gradeOf(score), grade, notes, blank, cycle: /[DE]/.test(grade) ? '1년에 3회 이상(해빙기 전 2·3월, 우기 전 5·6월, 동절기 전 11·12월)' : '반기에 1회 이상' };
  }
  // 거더·바닥판(콘크리트) 균열폭 → 제안 등급(4.1). 면적률 기준은 조사단위 면적이 있어야 하므로 여기서는 폭만 봄.
  function crackSuggest(maxW, psc) {
    if (maxW === null || maxW === undefined || isNaN(maxW)) return '';
    const t = psc ? [0, 0.2, 0.3, 0.5] : [0.1, 0.3, 0.5, 1.0];
    if (psc ? maxW <= 0 : maxW < t[0]) return 'a';
    return maxW < t[1] ? 'b' : maxW < t[2] ? 'c' : maxW < t[3] ? 'd' : 'e';
  }
  function suggest(type, recs, psc) {
    const T = TYPES[type]; const out = {};
    T.items.forEach(([no, nm, , re]) => {
      const rs = recs.filter((r) => re.test(String(r.부재 || '')));
      if (!rs.length) return;
      const ws = rs.map((r) => Number(r.균열폭_mm)).filter((v) => isFinite(v) && v > 0); const mx = ws.length ? Math.max(...ws) : null;
      out[no] = { n: rs.length, maxW: mx, mark: (type === 'bridge' && (no === '1' || no === '2')) ? crackSuggest(mx, psc) : '', kinds: [...new Set(rs.map((r) => r.손상종류).filter(Boolean))].slice(0, 4).join(', ') };
    });
    return out;
  }
  const api = { PT, W, TYPES, calc, suggest, crackSuggest, gradeOf };
  root.Check3 = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
