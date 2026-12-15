// 홈과 업무 화면이 같이 쓰는 도우미(DOM 만들기, 아이콘, 왼쪽 메뉴, 오늘 현장 카드)
window.WB = (function () {
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    damage: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    nde: '<rect x="3" y="7" width="14" height="10" rx="1"/><circle cx="7" cy="14" r="1"/><circle cx="12" cy="14" r="1"/><path d="M19 9a4 4 0 0 1 0 6"/>',
    road: '<path d="M8 21 10 3M16 21 14 3M12 6v3M12 12v3M12 18v2"/>',
    drone: '<circle cx="12" cy="12" r="2.5"/><path d="M9.8 10.2 6.5 6.5M14.2 10.2l3.3-3.7M9.8 13.8l-3.3 3.7M14.2 13.8l3.3 3.7"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>',
    gps: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'
  };
  const icon = (name, size) => {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || ICONS.doc; return s;
  };
  const STATUS = { ok: '사용 가능', beta: '시험판', tool: '작성기', soon: '준비 중', design: '설계안', na: '해당 없음' };
  const chip = (st) => el('span', 'chip st-' + st, STATUS[st] || st);
  const loadCfg = async (base) => { try { return await (await fetch(base + 'tiles.json', { cache: 'no-cache' })).json(); } catch (e) { return { tasks: [], tools: [] }; } };

  // 오늘 현장(모든 프로그램이 같은 값을 불러다 쓰도록 localStorage 'site.v1'에 저장, 서버로 보내지 않음)
  const KEY = 'site.v1';
  const load = () => { try { return Object.assign({ name: '', facility: '', date: '' }, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return { name: '', facility: '', date: '' }; } };
  // 오늘 현장 카드: 과업(jobs.js)이 있으면 '진행 중 과업'을 고르고, 없으면 예전처럼 직접 입력합니다.
  // base는 이 페이지에서 홈까지 가는 상대 경로, stages는 tiles.json의 공정 단계
  const drawSite = (site, editing, base, stages) => {
    base = base || ''; const J = window.JOBS;
    const s = load(); site.textContent = '';
    site.append(el('div', 'lbl', '오늘 현장'));
    if (!editing && J) {
      const db = J.load(); const j = db.jobs.find((x) => x.id === db.active);
      if (j) {
        const pr = J.progress(j, stages || []); const n = J.dday(j.due);
        const top = el('div', 'srowtop');
        const nm = el('a', 'sname'); nm.href = base + 'job/?id=' + j.id; nm.textContent = j.name || '이름 없는 과업';
        top.append(nm);
        if (n !== null) top.append(el('span', 'dd' + (n < 0 ? ' late' : n <= 7 ? ' near' : ''), '납품 ' + J.ddayText(n)));
        site.append(top);
        site.append(el('div', 'ssub', [s.facility, '현장조사 ' + (j.siteDate || '미정')].filter(Boolean).join(' · ')));
        const bar = el('div', 'bar'); const fill = el('i'); fill.style.width = pr.pct + '%'; bar.append(fill); site.append(bar);
        site.append(el('div', 'ssub', pr.next ? `${pr.stage.title} · 다음: ${pr.next.t}` : '모든 공정을 마쳤습니다'));
      } else {
        site.append(el('div', 'sname', s.name ? [s.name, s.facility].filter(Boolean).join(' · ') : '아직 고르지 않았습니다'));
        site.append(el('div', 'ssub', db.jobs.length ? '아래 과업 중 하나를 오늘 현장으로 고르세요.' : '과업을 등록하면 공정·마감·검수를 한곳에서 챙기고, 드론·도로차단·GPS 입력 칸에도 자동으로 들어갑니다.'));
      }
      if (db.jobs.length) {
        const sel = el('select', 'ssel'); sel.setAttribute('aria-label', '오늘 현장 과업');
        sel.append(new Option('과업 고르기', ''));
        J.sorted(db, stages || []).forEach((x) => sel.append(new Option(x.name || '이름 없는 과업', x.id, false, x.id === db.active)));
        sel.onchange = () => { if (sel.value) { J.setActive(db, sel.value); drawSite(site, false, base, stages); } };
        site.append(sel);
      }
      const row = el('div', 'srow');
      const add = el('a', 'lnk', '+ 새 과업'); add.href = base + 'job/?new=1'; row.append(add);
      const quick = el('button', 'lnk', '직접 입력'); quick.type = 'button'; quick.onclick = () => drawSite(site, true, base, stages); row.append(quick);
      site.append(row);
      return;
    }
    if (!editing) {
      const filled = s.name || s.facility || s.date;
      site.append(el('div', 'sname', filled ? ([s.name, s.facility].filter(Boolean).join(' · ') || '현장명 없음') : '아직 고르지 않았습니다'));
      site.append(el('div', 'ssub', filled ? ('점검일 ' + (s.date || '미입력')) : '한 번 입력하면 드론 촬영 등 프로그램 입력 칸에 자동으로 들어갑니다.'));
      const b = el('button', 'lnk', filled ? '현장 바꾸기' : '현장 입력'); b.type = 'button'; b.onclick = () => drawSite(site, true, base, stages); site.append(b);
      return;
    }
    const f = el('form', 'sform');
    const mk = (id, label, type, val) => { const l = el('label'); l.append(el('span', '', label)); const i = el('input'); i.id = id; i.type = type; i.value = val; l.append(i); f.append(l); };
    mk('sName', '현장명', 'text', s.name); mk('sFac', '시설물명', 'text', s.facility); mk('sDate', '점검일', 'date', s.date);
    const row = el('div', 'srow');
    const ok = el('button', 'pri', '저장'); ok.type = 'submit';
    const no = el('button', 'sec', '취소'); no.type = 'button'; no.onclick = () => drawSite(site, false, base, stages);
    row.append(ok, no); f.append(row);
    f.onsubmit = (e) => { e.preventDefault(); try { localStorage.setItem(KEY, JSON.stringify({ name: f.sName.value.trim(), facility: f.sFac.value.trim(), date: f.sDate.value })); if (J) { const db = J.load(); db.active = ''; J.save(db); } } catch (err) { /* 저장 불가 시 무시 */ } drawSite(site, false, base, stages); };
    site.append(f);
  };

  // 왼쪽 메뉴: 홈 / 업무 3개 / 공통 도구. base는 이 페이지에서 홈까지 가는 상대 경로('' 또는 '../')
  const buildNav = (nav, cfg, base, cur) => {
    nav.append(el('div', 'brand ttl', cfg.title || ''), el('div', 'brandsub', '(주)KG엔지니어링'));
    const a = (href, text, ic, on) => { const x = el('a', on ? 'cur' : ''); x.href = href; if (ic) x.append(icon(ic, 20)); x.append(document.createTextNode(text)); return x; };
    nav.append(a(base || './', '홈', null, cur === 'home'));
    nav.append(a(base + 'job/', '과업 관리', 'doc', cur === 'jobs'));
    const g1 = el('div', 'ngrp'); g1.append(el('div', 'ngl', '업무'));
    // 업무마다 진행 중 과업 수(과업 기록이 있는 화면에서만)
    let db = null; try { if (window.JOBS) db = window.JOBS.load(); } catch (e) { db = null; }
    (cfg.tasks || []).forEach((t) => {
      const x = a(base + 'task/?id=' + t.id, t.title, null, cur === t.id);
      if (db) { const n = db.jobs.filter((j) => j.kind === t.id && window.JOBS.progress(j, cfg.stages).pct < 100).length; if (n) { const c = el('span', 'ncount', String(n)); c.title = `진행 중 과업 ${n}개`; x.append(c); } }
      g1.append(x);
    });
    nav.append(g1);
    const g2 = el('div', 'ngrp'); g2.append(el('div', 'ngl', '공통 도구'));
    (cfg.tools || []).forEach((t) => g2.append(a(base + t.href, t.title, t.icon, false)));
    nav.append(g2);
    nav.append(a(base + 'updates/', '업데이트 기록', null, cur === 'updates'));
  };
  // 근거 표시: lv(law·doc·case·prac) 칩 + 근거 문구
  const LV = { law: '법령 확인', doc: '지침·자료 기준', case: '평가 사례 참고', prac: '근거 없음(실무)' };
  const basisTag = (it) => {
    const w = el('span', 'basis');
    if (!it || !it.lv) return w;
    w.append(el('span', 'lv lv-' + it.lv, LV[it.lv] || it.lv));
    if (it.b) w.append(el('small', 'bsrc', it.b));
    return w;
  };
  const sourcesCard = (cfg) => {
    const c = el('section', 'card srcs'); c.append(el('h2', '', '근거 표시와 출처'));
    if (cfg.basisNote) c.append(el('p', 'note', cfg.basisNote));
    const ul = el('ul');
    (cfg.sources || []).forEach((s) => {
      const li = el('li');
      if (s.url) { const a = el('a', '', s.t); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a); } else li.append(el('span', '', s.t));
      li.append(el('small', '', ' · 확인 ' + s.read)); ul.append(li);
    });
    c.append(ul); c.append(el('p', 'note', '세부지침 공통편·교량편은 원문 쪽수까지 대조했고, 비파괴 수량산출에 쓴 터널·옹벽·배수펌프장·하수처리장·공동구편 인용문은 원문 hwpx와 글자 단위로 대조했습니다(2026-12-14). 이 사이트에는 3종 매뉴얼을 근거로 한 항목이 없습니다. 최종 판단과 책임은 책임기술자에게 있습니다.'));
    return c;
  };
  return { el, icon, chip, STATUS, loadCfg, drawSite, buildNav, basisTag, sourcesCard };
})();
// v5.9.3 되돌림 정리: v5.10~v6에서 생긴 '신축이음·받침 이동량'(expansion/) 화면의 오프라인 저장본과 서비스워커를 지웁니다.
// (그 화면은 사이트에서 빠졌고 코드는 archive/v6.15.1 브랜치에 보관. 다른 도구 저장본은 건드리지 않음)
(function () {
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => { if (/\/expansion\/$/.test(r.scope)) r.unregister(); })).catch(() => {});
    if (typeof caches !== 'undefined') caches.keys().then((ks) => ks.filter((k) => /^ex-/.test(k)).forEach((k) => caches.delete(k))).catch(() => {});
  } catch (e) { /* 무시 */ }
})();
