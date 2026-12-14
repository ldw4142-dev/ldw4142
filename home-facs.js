// 첫 화면 「시설물」 카드 목록(시안 E1). 과업(jobs.v1)의 시설물 줄마다 카드 한 장.
// 계산(facCards)은 화면과 분리해 node로 시험합니다(test/home-facs.test.js). 이 기기 브라우저에만 저장하고 서버로 보내지 않습니다.
(function (root) {
  // 교량·터널만 다룹니다. 구분은 ① 새 시설물 창에서 고른 값 ② 시설물 개요(FMS 대장)의 '시설물 종류' ③ 이름 끝말 순서로 정합니다.
  function typeOf(job, name, ov) {
    if (job && job.facType) return job.facType;
    const s = String((ov && (ov['시설물 종류'] || ov['시설물 종별'])) || '') + ' ' + name;
    if (/터널/.test(s)) return '터널';
    if (/교량|교(\s|$|\()/.test(s) || /교$/.test(name)) return '교량';
    return '';
  }
  function classOf(line, ov) {
    const m = /([123])\s*종/.exec(String((ov && ov['시설물 종별']) || '') + ' ' + line);
    return m ? m[1] + '종' : '';
  }

  // db: jobs.v1, stages·cycles·kinds: tiles.json, ovw: 'ovw.v1'({"과업id|시설물": {ov:{}}}), J: jobs.js
  function facCards(J, db, cfg, ovw, today) {
    const stages = cfg.stages || []; const kinds = cfg.kinds || {}; const out = [];
    (db.jobs || []).forEach((job) => {
      const lines = J.facList(job); const p = J.progress(job, stages);
      const no = p.stage ? stages.indexOf(p.stage) + 1 : (p.total ? stages.length + 1 : 1);
      const dd = J.dday(job.due, today);
      (lines.length ? lines : ['']).forEach((line) => {
        const name = line.split('(')[0].trim();
        const ov = (ovw && ovw[job.id + '|' + name] && ovw[job.id + '|' + name].ov) || {};
        const grade = J.gradeOf(job, line);
        const legal = job.completed ? J.nextDue(job.kind, grade, job.completed, cfg.cycles) : null;
        out.push({
          job: job.id, line, name: name || job.name || '이름 없는 시설물', detail: line.indexOf('(') >= 0 ? line.slice(line.indexOf('(')) : '',
          type: typeOf(job, name, ov), cls: classOf(line, ov), grade,
          kind: job.kind, kindName: kinds[job.kind] || '', jobName: job.name || '',
          stageNo: Math.min(no, stages.length), stageTitle: p.stage ? p.stage.title : '공정 완료', next: p.next ? p.next.t : '', done: !!p.total && !p.stage, pct: p.pct,
          due: job.due || '', dd, legal, created: job.created || ''
        });
      });
    });
    return out;
  }
  // 정렬: 기한 가까운 순(공정 끝난 것과 기한 없는 것은 뒤) 또는 이름순
  function sortCards(list, by) {
    const k = (c) => [c.done ? 1 : 0, c.dd === null ? 99999 : c.dd];
    return list.slice().sort((a, b) => {
      if (by === 'name') return a.name.localeCompare(b.name, 'ko');
      const x = k(a), y = k(b); return x[0] - y[0] || x[1] - y[1] || a.name.localeCompare(b.name, 'ko');
    });
  }
  function filterCards(list, type, q) {
    const s = String(q || '').trim().toLowerCase();
    return list.filter((c) => (!type || c.type === type) && (!s || (c.name + ' ' + c.jobName + ' ' + c.line).toLowerCase().indexOf(s) >= 0));
  }
  // 새 시설물 창: 시설물 하나짜리 과업을 만들어 과업 화면으로 갑니다.
  function newJob(J, db, type, kind, name, kinds) {
    const n = String(name || '').trim(); if (!n || (type !== '교량' && type !== '터널')) return null;
    const j = J.blank(kind); j.facType = type; j.facilities = n; j.name = n + ' ' + ((kinds || {})[kind] || '');
    db.jobs.push(j); J.setActive(db, j.id); return j;
  }

  const api = { typeOf, classOf, facCards, sortCards, filterCards, newJob };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.FACS = api;

  // ---------- 화면 ----------
  const GC = { A: '#2e7d4f', B: '#5f8a2a', C: '#a87a00', D: '#c4580f', E: '#b3261e' };
  const SVG = {
    교량: '<path d="M2 9h20M4 9v8M12 9v8M20 9v8M4 9q4-4 8 0q4-4 8 0"/>',
    터널: '<path d="M3 19V12a9 7 0 0 1 18 0v7M3 19h18M8 19v-6a4 3 0 0 1 8 0v6"/>',
    '': '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 10h8M8 14h5"/>'
  };
  const CYC = {
    periodic: '반기 1회 이상, D·E등급은 해빙기·우기·동절기 전 (시행령 별표 3)',
    'precise-check': 'A 3년 · B·C 2년 · D·E 1년마다 (시행령 별표 3)',
    diagnosis: 'A 6년 · B·C 5년 · D·E 4년마다 (시행령 별표 3)'
  };
  const fmt = (s) => (s ? s.replace(/^(\d{4})-0?(\d+)-0?(\d+)$/, '$1.$2.$3') : '');

  function mount(box, J, cfg) {
    const { el } = root.WB;
    const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
    const st = Object.assign({ type: '', q: '', sort: 'due' }, ls('home.facs', {}));
    const keep = () => { try { localStorage.setItem('home.facs', JSON.stringify({ type: st.type, sort: st.sort })); } catch (e) { /* 무시 */ } };
    const all = facCards(J, J.load(), cfg, ls('ovw.v1', {}), new Date());
    const ico = (t) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', 24); s.setAttribute('height', 24); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = SVG[t] || SVG['']; return s; };

    box.textContent = '';
    const head = el('div', 'fhead');
    const tt = el('div', 'ftitle'); tt.append(el('h2', '', '시설물'), el('span', 'fcount', ''));
    const acts = el('div', 'facts');
    const rep = el('a', 'fbtn', '보고서 만들기'); rep.href = 'hwp/';
    const add = el('button', 'fbtn pri', '+ 새 시설물'); add.type = 'button';
    acts.append(rep, add); head.append(tt, acts); box.append(head);

    const bar = el('div', 'fbar');
    const q = el('input', 'fq'); q.type = 'search'; q.placeholder = '시설물·과업 이름으로 찾기'; q.setAttribute('aria-label', '시설물 찾기'); q.value = st.q;
    const chips = el('div', 'fchips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '시설물 구분');
    const sort = el('select', 'fsort'); sort.setAttribute('aria-label', '정렬');
    sort.append(new Option('기한 가까운 순', 'due', false, st.sort === 'due'), new Option('이름순', 'name', false, st.sort === 'name'));
    bar.append(q, chips, sort); box.append(bar);
    const grid = el('div', 'fgrid'); box.append(grid);

    function draw() {
      chips.textContent = '';
      [['', '전체'], ['교량', '교량'], ['터널', '터널']].forEach(([v, t]) => {
        const n = v ? all.filter((c) => c.type === v).length : all.length;
        const b = el('button', 'fchip' + (st.type === v ? ' on' : ''), `${t} ${n}`); b.type = 'button'; b.setAttribute('aria-pressed', st.type === v ? 'true' : 'false');
        b.onclick = () => { st.type = v; keep(); draw(); }; chips.append(b);
      });
      const list = sortCards(filterCards(all, st.type, st.q), st.sort);
      tt.querySelector('.fcount').textContent = `총 ${all.length}곳` + (list.length !== all.length ? ` · 보이는 ${list.length}곳` : '');
      grid.textContent = '';
      list.forEach((c) => {
        const a = el('a', 'fcard'); a.href = 'job/?id=' + encodeURIComponent(c.job);
        const top = el('div', 'fctop'); const ib = el('span', 'fico'); ib.append(ico(c.type)); top.append(ib);
        top.append(el('span', 'fkind', [c.type || '구분 미입력', c.cls].filter(Boolean).join(' · ')));
        if (c.grade) { const g = el('span', 'fgrade'); const d = el('i'); d.style.background = GC[c.grade] || '#5a6775'; g.append(d, document.createTextNode(c.grade + '등급')); top.append(g); }
        a.append(top, el('b', 'fname', c.name + (c.detail ? ' ' + c.detail : '')));
        a.append(el('span', 'fjob', `${c.kindName}${c.done ? ' · 공정 완료' : ` · ${c.stageNo}/6 ${c.stageTitle}`}`));
        const seg = el('div', 'fseg'); seg.setAttribute('aria-hidden', 'true');
        for (let i = 1; i <= 6; i++) seg.append(el('i', c.done || i < c.stageNo ? 'd' : i === c.stageNo ? 'c' : ''));
        a.append(seg);
        if (c.next) a.append(el('span', 'fnext', '다음: ' + c.next));
        const dl = el('div', 'fdue');
        if (c.dd !== null) dl.append(el('span', 'dd' + (c.dd < 0 ? ' late' : c.dd <= 7 ? ' near' : ''), J.ddayText(c.dd)), document.createTextNode(` 납품기한 ${fmt(c.due)}`));
        else dl.append(document.createTextNode('납품기한 미입력'));
        a.append(dl);
        if (c.legal) a.append(el('span', 'flegal', `다음 ${c.kindName} ${c.legal.from ? fmt(c.legal.from) + '~' : ''}${fmt(c.legal.due)} (시행령 별표 3)`));
        const ft = el('div', 'ffoot'); ft.append(el('span', '', c.jobName), el('span', 'fopen', '열기 →')); a.append(ft);
        grid.append(a);
      });
      if (!all.length) { const e = el('button', 'fcard empty', '+ 첫 시설물 등록 (교량·터널)'); e.type = 'button'; e.onclick = openNew; grid.append(e); }
      else if (!list.length) grid.append(el('p', 'muted', '찾는 시설물이 없습니다.'));
    }
    q.oninput = () => { st.q = q.value; draw(); };
    sort.onchange = () => { st.sort = sort.value; keep(); draw(); };

    // 새 시설물 창
    function openNew() {
      const s = { type: '교량', kind: 'periodic', name: '' };
      const dlg = el('dialog', 'fdlg'); dlg.setAttribute('aria-label', '새 시설물');
      const f = el('form'); f.method = 'dialog'; dlg.append(f);
      f.append(el('h2', '', '새 시설물'));
      const types = el('div', 'ftypes');
      const kinds = el('div', 'fkinds'); const cyc = el('p', 'muted');
      const nm = el('input'); nm.required = true; nm.placeholder = '예: 가람교'; nm.setAttribute('aria-label', '시설물명');
      const go = el('button', 'fbtn pri', '만들고 시작'); go.type = 'submit'; go.disabled = true;
      const redraw = () => {
        types.textContent = '';
        ['교량', '터널'].forEach((t) => { const b = el('button', 'ftype' + (s.type === t ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-pressed', s.type === t ? 'true' : 'false'); b.append(ico(t), el('span', '', t)); b.onclick = () => { s.type = t; redraw(); }; types.append(b); });
        kinds.textContent = '';
        Object.keys(cfg.kinds || {}).forEach((k) => { const b = el('button', 'fchip' + (s.kind === k ? ' on' : ''), cfg.kinds[k]); b.type = 'button'; b.setAttribute('aria-pressed', s.kind === k ? 'true' : 'false'); b.onclick = () => { s.kind = k; redraw(); }; kinds.append(b); });
        cyc.textContent = '주기: ' + (CYC[s.kind] || '');
      };
      const l1 = el('div', 'flbl', '시설물 구분'); const l2 = el('div', 'flbl', '이번 점검·진단'); const l3 = el('label', 'flbl'); l3.append(el('span', '', '시설물명'), nm);
      f.append(l1, types, el('p', 'muted', '옹벽·절토사면 등 다른 시설물은 지금 다루지 않습니다.'), l2, kinds, cyc, l3);
      const row = el('div', 'frow'); const no = el('button', 'fbtn', '취소'); no.type = 'button'; no.onclick = () => { dlg.close(); dlg.remove(); };
      row.append(no, go); f.append(row);
      nm.oninput = () => { s.name = nm.value; go.disabled = !nm.value.trim(); };
      f.onsubmit = (e) => { e.preventDefault(); const db = J.load(); const j = newJob(J, db, s.type, s.kind, s.name, cfg.kinds); if (j) location.href = 'job/?id=' + encodeURIComponent(j.id); };
      redraw(); document.body.append(dlg); dlg.showModal(); nm.focus();
    }
    add.onclick = openNew;
    draw();
  }
  root.FACS.mount = mount;
})(typeof window !== 'undefined' ? window : globalThis);
