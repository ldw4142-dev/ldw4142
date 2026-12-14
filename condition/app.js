/* 31번 상태평가 화면. 계산은 engine.js(1.4.2 결함도 산정), 손상→칸 배정과 등급은 auto.js(부재별 기준표).
   손상은 현장 어플 저장소(IndexedDB 'field-record')를 읽기만 하고, 사람이 바꾼 배정·등급은 localStorage 'cond.v1'에 둡니다. */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const C = window.Cond; const A = window.CondAuto; const DS = window.DuraStore;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../');
  buildNav($('nav'), cfg, '../', 'condition');
  const KEY = 'cond.v1';
  const loadSt = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  let ST = loadSt();
  const saveSt = () => { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { msg('저장 공간이 모자라 설정을 저장하지 못했습니다.'); } };
  const msg = (t) => { $('msg').textContent = t; };
  const LVN = { doc: '지침 원문', chk: '확인 필요', none: '근거 없음' };
  const tag = (lv, t) => { const w = el('div', 'src'); w.append(el('span', 'bt bt-' + lv, LVN[lv] || lv), document.createTextNode(t)); return w; };
  const grB = (g) => (g ? el('span', 'gr ' + String(g).toLowerCase(), g) : el('span', '', '—'));
  const LBL = (k) => (C.COLS.find((c) => c.k === k) || {}).label || k;
  const DMG = C.COLS.filter((c) => c.w !== '내구성');
  const DUR = C.COLS.filter((c) => c.w === '내구성');

  // 현장 기록 읽기
  let REC = [];
  try {
    const d = await new Promise((res, rej) => { const r = indexedDB.open('field-record', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    REC = await new Promise((res, rej) => { const q = d.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
    REC = REC.map((r) => { const x = Object.assign({}, r); delete x.photo; return x; });
  } catch (e) { msg('현장 기록 저장소를 열 수 없습니다: ' + e.message); }

  // 과업·시설물
  const jobs = J.load(); const qs = new URLSearchParams(location.search);
  const sj = $('job');
  jobs.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  sj.append(new Option('과업 없이 기록한 것', ''));
  const want = qs.get('job') || jobs.active || (jobs.jobs[0] && jobs.jobs[0].id) || '';
  sj.value = [...sj.options].some((o) => o.value === want) ? want : '';
  const job = () => jobs.jobs.find((x) => x.id === sj.value);
  function facNames() {
    const j = job(); const a = j ? String(j.facilities || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : [];
    const b = REC.filter((r) => (r.과업 || '') === sj.value).map((r) => r.구조물명 || '');
    return [...new Set([...a, ...b].filter(Boolean))];
  }
  function drawFacs() {
    const f = $('fac'); const cur = f.value || qs.get('fac'); f.textContent = '';
    const ns = facNames(); ns.forEach((n) => f.append(new Option(n, n)));
    if (!ns.length) f.append(new Option('시설물이 없습니다', ''));
    f.value = ns.includes(cur) ? cur : ns[0] || '';
  }
  Object.keys(C.TYPES).forEach((k) => $('type').append(new Option(C.TYPES[k].name, k)));
  const skey = () => sj.value + '|' + $('fac').value;
  const recs = () => REC.filter((r) => (r.과업 || '') === sj.value && (r.구조물명 || '') === $('fac').value);
  function spansFromJob() {
    const j = job(); const s = j && j.spans && j.spans[$('fac').value];
    return s ? String(s).split(/[,\n]/).map((x) => x.trim()).filter(Boolean) : [];
  }
  function spansFromRec() {
    const seen = []; recs().forEach((r) => { const s = String(r.경간 || '').trim(); if (s && !seen.includes(s)) seen.push(s); });
    return seen.sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
  }
  function cur() {
    const k = skey();
    if (!ST[k]) {
      const names = spansFromJob().length ? spansFromJob() : spansFromRec();
      ST[k] = { type: 'girder', mat: { slab: 'rc', girder: 'psc', secondary: 'rc', rail: 'conc', pave: 'pave1' }, rows: (names.length ? names : ['S1']).map((n) => ({ label: n, L: '', B: '' })), ov: {}, man: {}, crit: {}, parts: [], sf: '', loadOk: false };
    }
    return ST[k];
  }

  // 화면 그리기
  let mTab = '바닥판'; let selCell = null;
  function drawTop() {
    const s = cur();
    $('type').value = s.type;
    const T = C.TYPES[s.type]; $('typeSrc').textContent = ''; $('typeSrc').append(tag(T.lv, T.src));
    ['slab', 'girder', 'secondary', 'rail', 'pave'].forEach((k) => { $('m-' + k).value = s.mat[k] || $('m-' + k).options[0].value; });
    $('sf').value = s.sf || ''; $('loadOk').checked = !!s.loadOk;
  }
  function drawSpan() {
    const s = cur(); const t = $('tSpan'); t.textContent = '';
    const h = el('tr'); ['경간', '연장 L(m)', '폭 B(m)', '바닥판 면적(㎡)', '하부 점검면적(㎡)', ''].forEach((x) => h.append(el('th', '', x))); t.append(h);
    s.rows.forEach((r, i) => {
      const tr = el('tr');
      const inp = (key, cls) => { const x = el('input', cls || ''); x.value = key === 'sub' ? ((r.areas || {}).하부 || '') : (r[key] || ''); if (cls) x.inputMode = 'decimal'; x.onchange = () => { if (key === 'sub') { r.areas = Object.assign({}, r.areas, { 하부: x.value.trim() }); } else if (key === 'label') { const old = r.label; r.label = x.value.trim() || old; Object.keys(s.man).forEach((mk) => { if (mk.startsWith(old + '|')) { s.man[r.label + mk.slice(old.length)] = s.man[mk]; delete s.man[mk]; } }); } else r[key] = x.value.trim(); saveSt(); run(); }; const td = el('td'); td.append(x); return td; };
      const del = el('button', 'lk', '빼기'); del.type = 'button'; del.onclick = () => { if (!confirm(r.label + ' 경간을 뺄까요?')) return; s.rows.splice(i, 1); saveSt(); run(); };
      const ar = A.areaOf(r, '바닥판');
      const tdD = el('td'); tdD.append(del);
      tr.append(inp('label'), inp('L', 'n'), inp('B', 'n'), el('td', 'n', ar === null ? '—' : String(ar)), inp('sub', 'n'), tdD); t.append(tr);
    });
  }
  let B = null; let EV = null;
  function rowsCfg() { const s = cur(); return { rows: s.rows, mat: s.mat, ov: s.ov }; }
  function drawMatch() {
    const s = cur(); const tabs = $('mTabs'); tabs.textContent = '';
    const cnt = (k) => B.matched.filter((m) => (k === '__off' ? B.unused.includes(m) : !B.unused.includes(m) && m.col === k)).length;
    [...DMG.map((c) => c.k), '__off'].forEach((k) => { const b = el('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === mTab)); b.append(document.createTextNode(k === '__off' ? '평가 미반영' : LBL(k)), el('small', '', String(cnt(k)))); b.onclick = () => { mTab = k; drawMatch(); }; tabs.append(b); });
    $('mCount').textContent = `기록 ${B.matched.length}건, 평가 미반영 ${B.unused.length}건`;
    const t = $('tMatch'); t.textContent = '';
    const h = el('tr'); ['넣기', '사진', '기록된 부재', '손상', '폭(㎜)', '길이(m)', '면적(㎡)', '경간', '부재 칸', '평가 칸'].forEach((x) => h.append(el('th', '', x))); t.append(h);
    const list = B.matched.filter((m) => (mTab === '__off' ? B.unused.includes(m) : !B.unused.includes(m) && m.col === mTab));
    if (!list.length) { const tr = el('tr'); const td = el('td', 'muted', mTab === '__off' ? '빠진 기록이 없습니다.' : '이 부재에 배정된 손상이 없습니다.'); td.colSpan = 10; tr.append(td); t.append(tr); }
    list.forEach((m) => {
      const r = m.rec; const o = s.ov[m.id] || {}; const tr = el('tr', m.on ? '' : 'off');
      const set = (k, v) => { const n = Object.assign({}, s.ov[m.id]); if (v === undefined || v === '') delete n[k]; else n[k] = v; if (Object.keys(n).length) s.ov[m.id] = n; else delete s.ov[m.id]; saveSt(); run(); };
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = m.on; cb.onchange = () => set('off', cb.checked ? undefined : true);
      const sel = (opts, val, key, auto) => { const x = el('select'); x.append(new Option('자동' + (auto ? ` (${auto})` : ''), '')); opts.forEach((o) => x.append(new Option(o[1], o[0]))); x.value = o[key] || ''; x.onchange = () => set(key, x.value); const td = el('td'); td.append(x); if (!val && !o[key]) td.append(el('div', 'muted', '못 정함')); return td; };
      const autoM = A.match([r], s.rows, {})[0];
      const td0 = el('td'); td0.append(cb);
      tr.append(td0, el('td', '', r.사진번호 || ''), el('td', '', r.부재 || ''), el('td', '', r.손상종류 || ''), el('td', 'n', r.균열폭_mm || ''), el('td', 'n', r.길이_m || ''), el('td', 'n', m.A !== null ? String(m.A) : m.qty !== null ? `${m.qty} (L×0.25)` : ''),
        sel(s.rows.map((x) => [x.label, x.label]), m.row, 'row', autoM.row || (r.경간 ? r.경간 + '?' : '')),
        sel(DMG.map((c) => [c.k, LBL(c.k)]), m.col, 'col', autoM.col && LBL(autoM.col)),
        sel(A.CRITS.map((c) => [c, c]), m.crit, 'crit', autoM.crit));
      t.append(tr);
    });
  }
  function cellVal(row, k) {
    const s = cur(); const mk = row.label + '|' + k;
    if (s.man[mk] !== undefined) return { v: s.man[mk], man: true };
    if (DUR.some((c) => c.k === k)) return { v: duraAuto[row.label] ? duraAuto[row.label][k] || '' : '', man: false };
    const g = B.grid.find((x) => x.label === row.label).cells[k];
    return { v: g.auto || '', man: false };
  }
  let duraAuto = {}; let duraNote = '';
  function computeDura() {
    duraAuto = {}; duraNote = '';
    const db = DS.load(); const items = db.items.filter((x) => x.job === sj.value && x.fac === $('fac').value);
    const fv = db.facs[DS.fkey(sj.value, $('fac').value)] || {};
    const W = (a, b) => (!a ? b : !b ? a : 'abcde'.indexOf(b) > 'abcde'.indexOf(a) ? b : a);
    let any = false; let all = { 탄산화: '', 염화물: '' };
    items.forEach((it) => {
      if (it.kind === 'rb') return; const r = DS.compute(it, fv); if (!r || !r.ok || !r.grade) return;
      const k = it.kind === 'cb' ? '탄산화' : '염화물'; all[k] = W(all[k], r.grade);
      const row = A.rowFor(cur().rows, it.경간); if (!row) return;
      any = true; duraAuto[row.label] = duraAuto[row.label] || {}; duraAuto[row.label][k] = W(duraAuto[row.label][k], r.grade);
    });
    if (!any && (all.탄산화 || all.염화물)) { cur().rows.forEach((r) => { duraAuto[r.label] = { 탄산화: all.탄산화, 염화물: all.염화물 }; }); duraNote = '내구성 시험 기록에 경간이 없어 시설물 최저 등급을 모든 경간에 넣었습니다(실무 기본값, 근거 없음).'; }
    else if (items.some((it) => it.kind !== 'rb' && !A.rowFor(cur().rows, it.경간))) duraNote = '경간을 못 찾은 내구성 측점이 있어 그 값은 넣지 않았습니다. 측점의 경간 이름을 표의 경간과 맞추세요.';
  }
  function drawGrid() {
    const s = cur(); const t = $('tGrid'); t.textContent = '';
    const h = el('tr'); h.append(el('th', '', '경간')); C.COLS.forEach((c) => h.append(el('th', '', LBL(c.k)))); t.append(h);
    s.rows.forEach((row) => {
      const tr = el('tr'); tr.append(el('th', '', row.label));
      C.COLS.forEach((c) => {
        const cv = cellVal(row, c.k); const td = el('td', (cv.man ? 'man ' : '') + (cv.v && /^[a-e]$/.test(cv.v) ? 'g' + cv.v : ''));
        if (selCell === row.label + '|' + c.k) td.classList.add('sel');
        const x = el('select');
        const auto = DUR.some((d) => d.k === c.k) ? (duraAuto[row.label] || {})[c.k] || '' : B.grid.find((g) => g.label === row.label).cells[c.k].auto || '';
        x.append(new Option(auto ? auto + '·자동' : '자동(빈칸)', '__auto'));
        ['a', 'b', 'c', 'd', 'e'].filter((g) => 'abcde'.indexOf(g) <= 'abcde'.indexOf(c.max)).forEach((g) => x.append(new Option(g, g)));
        x.append(new Option('-', '-'));
        x.value = cv.man ? cv.v : '__auto';
        x.title = cv.man ? '사람이 정한 값' : '자동';
        x.onfocus = () => { selCell = row.label + '|' + c.k; showWhy(row, c.k); [...t.querySelectorAll('td.sel')].forEach((q) => q.classList.remove('sel')); td.classList.add('sel'); };
        x.onchange = () => { const mk = row.label + '|' + c.k; if (x.value === '__auto') delete s.man[mk]; else s.man[mk] = x.value; saveSt(); run(); };
        td.append(x); tr.append(td);
      });
      t.append(tr);
    });
    const sr = (label, f) => { const tr = el('tr', 'sum'); tr.append(el('th', '', label)); C.COLS.forEach((c) => tr.append(el('td', '', f(c)))); t.append(tr); };
    const fx = (v) => (v === null || v === undefined ? '—' : String(v));
    sr('평균 결함도', (c) => fx(EV.avg[c.k]));
    sr('가중치', (c) => (c.w === '내구성' ? (c.k === '탄산화' ? fx(EV.W['내구성']) + ' (셋 중 최저)' : '') : fx(EV.W[c.w])));
    sr('결함도×가중치', (c) => (c.w === '내구성' ? (c.k === '탄산화' ? fx(EV.contrib['내구성']) : '') : fx(EV.contrib[c.w])));
  }
  function showWhy(row, k) {
    const w = $('why'); w.textContent = '';
    w.append(el('strong', '', `${row.label} · ${LBL(k)}`));
    if (DUR.some((d) => d.k === k)) {
      w.append(el('p', '', k === '여유고' ? '여유고는 현장 확인값을 고르세요(확보 a, 미확보 c, 월류 e).' : `내구성 시험(30번) 등급: ${(duraAuto[row.label] || {})[k] || '없음'}`));
      w.append(tag('doc', k === '염화물' ? '교량편 [표 1.29] 염화물 기준' : k === '탄산화' ? '교량편 [표 1.28] 탄산화 잔여깊이 기준' : '교량편 여유고 기준표'));
      if (duraNote) w.append(el('p', 'warn', duraNote));
      return;
    }
    const g = B.grid.find((x) => x.label === row.label).cells[k];
    const p = el('ul');
    g.why.forEach((y) => p.append(el('li', '', y)));
    g.crits.forEach((c) => p.append(el('li', '', `${c.crit}: ${c.grade || '등급 못 냄'} — ${c.why}`)));
    if (g.area !== null && g.area !== undefined) p.append(el('li', '', `점검면적 ${g.area}㎡`));
    if (g.items.length) p.append(el('li', '', '손상: ' + g.items.map((m) => `${m.rec.사진번호 || '#' + m.id} ${m.rec.손상종류 || ''}${m.W !== null ? ' ' + m.W + '㎜' : ''}${m.qty !== null ? ' ' + m.qty + '㎡' : ''}`).join(', ')));
    w.append(p);
    if (g.src) w.append(tag(/\[표 1\.\d+\]/.test(g.src) && !/확인 필요/.test(g.src) ? 'doc' : 'chk', g.src + ' (교량편 1.4절 부재별 상태평가 기준, 쪽수 확인 필요)'));
    if (g.crits.length > 1) w.append(tag('none', '폭 기준과 면적률 기준 중 나쁜 쪽을 부재 등급으로 씀(실무 기본값)'));
    if (g.manualOnly && g.items.length) w.append(el('p', 'warn', '이 부재 기준표는 서술형이라 자동 등급을 내지 않습니다. 손상을 보고 직접 고르세요.'));
  }
  function drawRes() {
    const s = cur(); const r = $('res'); r.textContent = '';
    const line = el('p'); line.append(el('span', 'big', EV.score === null ? '—' : String(EV.score)), document.createTextNode(' '), grB(EV.grade), document.createTextNode(`  (${C.TYPES[s.type].name}, 가중치 합 ${EV.sumW})`)); r.append(line);
    if (EV.governed) r.append(el('p', 'bad', `조정 불가 중대한 결함(${LBL(EV.governed.col)})이 있어 가중 평균 ${EV.weighted}(${EV.weightedGrade}) 대신 그 부재 최저 등급 지수 ${EV.governed.index}(${EV.governed.grade})로 정했습니다.`));
    EV.notes.forEach((n) => r.append(el('p', 'muted', n)));
    EV.errors.forEach((n) => r.append(el('p', 'bad', n)));
    r.append(tag('doc', C.SRC.steps.t), tag('doc', C.SRC.t133.t), tag(C.TYPES[s.type].lv, '가중치: ' + C.TYPES[s.type].src), tag('chk', C.SRC.round.t), tag('chk', C.SRC.range.t));
    // 중대한 결함
    const f = $('flags'); f.textContent = '';
    if (EV.flags.length) {
      const box = el('div', 'fl'); box.append(el('strong', '', '중대한 결함 후보 (교량편 1.1.4, 1-4쪽)'));
      EV.flags.forEach((x) => {
        const l = el('label'); const c = el('input'); c.type = 'checkbox';
        c.checked = s.crit[x.col] !== undefined ? !!s.crit[x.col] : !!x.fixed;
        c.onchange = () => { s.crit[x.col] = c.checked; saveSt(); run(); };
        l.append(c, document.createTextNode(`${LBL(x.col)}: ${x.item} — ${x.why}. 체크하면 조정 불가로 보고 최저 등급을 적용합니다.`)); box.append(l);
      });
      box.append(el('p', 'muted', '기초·교대·교각 d 이하는 부등침하·세굴일 가능성이 커서 처음엔 체크해 두었습니다(실무 기본값). 원인이 다르면 책임기술자 판단으로 끄세요.'));
      f.append(box);
    }
  }
  function drawComb() {
    const s = cur(); const t = $('tComb'); t.textContent = '';
    const h = el('tr'); ['구간', '결함도', '등급', '연장(m)', '차로', '중대한 결함', ''].forEach((x) => h.append(el('th', '', x))); t.append(h);
    if (!s.me) s.me = { len: '', lanes: '' };
    const parts = [{ name: $('fac').value + ' (위 결과)', score: EV.score, grade: EV.grade, len: s.me.len, lanes: s.me.lanes, crit: !!EV.governed, me: true }].concat(s.parts);
    parts.forEach((p, i) => {
      const tr = el('tr');
      const inp = (k, ro) => { const td = el('td'); if (ro) { td.textContent = p[k] === null || p[k] === undefined ? '—' : String(p[k]); return td; } const x = el('input', k === 'name' ? '' : 'n'); x.value = p[k] || ''; x.onchange = () => { const tgt = p.me ? s.me : s.parts[i - 1]; tgt[k] = x.value.trim(); if (k === 'score') tgt.grade = C.gradeOf(Number(x.value)); saveSt(); drawComb(); }; td.append(x); return td; };
      const crit = el('td'); if (p.me) crit.textContent = p.crit ? '있음' : ''; else { const c = el('input'); c.type = 'checkbox'; c.checked = !!p.crit; c.onchange = () => { s.parts[i - 1].crit = c.checked; saveSt(); drawComb(); }; crit.append(c); }
      const del = el('td'); if (!p.me) { const b = el('button', 'lk', '빼기'); b.type = 'button'; b.onclick = () => { s.parts.splice(i - 1, 1); saveSt(); drawComb(); }; del.append(b); }
      tr.append(p.me ? el('td', '', p.name) : inp('name'), p.me ? inp('score', true) : inp('score'), el('td', '', p.grade || (p.score ? C.gradeOf(Number(p.score)) : '')), inp('len'), inp('lanes'), crit, del); t.append(tr);
    });
    const many = parts.length > 1;
    const cb = many ? C.combine(parts.map((p) => ({ name: p.name, score: p.score === '' || p.score === undefined ? null : Number(p.score), grade: p.grade || C.gradeOf(Number(p.score)), len: p.len || (many ? 0 : 1), lanes: p.lanes, crit: p.crit }))) : null;
    const o = $('combOut'); o.textContent = '';
    let condScore = EV.score; let condGrade = EV.grade;
    if (many) {
      if (!cb.rows.length) o.append(el('p', 'warn', '연장을 넣으면 합칩니다.'));
      else {
        o.append(el('p', '', cb.rows.map((r) => `${r.name} ${r.score}×${r.ratio}=${r.term}`).join(' + ') + ` = ${cb.weighted} (${cb.weightedGrade})`));
        if (cb.governed) o.append(el('p', 'bad', `${cb.governed}에 조정 불가 중대한 결함이 있어 ${cb.score}(${cb.grade})로 정했습니다.`));
        condScore = cb.score; condGrade = cb.grade;
        o.append(tag('doc', '교량편 1.4.2 3단계, 산정 예시 본교·차로 표(1-54쪽 다음 쪽)'));
      }
    }
    const sg = C.safetyGrade(s.sf, s.loadOk);
    const tot = $('totOut'); tot.textContent = '';
    const p = el('p'); p.append(document.createTextNode('상태평가 '), grB(condGrade), document.createTextNode(` (${condScore === null ? '—' : condScore}) · 안전성평가 `), grB(sg), document.createTextNode(' → 종합 '), grB(C.overall(condGrade, sg) || condGrade)); tot.append(p);
    if (!sg) tot.append(el('p', 'muted', '안전성평가를 하지 않는 정기·정밀점검은 상태평가 등급이 곧 안전등급입니다.'));
    tot.append(tag('doc', C.SRC.safety.t), tag('chk', C.SRC.total.t));
    LAST = { condScore, condGrade, sg, total: C.overall(condGrade, sg) || condGrade, cb };
    // 보고서 만들기(32)가 읽도록 결과를 같이 둠
    s.last = { at: new Date().toISOString(), typeName: C.TYPES[s.type].name, cols: C.COLS.map((c) => LBL(c.k)),
      rows: s.rows.map((row) => [row.label].concat(C.COLS.map((c) => { const v = cellVal(row, c.k); return (v.v || '') + (v.man ? '*' : ''); }))),
      avg: C.COLS.map((c) => EV.avg[c.k] ?? ''), score: EV.score, grade: EV.grade, weighted: EV.weighted ?? null,
      governed: EV.governed ? `${LBL(EV.governed.col)} 최저 ${EV.governed.grade}` : '', condScore, condGrade, sg: sg || '', total: C.overall(condGrade, sg) || condGrade };
    saveSt();
  }
  let LAST = {};
  function run() {
    const s = cur();
    B = A.build(recs(), rowsCfg());
    computeDura();
    const spans = s.rows.map((row) => { const cells = {}; C.COLS.forEach((c) => { const v = cellVal(row, c.k).v; cells[c.k] = v === '-' ? 'x' : v; }); return { name: row.label, cells }; });
    const crit = {}; const pre = C.evaluate({ typeKey: s.type, spans, crit: {} });
    pre.flags.forEach((x) => { crit[x.col] = s.crit[x.col] !== undefined ? !!s.crit[x.col] : !!x.fixed; });
    EV = C.evaluate({ typeKey: s.type, spans, crit });
    drawTop(); drawSpan(); drawMatch(); drawGrid(); drawRes(); drawComb();
    if (selCell) { const [rl, k] = selCell.split('|'); const row = s.rows.find((x) => x.label === rl); if (row) showWhy(row, k); else $('why').textContent = ''; } else $('why').textContent = '칸을 고르면 등급이 나온 까닭이 여기에 나옵니다.';
    if (!recs().length) msg('이 시설물로 기록된 손상이 없습니다. 현장 어플이나 도면 조사에서 과업·시설물을 같게 기록하면 여기로 들어옵니다. 등급은 직접 골라도 됩니다.'); else msg('');
  }

  // 조작
  sj.onchange = () => { drawFacs(); selCell = null; run(); };
  $('fac').onchange = () => { selCell = null; run(); };
  $('type').onchange = () => { cur().type = $('type').value; const g = C.TYPES[cur().type].girder; if (g) cur().mat.girder = g; saveSt(); run(); };
  ['slab', 'girder', 'secondary', 'rail', 'pave'].forEach((k) => { $('m-' + k).onchange = () => { cur().mat[k] = $('m-' + k).value; saveSt(); run(); }; });
  $('addRow').onclick = () => { const n = (prompt('경간 이름 (예 S3 또는 P2-P3)') || '').trim(); if (!n) return; cur().rows.push({ label: n, L: '', B: '' }); saveSt(); run(); };
  $('fromRec').onclick = () => { const ns = spansFromJob().length ? spansFromJob() : spansFromRec(); if (!ns.length) { msg('과업 정보와 기록 어디에도 경간이 없습니다.'); return; } if (!confirm(`경간을 ${ns.join(', ')}로 다시 만들까요? 넣은 연장·폭은 같은 이름이면 남깁니다.`)) return; const old = cur().rows; cur().rows = ns.map((n) => old.find((r) => r.label === n) || { label: n, L: '', B: '' }); saveSt(); run(); };
  $('resetOv').onclick = () => { if (!confirm('손상 배정과 사람이 고른 등급을 모두 자동으로 되돌릴까요?')) return; cur().ov = {}; cur().man = {}; saveSt(); run(); };
  $('addPart').onclick = () => { cur().parts.push({ name: '접속교', score: '', len: '', lanes: '' }); saveSt(); drawComb(); };
  $('sf').onchange = () => { cur().sf = $('sf').value.trim(); saveSt(); drawComb(); };
  $('loadOk').onchange = () => { cur().loadOk = $('loadOk').checked; saveSt(); drawComb(); };

  // 엑셀
  $('xlsx').onclick = () => {
    const s = cur(); const sh = [];
    const g = [['과업', (job() || {}).name || ''], ['시설물', $('fac').value], ['구조형식', C.TYPES[s.type].name], [], ['경간', ...C.COLS.map((c) => LBL(c.k))]];
    s.rows.forEach((row) => g.push([row.label, ...C.COLS.map((c) => { const v = cellVal(row, c.k); return (v.v || '') + (v.man ? '*' : ''); })]));
    g.push(['평균 결함도', ...C.COLS.map((c) => EV.avg[c.k])]);
    g.push(['가중치', ...C.COLS.map((c) => (c.w === '내구성' ? (c.k === '탄산화' ? EV.W['내구성'] : null) : EV.W[c.w]))]);
    g.push(['결함도×가중치', ...C.COLS.map((c) => (c.w === '내구성' ? (c.k === '탄산화' ? EV.contrib['내구성'] : null) : EV.contrib[c.w]))]);
    g.push([], ['환산 결함도 점수', EV.score], ['상태평가 등급', EV.grade]);
    if (EV.governed) g.push(['중대한 결함 적용', `${LBL(EV.governed.col)} 최저 ${EV.governed.grade}(${EV.governed.index}), 가중평균 ${EV.weighted}`]);
    g.push(['구조형식 합친 점수', LAST.condScore], ['상태평가(최종)', LAST.condGrade], ['안전성평가', LAST.sg || ''], ['종합', LAST.total], [], ['* 표시는 사람이 정한 값']);
    sh.push({ name: '통합산정결과표', rows: g });
    const m = [['넣기', '사진번호', '기록 부재', '손상종류', '균열폭(㎜)', '길이(m)', '면적(㎡)', '산정 물량(㎡)', '경간', '부재 칸', '평가 칸', '바꿈']];
    B.matched.forEach((x) => m.push([x.on && !B.unused.includes(x) ? 'O' : 'X', x.rec.사진번호 || '', x.rec.부재 || '', x.rec.손상종류 || '', x.W, x.L, x.A, x.qty, x.row, LBL(x.col), x.crit, x.moved ? '사람' : '자동']));
    sh.push({ name: '손상배정', rows: m });
    const w = [['경간', '부재', '등급', '사람이 정함', '까닭', '기준표']];
    s.rows.forEach((row) => DMG.forEach((c) => { const gg = B.grid.find((x) => x.label === row.label).cells[c.k]; const v = cellVal(row, c.k); if (!v.v && !gg.items.length) return; w.push([row.label, LBL(c.k), v.v, v.man ? 'O' : '', gg.why.concat(gg.crits.map((q) => `${q.crit} ${q.grade}: ${q.why}`)).join(' / '), gg.src || '']); }));
    sh.push({ name: '등급근거', rows: w });
    const src = [['근거', '수준'], [C.SRC.steps.t, '지침 원문'], [C.SRC.t133.t, '지침 원문'], ['가중치: ' + C.TYPES[s.type].src, LVN[C.TYPES[s.type].lv]], [C.SRC.crit.t, '지침 원문'], [C.SRC.round.t, '확인 필요'], [C.SRC.range.t, '확인 필요'], [C.SRC.safety.t, '지침 원문'], [C.SRC.total.t, '확인 필요'], ['균열 면적 = 길이×0.25m: 교량편 [표 1.11] 주석', '지침 원문'], ['폭·면적률 중 나쁜 쪽을 부재 등급으로', '근거 없음(실무)']];
    sh.push({ name: '근거', rows: src });
    const bytes = FieldLib.xlsx(sh); const d = new Date(); const p2 = (n) => String(n).padStart(2, '0');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `상태평가_${$('fac').value || '시설물'}_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.xlsx`.replace(/[\\/:*?"<>|\s]+/g, '_'); a.click();
    msg('통합산정 엑셀을 내려받았습니다.');
  };

  drawFacs(); run();
})();
