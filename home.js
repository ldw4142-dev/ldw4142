(async function () {
  const { el, icon, chip, loadCfg, drawSite, buildNav } = WB;
  const J = window.JOBS;
  const cfg = await loadCfg('');
  if (cfg.title) { document.title = cfg.title; document.querySelectorAll('.ttl').forEach((n) => { n.textContent = cfg.title; }); }
  drawSite(document.getElementById('site'), false, '', cfg.stages);
  buildNav(document.getElementById('nav'), cfg, '', 'home');
  const grid = document.getElementById('grid');
  const section = (title, more) => { const s = el('section', 'grp wide'); const h = el('div', 'gh'); h.append(el('h2', '', title)); if (more) { const a = el('a', 'more', more[0]); a.href = more[1]; h.append(a); } s.append(h); return s; };

  // 1) 33개 화면 순서표: 다섯 영역(참고 사이트 매뉴얼과 같은 순서·구성, 이름·디자인은 우리 것)
  let A = { areas: [] };
  try { A = await (await fetch('areas.json', { cache: 'no-cache' })).json(); } catch (e) { /* 없으면 빈 순서표 */ }
  const db = J.load(); const act = db.jobs.find((x) => x.id === db.active);
  const all = A.areas.reduce((n, a) => n + a.screens.length, 0);
  const ready = A.areas.reduce((n, a) => n + a.screens.filter((s) => s.status !== 'soon').length, 0);
  const s0 = section('일의 순서 · 33개 화면');
  s0.append(el('p', 'lead', `다섯 영역, ${all}개 화면을 일하는 순서대로 놓았습니다. 지금 쓸 수 있는 화면 ${ready}개, 준비 중 ${all - ready}개. 준비 중인 번호는 만드는 대로 열립니다.`));
  A.areas.forEach((a) => {
    const box = el('section', 'area'); box.id = 'a' + a.no;
    const h = el('div', 'ah'); h.append(el('span', 'ano', String(a.no)), el('h3', '', a.title), el('small', '', a.desc)); box.append(h);
    const ol = el('ol', 'scr');
    a.screens.forEach((s) => {
      const on = s.status !== 'soon' && s.href;
      const li = el('li', on ? '' : 'soon');
      const row = el(on ? 'a' : 'div', 'srow2');
      if (on) row.href = s.href + (s.job && act ? (s.href.indexOf('?') >= 0 ? '&' : '?') + 'job=' + encodeURIComponent(act.id) : '');
      row.append(el('span', 'sno', String(s.no)));
      const body = el('span', 'sbody');
      body.append(el('b', '', s.title), el('span', 'swhat', s.what));
      const meta = [s.via, s.basis].filter(Boolean).join(' · ');
      if (meta) body.append(el('small', '', meta));
      row.append(body, chip(s.status));
      li.append(row); ol.append(li);
    });
    box.append(ol); s0.append(box);
  });
  if (A.note) s0.append(el('p', 'muted', A.note));
  grid.append(s0);

  // 2) 진행 중 과업
  const s1 = section('진행 중 과업', ['전체 보기 · 백업', 'job/']);
  const jrow = el('div', 'jobrow');
  const list = J.sorted(db, cfg.stages).filter((j) => J.progress(j, cfg.stages).pct < 100).slice(0, 6);
  list.forEach((j) => {
    const pr = J.progress(j, cfg.stages); const n = J.dday(j.due);
    const c = el('a', 'tile job'); c.href = 'job/?id=' + j.id;
    const top = el('div', 'ttop'); top.append(el('span', 'kind k-' + j.kind, (cfg.kinds || {})[j.kind] || ''), el('h3', '', j.name || '이름 없는 과업'));
    if (n !== null) top.append(el('span', 'dd' + (n < 0 ? ' late' : n <= 7 ? ' near' : ''), J.ddayText(n)));
    c.append(top);
    const bar = el('div', 'bar'); const f = el('i'); f.style.width = pr.pct + '%'; bar.append(f); c.append(bar);
    c.append(el('p', '', pr.next ? `${pr.stage.title} · 다음: ${pr.next.t}` : '공정 완료'));
    jrow.append(c);
  });
  const add = el('a', 'tile empty'); add.href = 'job/?new=1'; add.textContent = list.length ? '+ 새 과업' : '+ 첫 과업 등록 (발주처 · 시설물 · 납품기한)'; jrow.append(add);
  s1.append(jrow); grid.append(s1);

  // 3) 우리 도구(33개 밖): 도로차단·드론·GPS 등과 업무별 기준
  const s2 = section('우리 도구 · 업무별 기준');
  const trow = el('div', 'taskrow');
  (cfg.tools || []).filter((t) => t.href !== 'expansion/' && t.href !== 'report/').forEach((t) => {
    const c = el('a', 'tile'); c.href = t.href;
    const top = el('div', 'ttop'); const ib = el('span', 'ibox'); ib.append(icon(t.icon, 24)); top.append(ib, el('h3', '', t.title)); c.append(top);
    c.append(el('p', '', t.desc));
    const m = el('div', 'meta'); m.append(el('span', 'chip', t.phase), chip(t.status)); c.append(m);
    trow.append(c);
  });
  [['nde/', '비파괴 수량·야장', '시설물별 비파괴 시험 수량 산출과 야장'], ['log/', '비파괴 데이터 정리', '시험 기록 정리'], ['scope/', '과업·수량 확인', '과업 범위와 수량 확인']].forEach(([href, t, d]) => {
    const c = el('a', 'tile'); c.href = href; const top = el('div', 'ttop'); const ib = el('span', 'ibox'); ib.append(icon('nde', 24)); top.append(ib, el('h3', '', t)); c.append(top, el('p', '', d)); trow.append(c);
  });
  (cfg.tasks || []).forEach((t) => {
    const c = el('a', 'tile task'); c.href = 'task/?id=' + t.id;
    const top = el('div', 'ttop'); top.append(el('span', 'tno', t.no), el('h3', '', t.title)); c.append(top);
    c.append(el('p', '', t.defn));
    const m = el('div', 'meta'); m.append(el('span', 'chip soft', '주기 ' + t.cycle)); c.append(m);
    trow.append(c);
  });
  s2.append(trow); grid.append(s2);

  // 4) 내 자동화 도구: 직접 만든 프로그램(.exe .py .bat 엑셀 매크로 LISP 웹). 브라우저는 PC 프로그램을 직접 실행하지 못하므로 위치를 복사해 씁니다.
  const TYPE = { exe: 'EXE', py: 'Python', bat: '배치', xlsm: '엑셀 매크로', lisp: 'AutoCAD LISP', web: '웹' };
  const s3 = section('내 자동화 도구');
  const mrow = el('div', 'taskrow');
  (cfg.myTools || []).forEach((t) => {
    const web = t.type === 'web' && t.href;
    const c = el(web ? 'a' : 'div', 'tile mytool'); if (web) c.href = t.href;
    const top = el('div', 'ttop'); top.append(el('span', 'ftype', TYPE[t.type] || t.type), el('h3', '', t.title)); c.append(top);
    if (t.how) c.append(el('p', '', t.how));
    const m = el('div', 'meta'); if (t.status) m.append(chip(t.status));
    if (!web && t.where) {
      const b = el('button', 'copy', '위치 복사'); b.type = 'button'; b.title = t.where;
      b.onclick = async () => { try { await navigator.clipboard.writeText(t.where); b.textContent = '복사됨'; } catch (e) { b.textContent = t.where; } setTimeout(() => { b.textContent = '위치 복사'; }, 1600); };
      m.append(b);
    }
    c.append(m); mrow.append(c);
  });
  for (let i = 0; i < (cfg.mySlots || 0); i++) { const e = el('div', 'tile empty', '빈 자리 · tiles.json myTools에 추가'); mrow.append(e); }
  s3.append(mrow); grid.append(s3);

  // 5) 최근 업데이트 3개만(전체는 업데이트 기록 화면)
  try {
    const u = await (await fetch('updates.json', { cache: 'no-cache' })).json();
    const box = document.getElementById('updates');
    if (u.items && u.items.length) {
      const h = el('div', 'gh'); h.append(el('h2', '', '최근 업데이트')); const a = el('a', 'more', `전체 ${u.items.length}개 보기`); a.href = 'updates/'; h.append(a); box.append(h);
      const ul = el('ul', 'ulist');
      u.items.slice(0, 3).forEach((it) => { const li = el('li'); li.append(el('time', '', it.date.slice(5).replace('-', '/'))); const d = el('div'); d.append(el('b', '', it.title)); li.append(d); ul.append(li); });
      box.append(ul);
    }
  } catch (e) { /* updates.json 없으면 생략 */ }
})();
