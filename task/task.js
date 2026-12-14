(async function () {
  const { el, icon, chip, loadCfg, buildNav } = WB;
  const cfg = await loadCfg('../');
  const id = new URLSearchParams(location.search).get('id');
  const t = (cfg.tasks || []).find((x) => x.id === id) || (cfg.tasks || [])[0];
  const main = document.getElementById('main');
  buildNav(document.getElementById('nav'), cfg, '../', t ? t.id : '');
  if (!t) { main.append(el('p', 'muted', '업무 정보를 불러오지 못했습니다.')); return; }
  document.title = t.title + ' · ' + (cfg.title || '');
  document.getElementById('title').textContent = t.title;

  // 1) 이 업무의 과업: 업무 메뉴를 누르면 그 업무 과업이 먼저 뜨고, 일은 과업 화면에서 합니다.
  const J = window.JOBS; const db = J ? J.load() : { jobs: [], active: '' };
  const mine = J ? J.sorted(db, cfg.stages).filter((x) => x.kind === t.id) : [];
  const live = mine.filter((x) => J.progress(x, cfg.stages).pct < 100); const done = mine.filter((x) => J.progress(x, cfg.stages).pct === 100);
  const jobsBox = el('section', 'grp wide'); const jh = el('div', 'gh'); jh.append(el('h2', '', `진행 중 과업 ${live.length}`)); jobsBox.append(jh);
  const jrow = el('div', 'jobrow');
  live.forEach((x) => {
    const pr = J.progress(x, cfg.stages); const n = J.dday(x.due);
    const c = el('a', 'tile job'); c.href = '../job/?id=' + encodeURIComponent(x.id);
    const tp = el('div', 'ttop'); if (x.id === db.active) tp.append(el('span', 'kind', '오늘 현장'));
    tp.append(el('h3', '', x.name || '이름 없는 과업'));
    if (n !== null) tp.append(el('span', 'dd' + (n < 0 ? ' late' : n <= 7 ? ' near' : ''), '납품 ' + J.ddayText(n)));
    c.append(tp);
    const fs = J.facList(x).map((f) => f.split('(')[0].trim()).filter(Boolean);
    c.append(el('p', '', [fs.length ? fs.join(' · ') : '시설물 미입력', x.siteDate ? '현장조사 ' + x.siteDate.slice(5).replace('-', '/') : ''].filter(Boolean).join(' · ')));
    const bar = el('div', 'bar'); const fi = el('i'); fi.style.width = pr.pct + '%'; bar.append(fi); c.append(bar);
    c.append(el('p', '', pr.next ? `${pr.stage.title} · 다음: ${pr.next.t}` : '공정 완료'));
    jrow.append(c);
  });
  const nb = el('a', 'tile empty'); nb.href = '../job/?new=1&kind=' + t.id; nb.textContent = '+ ' + t.title + ' 새 과업'; jrow.append(nb);
  jobsBox.append(jrow);
  const other = J ? db.jobs.filter((x) => x.kind !== t.id).length : 0;
  if (other) jobsBox.append(el('p', 'note', `다른 업무 과업 ${other}개는 각 업무 메뉴에서 보입니다.`));
  if (done.length) {
    const dl = el('div', 'sublist'); dl.append(el('h3', 'subh', `끝난 과업 ${done.length}`));
    done.forEach((x) => { const a = el('a', 'tile slim'); a.href = '../job/?id=' + encodeURIComponent(x.id); a.append(el('span', '', x.name || '이름 없는 과업'), el('small', '', x.completed ? '완료 ' + x.completed : '공정 완료')); dl.append(a); });
    jobsBox.append(dl);
  }
  main.append(jobsBox);

  // 2) 업무 기준 안내: 과업이 있으면 접어 둠(과업이 없을 때는 펼침)
  const guide = el('details', 'guide'); guide.open = !mine.length;
  const gs = el('summary'); gs.append(el('h2', '', t.title + ' 기준 보기'), el('small', '', '정의 · 주기 · 프로그램 · 필수 입력 · 산출물 · 검수 · 판정')); guide.append(gs);
  main.append(guide);
  const gmain = el('div', 'gbody'); guide.append(gmain);
  const top = el('div', 'meta'); top.append(el('span', 'chip', t.basis), el('span', 'chip soft', '주기 ' + t.cycle)); gmain.append(top);
  if (t.cycleB) gmain.append(el('p', 'note', '주기 근거: ' + t.cycleB));
  gmain.append(el('p', 'defn', t.defn));
  gmain.append(el('p', 'note', '아래 프로그램은 업무 전체 안내입니다. 과업에 맞춰 쓰려면 위 과업을 열고 공정 항목의 열기를 누르세요.'));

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
  const right = el('div', 'tright');
  const box = (h, items) => { const b = el('section', 'card'); b.append(el('h2', '', h)); const ul = el('ul'); items.forEach((x) => { const li = el('li', '', typeof x === 'string' ? x : x.t); if (x && x.lv) li.append(' ', WB.basisTag(x)); ul.append(li); }); b.append(ul); return b; };
  right.append(box('필수 입력 항목', t.inputs), box('산출물', t.outputs));
  const ck = box('검수 때 확인 (2026 개정 반영)', t.check); ck.append(el('p', 'note', '법령 확인 항목은 시행령 원문에서, 지침·자료 기준 항목은 세부지침(2026.1) 원문 쪽수나 국토안전관리원 개정 안내 자료에서 확인했습니다.')); right.append(ck);
  const jd = el('section', 'card'); jd.append(el('h2', '', '판정·등급'), el('p', '', t.judge), el('p', 'note', '안전등급 정의와 조치 기준은 시행령 별표를 따릅니다. 최종 판단은 점검자 몫입니다.')); right.append(jd);
  right.append(WB.sourcesCard(cfg));
  cols.append(left, right); gmain.append(cols);
})();
