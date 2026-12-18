(async function () {
  const { el, loadCfg, buildNav } = WB;
  const J = window.JOBS;
  const cfg = await loadCfg('../');
  const main = document.getElementById('main');
  const q = new URLSearchParams(location.search);
  let db = J.load();
  const KINDS = cfg.kinds || {};
  const j0 = db.jobs.find((x) => x.id === q.get('id'));
  // 과업 화면에서는 그 과업의 업무 메뉴가 켜지고, 뒤로 가기는 그 업무의 과업 목록으로 갑니다.
  buildNav(document.getElementById('nav'), cfg, '../', j0 ? j0.kind : 'jobs');
  const back = document.querySelector('header .back');
  const setBack = (k) => { if (back && KINDS[k]) { back.href = '../task/?id=' + k; back.textContent = '← ' + KINDS[k] + ' 과업'; } };
  if (j0) setBack(j0.kind);
  const GRADES = ['', 'A', 'B', 'C', 'D', 'E'];

  if (q.get('new')) {
    const j = J.blank(q.get('kind') || 'periodic'); db.jobs.push(j); J.setActive(db, j.id);
    location.replace('./?id=' + j.id); return;
  }
  const j = db.jobs.find((x) => x.id === q.get('id'));
  if (!j) return drawList();

  // ---------- 과업 상세 ----------
  const save = () => { const k = db.jobs.findIndex((x) => x.id === j.id); db.jobs[k] = j; J.save(db); };
  const setTitle = () => { document.getElementById('title').textContent = j.name || '새 과업'; document.title = (j.name || '새 과업') + ' · 과업 관리'; };
  setTitle();

  const card = (title, cls) => { const c = el('section', 'card' + (cls ? ' ' + cls : '')); c.append(el('h2', '', title)); return c; };
  const cols = el('div', 'tcols'); const left = el('div', 'tleft'); const right = el('div', 'tright');

  // 기본 정보(입력하면 바로 저장)
  const info = card('기본 정보');
  const f = el('div', 'sform');
  const field = (key, label, type, opts) => {
    const l = el('label'); l.append(el('span', '', label));
    let i;
    if (type === 'select') { i = el('select'); opts.forEach(([v, t]) => i.append(new Option(t, v, false, j[key] === v))); }
    else if (type === 'area') { i = el('textarea'); i.rows = 3; }
    else { i = el('input'); i.type = type; }
    if (type !== 'select') i.value = j[key] || '';
    i.oninput = i.onchange = () => { j[key] = i.value; save(); if (key === 'name') setTitle(); if (key === 'kind') setBack(j.kind); if (key === 'kind' || key === 'grade' || key === 'completed' || key === 'due' || key === 'start' || key === 'facilities') redraw(); if (key === 'facilities') { drawFac(); drawSpans(); } if (db.active === j.id) J.setActive(db, j.id); };
    l.append(i); if (type === 'area') l.classList.add('full'); f.append(l);
  };
  field('name', '과업명', 'text');
  field('client', '발주처 · 관리주체', 'text');
  field('kind', '업무', 'select', Object.keys(KINDS).map((k) => [k, KINDS[k]]));
  field('start', '착수일', 'date');
  field('siteDate', '현장조사일', 'date');
  field('due', '납품기한', 'date');
  field('facilities', '시설물 (한 줄에 하나)', 'area');
  info.append(f);
  // 여러 시설물 과업: 오늘 현장에 갈 시설물을 고르면 드론·도로차단·GPS·과업범위 칸에 그 이름이 들어갑니다.
  const facBox = el('div', 'sform'); info.append(facBox);
  function drawFac() {
    facBox.textContent = ''; const l = J.facList(j); if (l.length < 2) return;
    const lb = el('label'); lb.append(el('span', '', '오늘 갈 시설물'));
    const sel = el('select'); l.forEach((x) => sel.append(new Option(x, x, false, x === J.todayFac(j))));
    sel.onchange = () => { j.siteFac = sel.value; save(); if (db.active === j.id) J.setActive(db, j.id); };
    lb.append(sel); facBox.append(lb);
  }
  drawFac();
  // 시설물별 경간 구성: 현장 어플의 경간 선택 목록으로 쓰입니다(쉼표로 구분, 비우면 현장에서 직접 입력).
  const spanBox = el('div', 'sform'); info.append(spanBox);
  function drawSpans() {
    spanBox.textContent = ''; const l = J.facList(j); if (!l.length) return;
    l.forEach((fac) => {
      const lb = el('label', 'full'); lb.append(el('span', '', '경간 구성 · ' + fac.split('(')[0].trim()));
      const i = el('input'); i.type = 'text'; i.placeholder = '예: A1-P1, P1-P2, P2-A2'; i.value = (j.spans && j.spans[fac]) || '';
      i.oninput = () => { j.spans = j.spans || {}; if (i.value.trim()) j.spans[fac] = i.value; else delete j.spans[fac]; save(); };
      lb.append(i); spanBox.append(lb);
    });
    spanBox.append(el('p', 'note full', '현장 어플에서 이 과업을 열면 경간 선택 목록이 됩니다. 비워 두면 현장에서 직접 입력합니다.'));
  }
  drawSpans();
  const act = el('div', 'srow');
  const on = el('button', db.active === j.id ? 'sec' : 'pri', db.active === j.id ? '오늘 현장으로 선택됨' : '오늘 현장으로');
  on.type = 'button'; on.onclick = () => { J.setActive(db, j.id); on.textContent = '오늘 현장으로 선택됨'; on.className = 'sec'; };
  act.append(on); info.append(act);
  left.append(info);

  const dyn = el('div', 'tleft'); left.append(dyn);
  const dynR = el('div', 'tright'); right.append(dynR);

  function checklist(title, items, bag, note) {
    const c = card(title);
    const got = items.filter((it) => bag[it.id]).length;
    c.querySelector('h2').append(el('span', 'cnt', ` ${got}/${items.length}`));
    const ul = el('ul', 'checks');
    items.forEach((it0) => {
      const it = J.itemFor(it0, j.kind);
      const li = el('li'); const lab = el('label'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!bag[it.id];
      cb.onchange = () => { if (cb.checked) bag[it.id] = J.ymd(new Date()); else delete bag[it.id]; save(); redraw(); };
      const tx = el('span', 'ctx'); tx.append(el('span', '', it.t + (it.opt ? ' (필요 시)' : '')), WB.basisTag(it));
      lab.append(cb, tx);
      if (bag[it.id] && typeof bag[it.id] === 'string') lab.append(el('small', '', bag[it.id].slice(5).replace('-', '/')));
      const due = bag === j.done ? J.itemDue(it, j) : null;
      if (it.due && bag === j.done && !bag[it.id]) {
        const n = due ? J.dday(due) : null;
        lab.append(el('small', 'due' + (n === null ? '' : n < 0 ? ' late' : n <= 3 ? ' near' : ''), due ? `기한 ${due.slice(5).replace('-', '/')} · ${J.ddayText(n)}` : (it.due.from === 'start' ? '착수일을 넣으면 기한 계산' : '점검 완료일을 넣으면 기한 계산')));
      }
      li.append(lab);
      if (it.href) { const a = el('a', 'open', '열기'); a.href = '../' + it.href.replace('{job}', encodeURIComponent(j.id));
        // 과업 번호를 받지 않는 도구(도로차단·드론·GPS)는 오늘 현장 기준이므로 이 과업을 오늘 현장으로 맞춘 뒤 엽니다.
        if (it.href.indexOf('{job}') < 0) a.onclick = () => { if (db.active !== j.id) J.setActive(db, j.id); };
        li.append(a); }
      ul.append(li);
    });
    c.append(ul); if (note) c.append(el('p', 'note', note));
    return c;
  }

  const openSt = {}; // 사용자가 펼치거나 접은 단계
  function redraw() {
    dyn.textContent = ''; dynR.textContent = '';
    const pr = J.progress(j, cfg.stages);
    const head = el('section', 'card');
    head.append(el('h2', '', `공정 ${pr.pct}% · ${pr.done}/${pr.total}`));
    const bar = el('div', 'bar'); const fi = el('i'); fi.style.width = pr.pct + '%'; bar.append(fi); head.append(bar);
    const n = J.dday(j.due);
    head.append(el('p', 'note', [pr.next ? `지금: ${pr.stage.title} · 다음 할 일: ${pr.next.t}` : '모든 공정을 마쳤습니다', n === null ? '납품기한 미입력' : `납품 ${J.ddayText(n)}`].join(' · ')));
    dyn.append(head);
    // 공정 단계는 지금 단계만 펼치고 나머지는 접어 둡니다(폰에서 39개 항목을 다 내려보지 않도록). 누르면 펼침.
    (cfg.stages || []).forEach((s, k) => {
      const items = s.items.filter((it) => J.applies(it, j.kind));
      if (!items.length) return;
      const c = checklist(`${k + 1}. ${s.title}`, items, j.done);
      const got = items.filter((it) => j.done[it.id]).length;
      const d = el('details', 'stage'); d.dataset.stage = s.id;
      d.open = s.id in openSt ? openSt[s.id] : pr.stage === s;
      const sm = el('summary'); sm.append(c.querySelector('h2'));
      if (got === items.length) sm.append(el('span', 'sdone', '완료'));
      else if (pr.stage === s) sm.append(el('span', 'snow', '지금'));
      d.ontoggle = () => { openSt[s.id] = d.open; };
      d.append(sm, ...c.childNodes); c.textContent = ''; c.append(d); dyn.append(c);
    });

    // 오른쪽: 준비물 · 검수 · 차기 시기 · 메모
    const task = (cfg.tasks || []).find((t) => t.id === j.kind) || {};
    dynR.append(checklist('현장 준비물', (cfg.kit || []).filter((it) => J.applies(it, j.kind)), j.kit));
    const rv = (task.check || []).concat(cfg.review || []).filter((x, i, a) => a.findIndex((y) => y.t === x.t) === i);
    dynR.append(checklist('검수 체크 (납품 전)', rv, j.review, '항목마다 근거 수준을 표시했습니다. 지침·자료 기준 항목은 세부지침(2026.1) 원문 쪽수나 국토안전관리원 개정 안내 자료로 확인했습니다.'));

    const nx = card('차기 점검 시기 (참고)');
    const g = el('div', 'sform');
    const l1 = el('label'); l1.append(el('span', '', '점검 완료일')); const i1 = el('input'); i1.type = 'date'; i1.value = j.completed || ''; i1.onchange = () => { j.completed = i1.value; save(); redraw(); }; l1.append(i1); g.append(l1);
    nx.append(g);
    // 등급은 시설물마다 지정되므로 시설물이 여럿이면 줄마다 고릅니다(시행령 제12조, 안전등급은 시설물별).
    const facs = J.facList(j); const rows = facs.length > 1 ? facs : [''];
    const why = (r) => (r.rule === 'half' ? '반기에 1회 이상 → 다음 반기 안 (시행령 별표 3)'
      : r.rule === 'season' ? `D·E등급은 해빙기·우기·동절기 전 각 1회 → ${r.text} (시행령 별표 3 비고 3)`
        : `기준일 ${r.base}(완료한 달의 마지막 날) + ${r.months}개월 (시행령 별표 3, 2026.8.28 시행)`);
    rows.forEach((fac) => {
      const box = el('div', facs.length > 1 ? 'nxrow' : '');
      const lg = el('label'); lg.append(el('span', '', fac ? fac + ' 지정 등급' : '지정 등급'));
      const sg = el('select'); const cur = J.gradeOf(j, fac); GRADES.forEach((x) => sg.append(new Option(x || '선택', x, false, cur === x)));
      sg.onchange = () => { if (fac) { j.grades = Object.assign({}, j.grades, { [fac]: sg.value }); } else j.grade = sg.value; save(); redraw(); };
      lg.append(sg); const gf = el('div', 'sform'); gf.append(lg); box.append(gf);
      const r = J.nextDue(j.kind, J.gradeOf(j, fac), j.completed, cfg.cycles);
      box.append(el('p', 'big', r ? (r.from ? `${r.from} ~ ${r.due}` : `${r.due} 까지`) : '완료일과 등급을 넣으면 계산합니다'));
      if (r) box.append(el('p', 'note', why(r)));
      nx.append(box);
    });
    nx.append(el('p', 'note', (cfg.cycles || {}).note || ''));
    dynR.append(nx);
    dynR.append(WB.sourcesCard(cfg));

    const mm = card('메모 · 발주처 요청사항');
    const ta = el('textarea'); ta.rows = 5; ta.value = j.memo || ''; ta.oninput = () => { j.memo = ta.value; save(); }; mm.append(ta);
    dynR.append(mm);

    const del = el('button', 'danger', '이 과업 지우기'); del.type = 'button';
    del.onclick = () => { if (confirm(`"${j.name || '이름 없는 과업'}"을(를) 지울까요? 되돌릴 수 없습니다.`)) { db.jobs = db.jobs.filter((x) => x.id !== j.id); if (db.active === j.id) db.active = ''; J.save(db); location.replace('./'); } };
    dynR.append(del);
  }
  redraw();
  cols.append(left, right); main.append(cols);

  // ---------- 과업 목록 · 백업 ----------
  function drawList() {
    const top = el('div', 'srow');
    Object.keys(KINDS).forEach((k) => { const a = el('a', 'btn', '+ ' + KINDS[k]); a.href = './?new=1&kind=' + k; top.append(a); });
    main.append(top);
    const rows = J.sorted(db, cfg.stages);
    if (!rows.length) main.append(el('p', 'muted', '아직 과업이 없습니다. 위 버튼으로 첫 과업을 등록하세요.'));
    const wrap = el('div', 'jobrow');
    rows.forEach((x) => {
      const pr = J.progress(x, cfg.stages); const n = J.dday(x.due);
      const c = el('a', 'tile job'); c.href = './?id=' + x.id;
      const t = el('div', 'ttop'); t.append(el('span', 'kind k-' + x.kind, KINDS[x.kind] || ''), el('h3', '', x.name || '이름 없는 과업'));
      if (n !== null) t.append(el('span', 'dd' + (pr.pct === 100 ? '' : n < 0 ? ' late' : n <= 7 ? ' near' : ''), J.ddayText(n)));
      c.append(t);
      const bar = el('div', 'bar'); const fi = el('i'); fi.style.width = pr.pct + '%'; bar.append(fi); c.append(bar);
      c.append(el('p', '', [x.client, pr.next ? '다음: ' + pr.next.t : '공정 완료'].filter(Boolean).join(' · ')));
      wrap.append(c);
    });
    main.append(wrap);

    const bk = el('section', 'card'); bk.append(el('h2', '', '백업'));
    bk.append(el('p', 'note', '과업 기록은 이 기기 브라우저에만 있습니다. 브라우저 정리나 기기 변경 때 사라질 수 있으니 주기적으로 내려받아 두고, 다른 기기에서는 불러오기로 옮기세요.'));
    const r = el('div', 'srow');
    const ex = el('button', 'pri', '백업 내려받기'); ex.type = 'button';
    ex.onclick = () => { const b = new Blob([J.exportText(db)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '작업대_과업백업_' + J.ymd(new Date()) + '.json'; a.click(); };
    const csv = el('button', 'sec', '목록 CSV'); csv.type = 'button';
    csv.onclick = () => {
      const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const lines = [['과업명', '업무', '발주처', '시설물', '착수일', '현장조사일', '납품기한', '진행률', '다음 할 일', '완료일', '등급'].map(esc).join(',')];
      rows.forEach((x) => { const p = J.progress(x, cfg.stages); lines.push([x.name, KINDS[x.kind], x.client, String(x.facilities || '').replace(/\n/g, ' / '), x.start, x.siteDate, x.due, p.pct + '%', p.next ? p.next.t : '완료', x.completed, x.grade].map(esc).join(',')); });
      const b = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '과업목록_' + J.ymd(new Date()) + '.csv'; a.click();
    };
    const imL = el('label', 'btn sec'); imL.append(document.createTextNode('불러오기')); const im = el('input'); im.type = 'file'; im.accept = '.json,application/json'; im.hidden = true; imL.append(im);
    im.onchange = async () => { const fl = im.files[0]; if (!fl) return; try { const res = J.importText(await fl.text(), db); J.save(db); alert(`새로 ${res.added}개, 덮어쓴 것 ${res.updated}개를 불러왔습니다.`); location.reload(); } catch (e) { alert('불러오지 못했습니다: ' + e.message); } };
    r.append(ex, csv, imL); bk.append(r); main.append(bk);

    const clear = el('button', 'sec', '이 브라우저의 과업 기록 전체 삭제');
    clear.type = 'button';
    clear.onclick = () => {
      if (!confirm('진행 중·완료 과업과 체크 기록, 메모, 오늘 현장 정보를 모두 삭제합니다. 되돌릴 수 없습니다. 다른 작업대 탭을 먼저 닫아 주세요. 삭제할까요?')) return;
      try {
        localStorage.removeItem('site.v1');
        localStorage.removeItem(J.KEY);
      } catch {
        alert('삭제를 마치지 못했습니다. 브라우저 저장소 권한을 확인하세요.');
        return;
      }
      location.reload();
    };
    const cleanup = el('section', 'card');
    cleanup.append(el('h2', '', '과업 기록 삭제'),
      el('p', 'muted', '현장 사진, 개별 도구 자료, 내려받은 백업은 유지됩니다.'), clear);
    main.append(cleanup);
  }
})();
