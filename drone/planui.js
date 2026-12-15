// ⑧ 촬영 계획, ⑨ 사진 이름 붙이기 화면. 계획·연결표는 과업별로, 카메라 값은 이 기기에 저장합니다. 서버로 보내지 않습니다.
(function () {
  'use strict';
  const P = window.DronePlan; if (!P) return;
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
  const W = window.WBSITE;
  const pj = W ? W.pickJob(location.search) : { id: '', job: null };
  const KEY = { cam: 'drone.cam.v1', plan: W ? W.jobKey('drone.plan.v1', pj.id) : 'drone.plan.v1' };
  const PDEF = { mode: 'dist', dist: '', gsd: '', front: '', side: '', crack: '', secPerPhoto: '', batMin: '', bridge: {}, surfaces: [], name: { sheet: '', span: '', member: '', start: '', order: 'name' }, links: [] };
  let C = store.get(KEY.cam, {});
  let PL = Object.assign({}, PDEF, store.get(KEY.plan, {}));
  PL.name = Object.assign({}, PDEF.name, PL.name || {}); PL.bridge = PL.bridge || {}; PL.surfaces = PL.surfaces || []; PL.links = PL.links || [];
  const save = () => store.set(KEY.plan, PL);
  $('planJob').textContent = pj.job ? `촬영 계획과 연결표는 과업 '${pj.job.name || '이름 없는 과업'}'에 저장합니다. 다음 점검 때 같은 위치를 다시 찍을 때 씁니다.` : '과업 없이 이 기기에 저장합니다. 과업 화면에서 열면 과업별로 따로 저장합니다.';
  const f = (v, d) => (v === null || v === undefined ? '-' : Number(v).toFixed(d));

  // ---- 입력 묶기 ----
  const bind = (attr, obj, after) => document.querySelectorAll(`[data-${attr}]`).forEach((el) => {
    const k = el.dataset[attr]; el.value = obj()[k] ?? (el.tagName === 'SELECT' ? el.options[0].value : '');
    const on = () => { obj()[k] = el.value; after(); };
    el.addEventListener('input', on); el.addEventListener('change', on);
  });
  bind('c', () => C, () => { store.set(KEY.cam, C); renderPlan(); });
  bind('p', () => PL, () => { save(); renderPlan(); });
  bind('b', () => PL.bridge, save);
  bind('n', () => PL.name, () => { save(); renderNames(); });

  // ---- 촬영 면 ----
  function renderSurf() {
    const box = $('surfBox'); box.textContent = '';
    if (!PL.surfaces.length) box.append(h('p', { class: 'muted small', text: '아직 면이 없습니다. 면 추가 또는 제원으로 줄 만들기를 누르세요.' }));
    PL.surfaces.forEach((s, i) => {
      const inp = (k, label, mode) => { const x = h('input', { 'data-s': k, inputmode: mode || 'decimal' }); x.value = s[k] ?? ''; x.addEventListener('input', () => { s[k] = x.value; save(); renderPlan(); }); return h('label', null, label, x); };
      const del = h('button', { class: 'ghost', type: 'button', text: '빼기' });
      del.addEventListener('click', () => { PL.surfaces.splice(i, 1); save(); renderSurf(); renderPlan(); });
      box.append(h('div', { class: 'surf', 'data-row': i }, inp('name', '면 이름', 'text'), inp('len', '길이 (m)'), inp('band', '폭 (m)'), inp('count', '개수', 'numeric'), del));
    });
  }
  $('addSurf').addEventListener('click', () => { PL.surfaces.push({ name: '', len: '', band: '', count: '1' }); save(); renderSurf(); renderPlan(); });
  $('bridgeBtn').addEventListener('click', () => {
    const rows = P.bridgeRows(PL.bridge), msg = $('bridgeMsg');
    if (!rows.length) { msg.textContent = '연장·교폭(하면), 측면 높이, 경간 수·하부 폭·높이 중 넣은 것만 줄로 만듭니다. 값을 먼저 넣으세요.'; return; }
    if (PL.surfaces.length && !confirm('지금 촬영 면 줄을 지우고 제원으로 다시 만들까요?')) return;
    PL.surfaces = rows; save(); renderSurf(); renderPlan();
    msg.textContent = rows.length + '줄을 만들었습니다. 하부구조 개수는 경간 수 + 1(교대 2 + 교각)로 넣었습니다. 실제와 다르면 고치세요.';
  });

  // ---- 계산 결과 ----
  function renderPlan() {
    document.querySelectorAll('[data-show]').forEach((el) => { el.hidden = el.dataset.show !== (PL.mode || 'dist'); });
    const r = P.plan({ cam: C, mode: PL.mode, dist: PL.dist, gsd: PL.gsd, front: PL.front, side: PL.side, secPerPhoto: PL.secPerPhoto, batMin: PL.batMin, surfaces: PL.surfaces });
    const box = $('planOut'); box.textContent = '';
    r.warn.forEach((w) => box.append(h('div', { class: 'verdict warn', text: w })));
    if (r.dist !== null || r.gsd !== null) {
      const kv = (k, v) => h('div', { class: 'kv' }, h('span', { text: k }), h('code', { text: v }));
      box.append(h('h3', { text: '한 장 기준' }),
        kv('촬영 거리', f(r.dist, 1) + ' m'), kv('1픽셀 크기', f(r.gsd, 2) + ' mm'),
        r.fp ? kv('한 장이 덮는 크기', `${f(r.fp.w, 2)} × ${f(r.fp.h, 2)} m`) : null,
        r.stepA ? kv('사진 간격', `비행 방향 ${f(r.stepA, 2)} m, 옆줄 ${f(r.stepB, 2)} m`) : null);
      const cw = P.num(PL.crack);
      if (cw && r.gsd) box.append(h('p', { class: 'small', text: `균열폭 ${cw} mm는 사진에서 약 ${f(cw / r.gsd, 2)}픽셀입니다. 몇 픽셀이면 판독되는지는 근거 없음(직접 판단).` }));
    }
    const ok = r.rows.filter((x) => x.ok);
    if (ok.length) {
      const tb = h('tbody');
      r.rows.forEach((x) => tb.append(h('tr', null, h('td', { text: x.name || '이름 없는 면' }),
        x.ok ? [h('td', { class: 'n', text: x.per }), h('td', { class: 'n', text: x.lines }), h('td', { class: 'n', text: x.n }), h('td', { class: 'n', text: x.photos })] : h('td', { colspan: 4, class: 'muted', text: '길이·폭·개수를 넣으세요' }))));
      box.append(h('div', { class: 'tw' }, h('table', null, h('thead', null, h('tr', null, h('th', { text: '면' }), h('th', { class: 'n', text: '줄당 장' }), h('th', { class: 'n', text: '줄 수' }), h('th', { class: 'n', text: '개수' }), h('th', { class: 'n', text: '장수' }))), tb)));
    }
    if (r.total !== null) {
      box.append(h('div', { class: 'card', id: 'planSum' },
        h('div', { class: 'top' }, h('b', { text: '합계' }), h('span', { class: 'big', text: r.total + '장' })),
        h('p', { text: r.minutes !== null ? `예상 촬영 시간 약 ${f(r.minutes, 0)}분` + (r.batteries !== null ? `, 배터리 ${r.batteries}개` : '') : '' }),
        h('p', { class: 'small muted', text: '이착륙·바람·재촬영 시간은 들어 있지 않습니다. 넣은 값 기준 계산입니다.' })));
    }
    if (r.need.length) box.append(h('div', { class: 'verdict', text: '계산하려면 입력하세요: ' + [...new Set(r.need)].join(', ') }));
    if (window.DroneTabs) DroneTabs.status('stPlan', r.total !== null ? r.total + '장' + (r.batteries !== null ? ` · 배터리 ${r.batteries}개` : '') : '계산 전', r.total !== null ? '촬영 계획 탭 값 기준' : '촬영 계획 탭에서 입력', '');
  }

  // ---- 사진 이름 ----
  let picked = [], cur = null;
  const spans = pj.job && pj.job.spans ? [...new Set(Object.values(pj.job.spans).flatMap((v) => String(v).split(/[,，]/).map((x) => x.trim()).filter(Boolean)))] : [];
  spans.forEach((s) => $('spanList').append(h('option', { value: s })));
  $('photoPick').addEventListener('change', (e) => { picked = [...e.target.files].map((x) => ({ name: x.name, size: x.size, time: x.lastModified })); renderNames(); });
  function ordered() { const a = picked.slice(); if (PL.name.order === 'time') a.sort((x, y) => x.time - y.time || x.name.localeCompare(y.name)); else a.sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })); return a; }
  function renderNames() {
    const box = $('nameOut'); box.textContent = ''; cur = null;
    $('addGroup').disabled = true; $('batBtn').disabled = true;
    if (!picked.length) { box.append(h('p', { class: 'muted small', text: '사진을 고르면 새 이름을 미리 보여 줍니다.' })); return; }
    const r = P.names(PL.name, ordered());
    if (r.need.length) { box.append(h('div', { class: 'verdict', text: `${picked.length}장을 골랐습니다. 이름을 만들려면 입력하세요: ` + r.need.join(', ') })); return; }
    const taken = new Set(PL.links.map((x) => x.to.toLowerCase()));
    const clash = r.list.filter((x) => taken.has(x.to.toLowerCase())).map((x) => x.to);
    const tb = h('tbody');
    r.list.slice(0, 30).forEach((x) => tb.append(h('tr', null, h('td', { text: x.from }), h('td', { text: x.to }), h('td', { class: 'small', text: x.issues.join(', ') }))));
    box.append(h('p', { class: 'small', text: `${r.list.length}장` + (r.list.length > 30 ? ' (앞 30장만 보입니다)' : '') }),
      h('div', { class: 'tw' }, h('table', null, h('thead', null, h('tr', null, h('th', { text: '원래 이름' }), h('th', { text: '새 이름' }), h('th', { text: '확인' }))), tb)));
    const bad = r.list.filter((x) => x.issues.length).length;
    if (bad) box.append(h('div', { class: 'verdict warn', text: `${bad}장은 지침의 형식·크기(공통편 7.3.1 p.53~54)에 맞지 않습니다. 확인 칸을 보세요.` }));
    if (r.dup.length || clash.length) { box.append(h('div', { class: 'verdict warn', text: '이미 같은 새 이름이 있습니다: ' + [...new Set(r.dup.concat(clash))].slice(0, 5).join(', ') + '. 시작 번호를 바꾸세요.' })); return; }
    cur = r; $('addGroup').disabled = false; $('batBtn').disabled = false;
  }
  const download = (name, text, type) => {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  const stem = () => P.clean((pj.job && pj.job.name) || document.querySelector('[data-k="facility"]')?.value || '드론');
  $('batBtn').addEventListener('click', () => { if (cur) download(`${stem()}_사진이름바꾸기_${P.clean(PL.name.sheet)}_${P.clean(PL.name.span)}_${P.clean(PL.name.member)}.bat`, P.bat(cur), 'application/octet-stream'); });
  $('addGroup').addEventListener('click', () => {
    if (!cur) return; const g = PL.name; let start = P.num(g.start); if (!start || start < 1) start = 1;
    cur.list.forEach((x, i) => PL.links.push({ sheet: P.clean(g.sheet), span: P.clean(g.span), member: P.clean(g.member), no: start + i, from: x.from, to: x.to }));
    PL.name.start = String(start + cur.list.length); document.querySelector('[data-n="start"]').value = PL.name.start;
    save(); picked = []; $('photoPick').value = ''; renderNames(); renderGroups();
  });
  function renderGroups() {
    const box = $('groupBox'); box.textContent = '';
    $('csvBtn').disabled = !PL.links.length; $('batAllBtn').disabled = !PL.links.length;
    if (!PL.links.length) { box.append(h('p', { class: 'muted small', text: '아직 더한 묶음이 없습니다.' })); return; }
    const grp = {}; PL.links.forEach((x) => { const k = [x.sheet, x.span, x.member].join('|'); (grp[k] = grp[k] || []).push(x); });
    const tb = h('tbody');
    Object.entries(grp).forEach(([k, xs]) => {
      const [sheet, span, member] = k.split('|');
      const del = h('button', { class: 'ghost', type: 'button', text: '빼기' });
      del.addEventListener('click', () => { if (!confirm(`${sheet} ${span} ${member} 묶음 ${xs.length}장을 연결표에서 뺄까요? (사진 파일은 그대로입니다)`)) return; PL.links = PL.links.filter((x) => [x.sheet, x.span, x.member].join('|') !== k); save(); renderGroups(); renderNames(); });
      tb.append(h('tr', null, h('td', { text: sheet }), h('td', { text: span }), h('td', { text: member }), h('td', { class: 'n', text: xs.length }), h('td', null, del)));
    });
    box.append(h('div', { class: 'tw' }, h('table', null, h('thead', null, h('tr', null, h('th', { text: '도면번호' }), h('th', { text: '경간' }), h('th', { text: '부재' }), h('th', { class: 'n', text: '장수' }), h('th', { text: '' }))), tb)));
  }
  const allList = () => ({ list: PL.links.map((x) => ({ from: x.from, to: x.to })) });
  $('csvBtn').addEventListener('click', () => {
    const text = P.csv(PL.links);
    download(`${stem()}_사진망도연결표.csv`, text, 'text/csv');
  });
  $('batAllBtn').addEventListener('click', () => download(`${stem()}_사진이름바꾸기_전체.bat`, P.bat(allList()), 'application/octet-stream'));

  renderSurf(); renderPlan(); renderNames(); renderGroups();
})();
