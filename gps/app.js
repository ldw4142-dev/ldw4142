(async function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v); });
    kids.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  };
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const G = await fetch('rules/gps.json', { cache: 'no-cache' }).then((r) => r.json());
  const E = window.GpsEngine;
  const KEY = { draft: 'gps.draft.v1', rows: 'gps.rows.v1' };
  const DEF = { project: '', facility: '', kind: 'wall', eqName: '', crs: '', corr: '', ant: '', memo: '', len: '', gap: '', types: Object.fromEntries(G.types.map((t) => [t.c, !!t.on])) };
  let S = Object.assign({}, DEF, store.get(KEY.draft, {}));
  S.types = Object.assign({}, DEF.types, S.types || {});
  try { const st = JSON.parse(localStorage.getItem('site.v1')) || {}; if (!S.project && st.name) S.project = st.name; if (!S.facility && st.facility) S.facility = st.facility; if ('date' in S && !S.date && st.date) S.date = st.date; } catch (e) { /* 오늘 현장 값이 없으면 그대로 */ }
  let rows = store.get(KEY.rows, []);
  const save = () => store.set(KEY.draft, S);

  G.facilities.forEach((f) => $('kindSel').append(h('option', { value: f.k, text: f.label + (f.on ? '' : ' (준비 중)') })));
  document.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.dataset.k; el.value = S[k] ?? '';
    const on = () => { S[k] = el.value; save(); render(); };
    el.addEventListener('input', on); el.addEventListener('change', on);
  });

  // ---- 그림 (개념도, 축척 없음) ----
  const SECTION = '<svg viewBox="0 0 480 330" width="100%" role="img" aria-label="옹벽 단면 개념도: 상단 전면 T, 상단 배면 R, 하단 전면 B, 중간 줄눈 M 위치" style="display:block;background:#eceff2;border:1px solid #cfd6dd;border-radius:8px"><line x1="20" y1="270" x2="460" y2="270" stroke="#5a6775" stroke-width="1.6"/><line x1="20" y1="110" x2="130" y2="110" stroke="#5a6775" stroke-width="1.6" stroke-dasharray="6 4"/><polygon points="150,270 150,110 260,110 260,270" fill="#dbe8f2" stroke="#1d5b88" stroke-width="1.6"/><line x1="150" y1="160" x2="260" y2="160" stroke="#1d5b88"/><line x1="150" y1="210" x2="260" y2="210" stroke="#1d5b88"/><line x1="260" y1="110" x2="440" y2="110" stroke="#5a6775" stroke-width="1.6"/><line x1="260" y1="125" x2="440" y2="125" stroke="#cfd6dd"/><line x1="260" y1="150" x2="440" y2="150" stroke="#cfd6dd"/><line x1="260" y1="175" x2="440" y2="175" stroke="#cfd6dd"/><text x="350" y="205" text-anchor="middle" font-size="13" fill="#5a6775">뒤채움 (배면)</text><text x="70" y="255" text-anchor="middle" font-size="13" fill="#5a6775">전면 지반</text><g fill="#1d5b88"><circle cx="150" cy="110" r="13"/><circle cx="260" cy="110" r="13"/><circle cx="150" cy="270" r="13"/><circle cx="150" cy="160" r="13"/></g><g fill="#fff" font-size="13" font-weight="500" text-anchor="middle"><text x="150" y="115">T</text><text x="260" y="115">R</text><text x="150" y="275">B</text><text x="150" y="165">M</text></g></svg>';
  const PLAN = '<svg viewBox="0 0 1040 150" width="100%" role="img" aria-label="옹벽 연장 방향 측점 배치 개념도: 시점, 일정 간격 측점, 변곡부, 종점" style="display:block;background:#eceff2;border:1px solid #cfd6dd;border-radius:8px"><line x1="40" y1="70" x2="1000" y2="70" stroke="#1d5b88" stroke-width="1.6"/><g fill="#1d5b88"><circle cx="40" cy="70" r="9"/><circle cx="240" cy="70" r="9"/><circle cx="440" cy="70" r="9"/><circle cx="640" cy="70" r="9"/><circle cx="840" cy="70" r="9"/><circle cx="1000" cy="70" r="9"/></g><g font-size="13" text-anchor="middle" fill="#18222d"><text x="40" y="110">시점 01</text><text x="240" y="110">02</text><text x="440" y="110">03</text><text x="640" y="110">04</text><text x="840" y="110">05</text><text x="1000" y="110">종점 06</text></g><g font-size="12" text-anchor="middle" fill="#5a6775"><text x="140" y="55">간격</text><text x="340" y="55">간격</text><text x="540" y="55">간격</text></g><polygon points="540,70 552,92 528,92" fill="#a87a00"/><text x="540" y="138" text-anchor="middle" font-size="12" fill="#18222d">변곡·단차부는 추가 측점</text></svg>';

  function renderGuide() {
    const box = $('guideBox'); box.textContent = '';
    const f = G.facilities.find((x) => x.k === S.kind) || G.facilities[0];
    if (!f.on) { box.append(h('div', { class: 'verdict', text: f.label + ' 측점 가이드는 준비 중입니다. 먼저 옹벽만 제공합니다.' })); return; }
    const fig = h('div', { class: 'fig' }); fig.innerHTML = SECTION; box.append(h('h3', { text: '단면 (개념도, 축척 없음)' }), fig);
    const t = h('table', null, h('thead', null, h('tr', null, h('th', { text: '코드' }), h('th', { text: '위치' }), h('th', { text: '쓰는 때' }))));
    const tb = h('tbody'); G.types.forEach((ty) => tb.append(h('tr', null, h('td', { class: 'n', text: ty.c }), h('td', { text: ty.name }), h('td', { class: 'small', text: ty.why })))); t.append(tb); box.append(t);
    const fig2 = h('div', { class: 'fig' }); fig2.innerHTML = PLAN; box.append(h('h3', { text: '연장 방향 (평면)' }), fig2);
    box.append(h('ul', null, G.rules.map((r) => h('li', { class: 'small', text: r }))));
  }

  // ---- 계획표 ----
  let plan = null;
  function renderPlan() {
    const tb = $('typeBox'); tb.textContent = '';
    G.types.forEach((ty) => {
      const cb = h('input', { type: 'checkbox', 'data-code': ty.c }); cb.checked = !!S.types[ty.c];
      cb.addEventListener('change', () => { S.types[ty.c] = cb.checked; save(); render(); });
      tb.append(h('label', { class: 'ck' }, cb, `${ty.c} ${ty.name}`));
    });
    const box = $('planBox'); box.textContent = '';
    const codes = G.types.filter((t) => S.types[t.c]).map((t) => t.c);
    plan = E.plan(S.len, S.gap, codes);
    $('toRec').disabled = !(plan && plan.rows); $('csvPlan').disabled = !(plan && plan.rows);
    if (!plan) { box.append(h('div', { class: 'verdict', text: '연장·간격을 입력하고 위치를 하나 이상 고르면 계획표가 만들어집니다. 간격은 적용 지침으로 정하세요.' })); return; }
    if (plan.error) { box.append(h('div', { class: 'verdict warn', text: plan.error })); plan = null; $('toRec').disabled = true; $('csvPlan').disabled = true; return; }
    box.append(h('p', { class: 'small', text: `지점 ${plan.points}곳 × 위치 ${codes.length}종 = 측점 ${plan.rows.length}개 (변곡·손상 위치는 기록표에서 직접 추가)` }));
    const t = h('table', null, h('thead', null, h('tr', null, h('th', { text: '측점명' }), h('th', { class: 'n', text: '누가거리(m)' }), h('th', { text: '구분' }))));
    const b = h('tbody'); plan.rows.forEach((r) => b.append(h('tr', null, h('td', { text: r.name }), h('td', { class: 'n', text: r.chain }), h('td', { text: r.label })))); t.append(b); box.append(t);
    const dl = $('stList'); dl.textContent = ''; plan.rows.forEach((r) => dl.append(h('option', { value: r.name })));
  }

  // ---- 사용 순서 ----
  function renderSteps() {
    const box = $('stepBox'); box.textContent = '';
    G.steps.forEach((s, i) => box.append(h('div', { class: 'stp' }, h('i', { text: i + 1 }), h('div', null, h('b', { text: s.t }), s.ok ? null : h('span', { class: 'chip todo', text: s.note || '확인 필요' }), h('p', { text: s.b })))));
  }

  // ---- 기록표 ----
  const COLS = [['name', '측점명'], ['state', '상태'], ['c1', '좌표①(경도·X)'], ['c2', '좌표②(위도·Y)'], ['z', '표고(m)'], ['memo', '비고']];
  function renderRows() {
    const box = $('recBox'); box.textContent = '';
    if (!rows.length) { box.append(h('p', { class: 'muted small', text: '아직 기록이 없습니다.' })); return; }
    const t = h('table', null, h('thead', null, h('tr', null, COLS.map((c) => h('th', { text: c[1] })), h('th', { text: '' }))));
    const b = h('tbody');
    rows.forEach((r) => {
      const del = h('button', { class: 'danger', type: 'button', text: '삭제', 'aria-label': r.name + ' 삭제' });
      del.addEventListener('click', () => { rows = rows.filter((x) => x.id !== r.id); store.set(KEY.rows, rows); renderRows(); });
      b.append(h('tr', null, COLS.map((c) => h('td', { class: c[0] === 'c1' || c[0] === 'c2' || c[0] === 'z' ? 'n' : '', text: r[c[0]] || '' })), h('td', null, del)));
    });
    t.append(b); box.append(h('p', { class: 'small', text: `기록 ${rows.length}건` }), t);
  }
  $('addRow').addEventListener('click', () => {
    const name = $('rName').value.trim(); if (!name) { $('rName').focus(); return; }
    rows.push({ id: 'r' + Date.now() + Math.random().toString(36).slice(2, 6), name, state: $('rState').value, c1: $('rC1').value.trim(), c2: $('rC2').value.trim(), z: $('rZ').value.trim(), memo: $('rMemo').value.trim() });
    store.set(KEY.rows, rows);
    ['rName', 'rC1', 'rC2', 'rZ', 'rMemo'].forEach((id) => { $(id).value = ''; }); $('rName').focus(); renderRows();
  });
  $('clrRec').addEventListener('click', () => { if (rows.length && confirm('기록 ' + rows.length + '건을 모두 지울까요? (CSV를 먼저 받아 두세요)')) { rows = []; store.set(KEY.rows, rows); renderRows(); } });
  $('toRec').addEventListener('click', () => {
    if (!plan) return; const have = new Set(rows.map((r) => r.name)); let n = 0;
    plan.rows.forEach((p) => { if (!have.has(p.name)) { rows.push({ id: 'p' + p.name + Date.now(), name: p.name, state: '', c1: '', c2: '', z: '', memo: p.label }); n++; } });
    store.set(KEY.rows, rows); renderRows(); $('recBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  const download = (name, text) => {
    const a = h('a', { download: name, href: URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })) }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  const stamp = () => (S.facility || S.project || 'GPS측량').replace(/[\\/:*?"<>|]/g, '_');
  $('csvRec').addEventListener('click', () => download(stamp() + '_측점기록.csv', E.toCsv(COLS, rows)));
  $('csvPlan').addEventListener('click', () => { if (plan) download(stamp() + '_측점계획.csv', E.toCsv([['name', '측점명'], ['code', '위치코드'], ['chain', '누가거리(m)'], ['label', '구분']], plan.rows)); });

  $('statusNote').textContent = G.statusNote;
  function render() { renderGuide(); renderPlan(); }
  render(); renderSteps(); renderRows();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
