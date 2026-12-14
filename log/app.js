(function () {
  // 수량산출과 같은 과업 칸을 읽고 씀: 주소 ?job= 또는 오늘 과업. 과업 없음이면 예전 칸.
  const W = window.WBSITE;
  const PICK = W ? W.pickJob(location.search) : { id: '', jobs: [], job: null };
  const NKEY = W ? W.jobKey('nde-project-v1', PICK.id) : 'nde-project-v1', LKEY = W ? W.jobKey('nde-log-v1', PICK.id) : 'nde-log-v1';
  if (W) W.jobLink('../', PICK.id || undefined); // 과업 화면으로 돌아가는 링크
  let data = null, proj = { structures: [], settings: {} }, log = {}, active = null;
  const $ = (id) => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
    });
    kids.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  }
  const save = () => { try { localStorage.setItem(LKEY, JSON.stringify(log)); } catch (e) { /* 저장 불가 환경은 무시 */ } };
  /* 시험별 입력 칸: pos=위치만, id=철탐번호+위치, val=위치+값 */
  function kindOf(test) {
    const t = test.replace(/\s/g, '');
    if (t.startsWith('철근탐사')) return 'id';
    if (t === '탄산화깊이측정' || t === '초음파전달속도시험' || t === '초음파법시험') return 'val';
    return 'pos';
  }
  const normName = (t) => t.replace(/\s/g, '');
  const filled = (e, k) => !!((e.pos || '').trim() || (k === 'id' && (e.no || '').trim()) || (k === 'val' && String(e.val || '').trim()));
  const cur = () => proj.structures.find((s) => s.id === active);
  const rowsOf = (s) => { const r = NDE.compute(data, s, proj.settings); return r.registered ? r.rows : []; };
  const entsOf = (sid, rid) => ((log[sid] = log[sid] || {})[rid] = log[sid][rid] || []);

  function renderTabs() {
    const t = $('tabs'); t.replaceChildren();
    proj.structures.forEach((s) => t.append(h('button', { class: s.id === active ? 'on' : '', onclick: () => { active = s.id; renderTabs(); renderGroups(); } }, s.name)));
  }
  function paintSummary(s, rows) {
    let need = 0, done = 0;
    rows.forEach((r) => { if (r.final === null) return; need += r.final; done += Math.min(r.final, entsOf(s.id, r.id).filter((e) => filled(e, kindOf(r.test))).length); });
    $('sum').replaceChildren('전체 기록 ', h('b', {}, `${done} / ${need}`), ` (정밀안전${s.level})`);
  }
  function renderGroups() {
    const box = $('groups'); box.replaceChildren();
    const s = cur(); if (!s) return;
    const rows = rowsOf(s);
    rows.forEach((r) => {
      const k = kindOf(r.test), ents = entsOf(s.id, r.id);
      const slots = Math.max(r.final || 0, ents.length);
      const cnt = h('span', { class: 'cnt' });
      const list = h('div');
      const note = h('div', { class: 'note' });
      const upd = () => {
        const n = ents.filter((e) => filled(e, k)).length;
        cnt.textContent = r.final === null ? `${n}건 (수량 미정·직접 추가)` : `${n} / ${r.final}`;
        cnt.className = 'cnt' + (r.final !== null && n >= r.final ? ' done' : '');
        note.textContent = r.final !== null && n > r.final ? `산출 수량(${r.final})보다 ${n - r.final}건 많습니다.` : (ents.length > (r.final || 0) && r.final !== null ? '' : '');
        paintSummary(s, rows);
      };
      const line = (i) => {
        const e = ents[i] = ents[i] || {};
        const on = (key) => (ev) => { e[key] = ev.target.value; save(); upd(); };
        const inp = (key, ph, extra) => h('input', Object.assign({ value: e[key] || '', placeholder: ph, onchange: on(key), oninput: on(key), enterkeyhint: 'next' }, extra || {}));
        const del = h('button', { 'aria-label': '이 줄 지우기', onclick: () => { ents.splice(i, 1); save(); renderGroups(); } }, '×');
        const n = h('span', { class: 'n' }, i + 1);
        if (k === 'id') return h('div', { class: 'ent k-id' }, n, inp('no', '철탐번호'), inp('pos', '위치'), del);
        if (k === 'val') return h('div', { class: 'ent k-val' }, n, inp('pos', '위치'), inp('val', '시험값', { inputmode: 'decimal' }), del);
        return h('div', { class: 'ent k-pos' }, n, inp('pos', '위치'), del);
      };
      for (let i = 0; i < slots; i++) list.append(line(i));
      const add = h('button', { class: 'add', onclick: () => { ents[Math.max(slots, ents.length)] = {}; save(); renderGroups(); } }, '+ 한 줄 추가');
      box.append(h('div', { class: 'grp' }, h('h3', {}, h('span', {}, r.test, h('div', { class: 'part' }, `${r.part} · ${r.task}과업`)), cnt), list, add, note));
      upd();
    });
    if (!rows.length) box.append(h('p', { class: 'muted' }, '이 구조물은 기준이 등록되지 않아 기록할 항목이 없습니다.'));
  }

  function sheets() {
    const by = {}; const summ = [['구조물', '시험 종류', '부재', '과업구분', '산출 수량', '기록 수']];
    proj.structures.forEach((s) => rowsOf(s).forEach((r) => {
      const k = kindOf(r.test), ents = (log[s.id] || {})[r.id] || [];
      const done = ents.filter((e) => filled(e, k));
      summ.push([s.name, r.test, r.part, r.task + '과업', r.final === null ? '' : r.final, done.length]);
      const nm = normName(r.test).slice(0, 28);
      const sh = by[nm] = by[nm] || { name: nm, k, rows: [['구조물', '부재', '순번'].concat(k === 'id' ? ['철탐번호', '위치'] : k === 'val' ? ['위치', '시험값'] : ['위치'])] };
      done.forEach((e, i) => { const x = [s.name, r.part, i + 1]; if (k === 'id') x.push(e.no || '', e.pos || ''); else if (k === 'val') x.push(e.pos || '', e.val === undefined || e.val === '' ? '' : (isNaN(Number(e.val)) ? e.val : Number(e.val))); else x.push(e.pos || ''); sh.rows.push(x); });
    }));
    return [{ name: '요약', rows: summ }].concat(Object.values(by).map((x) => ({ name: x.name, rows: x.rows })));
  }
  function exportXlsx() {
    const bytes = FieldLib.xlsx(sheets());
    const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), download: (proj.name || '비파괴') + '_데이터정리.xlsx' });
    document.body.append(a); a.click(); a.remove();
  }

  async function init() {
    try { const p = JSON.parse(localStorage.getItem(NKEY) || 'null'); if (p && p.structures) proj = p; } catch (e) { /* 무시 */ }
    try { log = JSON.parse(localStorage.getItem(LKEY) || '{}') || {}; } catch (e) { log = {}; }
    try { data = await (await fetch('../nde/rules/2026.json', { cache: 'no-cache' })).json(); } catch (e) { document.body.prepend(h('p', { class: 'badge' }, '기준 파일을 불러오지 못했습니다.')); return; }
    const sel = $('jobSel');
    sel.append(h('option', { value: '' }, '과업 없음 (예전 목록)'));
    PICK.jobs.filter((j) => j.kind !== 'periodic' || j.id === PICK.id).forEach((j) => sel.append(h('option', { value: j.id }, j.name || '이름 없는 과업')));
    sel.value = PICK.id; sel.onchange = () => { location.search = '?job=' + encodeURIComponent(sel.value); };
    $('ndeLink').href = '../nde/' + (PICK.id ? '?job=' + encodeURIComponent(PICK.id) : '?job=');
    const has = proj.structures.length > 0;
    $('empty').hidden = has; $('top').hidden = !has; $('act').hidden = !has;
    if (!has) return;
    active = proj.structures.some((s) => s.id === proj.active) ? proj.active : proj.structures[0].id;
    $('xlsxBtn').onclick = exportXlsx;
    renderTabs(); renderGroups();
    window.__ready = true;
  }
  init();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
})();
