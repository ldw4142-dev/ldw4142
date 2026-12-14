/* 21·28 손상 현황표: 현장 어플 저장소(IndexedDB 'field-record')를 읽기만 합니다. 쓰거나 지우지 않습니다. */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const T = window.Tally;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../');
  buildNav($('nav'), cfg, '../', 'tally');
  // 현장 어플과 같은 이름·같은 구조로 엽니다(처음이면 같은 칸을 만들어 둠).
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('field-record', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  let all = [];
  try {
    const d = await open();
    all = await new Promise((res, rej) => { const q = d.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
    all = all.map((r) => { const x = Object.assign({}, r); delete x.photo; return x; });
  } catch (e) { $('info').textContent = '현장 기록 저장소를 열 수 없습니다: ' + e.message; }

  const db = J.load();
  const qs = new URLSearchParams(location.search);
  const want = qs.get('job') || db.active || '';
  const jobs = db.jobs.filter((j) => all.some((r) => (r.과업 || '') === j.id));
  const sel = $('job');
  db.jobs.forEach((j) => sel.append(new Option((j.name || '이름 없는 과업') + (jobs.includes(j) ? '' : ' (기록 없음)'), j.id)));
  if (all.some((r) => !r.과업)) sel.append(new Option('과업 없이 기록한 것', '__none'));
  sel.append(new Option('모든 기록', '__all'));
  sel.value = [...sel.options].some((o) => o.value === want) ? want : (jobs[0] ? jobs[0].id : '__all');

  const recs = () => { const v = sel.value; return v === '__all' ? all : all.filter((r) => (r.과업 || '') === (v === '__none' ? '' : v)); };
  function facs() {
    const f = $('fac'); const cur = f.value;
    const names = [...new Set(recs().map((r) => r.구조물명 || ''))].sort((a, b) => a.localeCompare(b, 'ko'));
    f.textContent = ''; f.append(new Option('전체 시설물', ''));
    names.forEach((n) => f.append(new Option(n || '(시설물 없음)', n)));
    f.value = names.includes(cur) ? cur : '';
  }
  const shown = () => { const f = $('fac').value; return recs().filter((r) => !f || (r.구조물명 || '') === f); };
  const fmt = (v) => (v === null || v === undefined || v === 0 ? '' : String(v));
  function table(t, rows) {
    t.textContent = '';
    const [h, ...body] = rows;
    const tr = el('tr'); h.forEach((x) => tr.append(el('th', '', x))); const th = el('thead'); th.append(tr); t.append(th);
    const tb = el('tbody');
    body.forEach((r) => { const x = el('tr'); r.forEach((v, i) => { const isN = typeof v === 'number' || v === null; const c = el('td', h[i] === '사진번호' ? 'ph' : isN ? 'n' : '', isN ? fmt(v) : (v || '')); x.append(c); }); tb.append(x); });
    if (!body.length) { const x = el('tr'); const c = el('td', '', '기록이 없습니다. 현장 어플(3번)에서 손상을 기록하면 여기에 모입니다.'); c.colSpan = h.length; x.append(c); tb.append(x); }
    t.append(tb);
  }
  function draw() {
    const rs = shown(); const by = $('bySpan').checked;
    const g = T.tally(rs, { bySpan: by });
    table($('tot'), T.totalRows(g));
    table($('tbl'), T.sheetRows(g, by));
    $('info').textContent = `기록 ${rs.length}건을 ${g.length}줄로 묶었습니다.`;
  }
  sel.onchange = () => { facs(); draw(); };
  $('fac').onchange = draw; $('bySpan').onchange = draw;
  $('xlsx').onclick = () => {
    const rs = shown(); const by = $('bySpan').checked; const g = T.tally(rs, { bySpan: by });
    const L = window.FieldLib;
    const src = [['사진번호', '구조물명', '조사일시', '부재', '경간', '세부위치', '손상종류', '균열폭(㎜)', '길이(m)', '면적(㎡)', '신규·기존', '전차 사진번호'],
      ...[...rs].sort((a, b) => String(a.구조물명).localeCompare(String(b.구조물명), 'ko') || Number(a.사진번호) - Number(b.사진번호)).map((r) => [String(r.사진번호 || ''), r.구조물명, r.조사일시, r.부재, r.경간, r.세부위치, r.손상종류, T.num(r.균열폭_mm), T.num(r.길이_m), T.num(r.면적_m2), r.신규기존, r.전차사진번호 ? String(r.전차사진번호) : ''])];
    const bytes = L.xlsx([{ name: '손상현황표', rows: T.sheetRows(g, by) }, { name: '시설물합계', rows: T.totalRows(g) }, { name: '손상목록', rows: src }]);
    const job = db.jobs.find((j) => j.id === sel.value);
    const p2 = (n) => String(n).padStart(2, '0'); const d = new Date();
    const name = `손상물량표_${(job && job.name) || '전체'}_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.xlsx`.replace(/[\\/:*?"<>|\s]+/g, '_');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  facs(); draw();
})();
