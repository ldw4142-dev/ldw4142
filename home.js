// 오늘 현장과 진행 중인 과업, 프로그램 도구함
(async function () {
  const { el, icon, STATUS, loadCfg, drawSite } = WB;
  const J = window.JOBS;
  const cfg = await loadCfg('');
  if (cfg.title) { document.title = cfg.title; document.querySelectorAll('.ttl').forEach((n) => { n.textContent = cfg.title; }); }
  const now = new Date();
  document.getElementById('today').textContent = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} (${'일월화수목금토'[now.getDay()]})`;
  drawSite(document.getElementById('site'), false, '', cfg.stages);

  const db = J.load();
  const open = J.sorted(db, cfg.stages).filter((j) => J.progress(j, cfg.stages).pct < 100);

  // 1) 업무 3칸: 업무 화면으로, 진행 중 과업 수
  const kinds = document.getElementById('kinds');
  (cfg.tasks || []).forEach((t) => {
    const a = el('a', 'kind-tab'); a.href = 'task/?id=' + t.id; a.append(el('b', '', t.title));
    const n = open.filter((j) => j.kind === t.id).length; if (n) { const c = el('span', 'kn', String(n)); c.title = `진행 중 과업 ${n}개`; a.append(c); }
    kinds.append(a);
  });

  // 2) 도구 큰 버튼: 현장 어플 · 과업 관리 · 단계 수행 가이드 + tiles.json 공통 도구
  const sub = (t) => [t.phase, t.status && t.status !== 'ok' ? STATUS[t.status] || t.status : ''].filter(Boolean).join(' · ');
  const tools = [
    { title: '현장 어플', href: 'field/', icon: 'damage', phase: '손상 기록 · 전차 비교' },
    { title: '과업 관리', href: 'job/', icon: 'list', phase: open.length ? `진행 중 ${open.length} · 백업` : '과업 등록 · 백업' },
    { title: '단계 수행 가이드', href: 'guide/', icon: 'doc', phase: '업무별 순서 · 근거 쪽수' }
  ].concat(cfg.tools || [], [
    { title: '비파괴 수량산출', href: 'nde/', icon: 'nde', phase: '재료시험 · 조사 수량' },
    { title: '데이터 정리', href: 'log/', icon: 'list', phase: '비파괴 시험 기록' }
  ]);
  const tg = document.getElementById('tools');
  tools.forEach((t) => {
    const a = el('a', 'ltile'); a.href = t.href; if (t.desc) a.title = t.desc;
    const ib = el('span', 'lic'); ib.append(icon(t.icon, 28)); a.append(ib, el('b', '', t.title));
    const s = sub(t); if (s) a.append(el('small', '', s));
    tg.append(a);
  });

  const mode = document.getElementById('fieldMode');
  const search = document.getElementById('searchTools');
  const fieldTools = new Set(['field/', 'gps/', 'drone/', 'log/', 'nde/', 'roadblock/']);
  const normalize = (value) => value.toLowerCase().replace(/\s/g, '');
  function filterTools() {
    const field = document.body.classList.contains('in-field');
    const query = normalize(search.value);
    tools.forEach((tool, i) => {
      const card = tg.children[i];
      card.hidden = (field && !fieldTools.has(tool.href)) ||
        !normalize(card.textContent + card.title).includes(query);
    });
    document.getElementById('noTools').hidden = !!tg.querySelector('a:not([hidden])');
  }
  search.oninput = filterTools;
  mode.onclick = () => {
    const on = document.body.classList.toggle('in-field');
    mode.setAttribute('aria-pressed', String(on));
    mode.textContent = on ? '전체 도구로 돌아가기' : '현장 모드';
    search.value = '';
    filterTools();
  };

  // 3) 내 PC 자동화: 브라우저는 PC 프로그램을 직접 실행하지 못하므로 위치를 복사해 씁니다.
  const TYPE = { exe: 'EXE', py: 'PY', bat: 'BAT', xlsm: 'XLSM', lisp: 'LISP', web: '웹' };
  const mg = document.getElementById('mine');
  (cfg.myTools || []).forEach((t) => {
    const web = t.type === 'web' && t.href;
    const c = el(web ? 'a' : 'div', 'mtile'); if (web) c.href = t.href; if (t.how) c.title = t.how;
    c.append(el('span', 'ftype', TYPE[t.type] || t.type));
    const tx = el('span', 'mtx'); tx.append(el('b', '', t.title)); if (t.status && t.status !== 'ok') tx.append(el('small', '', STATUS[t.status] || t.status)); c.append(tx);
    if (!web && t.where) {
      const b = el('button', 'copy', '위치 복사'); b.type = 'button'; b.title = t.where;
      b.onclick = async () => { try { await navigator.clipboard.writeText(t.where); b.textContent = '복사됨'; } catch (e) { b.textContent = t.where; } setTimeout(() => { b.textContent = '위치 복사'; }, 1600); };
      c.append(b);
    }
    mg.append(c);
  });

  // 4) 진행 중 과업: 마감 가까운 순, 이름과 D-day만
  const jc = document.getElementById('jobs');
  open.forEach((j) => {
    const a = el('a', 'jchip' + (j.id === db.active ? ' on' : '')); a.href = 'job/?id=' + j.id;
    a.append(el('b', '', j.name || '이름 없는 과업'));
    const n = J.dday(j.due); if (n !== null) a.append(el('span', 'dd' + (n < 0 ? ' late' : n <= 7 ? ' near' : ''), J.ddayText(n)));
    a.append(el('span', 'percent', J.progress(j, cfg.stages).pct + '%'));
    jc.append(a);
  });
  const add = el('a', 'jchip add'); add.href = 'job/?new=1'; add.textContent = open.length ? '+ 새 과업' : '+ 첫 과업 등록 (발주처 · 시설물 · 납품기한)'; jc.append(add);

  const site = document.getElementById('site');
  function syncJob() {
    const current = J.load().active;
    jc.querySelectorAll('.jchip:not(.add)').forEach((chip, i) => {
      chip.classList.toggle('on', open[i].id === current);
    });
    tools.forEach((tool, i) => {
      if (['field/', 'log/', 'nde/', 'report/'].includes(tool.href)) {
        tg.children[i].href = tool.href + (current ? '?job=' + encodeURIComponent(current) : '');
      }
    });
  }
  site.addEventListener('change', syncJob);
  site.addEventListener('submit', syncJob);
  syncJob();

  // 5) 최근 업데이트 한 줄(전체는 업데이트 기록 화면)
  try {
    const u = await (await fetch('updates.json', { cache: 'no-cache' })).json();
    const box = document.getElementById('updates');
    if (u.items && u.items.length) {
      const it = u.items[0];
      box.append(document.createTextNode('최근 업데이트 '), el('time', '', it.date.slice(5).replace('-', '/')), document.createTextNode(' '), el('span', 'ut', it.title), document.createTextNode(' · '));
      const a = el('a', '', `전체 ${u.items.length}개`); a.href = 'updates/'; box.append(a);
    }
  } catch (e) { /* updates.json 없으면 생략 */ }
})();
