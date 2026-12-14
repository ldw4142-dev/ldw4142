(async function () {
  const { el, icon, chip, loadCfg, drawSite, buildNav } = WB;
  const cfg = await loadCfg('../');
  const id = new URLSearchParams(location.search).get('id');
  const t = (cfg.tasks || []).find((x) => x.id === id) || (cfg.tasks || [])[0];
  const main = document.getElementById('main');
  buildNav(document.getElementById('nav'), cfg, '../', t ? t.id : '');
  if (!t) { main.append(el('p', 'muted', '업무 정보를 불러오지 못했습니다.')); return; }
  document.title = t.title + ' · ' + (cfg.title || '');
  document.getElementById('title').textContent = t.title;

  const site = el('section', 'site'); main.append(site); drawSite(site, false, '../', cfg.stages);
  const top = el('div', 'meta'); top.append(el('span', 'chip', t.basis), el('span', 'chip soft', '주기 ' + t.cycle)); main.append(top);
  if (t.cycleB) main.append(el('p', 'note', '주기 근거: ' + t.cycleB));
  main.append(el('p', 'defn', t.defn));

  const cols = el('div', 'tcols');
  const left = el('div', 'tleft');
  (t.phases || []).forEach((ph, k) => {
    const sec = el('section', 'grp');
    const hd = el('div', 'gh'); hd.append(el('span', 'gn', k + 1), el('h2', '', ph.title)); sec.append(hd);
    const list = el('div', 'plist');
    ph.programs.forEach((p) => {
      const open = p.href && p.status !== 'na';
      const c = el(open ? 'a' : 'div', 'prog' + (p.status === 'na' ? ' off' : '') + (open ? '' : ' nolink'));
      if (open) c.href = '../' + p.href;
      const ib = el('span', 'ibox'); ib.append(icon(p.icon, 22));
      const tx = el('span', 'ptx'); tx.append(el('b', '', p.title), el('small', '', p.desc));
      c.append(ib, tx, chip(p.status)); list.append(c);
    });
    sec.append(list); left.append(sec);
  });
  (t.naNote || []).forEach((x) => { const p = el('p', 'note', '해당 없음 · ' + (x.t || x)); if (x.lv) p.append(' ', WB.basisTag(x)); left.append(p); });
  const nb = el('a', 'btn'); nb.href = '../job/?new=1&kind=' + t.id; nb.textContent = '+ 이 업무로 새 과업 등록'; left.prepend(nb);
  const right = el('div', 'tright');
  const box = (h, items) => { const b = el('section', 'card'); b.append(el('h2', '', h)); const ul = el('ul'); items.forEach((x) => { const li = el('li', '', typeof x === 'string' ? x : x.t); if (x && x.lv) li.append(' ', WB.basisTag(x)); ul.append(li); }); b.append(ul); return b; };
  right.append(box('필수 입력 항목', t.inputs), box('산출물', t.outputs));
  const ck = box('검수 때 확인 (2026 개정 반영)', t.check); ck.append(el('p', 'note', '법령 확인 항목은 시행령 원문에서, 지침·자료 기준 항목은 세부지침(2026.1) 원문 쪽수나 국토안전관리원 개정 안내 자료에서 확인했습니다.')); right.append(ck);
  const jd = el('section', 'card'); jd.append(el('h2', '', '판정·등급'), el('p', '', t.judge), el('p', 'note', '안전등급 정의와 조치 기준은 시행령 별표를 따릅니다. 최종 판단은 점검자 몫입니다.')); right.append(jd);
  right.append(WB.sourcesCard(cfg));
  cols.append(left, right); main.append(cols);
})();
