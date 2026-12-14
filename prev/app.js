/* 18·19·20 전차 손상 대장(localStorage 'prev.v1' = {"과업|시설물": {rows:[...], src, fixedAt}}) ↔ 금회 기록(IndexedDB field-record). */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const C = window.PrevCmp;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../'); buildNav($('nav'), cfg, '../', 'prev');
  const msg = (t) => { $('msg').textContent = t || ''; };
  const KEY = 'prev.v1'; let ST = {}; try { ST = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { ST = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { msg('저장 공간이 모자랍니다.'); } };
  const open = () => new Promise((res, rej) => { const r = indexedDB.open('field-record', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  let D = null, all = [];
  async function loadAll() { D = D || await open(); all = await new Promise((res, rej) => { const q = D.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); }
  try { await loadAll(); } catch (e) { msg('현장 기록 저장소를 열 수 없습니다: ' + e.message); }
  const db = J.load(); const sj = $('job'); const qs = new URLSearchParams(location.search);
  db.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  const want = qs.get('job') || db.active; sj.value = db.jobs.some((j) => j.id === want) ? want : (db.jobs[0] ? db.jobs[0].id : '');
  function facs() { const f = $('fac'); const cur = f.value; f.textContent = ''; const j = db.jobs.find((x) => x.id === sj.value); const ns = j ? J.facList(j).map((x) => x.split('(')[0].trim()) : []; all.filter((r) => r.과업 === sj.value && r.구조물명 && !ns.includes(r.구조물명)).forEach((r) => ns.push(r.구조물명)); [...new Set(ns)].forEach((n) => f.append(new Option(n, n))); f.value = ns.includes(cur) ? cur : ns[0] || ''; }
  const k = () => sj.value + '|' + $('fac').value;
  const st = () => { if (!ST[k()]) ST[k()] = { rows: [], src: '' }; return ST[k()]; };
  const recs = () => all.filter((r) => r.과업 === sj.value && (r.구조물명 || '') === $('fac').value);
  const F = [['no', '번호'], ['부재', '부재'], ['경간', '경간'], ['세부위치', '위치'], ['손상종류', '손상'], ['폭', '폭(㎜)'], ['길이', '길이(m)'], ['면적', '면적(㎡)']];
  function drawPrev() {
    const s = st(); const t = $('tP'); t.textContent = '';
    const h = el('tr'); F.forEach(([, n]) => h.append(el('th', '', n))); h.append(el('th', '', '상태'), el('th', '', '')); t.append(h);
    s.rows.forEach((r, i) => {
      const tr = el('tr', r.상태 === '삭제' ? 'del' : r.상태 === '보수됨' ? 'fix' : '');
      F.forEach(([c]) => { const td = el('td'); const x = el('input'); x.value = r[c] || ''; x.setAttribute('aria-label', c); x.onchange = () => { r[c] = x.value.trim(); save(); drawCmp(); }; td.append(x); tr.append(td); });
      const td = el('td'); const sel = el('select'); [['', '그대로'], ['보수됨', '보수됨'], ['삭제', '삭제(오기)']].forEach(([v, n]) => sel.append(new Option(n, v))); sel.value = r.상태 || ''; sel.onchange = () => { r.상태 = sel.value; save(); drawPrev(); drawCmp(); }; td.append(sel); tr.append(td);
      const tx = el('td'); const b = el('button', 'sec', '✕'); b.type = 'button'; b.title = '줄 없애기'; b.onclick = () => { if (!confirm('이 줄을 대장에서 없앨까요? (잘못 적힌 줄은 "삭제(오기)"로 남기는 편이 좋습니다)')) return; s.rows.splice(i, 1); save(); drawPrev(); drawCmp(); }; tx.append(b); tr.append(tx);
      t.append(tr);
    });
    if (!s.rows.length) { const tr = el('tr'); const td = el('td', 'muted', '전차 대장이 없습니다. 엑셀을 올리거나 + 줄로 넣으세요.'); td.colSpan = F.length + 2; tr.append(td); t.append(tr); }
  }
  let R = [], ov = {};
  const keyOf = (r) => (r.c ? 'c' + r.c.id : 'p' + r.pi);
  const final = (r) => ov[keyOf(r)] || (r.판정 === '보수됨 후보' ? '보수됨 후보' : r.판정);
  const th = () => ({ 폭: Number($('thW').value) || 0.05, 비율: (Number($('thR').value) || 10) / 100 });
  function drawCmp() {
    R = C.match(st().rows, recs(), th());
    const cnt = {}; R.forEach((r) => { const f = final(r); cnt[f] = (cnt[f] || 0) + 1; });
    const sb = $('stat'); sb.textContent = '';
    ['진전', '변화없음', '신규', '보수됨', '보수됨 후보'].forEach((n) => { const s = el('span'); s.append(el('b', '', String(cnt[n] || 0)), document.createTextNode(' ' + n)); sb.append(s); });
    if (st().fixedAt) sb.append(el('span', 'muted', '마지막 확정 ' + st().fixedAt));
    const t = $('tC'); t.textContent = '';
    const h1 = el('tr'); [['판정', 1], ['전차', 4], ['금회', 4], ['짝 근거·판단', 1]].forEach(([n, c]) => { const x = el('th', n === '금회' ? 'side' : '', n); x.colSpan = c; h1.append(x); }); t.append(h1);
    const h2 = el('tr'); ['', '번호', '부재·경간', '손상·위치', '크기', '사진번호', '부재·경간', '손상·위치', '크기', ''].forEach((n, i) => h2.append(el('th', i === 5 ? 'side' : '', n))); t.append(h2);
    const T = C.table(R);
    R.forEach((r, i) => {
      const row = T[i + 1]; const tr = el('tr'); const f = final(r);
      const tdj = el('td', 'j-' + f.replace(/\s/g, '')); const sel = el('select');
      const opts = r.c ? (r.p ? ['진전', '변화없음', '신규'] : ['신규']) : ['보수됨', '보수됨 후보'];
      opts.forEach((o) => sel.append(new Option(o === '보수됨 후보' ? '보수됨 후보(현장 확인)' : o, o))); sel.value = f;
      sel.onchange = () => { ov[keyOf(r)] = sel.value; drawCmp(); }; tdj.append(sel); tr.append(tdj);
      [row[1], row[2] + (row[3] ? ' · ' + row[3] : ''), row[5] + (row[4] ? ' · ' + row[4] : ''), row[6]].forEach((v) => tr.append(el('td', '', v || '')));
      [row[7], row[8] + (row[9] ? ' · ' + row[9] : ''), row[11] + (row[10] ? ' · ' + row[10] : ''), row[12]].forEach((v, j) => tr.append(el('td', j === 0 ? 'side' : '', v || '')));
      tr.append(el('td', 'small', [r.how, r.why].filter(Boolean).join(' / ')));
      t.append(tr);
    });
    if (!R.length) { const tr = el('tr'); const td = el('td', 'muted', '전차 대장과 금회 기록이 모두 없습니다.'); td.colSpan = 10; tr.append(td); t.append(tr); }
  }
  $('fPrev').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const sheets = await FieldLib.readXlsx(await f.arrayBuffer()); let got = null;
      for (const sh of sheets) { const r = C.fromSheet(sh.rows); if (r && r.rows.length) { got = { name: sh.name, rows: r.rows }; break; } }
      if (!got) { msg('부재·손상 머리줄이 있는 시트를 찾지 못했습니다(번호·부재·경간·위치·손상·폭·길이·면적).'); return; }
      const s = st(); if (s.rows.length && !confirm(`지금 대장 ${s.rows.length}줄을 새 엑셀 ${got.rows.length}줄로 바꿀까요?`)) return;
      s.rows = got.rows; s.src = f.name + ' · ' + got.name; ov = {}; save(); drawPrev(); drawCmp(); msg(`전차 대장 ${got.rows.length}줄을 읽었습니다(${s.src}).`);
    } catch (err) { msg('엑셀을 읽지 못했습니다: ' + err.message); }
    e.target.value = '';
  };
  $('add').onclick = () => { const s = st(); s.rows.push({ no: String(s.rows.length + 1), 부재: '', 경간: '', 세부위치: '', 손상종류: '', 폭: '', 길이: '', 면적: '', 상태: '' }); save(); drawPrev(); };
  $('clr').onclick = () => { if (!st().rows.length || !confirm('이 시설물의 전차 대장을 모두 비울까요?')) return; st().rows = []; ov = {}; save(); drawPrev(); drawCmp(); };
  $('thW').onchange = drawCmp; $('thR').onchange = drawCmp;
  $('fix').onclick = async () => {
    const recW = R.filter((r) => r.c); const pFix = R.filter((r) => !r.c && final(r) === '보수됨');
    if (!recW.length && !pFix.length) { msg('확정할 것이 없습니다.'); return; }
    const left = R.filter((r) => !r.c && final(r) === '보수됨 후보').length;
    if (!confirm(`금회 기록 ${recW.length}건에 판정을 쓰고, 전차 ${pFix.length}줄을 보수됨으로 표시할까요?` + (left ? `\n보수됨 후보 ${left}줄은 현장 확인 전이라 그대로 둡니다.` : ''))) return;
    for (const r of recW) {
      const f = final(r); const isNew = f === '신규';
      const rec = Object.assign({}, r.c, { 신규기존: isNew ? '신규' : '기존', 전차사진번호: isNew ? '' : String(r.p.no), 판정: f });
      await new Promise((res, rej) => { const tx = D.transaction('records', 'readwrite'); tx.objectStore('records').put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    }
    const s = st(); pFix.forEach((r) => { if (s.rows[r.pi]) s.rows[r.pi].상태 = '보수됨'; });
    s.fixedAt = new Date().toLocaleString('ko-KR'); ov = {}; save(); await loadAll(); drawPrev(); drawCmp();
    msg(`판정을 확정했습니다: 금회 기록 ${recW.length}건, 전차 보수됨 ${pFix.length}줄. 집계·보수물량과 보고서에 바로 반영됩니다.`);
  };
  $('xls').onclick = () => {
    const T = C.table(R); T.slice(1).forEach((row, i) => { row[0] = final(R[i]); });
    const b = FieldLib.xlsx([{ name: '전차금회비교', rows: T }, { name: '전차대장', rows: [F.map(([, n]) => n).concat('상태'), ...st().rows.map((r) => F.map(([c]) => r[c] || '').concat(r.상태 || ''))] }]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `${$('fac').value || '시설물'}_전차금회비교.xlsx`; document.body.append(a); a.click(); a.remove();
  };
  sj.onchange = () => { facs(); ov = {}; drawPrev(); drawCmp(); }; $('fac').onchange = () => { ov = {}; drawPrev(); drawCmp(); };
  facs(); drawPrev(); drawCmp();
})();
