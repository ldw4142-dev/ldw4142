/* 비파괴 수량산출 엔진. 규칙(rules/*.json)을 읽어 구조물별 수량을 계산합니다.
   규칙은 데이터이고, 이 파일은 지침 개정과 상관없이 거의 바뀌지 않습니다. */
(function (root) {
  const SRC = { guide: '세부지침', task: '과업지시서', plan: '과업수행계획서', bill: '설계내역서' };
  const isNum = (x) => typeof x === 'number' && isFinite(x);
  const num = (x) => (x === '' || x === null || x === undefined ? null : (isFinite(Number(x)) ? Number(x) : null));

  function varLabel(fac, key) {
    const i = (fac.inputs || []).find((x) => x.key === key);
    return (i && (i.short || i.label)) || key;
  }

  /* 연장별 조정비: 조정이 켜져 있고 연장 300m 이상일 때만, 표시된(adj) 노드의 결과에 비율을 곱해 올림 */
  function adjust(c, r, ctx) {
    const a = ctx.__adj;
    if (!a || !c.adj || r.v === null) return r;
    if (!(c.adj === 'span' || a.scope === 'all')) return r;
    return { v: Math.ceil(r.v * a.ratio - 1e-9), e: `(${r.e})×${Math.round(a.ratio * 100)}% [조정비]`, need: r.need };
  }

  /* 계산 노드 하나를 풀어 {v: 숫자|null, e: 산식 글자, need: [빠진 입력]} 로 돌려줍니다. */
  function ev(c, ctx, fac, st) { return adjust(c, ev0(c, ctx, fac, st), ctx); }
  function ev0(c, ctx, fac, st) {
    const need = [];
    const get = (k) => { const x = num(ctx[k]); if (x === null) need.push(k); return x; };
    const R = (a) => ({ v: a.v, e: a.e, need: a.need || need });
    switch (c.t) {
      case 'num': return { v: c.v, e: String(c.v), need: [] };
      case 'input': return { v: null, e: '지침이 수량을 정하지 않음(과업·책임기술자 판단)', need: [] };
      case 'var': { const x = get(c.var); return { v: x, e: varLabel(fac, c.var), need }; }
      case 'ceil_div': {
        const x = get(c.var);
        const rnd = c.per && st.add_rounding === 'floor' ? Math.floor : Math.ceil;
        const base = x === null ? null : rnd(x / c.by);
        const v = base === null ? null : base * (c.mult || 1);
        const op = c.per && st.add_rounding === 'floor' ? '⌊' : '⌈', cl = c.per && st.add_rounding === 'floor' ? '⌋' : '⌉';
        return { v, e: `${op}${varLabel(fac, c.var)}÷${c.by}${cl}` + (c.mult && c.mult !== 1 ? `×${c.mult}` : ''), need };
      }
      case 'prod': {
        const xs = c.vars.map(get);
        let v = xs.some((x) => x === null) ? null : xs.reduce((a, b) => a * b, 1) * (c.mult || 1);
        let e = c.vars.map((k) => varLabel(fac, k)).join('×') + (c.mult && c.mult !== 1 ? `×${c.mult}` : '');
        if (v !== null && c.min) { if (v < c.min) e += ` → 최소 ${c.min}`; v = Math.max(v, c.min); }
        return { v, e, need };
      }
      case 'round': {
        const xs = c.vars.map(get);
        const raw = xs.some((x) => x === null) ? null : xs.reduce((a, b) => a * b, 1) * c.mult;
        return { v: raw === null ? null : Math.round(raw), e: `${c.vars.map((k) => varLabel(fac, k)).join('×')}×${c.mult} (반올림)`, need };
      }
      case 'tier': {
        const x = get(c.var);
        if (x === null) return { v: null, e: `${varLabel(fac, c.var)} 입력 필요`, need };
        const below = x < c.lt;
        const r = ev(below ? c.below : c.else, ctx, fac, st);
        return { v: r.v, e: `${varLabel(fac, c.var)} ${below ? '<' : '≥'} ${c.lt} → ${r.e}`, need: need.concat(r.need) };
      }
      case 'sum': case 'max': {
        const rs = c.of.map((x) => ev(x, ctx, fac, st));
        const nd = rs.flatMap((r) => r.need);
        const vs = rs.map((r) => r.v);
        const v = vs.some((x) => x === null) ? null : (c.t === 'sum' ? vs.reduce((a, b) => a + b, 0) : Math.max(...vs));
        return { v, e: c.t === 'sum' ? rs.map((r) => r.e).join(' + ') : `max(${rs.map((r) => r.e).join(', ')})`, need: nd };
      }
    }
    throw new Error('알 수 없는 계산 노드: ' + c.t);
  }

  function matches(when, ctx) {
    return Object.keys(when || {}).every((k) => when[k].includes(ctx[k]));
  }

  /* structure: {facility, struct, level:'점검'|'진단', inputs:{}, choices:{}, over:{ruleId:{task,plan,bill}}} */
  function compute(data, s, settings) {
    const st = Object.assign({}, data.settings_default, settings || {});
    const fac = data.facilities.find((f) => f.key === s.facility);
    if (!fac) throw new Error('시설물 없음: ' + s.facility);
    const sd = (fac.structs || []).find((x) => x.key === s.struct);
    if (!fac.registered || (sd && sd.registered === false)) return { registered: false, rows: [], totals: [], note: '기준 미등록' };
    const ctx = Object.assign({}, s.inputs, s.choices, { struct: s.struct });
    (fac.inputs || []).forEach((i) => { if (i.default !== undefined && (ctx[i.key] === undefined || ctx[i.key] === '')) ctx[i.key] = i.default; });
    const adjCfg = data.adjust && data.adjust[s.facility];
    if (adjCfg && ctx.adj_on === true && num(ctx.L) !== null && num(ctx.L) >= adjCfg.min_len) {
      ctx.__adj = { ratio: Number(ctx.adj_ratio || 80) / 100, scope: ctx.adj_scope || 'span' };
    }
    const rows = [];
    for (const r of data.rules) {
      if (r.fac !== s.facility) continue;
      if (!(r.level === s.level || r.level === '공통')) continue;
      if (!matches(r.when, ctx)) continue;
      const g = ev(r.calc, ctx, fac, st);
      const o = (s.over && s.over[r.id]) || {};
      const vals = { guide: g.v, task: num(o.task), plan: num(o.plan), bill: num(o.bill) };
      const numeric = Object.keys(vals).filter((k) => isNum(vals[k]));
      const final = numeric.length ? Math.max(...numeric.map((k) => vals[k])) : null;
      const finalSrc = final === null ? [] : numeric.filter((k) => vals[k] === final).map((k) => SRC[k]);
      const notes = [];
      if (r.note) notes.push(r.note);
      if (g.e.includes('[조정비]')) notes.push(`연장별 조정비 ${Math.round(ctx.__adj.ratio * 100)}% 적용(${adjCfg.cite.table}, PDF ${adjCfg.cite.pdf_pages.join('·')}쪽) — 책임기술자 판단·관리주체 협의 필요, 보고서에 사유 명기.`);
      if (r.when && r.when.struct && s.struct === 'PSC교' && ctx.psc_view) {
        notes.push('PSC 해석 선택: ' + ((fac.structs.find((x) => x.key === 'PSC교').choices[0].options.find((x) => x.v === ctx.psc_view) || {}).label || ctx.psc_view));
      }
      rows.push({
        id: r.id, test: r.test, part: r.part, task: r.task, level: r.level,
        guide: g.v, expr: g.e, need: g.need.map((k) => varLabel(fac, k)), vals, final, finalSrc,
        srcNotes: { task: o.taskNote || '', plan: o.planNote || '', bill: o.billNote || '' },
        missing: Object.keys(SRC).filter((k) => !isNum(vals[k])).map((k) => SRC[k]),
        cite: r.cite, notes
      });
    }
    // 시험 종류별 합계 (모든 위치가 숫자일 때만)
    const totals = [];
    for (const row of rows) {
      let t = totals.find((x) => x.test === row.test && x.task === row.task);
      if (!t) totals.push(t = { test: row.test, task: row.task, total: 0, ok: true });
      if (row.final === null) t.ok = false; else t.total += row.final;
    }
    totals.forEach((t) => { if (!t.ok) t.total = null; });
    return { registered: true, rows, totals };
  }

  const pageText = (c) => (c.pdf_pages && c.pdf_pages.length ? 'PDF ' + c.pdf_pages.join('·') + '쪽' : '쪽 미확인');

  /* 엑셀 시트 내용을 만듭니다. project: {name, structures:[{name,...}], settings} */
  function toSheets(data, project, computeFn) {
    const head = ['구조물', '시설물', '구조형식', '점검구분', '시험 종류', '과업구분', '위치', '최종 수량', '채택 근거', '세부지침 수량', '과업지시서', '과업수행계획서', '설계내역서', '과업지시서 근거', '과업수행계획서 근거', '설계내역서 근거', '없는 자료', '산식', '근거(파일/표/쪽)', '지침 원문 구절', '비고'];
    const rows = [head];
    const opt = [['구조물', '선택 항목', '선택 내용']];
    (project.structures || []).forEach((s) => {
      const fac = data.facilities.find((f) => f.key === s.facility);
      const sd = fac && fac.structs.find((x) => x.key === s.struct);
      const res = computeFn(data, s, project.settings);
      if (!res.registered) { rows.push([s.name, s.facility, sd ? sd.label : s.struct, s.level, '기준 미등록']); return; }
      res.rows.forEach((r) => {
        const sel = r.task === '선택' && r.final === null;
        rows.push([s.name, s.facility, sd ? sd.label : s.struct, '정밀안전' + s.level, r.test, r.task + '과업', r.part,
          r.final, r.final === null ? (r.need.length ? '입력 필요: ' + r.need.join(', ') : '입력 필요') : r.finalSrc.join(' / '),
          r.guide, r.vals.task, r.vals.plan, r.vals.bill, r.srcNotes.task, r.srcNotes.plan, r.srcNotes.bill, r.missing.join(', ') || '없음', r.expr,
          `${r.cite.file} / ${r.cite.table} / ${pageText(r.cite)}`, (r.cite.quotes || []).join(' ; '), r.notes.join(' ')]);
        void sel;
      });
      (fac.inputs || []).forEach((i) => {
        if (i.showWhen && !Object.keys(i.showWhen).every((k) => ((s.inputs || {})[k] === undefined ? (fac.inputs.find((x) => x.key === k) || {}).default : s.inputs[k]) === i.showWhen[k])) return;
        let v = s.inputs ? s.inputs[i.key] : undefined; if (v === undefined || v === '') v = i.default;
        if (i.type === 'bool') v = v ? '예' : '아니오';
        else if (i.type === 'select' && i.options) { const o = i.options.find((x) => (x.v === undefined ? x : x.v) === v); v = o && o.l ? o.l : v; }
        opt.push([s.name, i.label, v === undefined ? '' : String(v)]);
      });
      if (sd && sd.choices) sd.choices.forEach((c) => {
        const v = s.choices && s.choices[c.key]; const o = c.options.find((x) => x.v === v);
        opt.push([s.name, c.label, o ? o.label : '선택 안 함']);
      });
    });
    opt.push([], ['기준 판', data.label], ['추가분(‘N당 1개소 추가’) 계산', (project.settings && project.settings.add_rounding === 'floor') ? '내림' : '올림(보수적)'],
      ['수량 채택 방식', '세부지침·과업지시서·과업수행계획서·설계내역서 중 가장 큰 값']);
    return [{ name: '수량산출', rows }, { name: '선택·가정', rows: opt }];
  }

  const api = { compute, toSheets, pageText, SRC };
  root.NDE = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
