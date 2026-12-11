(async function () {
  const grid = document.getElementById('grid');
  let cfg = { slots: 6, groups: [] };
  try { cfg = await (await fetch('tiles.json', { cache: 'no-cache' })).json(); } catch (e) { /* 파일이 없으면 빈 화면 */ }
  if (cfg.title) { document.title = cfg.title; document.querySelectorAll('.ttl').forEach((n) => { n.textContent = cfg.title; }); }
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    damage: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    nde: '<rect x="3" y="7" width="14" height="10" rx="1"/><circle cx="7" cy="14" r="1"/><circle cx="12" cy="14" r="1"/><path d="M19 9a4 4 0 0 1 0 6"/>',
    road: '<path d="M8 21 10 3M16 21 14 3M12 6v3M12 12v3M12 18v2"/>',
    drone: '<circle cx="12" cy="12" r="2.5"/><path d="M9.8 10.2 6.5 6.5M14.2 10.2l3.3-3.7M9.8 13.8l-3.3 3.7M14.2 13.8l3.3 3.7"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>',
    gps: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'
  };
  const icon = (name, size) => {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || ICONS.nde; return s;
  };
  const hrefOf = (t) => t.href || ((t.children || []).find((c) => !c.soon) || {}).href;

  // ---- 오늘 현장(모든 프로그램이 같은 값을 불러다 쓰도록 localStorage 'site.v1'에 저장, 서버로 보내지 않음)
  const KEY = 'site.v1';
  const load = () => { try { return Object.assign({ name: '', facility: '', date: '' }, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return { name: '', facility: '', date: '' }; } };
  const site = document.getElementById('site');
  const drawSite = (editing) => {
    const s = load(); site.textContent = '';
    site.append(el('div', 'lbl', '오늘 현장'));
    if (!editing) {
      const filled = s.name || s.facility || s.date;
      site.append(el('div', 'sname', filled ? ([s.name, s.facility].filter(Boolean).join(' · ') || '현장명 없음') : '아직 고르지 않았습니다'));
      site.append(el('div', 'ssub', filled ? ('점검일 ' + (s.date || '미입력')) : '한 번 입력하면 드론 촬영 등 프로그램 입력 칸에 자동으로 들어갑니다.'));
      const b = el('button', 'lnk', filled ? '현장 바꾸기' : '현장 입력'); b.type = 'button'; b.onclick = () => drawSite(true); site.append(b);
      return;
    }
    const f = el('form', 'sform');
    const mk = (id, label, type, val) => { const l = el('label'); l.append(el('span', '', label)); const i = el('input'); i.id = id; i.type = type; i.value = val; l.append(i); f.append(l); };
    mk('sName', '현장명', 'text', s.name); mk('sFac', '시설물명', 'text', s.facility); mk('sDate', '점검일', 'date', s.date);
    const row = el('div', 'srow');
    const ok = el('button', 'pri', '저장'); ok.type = 'submit';
    const no = el('button', 'sec', '취소'); no.type = 'button'; no.onclick = () => drawSite(false);
    row.append(ok, no); f.append(row);
    f.onsubmit = (e) => { e.preventDefault(); try { localStorage.setItem(KEY, JSON.stringify({ name: f.sName.value.trim(), facility: f.sFac.value.trim(), date: f.sDate.value })); } catch (err) { /* 저장 불가 시 무시 */ } drawSite(false); };
    site.append(f);
  };
  drawSite(false);

  // ---- 왼쪽 메뉴(넓은 화면에서만 보임)와 현장 순서 묶음 타일
  const nav = document.getElementById('nav');
  nav.append(el('div', 'brand ttl', cfg.title || ''), el('div', 'brandsub', '(주)KG엔지니어링'));
  const home = el('a', 'cur', '홈'); home.href = './'; nav.append(home);
  let total = 0;
  (cfg.groups || []).forEach((g) => {
    const sec = el('section', 'grp');
    const hd = el('div', 'gh'); hd.append(el('span', 'gn', g.no), el('h2', '', g.title)); sec.append(hd);
    const nl = el('div', 'ngrp'); nl.append(el('div', 'ngl', g.no + '. ' + g.title));
    (g.tiles || []).forEach((t) => {
      total++;
      const hasKids = Array.isArray(t.children) && t.children.length;
      const card = el(hasKids ? 'div' : 'a', 'tile');
      if (!hasKids) card.href = t.href;
      const top = el('div', 'ttop'); const ib = el('span', 'ibox'); ib.append(icon(t.icon, 24)); top.append(ib, el('h3', '', t.title)); card.append(top);
      if (t.desc) card.append(el('p', '', t.desc));
      if (hasKids) {
        const list = el('div', 'sublist');
        t.children.forEach((c) => {
          const row = el(c.soon ? 'span' : 'a', c.soon ? 'soon' : '');
          if (!c.soon) row.href = c.href;
          if (c.no) row.append(el('i', '', c.no));
          row.append(document.createTextNode(c.title));
          if (c.soon) row.append(el('small', '', '준비 중'));
          list.append(row);
        });
        card.append(list);
      }
      sec.append(card);
      const hf = hrefOf(t);
      if (hf) { const a = el('a', '', ''); a.href = hf; a.append(icon(t.icon, 20), document.createTextNode(t.title)); nl.append(a); }
    });
    nav.append(nl);
    grid.append(sec);
  });
  for (let i = total; i < (cfg.slots || 6); i++) {
    const last = grid.lastElementChild; if (last) last.append(el('div', 'tile empty', '나중에 추가'));
  }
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
