(function () {
  // 과업별로 따로 저장: 주소 ?job= 또는 오늘 과업. 과업 없음이면 예전 저장 칸(nde-project-v1) 그대로.
  const W = window.WBSITE;
  const PICK = W ? W.pickJob(location.search) : { id: '', jobs: [], job: null };
  const LEGACY = 'nde-project-v1', LLOG = 'nde-log-v1';
  const KEY = W ? W.jobKey(LEGACY, PICK.id) : LEGACY, LOGKEY = W ? W.jobKey(LLOG, PICK.id) : LLOG;
  if (W) W.jobLink('../', PICK.id || undefined); // 과업 화면으로 돌아가는 링크
  let data = null;
  let state = { name: '', settings: { add_rounding: 'ceil' }, structures: [], active: null };
  let pickFac = null, pickStruct = null, lastIds = '';
  const $ = (id) => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, ''); else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
    });
    kids.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 환경은 무시 */ } };
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.structures) state = Object.assign(state, s); } catch (e) { /* 깨진 저장값 무시 */ } };
  const fac = (k) => data.facilities.find((f) => f.key === k);
  const cur = () => state.structures.find((s) => s.id === state.active);

  function renderPicker() {
    const g = $('facGrid'); g.replaceChildren();
    [...data.facilities].sort((a, b) => (b.registered - a.registered) || a.num.localeCompare(b.num)).forEach((f) => g.append(h('button', { class: (pickFac === f.key ? 'on ' : '') + (f.registered ? '' : 'off'), onclick: () => { pickFac = f.key; pickStruct = null; renderPicker(); } },
      f.label, f.registered ? '' : h('small', {}, '기준 미등록'))));
    const sb = $('structBox'), nb = $('nameBox');
    sb.hidden = !pickFac; nb.hidden = true;
    if (!pickFac) return;
    const f = fac(pickFac);
    $('structTitle').textContent = f.label + ' — 구조형식 선택';
    const sg = $('structGrid'); sg.replaceChildren();
    if (!f.registered) { sg.append(h('p', { class: 'muted' }, f.note || '기준 미등록')); return; }
    f.structs.forEach((s) => sg.append(h('button', { class: (pickStruct === s.key ? 'on ' : '') + (s.registered === false ? 'off' : ''), onclick: () => { pickStruct = s.key; renderPicker(); } },
      s.label, s.registered === false ? h('small', {}, '기준 미등록') : '')));
    nb.hidden = !pickStruct;
    // 과업 시설물 이름을 눌러 바로 채우기(이미 추가한 이름은 뺌)
    const ch = $('nameChips'); ch.replaceChildren();
    const names = W ? W.facNames(PICK.job).filter((n) => !state.structures.some((s) => s.name === n)) : [];
    ch.hidden = !pickStruct || !names.length;
    if (names.length) ch.append(h('span', { class: 'muted small' }, '과업 시설물: '), ...names.map((n) => h('button', { type: 'button', onclick: () => { $('newName').value = n; } }, n)));
  }

  function addStructure() {
    if (!pickFac || !pickStruct) return; // 시설물·구조형식을 고르기 전에는 추가하지 않음
    const f = fac(pickFac); const name = $('newName').value.trim() || (f.label + ' ' + (state.structures.length + 1));
    const lv = PICK.job && PICK.job.kind === 'diagnosis' ? '진단' : '점검'; // 과업이 정밀안전진단이면 진단으로 시작
    const s = { id: 's' + Date.now(), name, facility: pickFac, struct: pickStruct, level: lv, inputs: {}, choices: {}, over: {} };
    (f.inputs || []).forEach((i) => { if (i.type === 'bool') s.inputs[i.key] = i.default === true; else if (i.type === 'select' && !i.optional) s.inputs[i.key] = i.default !== undefined ? i.default : (i.options[0].v ?? i.options[0]); });
    if (pickFac === '교량') s.inputs.girder_type = '플레이트거더';
    state.structures.push(s); state.active = s.id; $('newName').value = ''; save(); renderPicker(); renderTabs(); renderDetail();
  }

  function renderTabs() {
    const t = $('tabs'); t.replaceChildren();
    state.structures.forEach((s) => t.append(h('button', { class: s.id === state.active ? 'on' : '', onclick: () => { state.active = s.id; save(); renderTabs(); renderDetail(); } }, s.name)));
    $('empty').hidden = state.structures.length > 0;
  }

  function renderDetail() {
    const box = $('detail'); const s = cur(); box.replaceChildren(); lastIds = '';
    if (!s) { box.hidden = true; return; }
    box.hidden = false;
    const f = fac(s.facility); const sd = f.structs.find((x) => x.key === s.struct);
    box.append(h('h2', {}, `${s.name} `, h('span', { class: 'tag' }, f.label + ' · ' + (sd ? sd.label : s.struct))));
    box.append(h('div', { class: 'seg' }, ['점검', '진단'].map((lv) => h('button', { class: s.level === lv ? 'on' : '', onclick: () => { s.level = lv; save(); renderDetail(); } }, '정밀안전' + lv))));
    if (sd && sd.registered === false) { box.append(h('p', {}, h('span', { class: 'badge' }, '기준 미등록'), ' 이 구조형식은 아직 표를 정리하지 못했습니다.')); box.append(delBtn(s)); return; }
    const fields = h('div', { class: 'fields' });
    (f.inputs || []).forEach((i) => {
      if (i.showWhen && !Object.keys(i.showWhen).every((k) => (s.inputs[k] === undefined ? (f.inputs.find((x) => x.key === k) || {}).default : s.inputs[k]) === i.showWhen[k])) return;
      if (i.key === 'girder_type' && s.struct !== '강합성교') return;
      if (i.key === 'girders' && s.struct !== '강합성교') return;
      let el;
      if (i.type === 'bool') el = h('input', { type: 'checkbox', checked: s.inputs[i.key] === undefined ? i.default === true : !!s.inputs[i.key], onchange: (e) => { s.inputs[i.key] = e.target.checked; save(); if (i.key === 'adj_on') renderDetail(); else refresh(false); } });
      else if (i.type === 'select') el = h('select', { onchange: (e) => { s.inputs[i.key] = e.target.value; save(); refresh(false); } }, i.options.map((o) => { const ov = o.v === undefined ? o : o.v; const cv = s.inputs[i.key] === undefined ? i.default : s.inputs[i.key]; return h('option', { value: ov, selected: cv === ov }, o.l || o); }));
      else el = h('input', { type: 'number', inputmode: 'decimal', min: '0', value: s.inputs[i.key] ?? '', oninput: (e) => { s.inputs[i.key] = e.target.value === '' ? undefined : Number(e.target.value); save(); refresh(true); }, onchange: () => refresh(false) });
      fields.append(h('label', {}, i.label + (i.optional && i.type !== 'select' ? ' (해당 시)' : ''), i.type === 'bool' ? h('div', {}, el) : el, i.hint ? h('div', { class: 'small muted' }, i.hint) : ''));
    });
    box.append(fields);
    (sd.choices || []).forEach((c) => {
      box.append(h('div', { class: 'choice' }, h('b', {}, '점검자 선택 · ' + c.label),
        c.options.map((o) => h('label', {}, h('input', { type: 'radio', name: s.id + c.key, checked: s.choices[c.key] === o.v, onchange: () => { s.choices[c.key] = o.v; save(); refresh(false); } }), o.label)),
        h('div', { class: 'small muted' }, c.note)));
    });
    box.append(h('div', { id: 'fig', class: 'fig' }));
    box.append(h('div', { id: 'res' }));
    box.append(h('div', { id: 'sum' }));
    box.append(delBtn(s));
    refresh(false);
  }
  const delBtn = (s) => h('button', { class: 'ghost', style: 'margin-top:10px', onclick: () => { if (!confirm(`‘${s.name}’을(를) 목록에서 지울까요?`)) return; state.structures = state.structures.filter((x) => x.id !== s.id); state.active = state.structures.length ? state.structures[0].id : null; save(); renderTabs(); renderDetail(); } }, '이 구조물 지우기');

  const SRCS = [['guide', '세부지침'], ['task', '과업지시서'], ['plan', '수행계획서'], ['bill', '설계내역서']];
  let lastRes = null;
  const guideOf = (id) => { const x = lastRes && lastRes.rows.find((q) => q.id === id); return x ? x.guide : null; };
  const open = {};   // 항목별로 지금 펼친 근거 (화면 상태)
  const expanded = {};   // 항목별로 입력창을 열었는지 (화면 상태)
  const hasVal = (o, k) => o[k] !== undefined && o[k] !== null && o[k] !== '';

  function refresh() {
    const s = cur(); if (!s || !$('res')) return;
    const res = NDE.compute(data, s, state.settings);
    lastRes = res;
    const ids = res.rows.map((r) => r.id).join(',');
    if (ids === lastIds) { paint(res); return; }   // 줄 구성이 같으면 화면을 다시 만들지 않음(입력 중 포커스 유지)
    lastIds = ids; const box = $('res'); box.replaceChildren();
    if (!res.rows.length) { box.append(h('p', { class: 'muted' }, '이 조건에 해당하는 기준이 없습니다.')); }
    const sel = res.rows.filter((r) => r.task === '선택').length;
    box.append(h('h3', {}, `시험 항목 ${res.rows.length}건 `, sel ? h('span', { class: 'tag sel' }, `선택과업 ${sel}건`) : '', h('span', { class: 'tag need', id: 'needcnt' })));
    if (res.rows.length) box.append(h('p', { class: 'muted small mxhint' }, '칸을 누르면 수량 입력과 근거 자료(세부지침·과업지시서·수행계획서·설계내역서)가 열립니다.'));
    const built = {};
    res.rows.forEach((r) => {
      const o = s.over[r.id] || (s.over[r.id] = {});
      const inp = (k) => h('input', { type: 'number', inputmode: 'decimal', min: '0', placeholder: '없음', value: o[k] ?? '', oninput: (e) => { o[k] = e.target.value === '' ? undefined : Number(e.target.value); save(); refresh(); } });
      const lab = (k, t) => h('button', { class: 'srcbtn', 'data-src': k, 'data-row': r.id, onclick: () => { if (!(k === 'guide' ? guideOf(r.id) !== null : hasVal(o, k))) return; open[r.id] = open[r.id] === k ? null : k; refresh(); } }, t);
      const note = (k) => h('div', { class: 'bsec', 'data-bsec': r.id + k, hidden: true },
        h('div', { class: 'bt' }, `${NDE.SRC[k]} 수량 `, h('b', { 'data-bval': r.id + k })),
        h('label', {}, '근거 (문서명·쪽·항목)', h('textarea', { rows: '2', placeholder: `예: ${NDE.SRC[k]} p.12 비파괴시험 항목`, oninput: (e) => { o[k + 'Note'] = e.target.value; save(); } }, o[k + 'Note'] || '')));
      built[r.id] = (h('div', { class: 'item', 'data-id': r.id, hidden: true },
        h('div', { class: 'top' },
          h('div', {}, h('span', { class: 'name' }, r.test), h('span', { class: 'tag ' + (r.task === '선택' ? 'sel' : '') }, r.task + '과업'), h('div', { class: 'part' }, r.part)),
          h('div', { class: 'final', 'data-final': r.id })),
        h('div', { class: 'srcs' },
          h('div', {}, lab('guide', '세부지침'), h('b', { 'data-guide': r.id, class: 'gv', onclick: () => { if (guideOf(r.id) !== null) { open[r.id] = open[r.id] === 'guide' ? null : 'guide'; refresh(); } } })),
          h('div', {}, lab('task', '과업지시서'), inp('task')), h('div', {}, lab('plan', '수행계획서'), inp('plan')), h('div', {}, lab('bill', '설계내역서'), inp('bill'))),
        h('div', { class: 'basis', 'data-basis': r.id },
          h('div', { class: 'bsec', 'data-bsec': r.id + 'guide', hidden: true },
            h('div', { class: 'bt' }, '세부지침 수량 ', h('b', { 'data-bval': r.id + 'guide' })),
            h('p', { 'data-expr': r.id }),
            h('p', {}, `${r.cite.file} / ${r.cite.table} / ${NDE.pageText(r.cite)}`),
            h('p', {}, '지침 원문: ' + r.cite.quotes.join(' ; ')),
            h('p', { 'data-notes': r.id })),
          note('task'), note('plan'), note('bill'))));
    });
    // 시험별 한 줄(상부·하부·전체 칸) + 칸을 누르면 아래에 입력창이 열림
    const groups = []; res.rows.forEach((r) => { let g = groups.find((x) => x.test === r.test); if (!g) groups.push(g = { test: r.test, rows: [] }); g.rows.push(r); });
    groups.forEach((g) => {
      const kinds = [...new Set(g.rows.map((r) => r.task))];
      box.append(h('div', { class: 'mxrow' },
        h('div', { class: 'mxname' }, h('b', {}, g.test), h('span', { class: 'tag ' + (kinds[0] === '선택' ? 'sel' : '') }, kinds[0] + '과업')),
        h('div', { class: 'cells' }, g.rows.map((r) => h('button', { class: 'cell', 'data-cell': r.id, onclick: () => { expanded[r.id] = !expanded[r.id]; paint(lastRes); } },
          h('small', {}, r.part.replace(/\(.*$/, '').trim()), h('b', { 'data-cv': r.id }))))));
      g.rows.forEach((r) => box.append(built[r.id]));
    });
    paint(res);
  }

  function paint(res) {
    const s = cur();
    res.rows.forEach((r) => {
      const f = document.querySelector(`[data-final="${r.id}"]`); if (!f) return;
      const o = s.over[r.id] || {};
      f.className = 'final' + (r.final === null ? ' none' : '');
      f.replaceChildren(r.final === null ? (r.need.length ? '입력 필요: ' + r.need.join(', ') : '수량 입력 필요') : String(r.final),
        r.final === null ? '' : h('small', {}, r.finalSrc.join(' · ')));
      const cv = document.querySelector(`[data-cv="${r.id}"]`), cb = document.querySelector(`[data-cell="${r.id}"]`);
      if (cv) { cv.textContent = r.final === null ? '입력 필요' : String(r.final); cb.classList.toggle('need', r.final === null); cb.classList.toggle('on', !!expanded[r.id]); }
      const itm = document.querySelector(`.item[data-id="${r.id}"]`); if (itm) itm.hidden = !expanded[r.id];
      const gv = document.querySelector(`[data-guide="${r.id}"]`); gv.textContent = r.guide === null ? '—' : r.guide;
      gv.classList.toggle('tap', r.guide !== null);
      document.querySelector(`[data-notes="${r.id}"]`).textContent = r.notes.length ? '비고: ' + r.notes.join(' ') : '';
      document.querySelector(`[data-expr="${r.id}"]`).textContent = '산식: ' + r.expr + (r.guide === null ? '' : ' = ' + r.guide);
      // 근거 펼침: 자료가 있는 것만 누를 수 있고, 값이 지워지면 닫힘
      const have = { guide: r.guide !== null, task: hasVal(o, 'task'), plan: hasVal(o, 'plan'), bill: hasVal(o, 'bill') };
      if (open[r.id] && !have[open[r.id]]) open[r.id] = null;
      SRCS.forEach(([k]) => {
        const sec = document.querySelector(`[data-bsec="${r.id}${k}"]`); if (sec) sec.hidden = open[r.id] !== k;
        const bv = document.querySelector(`[data-bval="${r.id}${k}"]`); if (bv) bv.textContent = k === 'guide' ? r.guide : o[k];
        const btn = document.querySelector(`[data-row="${r.id}"][data-src="${k}"]`);
        if (btn) { btn.classList.toggle('on', open[r.id] === k); btn.classList.toggle('dim', !have[k]); btn.textContent = NDE.SRC[k] + (have[k] ? (open[r.id] === k ? ' ▴' : ' ▾') : ''); }
      });
    });
    const nc = $('needcnt'); if (nc) { const n = res.rows.filter((r) => r.final === null).length; nc.textContent = n ? `입력 필요 ${n}건` : ''; nc.hidden = !n; }
    const sum = $('sum'); sum.replaceChildren();
    drawFigure(res);
    if (!res.totals.length) return;
    sum.append(h('h3', {}, '시험 종류별 합계'));
    sum.append(h('table', { class: 'sum' }, h('tr', {}, h('th', {}, '시험'), h('th', {}, '구분'), h('th', {}, '합계')),
      res.totals.map((t) => h('tr', {}, h('td', {}, t.test), h('td', {}, t.task), h('td', {}, t.total === null ? '입력 필요' : t.total)))));
  }

  /* ---------- 교량 개략도: 상부구조·하부구조 수량 ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, text) { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (text !== undefined) e.textContent = text; return e; }
  const SHORT = { '반발경도시험': '반발경도', '초음파 전달속도시험': '초음파', '철근탐사시험': '철근탐사', '탄산화 깊이 측정': '탄산화', '염화물함유량시험': '염화물', '염화물 함유량시험': '염화물', '균열깊이 조사': '균열깊이', '강재용접부 초음파탐상시험': '용접부UT', '코어채취': '코어', '철근부식도시험': '철근부식도' };
  function lines(items, max) { // 칩 글자를 폭에 맞게 줄바꿈
    const out = []; let cur = '';
    items.forEach((t) => { const nx = cur ? cur + '  ·  ' + t : t; if (nx.length > max && cur) { out.push(cur); cur = t; } else cur = nx; });
    if (cur) out.push(cur); return out;
  }
  function drawFigure(res) {
    const box = $('fig'); if (!box) return; box.replaceChildren();
    const s = cur(); if (!s || s.facility !== '교량' || !res.registered) return;
    const group = (pat) => res.rows.filter((r) => pat(r.part) && r.task === '기본');
    const val = (r) => (r.final === null ? '—' : r.final);
    const isUp = (p) => p.startsWith('상부구조'), isLo = (p) => p.startsWith('하부구조');
    const up = group(isUp), lo = group(isLo), all = group((p) => !isUp(p) && !isLo(p));
    const chips = (rows) => rows.map((r) => `${SHORT[r.test] || r.test} ${val(r)}`);
    const n = Math.min(Math.max(parseInt(s.inputs.spans) || 3, 1), 8);
    const W = 360, x0 = 40, x1 = 320, sw = (x1 - x0) / n;
    const upL = lines(chips(up), 34), loL = lines(chips(lo), 34), alL = lines(chips(all), 40);
    let y = 8; const parts = [];
    const topH = 22 + upL.length * 15; const deckY = y + topH + 26;
    const gY = deckY + 78;                              // 지반선
    const loY = gY + 36, loH = 22 + loL.length * 15;
    const alY = loY + loH + 10, alH = 22 + alL.length * 15;
    const H = alY + alH + 36;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': '교량 개략도' });
    const UP = '#1f5fbf', LO = '#c26a00';
    // 상부 박스
    svg.append(sv('rect', { x: 8, y, width: W - 16, height: topH, rx: 8, fill: '#e8f0fd', stroke: UP }));
    svg.append(sv('text', { x: 16, y: y + 16, 'font-size': 12, 'font-weight': 700, fill: UP }, '상부구조 (바닥판·거더)'));
    upL.forEach((t, i) => svg.append(sv('text', { x: 16, y: y + 33 + i * 15, 'font-size': 12, fill: '#1d2430' }, t)));
    if (!upL.length) svg.append(sv('text', { x: 16, y: y + 33, 'font-size': 12, fill: '#6b7585' }, '해당 기준 없음'));
    // 지반
    svg.append(sv('rect', { x: 0, y: gY, width: W, height: 14, fill: '#e3dccb' }));
    svg.append(sv('line', { x1: 0, y1: gY, x2: W, y2: gY, stroke: '#8a7f68', 'stroke-width': 1.5 }));
    // 하부구조: 교대·교각
    const pos = []; for (let i = 0; i <= n; i++) pos.push(x0 + i * sw);
    pos.forEach((px, i) => {
      const ab = i === 0 || i === n; const w = ab ? 16 : 12;
      svg.append(sv('rect', { x: px - w / 2, y: deckY + 24, width: w, height: gY - deckY - 24, fill: '#f6dfc2', stroke: LO, 'stroke-width': 1.5 }));
      svg.append(sv('rect', { x: px - w / 2 - 6, y: gY - 5, width: w + 12, height: 9, fill: '#f0cf9f', stroke: LO }));
      svg.append(sv('text', { x: px, y: gY + 26, 'font-size': 10, 'text-anchor': 'middle', fill: LO }, ab ? (i === 0 ? 'A1' : 'A2') : 'P' + i));
    });
    // 거더·바닥판
    svg.append(sv('rect', { x: x0 - 8, y: deckY + 8, width: x1 - x0 + 16, height: 16, fill: '#b9d0f5', stroke: UP }));
    svg.append(sv('rect', { x: x0 - 8, y: deckY, width: x1 - x0 + 16, height: 8, fill: UP }));
    for (let i = 0; i < n; i++) svg.append(sv('text', { x: x0 + i * sw + sw / 2, y: deckY + 20, 'font-size': 9, 'text-anchor': 'middle', fill: '#14233b' }, (i + 1) + '경간'));
    // 점: 반발경도 개소 (위치는 예시)
    const upRB = up.find((r) => r.test === '반발경도시험'), loRB = lo.find((r) => r.test === '반발경도시험');
    const kU = upRB && upRB.final ? upRB.final : 0;
    for (let i = 0; i < Math.min(kU, 40); i++) svg.append(sv('circle', { cx: x0 - 4 + (x1 - x0 + 8) * ((i + 0.5) / Math.min(kU, 40)), cy: deckY - 6, r: 3, fill: UP }));
    if (kU > 40) svg.append(sv('text', { x: x1 + 10, y: deckY - 3, 'font-size': 9, fill: UP }, '+' + (kU - 40)));
    const kL = loRB && loRB.final ? loRB.final : 0; const cnt = pos.map(() => 0);
    for (let i = 0; i < kL; i++) cnt[i % pos.length]++;
    pos.forEach((px, i) => { for (let j = 0; j < Math.min(cnt[i], 5); j++) svg.append(sv('circle', { cx: px, cy: gY - 12 - j * 9, r: 3, fill: LO }));
      if (cnt[i] > 5) svg.append(sv('text', { x: px + 9, y: gY - 14, 'font-size': 9, fill: LO }, '×' + cnt[i])); });
    // 하부 박스
    svg.append(sv('rect', { x: 8, y: loY, width: W - 16, height: loH, rx: 8, fill: '#fff4e4', stroke: LO }));
    svg.append(sv('text', { x: 16, y: loY + 16, 'font-size': 12, 'font-weight': 700, fill: LO }, '하부구조 (교대·교각)'));
    loL.forEach((t, i) => svg.append(sv('text', { x: 16, y: loY + 33 + i * 15, 'font-size': 12, fill: '#1d2430' }, t)));
    if (!loL.length) svg.append(sv('text', { x: 16, y: loY + 33, 'font-size': 12, fill: '#6b7585' }, '해당 기준 없음'));
    if (alL.length) {
      svg.append(sv('rect', { x: 8, y: alY, width: W - 16, height: alH, rx: 8, fill: '#f1f3f6', stroke: '#8a94a6' }));
      svg.append(sv('text', { x: 16, y: alY + 16, 'font-size': 12, 'font-weight': 700, fill: '#4a566b' }, '교량 전체'));
      alL.forEach((t, i) => svg.append(sv('text', { x: 16, y: alY + 33 + i * 15, 'font-size': 12, fill: '#1d2430' }, t)));
    }
    svg.append(sv('text', { x: 8, y: H - 20, 'font-size': 9.5, fill: '#6b7585' }, '● 반발경도 개소 (점 위치는 개략 예시, 실제 위치는 현장에서 결정)'));
    svg.append(sv('text', { x: 8, y: H - 7, 'font-size': 9.5, fill: '#6b7585' }, '숫자는 최종 채택 수량(4개 자료 중 최대), — 는 입력 필요'));
    box.append(h('h3', {}, '교량 개략도'), svg);
  }

  function exportXlsx() {
    if (!state.structures.length) { alert('구조물을 먼저 추가하세요.'); return; }
    const sheets = NDE.toSheets(data, state, NDE.compute);
    const bytes = FieldLib.xlsx(sheets);
    const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), download: (state.name || '비파괴수량산출') + '.xlsx' });
    document.body.append(a); a.click(); a.remove();
  }

  // 과업 고르기 + 과업을 고르기 전에 만든 목록을 이 과업으로 옮기기
  function jobBox() {
    const sel = $('jobSel'); if (!sel) return;
    sel.append(h('option', { value: '' }, '과업 없음 (예전 목록)'));
    PICK.jobs.filter((j) => j.kind !== 'periodic' || j.id === PICK.id).forEach((j) => sel.append(h('option', { value: j.id }, j.name || '이름 없는 과업')));
    sel.value = PICK.id;
    sel.onchange = () => { location.search = '?job=' + encodeURIComponent(sel.value); };
    const mv = $('moveBox'); mv.hidden = true;
    if (!PICK.id || state.structures.length) return;
    let old = null; try { old = JSON.parse(localStorage.getItem(LEGACY) || 'null'); } catch (e) { /* 무시 */ }
    if (!old || !old.structures || !old.structures.length) return;
    mv.hidden = false;
    mv.replaceChildren(h('span', {}, `과업을 고르기 전에 만든 목록이 있어요 (구조물 ${old.structures.length}개: ${old.structures.map((x) => x.name).join(', ')}). `),
      h('button', { type: 'button', class: 'primary', onclick: () => {
        try {
          if (!old.name && PICK.job) old.name = PICK.job.name;
          localStorage.setItem(KEY, JSON.stringify(old));
          const lg = localStorage.getItem(LLOG); if (lg) localStorage.setItem(LOGKEY, lg);
          localStorage.removeItem(LEGACY); localStorage.removeItem(LLOG);
        } catch (e) { /* 저장 불가 */ }
        location.reload();
      } }, '이 과업으로 옮기기'));
  }

  async function init() {
    load();
    try { data = await (await fetch('rules/2026.json', { cache: 'no-cache' })).json(); } catch (e) { document.body.prepend(h('p', { class: 'badge' }, '기준 파일을 불러오지 못했습니다.')); return; }
    $('edition').textContent = `기준: ${data.label} (규칙 ${data.rules.length}건 · ${data.built})`;
    if (!state.name) {
      if (PICK.job && PICK.job.name) { state.name = PICK.job.name; save(); }
      else { try { const st = JSON.parse(localStorage.getItem('site.v1')) || {}; if (st.name) { state.name = st.name; save(); } } catch (e) { /* 오늘 현장 없음 */ } }
    }
    jobBox();
    $('projName').value = state.name || ''; $('addRound').value = state.settings.add_rounding || 'ceil';
    $('projName').oninput = (e) => { state.name = e.target.value; save(); };
    $('addRound').onchange = (e) => { state.settings.add_rounding = e.target.value; save(); refresh(false); };
    $('addBtn').onclick = addStructure; $('xlsxBtn').onclick = exportXlsx;
    $('resetBtn').onclick = () => { if (confirm('입력한 구조물과 수량을 모두 지울까요?')) { state.structures = []; state.active = null; save(); renderTabs(); renderDetail(); } };
    renderPicker(); renderTabs(); renderDetail();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  }
  init();
})();
