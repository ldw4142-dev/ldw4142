(async function () {
  const ol = document.getElementById('flow');
  let cfg = { steps: [] };
  try { cfg = await (await fetch('flow.json', { cache: 'no-cache' })).json(); } catch (e) { /* 파일이 없으면 빈 화면 */ }
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
  const fl = cfg.files;
  if (fl) {
    const box = document.getElementById('files');
    box.append(el('h2', '', fl.title), el('p', 'lead', fl.desc));
    const ul = el('ul', 'rows');
    fl.rows.forEach((r) => { const li = el('li'); li.append(el('b', '', r[0]), el('span', '', r[1])); ul.append(li); });
    box.append(ul);
  }
  cfg.steps.forEach((s, i) => {
    const li = el('li', 'step' + (s.soon ? ' soon' : ''));
    const link = !s.soon && s.href;
    const card = el(link ? 'a' : 'div', 'card');
    if (link) card.href = s.href;
    // 현장 어플은 지금 과업(주소 ?job= 또는 오늘 과업)의 시설물로 엽니다.
    if (link && /field\/$/.test(s.href) && window.WBSITE) { const pj = window.WBSITE.pickJob(location.search); if (pj.id) card.href = s.href + '?job=' + encodeURIComponent(pj.id); }
    card.append(el('span', 'n', i + 1));
    const body = el('div', 'body');
    body.append(el('b', '', s.title));
    body.append(el('p', '', s.desc));
    if (s.how) body.append(el('p', 'how', s.how));
    const tag = el('small', '', s.soon ? s.where + ' · 준비 중' : s.where);
    body.append(tag);
    card.append(body);
    li.append(card);
    ol.append(li);
  });
})();
