/* 32 보고서 만들기: 장(章)별 내용. 화면과 시험이 같이 씁니다.
   ctx = { job, fac, kinds, recs, dura, cond, rep, exp, expR } — 모두 앞 단계 화면이 저장한 자료를 읽기만 함. */
(function (root) {
  const RP = root.Repair || (typeof require !== 'undefined' ? require('../tally/repair.js') : null);
  const E = root.ExpEngine || (typeof require !== 'undefined' ? require('../expansion/engine.js') : null);
  const n = (v) => (v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  const today = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
  const DRAFT = '※ 안전진단 작업대가 입력 자료로 자동 작성한 초안입니다. 책임기술자 검토 후 고쳐 쓰십시오.';
  const kindOf = (ctx) => (ctx.kinds || {})[ctx.job && ctx.job.kind] || (ctx.job && ctx.job.kind) || '';
  const spanOf = (ctx) => { const sp = ctx.job && ctx.job.spans; return sp && sp[ctx.fac] ? String(sp[ctx.fac]) : ''; };
  const gradeOf = (ctx) => { const j = ctx.job || {}; const g = j.grades || {}; return (g[ctx.fac] !== undefined ? g[ctx.fac] : j.grade) || ''; };
  const isNew = (r) => /신규/.test(r.신규기존 || '');

  // 외관조사 요약(부재·손상 묶음)과 보수물량을 한 번만 계산
  function rep(ctx) {
    if (ctx._rep) return ctx._rep;
    const sm = RP.summary(ctx.recs || []);
    const f = (ctx.rep && ctx.rep.f && ctx.rep.f[(ctx.job || {}).id + '|' + ctx.fac]) || { 할증: 20, 방안: {}, 우선: {}, prev: [] };
    const r = RP.repair(sm, { 할증: f.할증, 방안: f.방안, 우선: f.우선, 단가: (ctx.rep && ctx.rep.단가) || {} });
    ctx._rep = { sm, f, r, cost: RP.cost(r), diff: RP.diff(f.prev || [], sm) };
    return ctx._rep;
  }

  const S = [
    {
      no: 1, title: '시설물 개요 등', basis: ['chk', '세부지침(2026.1) 안전점검·진단 보고서 작성 목차 1장 — 원문 쪽수 대조 전'],
      ready: (c) => (c.job ? { ok: true, text: '준비됨' + (c.ovw && Object.keys(c.ovw.ov || {}).length > 2 ? ` · 제원 ${Object.keys(c.ovw.ov).length}항목` : ' · 제원은 26·27번에서') + (c.ovw && c.ovw.hist && c.ovw.hist.length ? ` · 이력 ${c.ovw.hist.length}건` : '') } : { ok: false, text: '과업을 고르세요' }),
      write(d, c) {
        const j = c.job;
        d.h('1. 과업 및 시설물 개요');
        d.p('1.1 과업 개요');
        d.table([['구분', '내용'], ['과업명', j.name || ''], ['발주처', j.client || ''], ['점검 종류', kindOf(c)], ['착수일', j.start || ''], ['현장조사일', j.siteDate || ''], ['완료 예정일', j.due || '']], { widths: [1, 3] });
        d.p('1.2 시설물 현황');
        const ov = (c.ovw && c.ovw.ov) || {};
        const rows = [['구분', '내용'], ['시설물명', ov.시설물명 || c.fac]];
        Object.keys(ov).forEach((k) => { if (k !== '시설물명' && k !== '경간 구성' && ov[k]) rows.push([k, ov[k]]); });
        rows.push(['경간 구성', ov['경간 구성'] || spanOf(c) || '(경간 구성 없음)'], ['전회 안전등급', ov.안전등급 || gradeOf(c) || '']);
        d.table(rows.filter((r, i, a) => a.findIndex((x) => x[0] === r[0]) === i), { widths: [1, 3] });
        const hist = (c.ovw && c.ovw.hist) || [];
        d.p('1.3 유지관리 이력');
        if (hist.length) d.table([['점검·진단 구분', '수행기관', '기간', '주요 결과', '등급']].concat(hist.map((r) => [r.구분, r.기관, r.기간, r.결과, r.등급])), { widths: [1.4, 1.6, 1.8, 2.6, 0.7] });
        else d.small('유지관리 이력이 없습니다(26·27번 화면에서 FMS 실적 엑셀을 올리면 들어갑니다).');
      },
      sheets: () => []
    },
    {
      no: 2, title: '외관조사', basis: ['chk', '세부지침 외관조사 결과 정리(손상 현황·총괄표·물량증감) — 원문 쪽수 대조 전'],
      ready: (c) => ((c.recs || []).length ? { ok: true, text: `준비됨 · 손상 ${c.recs.length}행` } : { ok: false, text: '손상 기록 없음' }),
      write(d, c) {
        const R = rep(c); const nw = c.recs.filter(isNew).length;
        d.h('2. 외관조사 결과');
        d.p(`현장조사 결과 ${c.fac}에서 손상 ${c.recs.length}건(신규 ${nw}건, 기존 ${c.recs.length - nw}건)을 기록하였다. 부재별·손상별 물량은 다음 표와 같다.`);
        d.p('2.1 외관조사 총괄표');
        d.table([['부재', '손상', '단위', '물량', '개소', '비고']].concat(R.sm.map((r) => [r.부재, r.손상, r.단위, n(r.물량), r.개소, r.메모 || ''])), { widths: [2, 3, 1, 1.2, 1, 2] });
        if ((R.f.prev || []).length) {
          d.p('2.2 물량증감표 (전회 대비)');
          d.table([['부재', '손상', '단위', '전회', '금회', '증감']].concat(R.diff.map((r) => [r.부재, r.손상, r.단위, n(r.전회), n(r.금회), n(r.증감)])), { widths: [2, 3, 1, 1, 1, 1] });
        } else d.small('전회 물량을 넣지 않아 물량증감표는 뺐습니다(28번 화면에서 전회 엑셀을 올리면 들어갑니다).');
        d.p('2.3 손상 목록');
        d.table([['사진', '부재', '경간', '손상', '폭(㎜)', '길이(m)', '면적(㎡)', '구분·판정']].concat(c.recs.map((r) => [r.사진번호 || '', r.부재 || '', r.경간 || '', r.손상종류 || '', n(r.균열폭_mm), n(r.길이_m), n(r.면적_m2), r.판정 || r.신규기존 || ''])), { widths: [1, 1.5, 1.2, 1.8, 1, 1, 1, 1] });
      },
      sheets: (c) => { const R = rep(c); return [{ name: '외관조사총괄표', rows: [['부재', '손상', '단위', '물량', '개소']].concat(R.sm.map((r) => [r.부재, r.손상, r.단위, r.물량, r.개소])) }]; }
    },
    {
      no: 3, title: '내구성조사', basis: ['doc', '반발경도·탄산화·염화물 등급은 30번 화면의 근거(세부지침 쪽수)를 그대로 따름'],
      ready: (c) => (c.dura && c.dura.rows.length ? { ok: true, text: `준비됨 · 부재 ${c.dura.rows.length}개` } : { ok: false, text: '내구성 시험 기록 없음' }),
      write(d, c) {
        d.h('3. 내구성조사 결과');
        d.p(`반발경도·탄산화·염화물 시험 결과를 부재별로 정리하였다. 측점별 값은 부록(엑셀)에 수록한다.`);
        d.table([['부재', '반발 측점', '강도 평균(MPa)', '강도 최소', '탄산화 최대(㎜)', '잔여 최소(㎜)', '탄산화 등급', '염화물 최대(kg/㎥)', '염화물 등급']]
          .concat(c.dura.rows.map((r) => [r.부재, r.반발측점, n(r.강도평균), n(r.강도최소), n(r.탄산화최대), n(r.잔여최소), r.탄산화등급 || '', n(r.염화물최대), r.염화물등급 || ''])), { widths: [1.6, 1, 1.2, 1, 1.2, 1.2, 1, 1.3, 1] });
      },
      sheets: (c) => {
        if (!c.dura) return [];
        const DS = root.DuraStore || require('../durability/store.js'); const KN = { rb: '반발경도', cb: '탄산화', cl: '염화물' };
        const items = [['시험', '부재', '경간', '위치', '날짜', '강도 평균(MPa)', '탄산화 최대(㎜)', '염화물(kg/㎥)', '등급']];
        (c.dura.items || []).forEach((it) => { const r = DS.compute(it, c.dura.fv) || {}; items.push([KN[it.kind] || it.kind, it.부재 || '', it.경간 || '', it.위치 || '', it.date || '', r.fcAvg ?? '', r.max ?? '', r.kg ?? '', r.grade || '']); });
        return [{ name: '내구성요약', rows: [['부재', '반발측점', '강도평균', '강도최소', '탄산화최대', '잔여최소', '탄산화등급', '염화물최대', '염화물등급']].concat(c.dura.rows.map((r) => [r.부재, r.반발측점, r.강도평균, r.강도최소, r.탄산화최대, r.잔여최소, r.탄산화등급, r.염화물최대, r.염화물등급])) }, { name: '내구성측점', rows: items }];
      }
    },
    {
      no: 4, title: '상태평가', basis: ['chk', '세부지침 교량편 상태평가(결함도 점수·가중치) — 31번 화면 근거 따름'],
      ready: (c) => (c.cond && c.cond.rows ? { ok: true, text: `준비됨 · ${c.cond.condGrade || c.cond.grade} 등급` } : { ok: false, text: '31번 상태평가를 한 번 열어 계산하세요' }),
      write(d, c) {
        const L = c.cond;
        d.h('4. 상태평가 결과');
        d.p(`구조형식(${L.typeName}) 가중치로 경간·부재별 상태를 종합한 결과 환산 결함도 점수 ${n(L.condScore)}, 상태평가 등급 ${L.condGrade}로 평가하였다.` + (L.governed ? ` 중대한 결함(${L.governed})이 있어 등급을 조정하였다.` : ''));
        d.table([['경간'].concat(L.cols)].concat(L.rows).concat([['평균'].concat(L.avg.map(n))]), {});
        d.small('* 표시는 책임기술자가 직접 정한 등급. 자동 등급의 까닭은 부록(통합산정결과표 엑셀)에 있음.');
      },
      sheets: (c) => (c.cond && c.cond.rows ? [{ name: '상태평가', rows: [['경간'].concat(c.cond.cols)].concat(c.cond.rows).concat([['평균'].concat(c.cond.avg)], [], [['결함도 점수', c.cond.condScore], ['상태평가 등급', c.cond.condGrade]]) }] : [])
    },
    {
      no: 5, title: '종합평가', basis: ['chk', '세부지침 안전등급 지정(상태평가·안전성평가 중 낮은 등급) — 원문 쪽수 대조 전'],
      ready: (c) => (c.cond && c.cond.rows ? { ok: true, text: '준비됨' } : c.chk3 && c.chk3.grade ? { ok: true, text: '준비됨 · 3종 점검표' } : { ok: false, text: '상태평가(또는 3종 점검표) 먼저' }),
      write(d, c) {
        const L = c.cond;
        d.h('5. 종합평가');
        if (L && L.rows) d.table([['구분', '결과'], ['상태평가', `${L.condGrade} (${n(L.condScore)})`], ['안전성평가', L.sg || '(실시하지 않음)'], ['안전등급(종합)', L.total || L.condGrade]], { widths: [1, 2] });
        else { const K = c.chk3; d.table([['구분', '결과'], ['주요시설 평균', n(K.avg.주요)], ['일반시설 평균', n(K.avg.일반)], ['부대시설 평균', n(K.avg.부대)], ['종합점수', `${n(K.score)} (${K.scoreGrade})`], ['안전등급', K.grade + (K.notes && K.notes.length ? ' (' + K.notes.join(', ') + ')' : '')]], { widths: [1, 2] });
          if (K.ops && K.ops.length) { d.p('점검자 의견(3종 점검표)'); d.table([['번호', '항목', '평가', '보수 필요', '점검 의견']].concat(K.ops.map((o) => [String(o.no), o.nm, o.mark === 'na' ? '해당없음' : o.mark, o.fix ? '필요' : '', o.memo])), { widths: [1, 4, 1, 1, 5] }); } }
        const CC = root.Concl || (typeof require !== 'undefined' ? require('./conclusion.js') : null);
        const text = (c.concl && c.concl.text) || (CC ? CC.draft(c).text : '');
        d.p('5.1 종합 결론' + (c.concl && c.concl.text ? '' : ' (자동 초안)'));
        String(text).split('\n').filter((x) => x.trim()).forEach((x) => d.p(x));
        d.small('결론 문장은 책임기술자가 손상 원인·진행 여부를 보태 고쳐 쓰십시오.');
      },
      sheets: () => []
    },
    {
      no: 6, title: '보수방안', basis: ['none', '보수방안·우선순위·할증률은 28번 화면 값(기본값은 실무 관례, 근거 없음)'],
      ready: (c) => ((c.recs || []).length ? { ok: true, text: '준비됨' + (rep(c).cost.missing ? ` · 단가 빠짐 ${rep(c).cost.missing}` : '') } : { ok: false, text: '손상 기록 없음' }),
      write(d, c) {
        const R = rep(c);
        d.h('6. 보수·보강 방안');
        d.p(`손상 물량에 할증 ${R.f.할증 === undefined ? 20 : R.f.할증}%를 더해 보수물량을 산정하였다.`);
        d.p('6.1 보수물량표');
        d.table([['부재', '손상', '손상물량', '보수방안', '보수물량', '단위', '우선순위']].concat(R.r.map((r) => [r.부재, r.손상, n(r.물량), r.방안 || '(미정)', n(r.보수물량), r.보수단위, r.우선 === '' ? '' : r.우선])), { widths: [1.6, 2.2, 1, 2, 1, 0.8, 0.9] });
        d.p('6.2 개략공사비');
        d.table([['보수방안', '단위', '물량', '단가(원)', '공사비(원)', '우선순위']].concat(R.cost.rows.map((g) => [g.방안, g.단위, n(g.물량), g.단가 === null ? '(단가 없음)' : g.단가, g.공사비, g.우선])).concat([['합계', '', '', '', R.cost.total, '']]), { widths: [2, 0.8, 1, 1.2, 1.4, 1] });
        if (R.cost.missing) d.small(`단가를 넣지 않은 방안 ${R.cost.missing}개는 공사비에서 빠졌습니다(28번 화면에서 넣기).`);
      },
      sheets: (c) => { const R = rep(c); return [{ name: '보수물량', rows: [['부재', '손상', '손상물량', '보수방안', '보수물량', '단위', '우선', '단가', '공사비']].concat(R.r.map((r) => [r.부재, r.손상, r.물량, r.방안, r.보수물량, r.보수단위, r.우선, r.단가, r.공사비])) }]; }
    },
    {
      no: 7, title: '신축이음·받침 이동량', basis: ['chk', '29번 화면 근거(도로교설계기준 온도범위·선팽창계수, 세부지침 가동 여유량 등급) 따름'],
      ready: (c) => (c.exp && c.exp.items && c.exp.items.length && c.expR ? { ok: true, text: `준비됨 · ${c.exp.items.length}개소` } : { ok: false, text: '29번 기록 없음' }),
      write(d, c) {
        d.h('7. 신축이음·받침 이동량 검토');
        const rows = c.exp.items.map((it) => E.row(it, E.check(c.expR, c.exp, it)));
        d.p(`측정일 ${c.exp.date || ''}, 측정온도와 지역 온도범위로 늘음·줄음 이동량을 계산해 유간·가동 여유량을 검토하였다.`);
        const keep = [0, 1, 2, 3, 6, 7, 8, 9, 11];
        d.table([keep.map((i) => E.COLS[i])].concat(rows.map((r) => keep.map((i) => n(r[i])))), {});
      },
      sheets: (c) => (c.exp && c.exp.items && c.expR ? [{ name: '이동량', rows: [E.COLS].concat(c.exp.items.map((it) => E.row(it, E.check(c.expR, c.exp, it)))) }] : [])
    }
  ];

  function build(H, list, ctx) {
    const d = H.doc();
    d.title(`${ctx.fac || ''} ${kindOf(ctx)} 보고서 (초안)`);
    d.p(`${(ctx.job || {}).name || ''} · ${today()}`, { para: 20 });
    d.small(DRAFT); d.p('');
    list.forEach((s, i) => { if (i) d.pageBreak(); s.write(d, ctx); });
    return d.build();
  }
  const api = { S, build, rep, DRAFT };
  root.ReportSec = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
