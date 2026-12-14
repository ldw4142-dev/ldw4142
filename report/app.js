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
  const R = await fetch('rules/report.json', { cache: 'no-cache' }).then((r) => r.json());
  const E = window.ReportEngine;
  const KEY = 'report.v1';
  const jobs = (store.get('jobs.v1', {}).jobs || []);
  const qs = new URLSearchParams(location.search);
  let S = store.get(KEY, {}); if (!S.by) S.by = {};
  if (qs.get('kind') && R.kinds[qs.get('kind')]) S.kind = qs.get('kind');
  if (qs.get('job')) S.job = qs.get('job');
  if (S.job && !jobs.some((j) => j.id === S.job)) S.job = '';
  const job = () => jobs.find((j) => j.id === S.job);
  // 과업 시설물 줄(한 줄에 하나). 보고서는 시설물마다 따로 챙기므로 기본은 오늘 갈 시설물, 없으면 첫 줄
  const facLines = (j) => String((j && j.facilities) || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const facOf = (j) => { const L = facLines(j); return L.indexOf(j.siteFac) >= 0 ? j.siteFac : (L[0] || ''); };
  const shortName = (f) => String(f || '').split('(')[0].trim();
  // 시설물 줄에 '3종'이 적혀 있으면 제3종 체크를 맞춤('1종'·'2종'이면 해제, 종별이 없으면 그대로)
  const cls3 = (f) => { f = String(f || ''); if (/3\s*종/.test(f)) S.class3 = true; else if (/[12]\s*종/.test(f)) S.class3 = false; };
  if (job() && R.kinds[job().kind]) S.kind = job().kind;
  if (qs.get('job') && job() && facOf(job())) { S.repFac = S.facility = facOf(job()); cls3(S.repFac); }
  if (!R.kinds[S.kind]) S.kind = 'precise-check';
  try { const st = JSON.parse(localStorage.getItem('site.v1')) || {}; if (!S.facility && st.facility) S.facility = st.facility; } catch (e) { /* 없음 */ }
  // 기록은 과업별(과업을 고른 경우) 또는 보고서 종류별로 따로 둠
  // 시설물이 여럿인 과업은 시설물마다 따로(예전 과업 기록이 있으면 그걸 복사해 시작)
  const multi = () => !!(S.job && job() && facLines(job()).length > 1);
  const bucket = () => (S.job ? S.job + ':' + S.kind + (multi() && S.repFac ? ':' + shortName(S.repFac) : '') : S.kind);
  const cur = () => {
    const b = bucket(); if (!S.by[b]) { const old = multi() ? S.by[S.job + ':' + S.kind] : null; S.by[b] = old ? JSON.parse(JSON.stringify(old)) : { toc: {}, src: {} }; }
    return S.by[b];
  };
  const opt = () => ({ class3: !!S.class3 });
  const save = () => store.set(KEY, S);

  $('jobSel').append(h('option', { value: '', text: '고르지 않음 (종류별 기록)' }));
  jobs.forEach((j) => $('jobSel').append(h('option', { value: j.id, text: (j.name || '이름 없는 과업') })));
  $('jobSel').value = S.job || '';
  $('jobSel').onchange = () => { S.job = $('jobSel').value; const j = job(); if (j) { if (R.kinds[j.kind]) S.kind = j.kind; if (facOf(j)) { S.repFac = S.facility = facOf(j); cls3(S.repFac); } } $('class3').checked = !!S.class3; syncFields(); facPick(); scopeLink(); save(); renderAll(); };
  // 시설물이 여럿이면 보고서를 만들 시설물을 고름
  function facPick() {
    const box = $('facPick'); box.textContent = ''; box.hidden = !multi(); if (!multi()) return;
    const sel = h('select', { 'aria-label': '보고서를 만들 시설물' });
    facLines(job()).forEach((f) => sel.append(h('option', { value: f, text: f })));
    if (facLines(job()).indexOf(S.repFac) < 0) S.repFac = facLines(job()).indexOf(S.facility) >= 0 ? S.facility : facOf(job());
    sel.value = S.repFac;
    sel.onchange = () => { S.repFac = S.facility = sel.value; cls3(S.repFac); $('class3').checked = !!S.class3; syncFields(); save(); renderAll(); };
    box.append(h('label', null, '보고서를 만들 시설물 (시설물마다 따로 체크)', sel));
  }
  function scopeLink() { const a = $('scopeLink'); if (a) a.href = '../scope/' + (S.job ? '?job=' + encodeURIComponent(S.job) : ''); }
  facPick(); scopeLink();
  Object.entries(R.kinds).forEach(([k, v]) => $('kindSel').append(h('option', { value: k, text: v.label })));
  function syncFields() { document.querySelectorAll('[data-k]').forEach((el) => { el.value = S[el.dataset.k] ?? ''; }); }
  document.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.dataset.k;
    el.addEventListener('change', () => { S[k] = el.value; save(); renderAll(); });
    el.addEventListener('input', () => { S[k] = el.value; save(); });
  });
  syncFields();
  $('class3').checked = !!S.class3; $('class3').onchange = () => { S.class3 = $('class3').checked; save(); renderAll(); };
  $('note').textContent = R.note;

  const pct = (c) => (c.total ? Math.round(c.done * 100 / c.total) : 0);
  function grouped(list, box, row) {
    box.textContent = ''; let g = null;
    list.forEach((x) => { if (x.g !== g) { g = x.g; box.append(h('div', { class: 'grp', text: g }), h('p', { class: 'cite', text: '근거: ' + E.cite(R, x.cite) + (x.keep && R.keep.note ? ' · ' + R.keep.note : '') })); } box.append(row(x)); });
  }
  function renderToc() {
    const c = cur(); const list = E.toc(R, S.kind, opt());
    grouped(list, $('tocBox'), (x) => {
      const cb = h('input', { type: 'checkbox', 'aria-label': x.t + ' 작성' }); cb.checked = !!c.toc[x.id];
      cb.onchange = () => { if (cb.checked) c.toc[x.id] = true; else delete c.toc[x.id]; save(); count(); };
      return h('label', { class: 'it' }, cb, h('span', null, x.t, x.opt ? h('span', { class: 'chip na', text: '필요 시' }) : null, x.f ? h('div', { class: 'fd', text: 'e-보고서: ' + E.folderName(R, x.f) }) : null));
    });
  }
  function renderSrc() {
    const c = cur(); const list = E.materials(R, S.kind, opt());
    grouped(list, $('srcBox'), (x) => {
      const v = c.src[x.id] || {};
      const cb = h('input', { type: 'checkbox', 'aria-label': x.t + ' 확보' }); cb.checked = !!v.on;
      const memo = h('input', { placeholder: '파일명·위치 (예: 드라이브 ○○교/설계도면)', value: v.memo || '' });
      const put = () => { const o = { on: cb.checked, memo: memo.value.trim() }; if (o.on || o.memo) c.src[x.id] = o; else delete c.src[x.id]; save(); count(); };
      cb.onchange = put; memo.oninput = put;
      return h('div', { class: 'it' }, cb, h('span', null, x.t, x.opt ? h('span', { class: 'chip na', text: '해당 시' }) : null, h('div', { class: 'fd', text: E.folderName(R, x.f) })), h('div', { class: 'memo' }, memo));
    });
  }
  function count() {
    const c = cur();
    const a = E.count(E.toc(R, S.kind, opt()), c.toc), b = E.count(E.materials(R, S.kind, opt()), c.src);
    $('tocBar').style.width = pct(a) + '%'; $('tocCnt').textContent = '필수 항목 ' + a.total + '개 중 ' + a.done + '개 작성 (필요 시 항목 제외)';
    $('srcBar').style.width = pct(b) + '%'; $('srcCnt').textContent = '필수 자료 ' + b.total + '개 중 ' + b.done + '개 확보';
  }
  function renderSide() {
    const K = R.kinds[S.kind]; const src = R.sources[K.src];
    $('c3wrap').hidden = S.kind !== 'periodic';
    $('how').textContent = K.label + ': ' + K.how.t + ' 〔' + E.cite(R, K.how.cite) + '〕';
    const m = $('mustBox'); m.textContent = '';
    [K.resultMust, K.photoMust].forEach((b) => m.append(h('h3', { text: b.title }), h('p', { class: 'cite', text: '근거: ' + E.cite(R, b.cite) }), h('ul', { class: 'plain' }, b.items.map((t) => h('li', { text: t })))));
    const f = $('formBox'); f.textContent = '';
    const items = K.forms.items.filter((x) => S.kind !== 'periodic' || (S.class3 ? /^3종/.test(x[0]) : !/^3종/.test(x[0])));
    f.append(h('p', { class: 'cite', text: '근거: ' + E.cite(R, K.forms.cite) + ' · ' + src.name }),
      h('table', { class: 'out' }, h('thead', null, h('tr', null, h('th', { text: '서식' }), h('th', { text: '부록 번호·쪽' }))), h('tbody', null, items.map((x) => h('tr', null, h('td', { text: x[0] }), h('td', { text: x[1] }))))));
    if (S.kind === 'periodic' && S.class3) f.append(h('p', { class: 'verdict warn', text: '제3종시설물은 「제3종시설물 안전등급 평가 매뉴얼」(24.12)도 참고하라고 되어 있습니다(공통편 7.1.1, p.46). 매뉴얼 내용은 아직 원문 대조 전(미대조)이라 이 화면에 넣지 않았습니다.' }));
    $('folderCite').textContent = '근거: ' + E.cite(R, R.ereport[K.src].cite) + ' · ' + src.name;
    const fb = $('folderBox'); fb.textContent = '';
    fb.append(h('table', { class: 'out' }, h('thead', null, h('tr', null, h('th', { text: '폴더' }), h('th', { text: '파일 형식' }))), h('tbody', null, R.folders.map((x) => h('tr', null, h('td', { text: x.name }), h('td', { text: x.type })))) ),
      h('p', { class: 'small muted', text: '결과표 폴더: ' + R.ereport[K.src].resultFolderNote }));
    $('ruleBox').textContent = ''; R.ereport.rules.forEach((r) => $('ruleBox').append(h('li', null, r.t, h('span', { class: 'cite', text: ' 〔' + E.cite(R, r.cite) + '〕' }))));
    $('srcList').textContent = ''; Object.values(R.sources).forEach((s) => $('srcList').append(h('li', { text: s.name + ' (' + s.ed + ') · ' + s.file })));
  }
  function renderAll() { renderSide(); renderToc(); renderSrc(); count(); save(); }
  const title = () => (shortName(S.facility) || (job() && job().name) || '시설물');
  const dl = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); };
  $('copyToc').onclick = async () => { try { await navigator.clipboard.writeText(E.tocText(R, S.kind, cur(), opt())); $('msg').textContent = '목차를 복사했습니다. 한글·엑셀에 붙여넣으세요.'; } catch (e) { $('msg').textContent = '복사가 막혀 있습니다. CSV를 쓰세요.'; } };
  $('csv').onclick = () => dl(new Blob([E.csv(R, S.kind, cur(), opt())], { type: 'text/csv' }), title() + '_' + R.kinds[S.kind].label + '_원본자료.csv');
  $('zip').onclick = () => {
    const enc = new TextEncoder(); const base = title() + '_' + R.kinds[S.kind].label + '_e보고서/';
    const files = E.folderFiles(R, S.kind, cur(), opt(), title()).map((x) => ({ name: base + x.dir + '/' + x.name, data: enc.encode('﻿' + x.text) }));
    dl(new Blob([window.FieldLib.zip(files)], { type: 'application/zip' }), title() + '_' + R.kinds[S.kind].label + '_e보고서_폴더.zip');
    $('msg').textContent = '폴더 5개와 폴더마다 필요한 파일 목록을 담았습니다.';
  };
  $('print').onclick = () => window.print();
  $('reset').onclick = () => { if (confirm('이 보고서의 체크와 메모를 모두 지울까요?')) { S.by[bucket()] = { toc: {}, src: {} }; save(); renderAll(); } };
  renderAll();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
