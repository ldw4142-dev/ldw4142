(async function () {
  if (window.WBSITE) WBSITE.jobLink('../'); // 오늘 과업으로 돌아가는 링크(site.js)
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
  const R = await fetch('rules/scope.json', { cache: 'no-cache' }).then((r) => r.json());
  const E = window.ScopeEngine;
  const KEY = 'scope.v1';
  const qs = new URLSearchParams(location.search); const q = qs.get('kind');
  const jobs = (store.get('jobs.v1', {}).jobs || []);
  let S = store.get(KEY, {}); if (!S.by) S.by = {};
  // 과업별로 따로 기록(보고서 구성 화면과 같은 방식). 과업을 고르지 않으면 예전처럼 종류별 기록.
  if (qs.get('job')) S.job = qs.get('job'); else if (q) S.job = ''; // 업무 화면에서 종류만 들고 오면 종류별 기록
  if (S.job && !jobs.some((j) => j.id === S.job)) S.job = '';
  const job = () => jobs.find((j) => j.id === S.job);
  const facOf = (j) => String(j.facilities || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).join(', ');
  if (q && R.kinds[q]) S.kind = q;
  if (job() && R.kinds[job().kind]) S.kind = job().kind;
  if (qs.get('job') && job() && facOf(job())) S.facility = facOf(job());
  if (!R.kinds[S.kind]) S.kind = 'precise-check';
  try { const st = JSON.parse(localStorage.getItem('site.v1')) || {}; if (!S.facility && st.facility) S.facility = st.facility; } catch (e) { /* 없음 */ }
  const bucket = () => (S.job ? S.job + ':' + S.kind : S.kind);
  const cur = () => (S.by[bucket()] = S.by[bucket()] || { basic: {}, opt: {}, extra: [] });
  const save = () => store.set(KEY, S);

  $('jobSel').append(h('option', { value: '', text: '고르지 않음 (종류별 기록)' }));
  jobs.filter((j) => j.kind !== 'periodic').forEach((j) => $('jobSel').append(h('option', { value: j.id, text: j.name || '이름 없는 과업' })));
  $('jobSel').value = S.job || '';
  $('jobSel').onchange = () => { S.job = $('jobSel').value; const j = job(); if (j) { if (R.kinds[j.kind]) S.kind = j.kind; if (facOf(j)) S.facility = facOf(j); } document.querySelectorAll('[data-k]').forEach((el) => { el.value = S[el.dataset.k] ?? ''; }); save(); renderAll(); };

  Object.entries(R.kinds).forEach(([k, v]) => $('kindSel').append(h('option', { value: k, text: v.label })));
  document.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.dataset.k; el.value = S[k] ?? '';
    el.addEventListener('change', () => { S[k] = el.value; save(); renderAll(); });
    el.addEventListener('input', () => { S[k] = el.value; save(); renderOut(); });
  });
  $('note').textContent = R.note;

  function renderBasic(rule, c) {
    const box = $('basicBox'); box.textContent = '';
    rule.basic.forEach((grp, gi) => {
      box.append(h('div', { class: 'grp', text: grp.g }));
      grp.items.forEach((t, ii) => {
        const k = 'b.' + gi + '.' + ii; const v = c.basic[k] = c.basic[k] || { mode: 'same', why: '' };
        const sel = h('select', { 'aria-label': t + ' 금회 내용' }, Object.entries(E.MODES).map(([m, l]) => h('option', { value: m, text: l })));
        sel.value = v.mode;
        const why = h('input', { placeholder: '축소·추가 사유 (과업지시서·수행계획서·보고서에 적을 내용)', value: v.why || '' });
        const wrap = h('label', { class: 'why' }, why); wrap.hidden = v.mode === 'same';
        sel.onchange = () => { v.mode = sel.value; wrap.hidden = v.mode === 'same'; save(); renderOut(); };
        why.oninput = () => { v.why = why.value; save(); renderOut(); };
        box.append(h('div', { class: 'it' }, h('span', { text: t }), sel, wrap));
      });
    });
  }
  function renderOpt(rule, c) {
    const box = $('optBox'); box.textContent = '';
    rule.opt.forEach((grp, gi) => {
      box.append(h('div', { class: 'grp', text: grp.g }));
      grp.items.forEach((t, ii) => {
        const k = 'o.' + gi + '.' + ii; const v = c.opt[k] = c.opt[k] || { on: false, cost: true, why: '' };
        const on = h('input', { type: 'checkbox', 'aria-label': t + ' 실시' }); on.checked = !!v.on;
        const cost = h('input', { type: 'checkbox' }); cost.checked = v.cost !== false;
        const why = h('input', { placeholder: '내용·수량 (비우면 "실시")', value: v.why || '' });
        const more = h('div', { class: 'why' }, why, h('label', { class: 'small' }, cost, ' 비용 반영')); more.hidden = !v.on;
        on.onchange = () => { v.on = on.checked; more.hidden = !v.on; save(); renderOut(); };
        cost.onchange = () => { v.cost = cost.checked; save(); renderOut(); };
        why.oninput = () => { v.why = why.value; save(); renderOut(); };
        box.append(h('div', { class: 'it' }, h('span', { text: t }), on, more));
      });
    });
  }
  function renderExtra(c) {
    const box = $('extraBox'); box.textContent = '';
    c.extra.forEach((x, i) => {
      const del = h('button', { class: 'danger', type: 'button', text: '삭제' });
      del.onclick = () => { c.extra.splice(i, 1); save(); renderExtra(c); renderOut(); };
      box.append(h('div', { class: 'it' }, h('span', { text: (x.g || '기타') + ' · ' + x.t + (x.why ? ' (사유: ' + x.why + ')' : ' (사유 없음)') }), del));
    });
  }
  let last = { rows: [] };
  function renderOut() {
    const rule = R.kinds[S.kind]; const c = cur(); last = E.build(rule, c);
    const w = $('warnBox'); w.textContent = '';
    if (last.problems.length) w.append(h('div', { class: 'verdict warn', text: '사유가 없는 항목 ' + last.problems.length + '개: ' + last.problems.map((p) => p.t.slice(0, 20)).join(', ') + '. 기본과업을 축소·추가하면 사유를 과업지시서·과업수행계획서·실시결과보고서에 적어야 합니다 (' + rule.basicCite + ').' }));
    else w.append(h('div', { class: 'verdict', text: (S.facility ? S.facility + ' ' : '') + rule.label + ': 기본과업 ' + last.count.basic + '개 중 변경 ' + last.count.changed + '개, 선택과업 ' + last.count.opt + '개, 추가 ' + last.count.extra + '개' }));
    const t = h('table', { class: 'out' }, h('thead', null, h('tr', null, E.COLS.map((c2) => h('th', { text: c2[1] })))));
    const tb = h('tbody'); last.rows.forEach((r) => tb.append(h('tr', null, E.COLS.map((c2) => h('td', { text: r[c2[0]] }))))); t.append(tb);
    const o = $('outBox'); o.textContent = ''; o.append(t);
  }
  function renderAll() {
    const rule = R.kinds[S.kind]; const c = cur();
    $('basicCite').textContent = '근거: 세부지침 ' + rule.basicCite;
    $('optCite').textContent = '근거: 세부지침 ' + rule.optCite + '. 시설물 여건에 따라 실시합니다.';
    $('formCite').textContent = '표 모양: 세부지침 ' + rule.formCite;
    $('qtyCite').textContent = R.qty.b;
    renderBasic(rule, c); renderOpt(rule, c); renderExtra(c); renderOut(); save();
  }
  $('xAdd').onclick = () => { const t = $('xT').value.trim(); if (!t) { $('msg').textContent = '과업 내용을 입력하세요.'; return; } cur().extra.push({ g: $('xG').value.trim(), t, why: $('xWhy').value.trim() }); $('xT').value = ''; $('xWhy').value = ''; save(); renderExtra(cur()); renderOut(); };
  $('copy').onclick = async () => { const s = E.toTsv(last.rows); try { await navigator.clipboard.writeText(s); $('msg').textContent = '표를 복사했습니다. 한글·엑셀 표에 붙여넣으세요.'; } catch (e) { $('msg').textContent = '복사가 막혀 있습니다. CSV 받기를 쓰세요.'; } };
  $('csv').onclick = () => { const a = h('a', { href: URL.createObjectURL(new Blob([E.toCsv(last.rows)], { type: 'text/csv' })), download: (S.facility || '과업') + '_' + R.kinds[S.kind].label + '_과업범위.csv' }); document.body.append(a); a.click(); a.remove(); };
  $('print').onclick = () => window.print();
  $('reset').onclick = () => { if (confirm(R.kinds[S.kind].label + ' 입력을 모두 지울까요?')) { S.by[bucket()] = { basic: {}, opt: {}, extra: [] }; save(); renderAll(); } };
  renderAll();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
