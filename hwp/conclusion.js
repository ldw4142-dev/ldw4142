/* 4 종합 결론 초안: 앞 단계 자료만으로 규칙에 따라 문장을 이어 붙입니다(AI 없음). 고친 글은 localStorage 'concl.v1'["과업|시설물"].text 로 저장해 보고서 5장에 씁니다. */
(function (root) {
  const RP = root.Repair || (typeof require !== 'undefined' ? require('../tally/repair.js') : null);
  const E = root.ExpEngine || (typeof require !== 'undefined' ? require('../expansion/engine.js') : null);
  const n = (v) => (v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  const won = (v) => (Math.round(v / 10000)).toLocaleString('ko-KR') + '만 원';
  const ORDER = ['A', 'B', 'C', 'D', 'E'];
  // 시설물안전법 시행령 별표 3 점검·진단 실시 주기(교량 등 건축물 외). 원문 대조 전이라 '확인 필요'로 표시함.
  const CYCLE = { A: ['3년에 1회 이상', '6년에 1회 이상'], B: ['2년에 1회 이상', '5년에 1회 이상'], C: ['2년에 1회 이상', '5년에 1회 이상'], D: ['1년에 1회 이상', '4년에 1회 이상'], E: ['1년에 1회 이상', '4년에 1회 이상'] };
  function draft(c) {
    const P = []; const src = []; const j = c.job || {}; const kind = (c.kinds || {})[j.kind] || (/[가-힣]/.test(j.kind || '') ? j.kind : '점검');
    const eul = (w) => { const ch = String(w).charCodeAt(String(w).length - 1) - 0xac00; return ch >= 0 && ch < 11172 && ch % 28 ? '을' : '를'; };
    const recs = c.recs || []; const L = c.cond;
    // 1 개요
    P.push(`${c.fac || '대상 시설물'}에 대하여 ${kind}${j.siteDate ? '(현장조사 ' + j.siteDate + ')' : ''}${eul(kind)} 실시하였다.`);
    // 2 외관조사
    if (recs.length) {
      const cnt = {}; recs.forEach((r) => { const k = r.판정 || (/신규/.test(r.신규기존 || '') ? '신규' : r.신규기존 ? '기존' : '구분 없음'); cnt[k] = (cnt[k] || 0) + 1; });
      const parts = ['신규', '진전', '변화없음', '기존', '구분 없음'].filter((k) => cnt[k]).map((k) => `${k} ${cnt[k]}건`);
      const sm = RP.summary(recs); const big = sm.slice().sort((a, b) => (b.물량 || 0) - (a.물량 || 0)).slice(0, 3).map((r) => `${r.부재} ${r.손상}(${n(r.물량)}${r.단위})`);
      P.push(`외관조사 결과 손상 ${recs.length}건${cnt['구분 없음'] === recs.length ? '' : '(' + parts.join(', ') + ')'}을 확인하였으며, 물량이 많은 손상은 ${big.join(', ')}이다.`);
      const wide = recs.filter((r) => Number(r.균열폭_mm) >= 0.3);
      if (wide.length) P.push(`폭 0.3㎜ 이상 균열이 ${wide.length}건 있다.`);
      if (cnt.진전) P.push(`전차 점검 대비 진전된 손상 ${cnt.진전}건은 원인을 조사하고 다음 점검에서 진행 여부를 추적 관찰할 필요가 있다.`);
      src.push('외관조사: 현장 기록·전차 비교 판정');
    } else P.push('외관조사 손상 기록이 아직 없다.');
    // 3 내구성
    const DR = c.dura && c.dura.rows ? c.dura.rows : [];
    if (DR.length) {
      const fc = DR.filter((r) => r.강도평균 !== null); const cb = DR.filter((r) => r.탄산화최대 !== null); const cl = DR.filter((r) => r.염화물최대 !== null);
      const s = [];
      if (fc.length) { const mn = Math.min(...fc.map((r) => r.강도최소)); s.push(`반발경도로 추정한 압축강도는 부재별 평균 ${fc.map((r) => `${r.부재} ${n(r.강도평균)}MPa`).join(', ')}(최소 ${n(mn)}MPa)`); }
      if (cb.length) s.push(`탄산화 깊이는 최대 ${n(Math.max(...cb.map((r) => r.탄산화최대)))}㎜(등급 ${cb.map((r) => r.탄산화등급).filter(Boolean).join('·') || '-'})`);
      if (cl.length) s.push(`염화물량은 최대 ${n(Math.max(...cl.map((r) => r.염화물최대)))}kg/㎥(등급 ${cl.map((r) => r.염화물등급).filter(Boolean).join('·') || '-'})`);
      if (s.length) { P.push('내구성 조사 결과 ' + s.join(', ') + '이다.'); src.push('내구성: 23~25번 계산'); }
    }
    // 4 상태평가·종합
    if (L) {
      const ex = [L.governed ? `중대한 결함(${L.governed})으로 등급을 조정하였다` : '', L.sg ? `안전성평가는 ${L.sg} 등급이다` : ''].filter(Boolean);
      P.push(`상태평가 결과 환산 결함도 점수 ${n(L.condScore)}로 ${L.condGrade} 등급` + (ex.length ? '이며, ' + ex.join(', ') : '이다') + '.');
      const T = L.total || L.condGrade; const prev = (c.ovw && c.ovw.ov && c.ovw.ov.안전등급) || (j.grades && j.grades[c.fac]) || j.grade || '';
      let cmp = ''; if (prev && ORDER.includes(prev) && ORDER.includes(T)) cmp = prev === T ? `전회와 같은 ${T} 등급을 유지한다` : ORDER.indexOf(T) > ORDER.indexOf(prev) ? `전회 ${prev} 등급에서 ${T} 등급으로 낮아졌다` : `전회 ${prev} 등급에서 ${T} 등급으로 높아졌다`;
      P.push(`따라서 ${c.fac || '대상 시설물'}의 안전등급은 ${T} 등급으로 판단` + (cmp ? `되며, ${cmp}.` : '된다.'));
      if (CYCLE[T]) P.push(`${T} 등급 시설물의 정밀안전점검은 ${CYCLE[T][0]}, 정밀안전진단은 ${CYCLE[T][1]} 실시한다(시설물안전법 시행령 별표 3, 확인 필요).`);
      src.push('상태평가·안전등급: 21·22번 결과');
    } else if (c.chk3 && c.chk3.grade) {
      const K = c.chk3; const T = K.grade;
      P.push(`제3종시설물 정기안전점검 체크리스트로 평가한 결과 종합점수 ${n(K.score)}점(${K.scoreGrade} 등급)` + (K.notes && K.notes.length ? `이며, ${K.notes.join(', ')}에 따라 ${T} 등급으로 조정하였다.` : '이다.'));
      P.push(`따라서 ${c.fac || '대상 시설물'}의 안전등급은 ${T} 등급으로 판단된다.`);
      const fx = (K.ops || []).filter((o) => o.fix);
      if (fx.length) P.push(`보수가 필요한 항목은 ${fx.map((o) => o.nm + (o.memo ? '(' + o.memo + ')' : '')).join(', ')}으로, 보수·보강을 검토할 필요가 있다.`);
      P.push(`다음 정기안전점검은 ${/[DE]/.test(T) ? '1년에 3회 이상(해빙기 전, 우기 전, 동절기 전)' : '반기에 1회 이상'} 실시한다(제3종시설물 정기안전점검 매뉴얼 2.1.1, 확인 필요).`);
      src.push('3종 안전등급: 2번 점검표');
    } else P.push('상태평가가 아직 계산되지 않아 안전등급 문장은 빠졌다.');
    // 5 이동량
    if (c.exp && c.exp.items && c.exp.items.length && c.expR && E) {
      const rs = c.exp.items.map((it) => ({ it, r: E.check(c.expR, c.exp, it) })); const ng = rs.filter((x) => x.r.ok === false);
      P.push(`신축이음·받침 ${rs.length}개소의 이동량을 검토한 결과 ` + (ng.length ? `${ng.map((x) => x.it.loc || '').filter(Boolean).join(', ') || ng.length + '개소'}에서 여유량이 부족하여 정비가 필요하다.` : '모두 여유량을 확보하고 있다.'));
      src.push('이동량: 29번 검토');
    }
    // 6 보수
    if (recs.length && c.rep) {
      const f = (c.rep.f && c.rep.f[(j.id || '') + '|' + c.fac]) || { 할증: 20, 방안: {}, 우선: {} };
      const r = RP.repair(RP.summary(recs), { 할증: f.할증, 방안: f.방안, 우선: f.우선, 단가: c.rep.단가 || {} }); const cost = RP.cost(r);
      const first = r.filter((x) => String(x.우선) === '1').map((x) => `${x.부재} ${x.손상}`);
      P.push(`보수·보강은 ${cost.rows.length}개 방안으로 정리하였다.` + (first.length ? ` 우선 보수 대상은 ${first.slice(0, 4).join(', ')}${first.length > 4 ? ' 등' : ''}이다.` : '') + (cost.total && !cost.missing ? ` 개략공사비는 약 ${won(cost.total)}이다.` : ''));
      src.push('보수: 28번 보수물량·공사비');
    }
    return { text: P.join('\n'), src };
  }
  const api = { draft, CYCLE };
  root.Concl = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
