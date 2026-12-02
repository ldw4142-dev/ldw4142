(function () {
  const KEY = 'nde-project-v1';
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
  }

  function addStructure() {
    const f = fac(pickFac); const name = $('newName').value.trim() || (f.label + ' ' + (state.structures.length + 1));
    const s = { id: 's' + Date.now(), name, facility: pickFac, struct: pickStruct, level: '점검', inputs: {}, choices: {}, over: {} };
    (f.inputs || []).forEach((i) => { if (i.type === 'bool') s.inputs[i.key] = false; else if (i.type === 'select' && !i.optional) s.inputs[i.key] = i.options[0]; });
    if (pickFac === '교량') s.inputs.girder_type = '플레이트거더';
    state.structures.push(s); state.active = s.id; $('newName').value = ''; save(); renderTabs(); renderDetail();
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
      if (i.key === 'girder_type' && s.struct !== '강합성교') return;
      if (i.key === 'girders' && s.struct !== '강합성교') return;
      let el;
      if (i.type === 'bool') el = h('input', { type: 'checkbox', checked: !!s.inputs[i.key], onchange: (e) => { s.inputs[i.key] = e.target.checked; save(); refresh(false); } });
      else if (i.type === 'select') el = h('select', { onchange: (e) => { s.inputs[i.key] = e.target.value; save(); refresh(false); } }, i.options.map((o) => h('option', { value: o, selected: s.inputs[i.key] === o }, o)));
      else el = h('input', { type: 'number', inputmode: 'decimal', min: '0', value: s.inputs[i.key] ?? '', oninput: (e) => { s.inputs[i.key] = e.target.value === '' ? undefined : Number(e.target.value); save(); refresh(true); }, onchange: () => refresh(false) });
      fields.append(h('label', {}, i.label + (i.optional && i.type !== 'select' ? ' (해당 시)' : ''), i.type === 'bool' ? h('div', {}, el) : el));
    });
    box.append(fields);
    (sd.choices || []).forEach((c) => {
      box.append(h('div', { class: 'choice' }, h('b', {}, '점검자 선택 · ' + c.label),
        c.options.map((o) => h('label', {}, h('input', { type: 'radio', name: s.id + c.key, checked: s.choices[c.key] === o.v, onchange: () => { s.choices[c.key] = o.v; save(); refresh(false); } }), o.label)),
        h('div', { class: 'small muted' }, c.note)));
    });
    box.append(h('div', { id: 'res' }));
    box.append(h('div', { id: 'sum' }));
    box.append(delBtn(s));
    refresh(false);
  }
  const delBtn = (s) => h('button', { class: 'ghost', style: 'margin-top:10px', onclick: () => { if (!confirm(`‘${s.name}’을(를) 목록에서 지울까요?`)) return; state.structures = state.structures.filter((x) => x.id !== s.id); state.active = state.structures.length ? state.structures[0].id : null; save(); renderTabs(); renderDetail(); } }, '이 구조물 지우기');

  function refresh() {
    const s = cur(); if (!s || !$('res')) return;
    const res = NDE.compute(data, s, state.settings);
    const ids = res.rows.map((r) => r.id).join(',');
    if (ids === lastIds) { paint(res); return; }   // 줄 구성이 같으면 화면을 다시 만들지 않음(입력 중 포커스 유지)
    lastIds = ids; const box = $('res'); box.replaceChildren();
    if (!res.rows.length) { box.append(h('p', { class: 'muted' }, '이 조건에 해당하는 기준이 없습니다.')); }
    const sel = res.rows.filter((r) => r.task === '선택').length;
    box.append(h('h3', {}, `시험 항목 ${res.rows.length}건 `, sel ? h('span', { class: 'tag sel' }, `선택과업 ${sel}건`) : ''));
    res.rows.forEach((r) => {
      const o = s.over[r.id] || (s.over[r.id] = {});
      const inp = (k) => h('input', { type: 'number', inputmode: 'decimal', min: '0', placeholder: '없음', value: o[k] ?? '', oninput: (e) => { o[k] = e.target.value === '' ? undefined : Number(e.target.value); save(); refresh(true); } });
      box.append(h('div', { class: 'item', 'data-id': r.id },
        h('div', { class: 'top' },
          h('div', {}, h('span', { class: 'name' }, r.test), h('span', { class: 'tag ' + (r.task === '선택' ? 'sel' : '') }, r.task + '과업'), h('div', { class: 'part' }, r.part)),
          h('div', { class: 'final', 'data-final': r.id })),
        h('div', { class: 'srcs' },
          h('div', {}, h('span', {}, '세부지침'), h('b', { 'data-guide': r.id })),
          h('div', {}, h('span', {}, '과업지시서'), inp('task')), h('div', {}, h('span', {}, '수행계획서'), inp('plan')), h('div', {}, h('span', {}, '설계내역서'), inp('bill'))),
        h('details', {}, h('summary', {}, '근거·산식'),
          h('p', { 'data-expr': r.id }),
          h('p', {}, `${r.cite.file} / ${r.cite.table} / ${NDE.pageText(r.cite)}`),
          h('p', {}, '지침 원문: ' + r.cite.quotes.join(' ; ')),
          h('p', { 'data-notes': r.id }))));
    });
    paint(res);
  }

  function paint(res) {
    res.rows.forEach((r) => {
      const f = document.querySelector(`[data-final="${r.id}"]`); if (!f) return;
      f.className = 'final' + (r.final === null ? ' none' : '');
      f.replaceChildren(r.final === null ? (r.need.length ? '입력 필요: ' + r.need.join(', ') : '수량 입력 필요') : String(r.final),
        r.final === null ? '' : h('small', {}, r.finalSrc.join(' · ')));
      document.querySelector(`[data-guide="${r.id}"]`).textContent = r.guide === null ? '—' : r.guide;
      document.querySelector(`[data-notes="${r.id}"]`).textContent = r.notes.length ? '비고: ' + r.notes.join(' ') : '';
      document.querySelector(`[data-expr="${r.id}"]`).textContent = '산식: ' + r.expr + (r.guide === null ? '' : ' = ' + r.guide);
    });
    const sum = $('sum'); sum.replaceChildren();
    if (!res.totals.length) return;
    sum.append(h('h3', {}, '시험 종류별 합계'));
    sum.append(h('table', { class: 'sum' }, h('tr', {}, h('th', {}, '시험'), h('th', {}, '구분'), h('th', {}, '합계')),
      res.totals.map((t) => h('tr', {}, h('td', {}, t.test), h('td', {}, t.task), h('td', {}, t.total === null ? '입력 필요' : t.total)))));
  }

  function exportXlsx() {
    if (!state.structures.length) { alert('구조물을 먼저 추가하세요.'); return; }
    const sheets = NDE.toSheets(data, state, NDE.compute);
    const bytes = FieldLib.xlsx(sheets);
    const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), download: (state.name || '비파괴수량산출') + '.xlsx' });
    document.body.append(a); a.click(); a.remove();
  }

  async function init() {
    load();
    try { data = await (await fetch('rules/2026.json', { cache: 'no-cache' })).json(); } catch (e) { document.body.prepend(h('p', { class: 'badge' }, '기준 파일을 불러오지 못했습니다.')); return; }
    $('edition').textContent = `기준: ${data.label} (규칙 ${data.rules.length}건 · ${data.built})`;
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
