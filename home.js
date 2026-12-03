(async function () {
  const grid = document.getElementById('grid');
  let cfg = { slots: 6, tiles: [] };
  try { cfg = await (await fetch('tiles.json', { cache: 'no-cache' })).json(); } catch (e) { /* 파일이 없으면 빈 화면 */ }
  if (cfg.title) { document.title = cfg.title; document.getElementById('title').textContent = cfg.title; }
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
  cfg.tiles.forEach((t) => {
    const hasKids = Array.isArray(t.children) && t.children.length;
    const card = el(hasKids ? 'div' : 'a', 'tile');
    if (!hasKids) card.href = t.href;
    if (t.no) card.append(el('span', 'no', t.no));
    card.append(el('h2', '', t.title));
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
    grid.append(card);
  });
  for (let i = cfg.tiles.length; i < (cfg.slots || 6); i++) grid.append(el('div', 'tile empty', '나중에 추가'));
  try {
    const u = await (await fetch('updates.json', { cache: 'no-cache' })).json();
    const box = document.getElementById('updates');
    if (u.items && u.items.length) {
      box.append(el('h2', '', '최근 업데이트'));
      const ul = el('ul');
      u.items.slice(0, 8).forEach((it) => {
        const li = el('li');
        li.append(el('time', '', it.date.slice(5).replace('-', '/')));
        const b = el(it.href ? 'a' : 'b', '', it.title); if (it.href) b.href = it.href;
        const d = el('div'); d.append(b);
        if (it.detail) d.append(el('p', '', it.detail));
        li.append(d); ul.append(li);
      });
      box.append(ul);
    }
  } catch (e) { /* updates.json 없으면 생략 */ }
})();
