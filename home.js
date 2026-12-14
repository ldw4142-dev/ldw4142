(async function () {
  const { el, icon, chip, loadCfg, drawSite, buildNav } = WB;
  const J = window.JOBS;
  const cfg = await loadCfg('');
  if (cfg.title) { document.title = cfg.title; document.querySelectorAll('.ttl').forEach((n) => { n.textContent = cfg.title; }); }
  drawSite(document.getElementById('site'), false, '', cfg.stages);
  buildNav(document.getElementById('nav'), cfg, '', 'home');
  const grid = document.getElementById('grid');
  const section = (title, more) => { const s = el('section', 'grp wide'); const h = el('div', 'gh'); h.append(el('h2', '', title)); if (more) { const a = el('a', 'more', more[0]); a.href = more[1]; h.append(a); } s.append(h); return s; };

  // 0) 작업 흐름 6단계: 오늘 과업의 자료가 어디까지 찼는지 한눈에(앞 단계 자료는 다음 단계로 자동으로 넘어감)
  const dbf = J.load(); const actf = dbf.jobs.find((x) => x.id === dbf.active) || null;
  const flow = section('작업 흐름' + (actf ? ' · ' + (actf.name || '이름 없는 과업') : ''), actf ? ['과업 바꾸기', 'job/'] : ['과업 만들기', 'job/?new=1']);
  flow.id = 'flow';
  flow.append(el('p', 'lead', '한 과업을 이 순서로 진행합니다. 앞 단계에 넣은 자료(시설물 카드, 손상 대장, 시험 기록, 사진)는 다음 단계가 그대로 읽으므로 두 번 입력하지 않습니다.'));
  const steps = el('ol', 'flow6'); flow.append(steps); grid.append(flow);
  const qj = actf ? '?job=' + encodeURIComponent(actf.id) : '';
  const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const facs = actf ? J.facList(actf).map((x) => x.split('(')[0].trim()) : [];
  let nRec = null;
  try {
    const d = await new Promise((res, rej) => { const r = indexedDB.open('field-record', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const all = await new Promise((res, rej) => { const q = d.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
    nRec = actf ? all.filter((r) => r.과업 === actf.id).length : all.length;
  } catch (e) { nRec = null; }
  const ov = ls('ovw.v1', {}); const du = ls('dura.v1', { items: [] }); const cd = ls('cond.v1', {}); const ex = actf ? ls('exp.v1:' + actf.id, null) : null;
  const pk = (o) => facs.map((f) => o[(actf ? actf.id : '') + '|' + f]).filter(Boolean);
  const nOv = pk(ov).filter((x) => Object.keys(x.ov || {}).length > 2 || (x.hist || []).length).length;
  const nDu = actf ? (du.items || []).filter((x) => x.job === actf.id).length : 0;
  const gr = pk(cd).map((x) => x.last && x.last.condGrade).filter(Boolean);
  const FL = [
    ['1', '개요·이력', 'overview/', '시설물 카드와 FMS 대장·실적', !actf ? '과업 먼저' : nOv ? `시설물 ${nOv}곳 입력` : '대장 올리기 전'],
    ['2', '외관조사', 'survey/', '현장 어플·도면에 손상 표시 → 망도·물량표', nRec === null ? '' : nRec ? `손상 ${nRec}건` : '기록 없음', [['현장 어플', 'field/'], ['도면 조사', 'survey/'], ['전차 비교', 'prev/'], ['집계·보수물량', 'tally/']]],
    ['3', '내구성조사', 'durability/', '반발경도·탄산화·염화물', nDu ? `측점 ${nDu}개` : '기록 없음', [['이동량', 'expansion/']]],
    ['4', '상태평가', 'condition/', '손상 자동 배정 → a~e → A~E', gr.length ? `${gr.join('·')} 등급` : '계산 전', [['3종 점검표', 'check3/']]],
    ['5', '보고서', 'hwp/', '장별 한글(hwpx)·부록 엑셀', gr.length && nRec ? '만들 수 있음' : '앞 단계 자료 필요', [['목차·원본 자료', 'report/']]],
    ['6', '현장 연동', 'field/', '태블릿·폰 기록 파일 주고받기, 사진 폴더 매칭', '서버 저장은 준비 중', [['사진 폴더 매칭', 'photomap/'], ['사진첩', 'album/']]]
  ];
  FL.forEach(([no, t, href, d, st, sub]) => {
    const li = el('li'); const a = el('a', 'f6'); a.href = href + qj;
    a.append(el('span', 'fno', no), el('b', '', t), el('small', '', d)); if (st) a.append(el('span', 'fst', st));
    li.append(a);
    if (sub) { const sl = el('div', 'fsub'); sub.forEach(([x, h]) => { const b = el('a', '', x); b.href = h + qj; sl.append(b); }); li.append(sl); }
    steps.append(li);
  });

  // 1) 33개 화면 순서표: 다섯 영역(참고 사이트 매뉴얼과 같은 순서·구성, 이름·디자인은 우리 것)
  let A = { areas: [] };
  try { A = await (await fetch('areas.json', { cache: 'no-cache' })).json(); } catch (e) { /* 없으면 빈 순서표 */ }
  const db = J.load(); const act = db.jobs.find((x) => x.id === db.active);
  const all = A.areas.reduce((n, a) => n + a.screens.length, 0);
  const ready = A.areas.reduce((n, a) => n + a.screens.filter((s) => s.status !== 'soon').length, 0);
  const s0 = section('33개 화면 전체 (참고 매뉴얼 순서)');
  s0.append(el('p', 'lead', `다섯 영역, ${all}개 화면을 일하는 순서대로 놓았습니다. 지금 쓸 수 있는 화면 ${ready}개, 준비 중 ${all - ready}개. 준비 중인 번호는 만드는 대로 열립니다.`));
  const hideL = el('label', 'hidesoon'); const hideC = el('input'); hideC.type = 'checkbox'; hideC.checked = localStorage.getItem('home.hideSoon') === '1';
  hideL.append(hideC, document.createTextNode(' 준비 중 화면 숨기기'));
  const applyHide = () => { s0.classList.toggle('nosoon', hideC.checked); try { localStorage.setItem('home.hideSoon', hideC.checked ? '1' : '0'); } catch (e) { /* 무시 */ } };
  hideC.onchange = applyHide; s0.append(hideL); setTimeout(applyHide);
  A.areas.forEach((a) => {
    const box = el('section', 'area'); box.id = 'a' + a.no;
    const on = a.screens.filter((x) => x.status !== 'soon').length;
    const h = el('div', 'ah'); h.append(el('span', 'ano', String(a.no)), el('h3', '', a.title), el('small', '', `${a.desc} · 쓸 수 있음 ${on}/${a.screens.length}`)); box.append(h);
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
