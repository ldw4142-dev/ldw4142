/* 14·23·24·30 내구성 시험 화면. 계산은 engine.js(지침 규칙), 저장·요약은 store.js. */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const D = window.Dura; const S = window.DuraStore;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../');
  buildNav($('nav'), cfg, '../', 'durability');
  let db = S.load();
  const jobs = J.load();
  const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const msg = (t) => { $('msg').textContent = t; };
  const LVN = { doc: '지침 원문', chk: '확인 필요', none: '근거 없음' };
  const tag = (s) => { const w = el('div', 'src'); w.append(el('span', 'bt bt-' + s.lv, LVN[s.lv] || s.lv), document.createTextNode(s.b)); return w; };
  const gr = (g) => (g ? el('span', 'gr ' + g, g) : el('span', '', '—'));
  const fmt = (v, u) => (v === null || v === undefined || v === '' ? '—' : String(v) + (u || ''));

  // 과업·시설물
  const qs = new URLSearchParams(location.search);
  const sj = $('job');
  jobs.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  sj.append(new Option('과업 없이', ''));
  const want = qs.get('job') || jobs.active || (jobs.jobs[0] && jobs.jobs[0].id) || '';
  sj.value = [...sj.options].some((o) => o.value === want) ? want : '';
  let extra = [];
  function facNames() {
    const j = jobs.jobs.find((x) => x.id === sj.value);
    const fromJob = j ? String(j.facilities || '').split(/\n/).map((s) => s.trim()).filter(Boolean) : [];
    const used = db.items.filter((x) => x.job === sj.value).map((x) => x.fac);
    return [...new Set([...fromJob, ...used, ...extra].filter(Boolean))];
  }
  function drawFacs(pick) {
    const f = $('fac'); const cur = pick || f.value; f.textContent = '';
    const ns = facNames(); ns.forEach((n) => f.append(new Option(n, n)));
    if (!ns.length) f.append(new Option('시설물을 먼저 적으세요', ''));
    f.value = ns.includes(cur) ? cur : (qs.get('fac') && ns.includes(qs.get('fac')) ? qs.get('fac') : ns[0] || '');
  }
  const ctx = () => ({ job: sj.value, fac: $('fac').value });
  const fv = () => db.facs[S.fkey(ctx().job, ctx().fac)] || {};
  function loadFv() { const v = fv(); $('built').value = v.built || ''; $('fck').value = v.fck || ''; $('cover').value = v.cover || ''; }
  ['built', 'fck', 'cover'].forEach((k) => { $(k).onchange = () => {
    const { job, fac } = ctx(); if (!fac) { msg('시설물을 먼저 고르세요.'); return; }
    const key = S.fkey(job, fac); db.facs[key] = Object.assign({}, db.facs[key], { [k]: $(k).value.trim() });
    if (k === 'built' && $(k).value.trim() && !S.builtDate($(k).value)) msg('준공일은 1998 또는 1998-06-30처럼 적어 주세요.'); else msg('시설물 공통값을 저장했습니다.');
    S.save(db); refresh(); } });
  sj.onchange = () => { extra = []; drawFacs(); loadFv(); refresh(); };
  $('fac').onchange = () => { loadFv(); refresh(); };
  $('addFac').onclick = () => { const n = (prompt('시설물 이름') || '').trim(); if (!n) return; extra.push(n); drawFacs(n); loadFv(); refresh(); };

  // 탭
  const tabs = [...document.querySelectorAll('.tabs button')];
  let lastMS = null;
  function showTab(t) {
    if (lastMS && ['rb', 'cb', 'cl'].includes(t) && !editing[t] && !$(t + '-부재').value) { $(t + '-부재').value = lastMS[0]; $(t + '-경간').value = lastMS[1]; } tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === t))); ['rb', 'cb', 'cl', 'sum'].forEach((k) => { $('p-' + k).hidden = k !== t; }); if (t === 'sum') drawSum(); }
  tabs.forEach((b) => { b.onclick = () => showTab(b.dataset.t); });

  // 강도식 선택
  D.FORMULAS.forEach((F) => { const l = el('label'); const c = el('input'); c.type = 'checkbox'; c.value = F.id; c.checked = D.DEFAULT_FORMULAS.includes(F.id); c.onchange = () => calc('rb'); l.append(c, document.createTextNode(F.name)); $('formulas').append(l); });
  const pickedF = () => [...$('formulas').querySelectorAll('input:checked')].map((x) => x.value);

  const FIELDS = {
    rb: ['readings', 'anvil', 'delta', 'ageMode', 'ct'],
    cb: ['readings', 'use', 'coverMeasured', 'corr', 'potential'],
    cl: ['kg', 'pct', 'unitWeight', 'corr', 'potential']
  };
  const editing = { rb: null, cb: null, cl: null };
  function formItem(k) {
    const inp = {}; FIELDS[k].forEach((f) => { inp[f] = $(k + '-' + f).value; });
    if (k === 'rb') inp.formulas = pickedF();
    return { kind: k, job: ctx().job, fac: ctx().fac, 부재: $(k + '-부재').value.trim(), 경간: $(k + '-경간').value.trim(), 위치: $(k + '-위치').value.trim(), date: $(k + '-date').value || today(), inp };
  }
  function clearForm(k, keepMember) {
    editing[k] = null; $(k + 'Edit').textContent = '';
    FIELDS[k].forEach((f) => { const e = $(k + '-' + f); if (e.tagName === 'SELECT') e.selectedIndex = 0; else e.value = ''; });
    if (!keepMember) { $(k + '-부재').value = ''; $(k + '-경간').value = ''; }
    $(k + '-위치').value = nextPt(k); $(k + '-date').value = today();
    if (k === 'rb') [...$('formulas').querySelectorAll('input')].forEach((c) => { c.checked = D.DEFAULT_FORMULAS.includes(c.value); });
    calc(k);
  }
  const PFX = { rb: 'R-', cb: 'C-', cl: 'Cl-' };
  function nextPt(k) {
    const { job, fac } = ctx(); let n = 0;
    db.items.filter((x) => x.kind === k && x.job === job && x.fac === fac).forEach((x) => { const m = /(\d+)\s*$/.exec(x.위치 || ''); if (m) n = Math.max(n, +m[1]); });
    return PFX[k] + (n + 1);
  }
  function fill(it) {
    const k = it.kind; showTab(k); editing[k] = it.id; $(k + 'Edit').textContent = `(${it.위치 || '측점'} 고치는 중)`;
    $(k + '-부재').value = it.부재 || ''; $(k + '-경간').value = it.경간 || ''; $(k + '-위치').value = it.위치 || ''; $(k + '-date').value = it.date || '';
    FIELDS[k].forEach((f) => { $(k + '-' + f).value = it.inp[f] || ($(k + '-' + f).tagName === 'SELECT' ? $(k + '-' + f).options[0].value : ''); });
    if (k === 'rb') [...$('formulas').querySelectorAll('input')].forEach((c) => { c.checked = (it.inp.formulas || D.DEFAULT_FORMULAS).includes(c.value); });
    calc(k); window.scrollTo({ top: $('p-' + k).offsetTop - 10, behavior: 'smooth' });
  }

  // 계산 결과 그리기
  function outRb(r, it) {
    const o = $('rbOut'); o.textContent = '';
    const xs = D.list(it.inp.readings); $('rbCount').textContent = `${xs.length}개`;
    if (!xs.length) { o.append(el('p', 'muted', '측정값을 넣으면 계산합니다.')); return; }
    const rd = el('div', 'rd'); const drop = new Set((r.dropped || []).map((d) => d.i));
    xs.forEach((x, i) => rd.append(el('span', drop.has(i + 1) ? 'x' : '', String(x)))); o.append(rd);
    r.warn.forEach((w) => o.append(el('p', 'warn', '※ ' + w)));
    const ol = el('ol');
    if (r.mean1 !== undefined) ol.append(el('li', '', `${r.n}개 평균 ${r.mean1} → 허용 범위 ${r.lo}~${r.hi}(±20% 미만)`));
    if (r.dropped) ol.append(el('li', r.dropped.length >= 4 ? 'bad' : '', `버린 값 ${r.dropped.length}개` + (r.dropped.length ? `: ${r.dropped.map((d) => `${d.i}번째 ${d.v}`).join(', ')}` : '')));
    if (!r.ok) { o.append(ol, el('p', 'bad', r.reason)); r.src.forEach((s) => o.append(tag(s))); return; }
    ol.append(el('li', '', `남은 ${r.kept}개 평균 Rm = ${r.Rm}`));
    if (r.R !== undefined) ol.append(el('li', '', `앤빌 보정 R = Rm × 80 / Ra = ${r.Rm} × 80 / ${D.num(it.inp.anvil)} = ${r.R}`));
    ol.append(el('li', '', `보정값 Δ ${r.delta >= 0 ? '+' : ''}${r.delta} → 보정반발경도 R0 = ${r.R0}`));
    ol.append(el('li', '', `재령 보정계수 α = ${r.alpha} (${r.alphaNote})`));
    o.append(ol);
    const t = el('table'); const h = el('tr'); ['추정식', '재령 28일(MPa)', '재령 보정 후(MPa)', '평균에 넣음'].forEach((x) => h.append(el('th', '', x))); t.append(h);
    r.fc.forEach((f) => { const tr = el('tr'); tr.append(el('td', '', f.name + (f.note ? ` (${f.note})` : '')), el('td', 'n', fmt(f.f28)), el('td', 'n', fmt(f.v)), el('td', '', f.used ? '○' : '')); t.append(tr); });
    const tw = el('div', 'tw'); tw.append(t); o.append(tw);
    const big = el('p', 'big', r.fcAvg === null ? '평균에 넣을 식을 고르세요' : `추정 압축강도 ${r.fcAvg} MPa` + (r.ct ? ` (코어 보정 Ct ${r.ct} 곱함)` : ''));
    o.append(big);
    if (r.ratio !== undefined) o.append(el('p', '', `설계기준강도 ${r.fck} MPa 대비 ${Math.round(r.ratio * 100)}% — 교량편 상태평가 기준표에서 강도 a~e 기준을 찾지 못해 안전성평가 자료로만 씁니다(확인 필요).`));
    else if (!fv().fck) o.append(el('p', 'muted', '시설물 공통값에 fck를 넣으면 설계강도 대비 비율을 보여 줍니다.'));
    if (!fv().built) o.append(el('p', 'warn', '※ 시설물 준공일이 없어 재령 보정 α=1.0으로 계산했습니다.'));
    const seen = new Set(); r.src.forEach((s) => { if (!seen.has(s.b)) { seen.add(s.b); o.append(tag(s)); } });
  }
  function outCb(r, it) {
    const o = $('cbOut'); o.textContent = ''; const xs = D.list(it.inp.readings); $('cbCount').textContent = `${xs.length}곳`;
    if (!r.ok) { o.append(el('p', 'muted', r.reason === '측정값이 없습니다' ? '측정값을 넣으면 계산합니다.' : r.reason)); return; }
    r.warn.forEach((w) => o.append(el('p', 'warn', '※ ' + w)));
    const ol = el('ol');
    ol.append(el('li', '', `평균 탄산화 깊이 ${r.avg}㎜, 최대 ${r.max}㎜ (등급에는 ${r.use} 사용)`));
    if (r.A !== undefined) ol.append(el('li', '', `탄산화 속도계수 A = C / √t = ${r.use === '최대' ? r.max : r.avg} / √${S.ageOf(fv(), it.date).years} = ${r.A} ㎜/√년`));
    else ol.append(el('li', 'warn', '준공일이 없어 속도계수를 내지 않았습니다.'));
    if (r.remain !== undefined) ol.append(el('li', '', `잔여 깊이 = ${r.coverFrom} ${r.cover} − ${r.use === '최대' ? r.max : r.avg} = ${r.remain}㎜`));
    if (r.T !== undefined && r.T !== null) ol.append(el('li', '', `설계 피복까지 다 탄산화되는 시간 T = (${fv().cover}/${r.A})² ≈ ${r.T}년, 남은 기간 약 ${r.life}년`));
    o.append(ol);
    if (r.grade) { const p = el('p', 'big', '탄산화 등급 '); p.append(gr(r.grade)); o.append(p); }
    const c = D.corrosion(it.inp.potential); if (c) o.append(el('p', '', `자연전위 ${it.inp.potential}mV → [표 8] ${c.cls}: ${c.text}`)), o.append(tag(c.src));
    r.src.forEach((s) => o.append(tag(s)));
    if (r.grade === 'd') o.append(el('p', 'muted', 'd와 e는 같은 잔여깊이 조건이고, 철근부식도 조사로 부식이 확인되면 e입니다.'));
  }
  function outCl(r, it) {
    const o = $('clOut'); o.textContent = '';
    if (!r.ok) { o.append(el('p', 'muted', '염화물량을 넣으면 등급을 냅니다.')); return; }
    r.warn.forEach((w) => o.append(el('p', 'warn', '※ ' + w)));
    if (r.conv) o.append(el('p', '', `${r.conv} = ${r.kg} ㎏/㎥`));
    const p = el('p', 'big', `전염화물 이온량 ${r.kg} ㎏/㎥ → 등급 `); p.append(gr(r.grade)); o.append(p);
    const c = D.corrosion(it.inp.potential); if (c) { o.append(el('p', '', `자연전위 ${it.inp.potential}mV → [표 8] ${c.cls}: ${c.text}`)); o.append(tag(c.src)); }
    r.src.forEach((s) => o.append(tag(s)));
  }
  function calc(k) {
    const it = formItem(k); const r = S.compute(it, fv());
    ({ rb: outRb, cb: outCb, cl: outCl })[k](r, it); return r;
  }
  ['rb', 'cb', 'cl'].forEach((k) => {
    document.querySelectorAll(`#p-${k} input, #p-${k} select, #p-${k} textarea`).forEach((e) => { if (e.id !== 'coreRows') e.addEventListener('input', () => calc(k)); });
    $(k + 'Save').onclick = () => {
      const { fac } = ctx(); if (!fac) { msg('시설물을 먼저 고르거나 적어 주세요.'); return; }
      const it = formItem(k); const r = S.compute(it, fv());
      if (!r.ok && k !== 'rb') { msg('값이 부족해 저장하지 않았습니다.'); return; }
      if (k === 'rb' && !D.list(it.inp.readings).length) { msg('측정값이 없습니다.'); return; }
      if (editing[k]) { const i = db.items.findIndex((x) => x.id === editing[k]); if (i >= 0) { it.id = editing[k]; db.items[i] = it; } }
      else { it.id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); db.items.push(it); }
      if (!S.save(db)) { msg('이 기기 저장 공간에 저장하지 못했습니다.'); return; }
      msg(`${it.위치 || '측점'}을(를) 저장했습니다${k === 'rb' && !r.ok ? ' (이 군은 무시 판정으로 결과 정리에서 빠집니다)' : ''}.`);
      lastMS = [it.부재, it.경간]; clearForm(k, true); refresh();
    };
    $(k + 'New').onclick = () => clearForm(k, true);
  });
  $('coreCalc').onclick = () => {
    const pairs = $('coreRows').value.split(/\n/).map((l) => l.trim().split(/[\s,]+/)).filter((p) => p.length >= 2);
    const ct = D.coreFactor(pairs); if (ct === null) { msg('코어강도와 추정강도를 한 줄에 둘씩 넣어 주세요.'); return; }
    $('rb-ct').value = ct; calc('rb'); msg(`코어 ${pairs.length}개로 Ct = ${ct}`);
  };

  // 30 결과 정리
  function table(t, head, rows, onRow) {
    t.textContent = ''; const h = el('tr'); head.forEach((x) => h.append(el('th', '', x))); const th = el('thead'); th.append(h); t.append(th);
    const tb = el('tbody');
    rows.forEach((r, ri) => { const tr = el('tr'); r.forEach((v) => { if (v instanceof Node) { const td = el('td'); td.append(v); tr.append(td); } else tr.append(el('td', typeof v === 'number' ? 'n' : '', fmt(v))); }); if (onRow) onRow(tr, ri); tb.append(tr); });
    if (!rows.length) { const tr = el('tr'); const td = el('td', 'muted', '저장한 결과가 없습니다.'); td.colSpan = head.length; tr.append(td); tb.append(tr); }
    t.append(tb);
  }
  function rowBtns(it) {
    const w = el('span'); const e = el('button', 'lk', '고치기'); e.type = 'button'; e.onclick = () => fill(it);
    const d = el('button', 'lk', '지우기'); d.type = 'button'; d.onclick = () => { if (!confirm(`${it.위치 || '측점'}을(를) 지울까요?`)) return; db.items = db.items.filter((x) => x.id !== it.id); S.save(db); refresh(); };
    w.append(e, d); return w;
  }
  function drawSum() {
    const { job, fac } = ctx(); const s = S.summary(db, job, fac); const v = s.fv;
    table($('tSum'), ['부재', '반발 측점', '추정강도 평균', '최소', '탄산화 측점', '최대 깊이(㎜)', '최소 잔여(㎜)', '탄산화 등급', '염화물 측점', '최대(㎏/㎥)', '염화물 등급'],
      s.rows.map((r) => [r.부재, r.반발측점, r.강도평균, r.강도최소, r.탄산화측점, r.탄산화최대, r.잔여최소, gr(r.탄산화등급), r.염화물측점, r.염화물최대, gr(r.염화물등급)]));
    const its = (k) => s.items.filter((x) => x.kind === k).sort((a, b) => (a.부재 || '').localeCompare(b.부재 || '', 'ko') || (a.위치 || '').localeCompare(b.위치 || '', 'ko', { numeric: true }));
    table($('tRb'), ['측점', '부재', '경간', '시험일', '버린 값', 'R0', 'α', '추정강도', 'fck 대비', ''], its('rb').map((it) => { const r = S.compute(it, v); return [it.위치, it.부재, it.경간, it.date, r.dropped ? r.dropped.length : null, r.ok ? r.R0 : '군 무시', r.alpha, r.fcAvg, r.ratio ? Math.round(r.ratio * 100) + '%' : null, rowBtns(it)]; }));
    table($('tCb'), ['측점', '부재', '경간', '시험일', '평균', '최대', 'A(㎜/√년)', '잔여(㎜)', '등급', ''], its('cb').map((it) => { const r = S.compute(it, v); return [it.위치, it.부재, it.경간, it.date, r.avg, r.max, r.A, r.remain, gr(r.grade), rowBtns(it)]; }));
    table($('tCl'), ['측점', '부재', '경간', '시험일', '㎏/㎥', '등급', ''], its('cl').map((it) => { const r = S.compute(it, v); return [it.위치, it.부재, it.경간, it.date, r.kg, gr(r.grade), rowBtns(it)]; }));
  }
  function refresh() { ['rb', 'cb', 'cl'].forEach((k) => { if (!editing[k] && !$(k + '-위치').value) $(k + '-위치').value = nextPt(k); calc(k); }); if (!$('p-sum').hidden) drawSum(); }

  // 엑셀
  $('xlsx').onclick = () => {
    const { job, fac } = ctx(); const jn = (jobs.jobs.find((j) => j.id === job) || {}).name || '과업없음';
    const facs = [...new Set(db.items.filter((x) => x.job === job).map((x) => x.fac))];
    if (!facs.length) { msg('이 과업에 저장한 시험 결과가 없습니다.'); return; }
    const sum = [['시설물', '부재', '반발 측점', '추정강도 평균(MPa)', '최소(MPa)', '탄산화 측점', '최대 깊이(㎜)', '최소 잔여(㎜)', '탄산화 등급', '염화물 측점', '최대(㎏/㎥)', '염화물 등급']];
    const rb = [['시설물', '측점', '부재', '경간', '시험일', '측정값', '측정 개수', '1차 평균', '버린 값', 'Rm', '앤빌 Ra', 'Δ', 'R0', '재령(일)', 'α', ...D.FORMULAS.map((f) => f.name + '(MPa)'), '평균에 넣은 식', 'Ct', '추정강도(MPa)', 'fck', 'fck 대비', '판정']];
    const cb = [['시설물', '측점', '부재', '경간', '시험일', '측정값(㎜)', '평균', '최대', '재령(년)', 'A(㎜/√년)', '피복(㎜)', '피복 출처', '잔여(㎜)', 'T(년)', '남은 기간(년)', '자연전위(mV)', '등급']];
    const cl = [['시설물', '측점', '부재', '경간', '시험일', '전염화물(㎏/㎥)', '환산', '자연전위(mV)', '등급']];
    facs.forEach((f) => {
      const s = S.summary(db, job, f); const v = s.fv;
      s.rows.forEach((r) => sum.push([f, r.부재, r.반발측점, r.강도평균, r.강도최소, r.탄산화측점, r.탄산화최대, r.잔여최소, r.탄산화등급, r.염화물측점, r.염화물최대, r.염화물등급]));
      s.items.forEach((it) => {
        const r = S.compute(it, v); const a = S.ageOf(v, it.date);
        if (it.kind === 'rb') rb.push([f, it.위치, it.부재, it.경간, it.date, D.list(it.inp.readings).join(' '), r.n, r.mean1, (r.dropped || []).map((d) => d.v).join(' '), r.Rm, D.num(it.inp.anvil), r.delta, r.ok ? r.R0 : '', a.days, r.alpha, ...D.FORMULAS.map((F) => { const x = (r.fc || []).find((y) => y.id === F.id); return x ? x.v : ''; }), (r.fc || []).filter((x) => x.used).map((x) => x.name).join(', '), r.ct || '', r.fcAvg, D.num(v.fck), r.ratio ? Math.round(r.ratio * 100) + '%' : '', r.ok ? '' : '버린 값 4개 이상: 군 무시']);
        if (it.kind === 'cb') cb.push([f, it.위치, it.부재, it.경간, it.date, D.list(it.inp.readings).join(' '), r.avg, r.max, a.years, r.A, r.cover, r.coverFrom, r.remain, r.T, r.life, D.num(it.inp.potential), r.grade]);
        if (it.kind === 'cl') cl.push([f, it.위치, it.부재, it.경간, it.date, r.kg, r.conv || '', D.num(it.inp.potential), r.grade]);
      });
    });
    const basis = [['항목', '근거']].concat(Object.values(D.SRC).map((s) => [LVN[s.lv], s.b]));
    const bytes = window.FieldLib.xlsx([{ name: '내구성요약', rows: sum }, { name: '반발경도', rows: rb }, { name: '탄산화', rows: cb }, { name: '염화물', rows: cl }, { name: '근거', rows: basis }]);
    const p2 = (n) => String(n).padStart(2, '0'); const d = new Date();
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `내구성시험_${jn}_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.xlsx`.replace(/[\\/:*?"<>|\s]+/g, '_'); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg('결과 엑셀을 만들었습니다.');
  };

  drawFacs(); loadFv();
  ['rb', 'cb', 'cl'].forEach((k) => { $(k + '-date').value = today(); });
  refresh();
  if (qs.get('tab')) showTab(qs.get('tab'));
})();
