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
  const R = await fetch('rules/expansion.json', { cache: 'no-cache' }).then((r) => r.json());
  const E = window.ExpEngine;
  const W = window.WBSITE && typeof window.WBSITE.pickJob === 'function' ? window.WBSITE : null;

  // ---- 과업: 주소 ?job= > 오늘 과업. 과업마다 따로 저장 ----
  const pick = W ? W.pickJob(location.search) : { id: '', jobs: [], job: null };
  let jobId = pick.id;
  const keyOf = (id) => (W ? W.jobKey('exp.v1', id) : 'exp.v1');
  const DEF = { facility: '', date: '', type: 'conc', region: 'normal', Tm: '', kmaSt: '', kmaMin: '', kmaMax: '', alpha: '', items: [] };
  let S;
  function load() {
    S = Object.assign({}, DEF, store.get(keyOf(jobId), {}));
    S.items = Array.isArray(S.items) ? S.items : [];
    const j = pick.jobs.find((x) => x.id === jobId);
    if (j) {
      const names = W.facNames(j);
      if (!S.facility && names.length) S.facility = (j.siteFac && j.siteFac.split('(')[0].trim()) || names[0];
      if (!S.date && j.siteDate) S.date = j.siteDate;
      const dl = $('facList'); dl.textContent = ''; names.forEach((n) => dl.append(h('option', { value: n })));
    }
  }
  const save = () => store.set(keyOf(jobId), S);
  const sel = $('jobSel');
  sel.append(h('option', { value: '', text: '과업 없음' }));
  pick.jobs.forEach((j) => sel.append(h('option', { value: j.id, text: j.name || '이름 없는 과업' })));
  sel.value = jobId;
  sel.addEventListener('change', () => { jobId = sel.value; load(); bindHead(); renderAll(); const u = new URL(location.href); u.searchParams.set('job', jobId); history.replaceState(null, '', u); if (W) W.jobLink('../', jobId || null); });
  if (W) W.jobLink('../', jobId || null);

  R.types.forEach((t) => $('typeSel').append(h('option', { value: t.k, text: t.label })));
  load();
  function bindHead() {
    document.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k; el.value = S[k] ?? '';
      el.oninput = el.onchange = () => { S[k] = el.value; save(); renderHead(); renderItems(); renderSum(); };
    });
  }
  bindHead();

  const chip = (st) => st === 'ok' ? h('span', { class: 'chip ok2', text: '원문 대조' }) : st === 'none' ? h('span', { class: 'chip none', text: '근거 없음' }) : st === 'user' ? h('span', { class: 'chip todo', text: '직접 입력' }) : h('span', { class: 'chip todo', text: '확인 필요' });
  const gradeEl = (g) => g ? h('span', { class: 'grade ' + (g === 'ab' ? 'a' : g), text: g === 'ab' ? 'a/b' : g }) : h('span', { class: 'muted', text: '—' });

  function renderHead() {
    const box = $('headOut'); box.textContent = '';
    $('regionNote').textContent = '예: 보통지방 ' + R.region.normalEx.join('·') + ' / 한랭지방 ' + R.region.coldEx.join('·') + ' — 연간 동해 일수로 나눔 (' + R.region.basis.split(':')[0] + ', 예시 도시 확인 필요)';
    const tr = E.tempRange(R, S.type, S.region, S.kmaMin, S.kmaMax);
    const a = E.alphaOf(R, S.type, S.alpha);
    if (tr && tr.error) { box.append(h('div', { class: 'verdict warn', text: tr.error })); return; }
    const one = (E.num(S.kmaMin) === null) !== (E.num(S.kmaMax) === null);
    box.append(h('div', { class: 'verdict' },
      h('div', null, h('b', { text: '온도 범위 ' + tr.min + ' ~ ' + tr.max + ' ℃' }), ' · ', tr.label, ' ', chip(tr.src === 'kma' ? 'user' : 'ok')),
      h('div', null, h('b', { text: '선팽창계수 ' + (a ? a.v.toExponential(1) + ' /℃' : '—') }), ' · ', a ? a.basis : '', ' ', a ? chip(a.status) : null),
      E.num(S.Tm) === null ? h('div', { class: 'small', text: '측정 온도를 넣어야 이동량을 계산합니다.' }) : null,
      one ? h('div', { class: 'small', text: '기상청 최저·최고 기온은 둘 다 넣어야 씁니다. 지금은 표 값을 씁니다.' }) : null));
  }

  // ---- 위치 카드 ----
  const FIELDS = {
    joint: [['loc', '위치', 'text', '예: A1'], ['L', '신축장 (m)', 'decimal'], ['spans', '또는 경간 합', 'text', '30+30+30'], ['Tm', '측정 온도 (℃)', 'decimal', '비우면 위 값'], ['gap', '측정 유간 (mm)', 'decimal'], ['maxGap', '제품 최대 유간 (mm)', 'decimal', '선택'], ['design', '설계기준 여유량 (mm)', 'decimal', '선택·근거 없음'], ['memo', '비고', 'text']],
    bearing: [['loc', '위치', 'text', '예: P2 G1'], ['L', '신축장 (m)', 'decimal'], ['spans', '또는 경간 합', 'text', '30+30+30'], ['Tm', '측정 온도 (℃)', 'decimal', '비우면 위 값'], ['remExp', '늘음 쪽 남은 이동 여유 (mm)', 'decimal'], ['remCon', '줄음 쪽 남은 이동 여유 (mm)', 'decimal'], ['disp', '탄성받침 수평변위 (mm)', 'decimal', '선택'], ['rubber', '받침고무 두께 (mm)', 'decimal', '선택'], ['S', '연단거리 S (mm)', 'decimal', '선택'], ['Sreq', '연단거리 기준값 (mm)', 'decimal', '원문 식으로 계산'], ['memo', '비고', 'text']]
  };
  const FLAGS = {
    joint: [['touch', '교대·이웃 경간에 맞닿음'], ['stuck', '유간 밀착으로 거동 불량'], ['wide', '유간이 넓어 통행에 지장']],
    bearing: [['fail', '받침 신축기능 불량'], ['broken', '신축기능 불량으로 본체·주변부재 파손 또는 작동불능']]
  };
  function card(it, idx) {
    const res = E.check(R, S, it);
    const c = h('div', { class: 'card' });
    const del = h('button', { class: 'danger', type: 'button', text: '삭제', 'aria-label': (it.loc || '이 위치') + ' 삭제' });
    del.onclick = () => { if (confirm((it.loc || '이 위치') + ' 카드를 지울까요?')) { S.items.splice(idx, 1); save(); renderItems(); renderSum(); } };
    c.append(h('div', { class: 'top' }, h('b', { text: (it.kind === 'bearing' ? '받침' : '신축이음') + ' · ' + (it.loc || '위치 미입력') }), gradeEl(res.final), res.ok === null ? null : h('span', { class: res.ok ? 'ok' : 'ng', text: res.ok ? 'O.K' : 'N.G' }), h('span', { style: 'flex:1' }), del));
    const f = h('div', { class: 'fields' });
    FIELDS[it.kind].forEach(([k, label, type, ph]) => {
      const i = h('input', { inputmode: type === 'decimal' ? 'decimal' : null, placeholder: ph || null }); i.value = it[k] ?? '';
      i.oninput = () => { it[k] = i.value; save(); refresh(); };
      f.append(h('label', null, label, i));
    });
    c.append(f);
    const fl = h('div');
    it.flags = it.flags || {};
    FLAGS[it.kind].forEach(([k, label]) => { const cb = h('input', { type: 'checkbox' }); cb.checked = !!it.flags[k]; cb.onchange = () => { it.flags[k] = cb.checked; save(); refresh(); }; fl.append(h('label', { class: 'ck' }, cb, label)); });
    c.append(h('div', { class: 'small muted', text: '현장에서 본 상태 (해당할 때만)' }), fl);
    const out = h('div'); c.append(out);
    function refresh() {
      const r = E.check(R, S, it); out.textContent = '';
      const top = c.querySelector('.top'); top.replaceWith(h('div', { class: 'top' }, h('b', { text: (it.kind === 'bearing' ? '받침' : '신축이음') + ' · ' + (it.loc || '위치 미입력') }), gradeEl(r.final), r.ok === null ? null : h('span', { class: r.ok ? 'ok' : 'ng', text: r.ok ? 'O.K' : 'N.G' }), h('span', { style: 'flex:1' }), del));
      if (r.mv) {
        out.append(h('p', { class: 'small', text: `이동량: 늘음 ${r.mv.exp} mm · 줄음 ${r.mv.con} mm (신축장 ${r.L} m, ${r.mv.perDeg.toFixed(2)} mm/℃, 전체 ${r.mv.total} mm)` }));
        r.mv.warn.forEach((w) => out.append(h('div', { class: 'verdict warn', text: w })));
      }
      if (r.checks.length) {
        const t = h('table', null, h('thead', null, h('tr', null, h('th', { text: '검토' }), h('th', { text: '계산' }), h('th', { text: '기준' }), h('th', { text: '' }))));
        const b = h('tbody'); r.checks.forEach((x) => b.append(h('tr', null, h('td', { text: x.name }), h('td', { class: 'n', text: x.calc }), h('td', { class: 'small', text: x.need }), h('td', { class: x.ok ? 'ok' : 'ng', text: x.ok ? 'O.K' : 'N.G' }))));
        t.append(b); out.append(t);
      }
      if (r.shear) out.append(h('p', { class: 'small', text: '탄성받침 전단변형: ' + r.shear.calc + ' → ' + r.shear.text }));
      if (r.edge) out.append(h('p', { class: 'small' }, '연단거리: ', h('span', { class: r.edge.ok === false ? 'ng' : r.edge.ok ? 'ok' : '', text: r.edge.text })));
      if (r.grade) out.append(h('p', { class: 'small' }, '가동 여유량 등급 ', gradeEl(r.grade), ' ', r.gradeText));
      r.notes.forEach((n) => out.append(h('p', { class: 'muted small', text: n })));
      renderSum();
    }
    refresh();
    return c;
  }
  function renderItems() { const box = $('items'); box.textContent = ''; if (!S.items.length) box.append(h('p', { class: 'muted small', text: '아직 위치가 없습니다. 위 버튼으로 추가하세요.' })); S.items.forEach((it, i) => box.append(card(it, i))); }
  const add = (kind) => { S.items.push({ kind, loc: '', flags: {} }); save(); renderItems(); renderSum(); const cs = $('items').querySelectorAll('.card'); const last = cs[cs.length - 1]; if (last) { last.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); const i = last.querySelector('input'); if (i) i.focus(); } };
  $('addJoint').onclick = () => add('joint');
  $('addBearing').onclick = () => add('bearing');

  // ---- 근거 ----
  function renderBasis() {
    const box = $('basisBox'); box.textContent = '';
    const line = (title, o) => box.append(h('div', { class: 'law' }, h('div', null, h('b', { text: title }), ' ', chip(o.status)), h('p', { class: 'basis', text: o.basis }), o.note ? h('p', { class: 'basis', text: o.note }) : null));
    line('이동량 식 ' + R.formula.text, R.formula);
    box.append(h('p', { class: 'basis', text: R.formula.example }));
    line(R.tempTable.title, R.tempTable);
    const t = h('table', null, h('thead', null, h('tr', null, h('th', { text: '교량' }), h('th', { class: 'n', text: '보통지방' }), h('th', { class: 'n', text: '한랭지방' }))));
    const tb = h('tbody'); R.types.forEach((x) => tb.append(h('tr', null, h('td', { text: x.label }), h('td', { class: 'n', text: x.normal[0] + ' ~ +' + x.normal[1] + '℃' }), h('td', { class: 'n', text: x.cold[0] + ' ~ +' + x.cold[1] + '℃' })))); t.append(tb); box.append(t);
    line('선팽창계수 · 강교', R.alpha.steel); line('선팽창계수 · 콘크리트교', R.alpha.concrete);
    line('측정 방법', R.measure);
    line(R.bearingGrade.title, R.bearingGrade); line(R.shear.title, R.shear);
    line(R.jointGrade.title, R.jointGrade); line('설계기준 여유량', R.designMargin);
    line(R.edge.title, R.edge);
    box.append(h('ul', null, [R.edge.how].concat(R.edge.rules).map((x) => h('li', { class: 'small', text: x }))));
    box.append(h('h3', { text: '넣지 않은 것' }), h('ul', null, R.notIn.map((x) => h('li', { class: 'small', text: x }))));
  }

  // ---- 내보내기 ----
  function table() {
    const rows = S.items.map((it) => E.row(it, E.check(R, S, it)));
    const tr = E.tempRange(R, S.type, S.region, S.kmaMin, S.kmaMax);
    const head = [['시설물', S.facility || ''], ['점검일', S.date || ''], ['교량 형식', (R.types.find((x) => x.k === S.type) || {}).label || ''], ['온도 범위', tr && !tr.error ? tr.min + '~' + tr.max + '℃ (' + tr.label + (S.kmaSt ? ', ' + S.kmaSt : '') + ')' : '']];
    const basis = [['근거', R.formula.basis], ['', R.tempTable.basis], ['', R.bearingGrade.basis], ['', R.jointGrade.basis], ['', R.edge.basis], ['확인 필요', '선팽창계수·지역 구분 예시·[표 1.22]와 신축이음 표 쪽수·최소 연단거리 식은 원문 대조가 남았습니다.']];
    return { head, rows, basis };
  }
  function renderSum() {
    const box = $('sumBox'); box.textContent = '';
    const T = table(); if (!T.rows.length) return;
    const t = h('table', null, h('thead', null, h('tr', null, ['위치', '구분', '늘음', '줄음', '검토', '연단거리', '등급'].map((x) => h('th', { text: x })))));
    const b = h('tbody'); T.rows.forEach((r) => b.append(h('tr', null, h('td', { text: r[0] }), h('td', { text: r[1] }), h('td', { class: 'n', text: r[6] ?? '' }), h('td', { class: 'n', text: r[7] ?? '' }), h('td', { class: r[9] === 'N.G' ? 'ng' : r[9] === 'O.K' ? 'ok' : '', text: r[9] }), h('td', { text: r[10] }), h('td', { text: r[11] }))));
    t.append(b); box.append(t);
  }
  const fname = () => (S.facility || '교량').replace(/[\\/:*?"<>|]/g, '_') + '_신축이음받침_이동량검토';
  $('xlsx').onclick = () => {
    const T = table(); if (!T.rows.length) { alert('위치를 먼저 추가하세요.'); return; }
    const bytes = window.FieldLib.xlsx([{ name: '이동량 검토', rows: T.head.concat([[]], [E.COLS], T.rows, [[]], T.basis) }]);
    const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), download: fname() + '.xlsx' });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  $('copy').onclick = async () => {
    const T = table(); if (!T.rows.length) { $('copyMsg').textContent = '위치를 먼저 추가하세요.'; return; }
    const text = E.tsv([E.COLS].concat(T.rows, [[]], T.basis));
    try { await navigator.clipboard.writeText(text); $('copyMsg').textContent = '복사했습니다. 한글에서 붙여 넣은 뒤 표로 바꾸면 됩니다.'; }
    catch (e) { $('copyMsg').textContent = '이 브라우저에서는 복사가 막혔습니다. 엑셀로 받아 주세요.'; }
  };

  function renderAll() { renderHead(); renderItems(); renderSum(); }
  renderBasis(); renderAll();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
