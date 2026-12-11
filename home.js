(async function () {
  const { el, icon, loadCfg, drawSite, buildNav } = WB;
  const cfg = await loadCfg('');
  if (cfg.title) { document.title = cfg.title; document.querySelectorAll('.ttl').forEach((n) => { n.textContent = cfg.title; }); }
  drawSite(document.getElementById('site'), false);
  buildNav(document.getElementById('nav'), cfg, '', 'home');

  const grid = document.getElementById('grid');
  // 업무 3개
  const s1 = el('section', 'grp wide');
  const h1 = el('div', 'gh'); h1.append(el('h2', '', '업무')); s1.append(h1);
  const row = el('div', 'taskrow');
  (cfg.tasks || []).forEach((t) => {
    const c = el('a', 'tile task'); c.href = 'task/?id=' + t.id;
    const top = el('div', 'ttop'); top.append(el('span', 'tno', t.no), el('h3', '', t.title)); c.append(top);
    c.append(el('p', '', t.defn));
    const m = el('div', 'meta'); m.append(el('span', 'chip', t.basis), el('span', 'chip soft', '주기 ' + t.cycle)); c.append(m);
    row.append(c);
  });
  s1.append(row); grid.append(s1);
  // 공통 도구
  const s2 = el('section', 'grp wide');
  const h2 = el('div', 'gh'); h2.append(el('h2', '', '공통 도구')); s2.append(h2);
  const trow = el('div', 'taskrow');
  (cfg.tools || []).forEach((t) => {
    const c = el('a', 'tile'); c.href = t.href;
    const top = el('div', 'ttop'); const ib = el('span', 'ibox'); ib.append(icon(t.icon, 24)); top.append(ib, el('h3', '', t.title)); c.append(top);
    c.append(el('p', '', t.desc));
    const m = el('div', 'meta'); m.append(el('span', 'chip', t.phase), WB.chip(t.status)); c.append(m);
    trow.append(c);
  });
  s2.append(trow); grid.append(s2);

  try {
    const u = await (await fetch('updates.json', { cache: 'no-cache' })).json();
    const box = document.getElementById('updates');
    if (u.items && u.items.length) {
      box.append(el('h2', '', '최근 업데이트'));
      const ul = el('ul', 'ulist');
      u.items.slice(0, 40).forEach((it) => {
        const li = el('li');
        li.append(el('time', '', it.date.slice(5).replace('-', '/')));
        const b = el(it.href ? 'a' : 'b', '', it.title); if (it.href) b.href = it.href;
        const d = el('div'); d.append(b);
        if (it.detail) d.append(el('p', '', it.detail));
        li.append(d); ul.append(li);
      });
      box.append(ul);
      // 처음에는 5개만 보이게 높이를 제한하고, 나머지는 스크롤(마우스 드래그·터치)로 본다.
      const SHOW = 5, items = ul.children;
      let hint = null;
      const fit = () => {
        ul.style.maxHeight = '';
        if (items.length > SHOW) {
          const top = ul.getBoundingClientRect().top, last = items[SHOW - 1].getBoundingClientRect().bottom;
          ul.style.maxHeight = Math.ceil(last - top + 4) + 'px';
          if (!hint) { hint = el('p', 'hint', `최근 ${SHOW}개만 보입니다. 아래로 드래그하거나 스크롤하면 이전 ${items.length - SHOW}개가 보입니다.`); box.append(hint); }
        }
      };
      fit(); addEventListener('resize', fit);
      let sy = 0, st = 0, down = false, moved = false;
      ul.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button !== 0) return; down = true; moved = false; sy = e.clientY; st = ul.scrollTop; });
      addEventListener('pointermove', (e) => { if (!down) return; const dy = e.clientY - sy; if (Math.abs(dy) > 4) { moved = true; ul.classList.add('drag'); } if (moved) ul.scrollTop = st - dy; });
      addEventListener('pointerup', () => { if (!down) return; down = false; ul.classList.remove('drag'); });
      ul.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
      ul.addEventListener('dragstart', (e) => e.preventDefault());
    }
  } catch (e) { /* updates.json 없으면 생략 */ }
})();
