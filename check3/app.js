/* 2 3종 점검표: localStorage 'chk3.v1' = {"과업|시설물": {type, psc, marks:{번호:'a'~'e'|'na'}, memo:{}, adj, last:{...}}} */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const C = window.Check3;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../'); buildNav($('nav'), cfg, '../', 'check3');
  const msg = (t) => { $('msg').textContent = t || ''; };
  const KEY = 'chk3.v1'; let ST = {}; try { ST = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { ST = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { msg('저장 공간이 모자랍니다.'); } };
  let all = [];
  try { const D = await new Promise((res, rej) => { const r = indexedDB.open('field-record', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); all = await new Promise((res) => { const q = D.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); }); } catch (e) { /* 기록 없이도 매길 수 있음 */ }
  const db = J.load(); const sj = $('job'); const qs = new URLSearchParams(location.search);
  db.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  const want = qs.get('job') || db.active; sj.value = db.jobs.some((j) => j.id === want) ? want : (db.jobs[0] ? db.jobs[0].id : '');
  Object.entries(C.TYPES).forEach(([k, t]) => $('type').append(new Option(`${t.name} (${t.table})`, k)));
  function facs() { const f = $('fac'); f.textContent = ''; const j = db.jobs.find((x) => x.id === sj.value); const ns = j ? J.facList(j).map((x) => x.split('(')[0].trim()) : []; all.filter((r) => r.과업 === sj.value && r.구조물명 && !ns.includes(r.구조물명)).forEach((r) => ns.push(r.구조물명)); [...new Set(ns)].forEach((n) => f.append(new Option(n, n))); }
  const k = () => sj.value + '|' + $('fac').value;
  const st = () => { if (!ST[k()]) ST[k()] = { type: /터널|지하차도/.test($('fac').value) ? 'tunnel' : /옹벽/.test($('fac').value) ? 'wall' : 'bridge', psc: false, marks: {}, memo: {}, fix: {}, adj: '' }; if (!ST[k()].fix) ST[k()].fix = {}; return ST[k()]; };
  const recs = () => all.filter((r) => r.과업 === sj.value && (r.구조물명 || '') === $('fac').value);
  const OPT = [['', '미평가'], ['a', 'a (10)'], ['b', 'b (8)'], ['c', 'c (5)'], ['d', 'd (2)'], ['e', 'e (0)'], ['na', '해당없음']];
  let R = null;
  function draw() {
    const s = st(); $('type').value = s.type; $('psc').checked = !!s.psc; $('adj').value = s.adj || '';
    const T = C.TYPES[s.type]; const sg = C.suggest(s.type, recs(), s.psc);
    const t = $('tbl'); t.textContent = ''; const h = el('tr'); ['번호', '항목', '구분', '평가', '현장 기록', '보수 필요', '점검 의견'].forEach((x) => h.append(el('th', '', x))); t.append(h);
    T.items.forEach(([no, nm, grp]) => {
      const tr = el('tr', 'g-' + grp); tr.dataset.no = no; tr.append(el('td', '', no), el('td', '', nm), el('td', '', grp));
      const td = el('td'); const sel = el('select'); sel.setAttribute('aria-label', nm + ' 평가'); OPT.forEach(([v, n]) => sel.append(new Option(n, v))); sel.value = s.marks[no] || ''; sel.onchange = () => { s.marks[no] = sel.value; save(); calc(); hideDone(); }; td.append(sel); tr.append(td);
      const x = sg[no]; const th = el('td', 'hint');
      if (x) { th.textContent = `손상 ${x.n}건${x.kinds ? ' (' + x.kinds + ')' : ''}${x.maxW ? `, 최대 균열폭 ${x.maxW}㎜` : ''}${x.mark ? ` → 균열 기준 제안 ${x.mark}` : ''}`; if (x.mark && !s.marks[no]) { const b = el('button', 'sec', '제안 쓰기'); b.type = 'button'; b.onclick = () => { s.marks[no] = x.mark; save(); draw(); }; th.append(' ', b); } }
      tr.append(th);
      const tf = el('td', 'fx'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!s.fix[no]; cb.setAttribute('aria-label', nm + ' 보수 필요'); cb.onchange = () => { if (cb.checked) s.fix[no] = true; else delete s.fix[no]; save(); calc(); }; tf.append(cb); tr.append(tf);
      const tm = el('td'); const ip = el('input'); ip.value = s.memo[no] || ''; ip.placeholder = '손상 현황·부위'; ip.setAttribute('aria-label', nm + ' 점검 의견'); ip.onchange = () => { s.memo[no] = ip.value.trim(); save(); calc(); }; tm.append(ip); tr.append(tm);
      t.append(tr);
    });
    calc(); hideDone();
  }
  function hideDone() {
    const s = st(); const T = C.TYPES[s.type]; const on = $('onlyBlank').checked; const done = T.items.filter(([no]) => s.marks[no]).length;
    $('prog').textContent = done === T.items.length ? `점검표 완료 ${done}/${T.items.length}` : `평가 ${done}/${T.items.length}`;
    document.querySelectorAll('#tbl tr[data-no]').forEach((tr) => tr.classList.toggle('done-hide', on && !!s.marks[tr.dataset.no]));
  }
  $('onlyBlank').onchange = hideDone;
  function calc() {
    const s = st(); R = C.calc(s.type, s.marks, { adjust: s.adj }); const res = $('res'); res.textContent = '';
    if (!R.ok) { res.append(el('span', 'muted', '항목을 하나 이상 평가하면 계산합니다.')); $('notes').textContent = ''; return; }
    const add = (t, v) => { const x = el('span'); x.append(document.createTextNode(t + ' '), el('b', '', String(v))); res.append(x); };
    ['주요', '일반', '부대'].forEach((g) => add(`${g}(${R.w[g] ? Math.round(R.w[g] * 100) / 100 : '-'})`, R.avg[g] === null ? '없음' : R.avg[g]));
    add('종합점수', R.score); add('안전등급', R.grade);
    const cb = el('div', 'ctb'); cb.textContent = '기여점수: ' + ['주요', '일반', '부대'].filter((g) => R.avg[g] !== null && R.w[g]).map((g) => `${g} ${R.avg[g]} × ${Math.round(R.w[g] * 100) / 100}% = ${Math.round(R.avg[g] * R.w[g]) / 100}`).join(' · '); res.append(cb);
    const T = C.TYPES[s.type]; const ops = T.items.filter(([no]) => s.fix[no] || s.memo[no]).map(([no, nm, grp]) => ({ no, nm, grp, mark: s.marks[no] || '', fix: !!s.fix[no], memo: s.memo[no] || '' }));
    $('notes').textContent = [R.notes.length ? '등급 조정: ' + R.notes.join(', ') : '', R.blank.length ? `미평가 ${R.blank.length}항목(계산에서 빠짐): ${R.blank.join(', ')}` : '', `다음 정기안전점검 주기: ${R.cycle} (매뉴얼 2.1.1)`].filter(Boolean).join(' · ');
    s.last = { at: new Date().toLocaleString('ko-KR'), type: s.type, score: R.score, scoreGrade: R.scoreGrade, grade: R.grade, avg: R.avg, notes: R.notes, blank: R.blank.length, ops }; save();
  }
  $('type').onchange = () => { const s = st(); if (Object.keys(s.marks).length && !confirm('종류를 바꾸면 매긴 결과를 비웁니다. 바꿀까요?')) { $('type').value = s.type; return; } s.type = $('type').value; s.marks = {}; s.memo = {}; save(); draw(); };
  $('psc').onchange = () => { st().psc = $('psc').checked; save(); draw(); };
  $('adj').onchange = () => { st().adj = $('adj').value; save(); calc(); };
  $('xls').onclick = () => {
    const s = st(); const T = C.TYPES[s.type]; if (!R || !R.ok) { msg('먼저 항목을 평가하세요.'); return; }
    const rows = [['번호', '항목', '구분', '평가', '점수', '보수 필요', '점검 의견']].concat(T.items.map(([no, nm, grp]) => { const m = s.marks[no] || ''; return [no, nm, grp, m === 'na' ? '해당없음' : m, C.PT[m] === undefined ? '' : C.PT[m], s.fix[no] ? '필요' : '', s.memo[no] || '']; }));
    rows.push([], ['주요시설 평균', R.avg.주요 === null ? '' : R.avg.주요, '가중치', R.w.주요 || ''], ['일반시설 평균', R.avg.일반 === null ? '' : R.avg.일반, '가중치', R.w.일반 || ''], ['부대시설 평균', R.avg.부대 === null ? '' : R.avg.부대, '가중치', R.w.부대 || ''], ['종합점수', R.score], ['종합점수 등급', R.scoreGrade], ['안전등급', R.grade], ['조정 내용', R.notes.join(', ')], ['근거', '제3종시설물 정기안전점검 매뉴얼(2026.4.) 2.2.3·표 2-2~2-6·' + T.table + ' (확인 필요)']);
    const b = FieldLib.xlsx([{ name: '3종점검표', rows }]); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `${$('fac').value || '시설물'}_3종점검표.xlsx`; document.body.append(a); a.click(); a.remove();
  };
  sj.onchange = () => { facs(); draw(); }; $('fac').onchange = draw;
  facs(); draw();
})();
