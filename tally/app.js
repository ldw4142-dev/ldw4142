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
    drawExtra();
  }
  // ② 총괄표·물량증감·보수물량·개략공사비 (repair.js)
  const RP = window.Repair; const RKEY = 'repair.v1';
  const rload = () => { try { return Object.assign({ 단가: {}, f: {} }, JSON.parse(localStorage.getItem(RKEY) || '{}')); } catch (e) { return { 단가: {}, f: {} }; } };
  let RS = rload();
  const rsave = () => { try { localStorage.setItem(RKEY, JSON.stringify(RS)); } catch (e) { /* 공간 부족 */ } };
  const fk = () => sel.value + '|' + $('fac').value;
  const fset = () => { if (!RS.f[fk()]) RS.f[fk()] = { 할증: 20, 방안: {}, 우선: {}, prev: [], prevName: '' }; return RS.f[fk()]; };
  const n2 = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('ko-KR', { maximumFractionDigits: 2 }));
  const tabs = [...document.querySelectorAll('#tabs button')];
  const showTab = (t) => { tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === t))); ['hz', 'sum', 'diff', 'rep', 'cost'].forEach((k) => { $('p-' + k).hidden = k !== t; }); };
  tabs.forEach((b) => { b.onclick = () => showTab(b.dataset.t); });
  function calcAll() {
    const fs = fset(); const sm = RP.summary(shown());
    const df = RP.diff(fs.prev, sm);
    const rep = RP.repair(sm, { 할증: fs.할증, 방안: fs.방안, 우선: fs.우선, 단가: RS.단가 });
    return { fs, sm, df, rep, cost: RP.cost(rep) };
  }
  function head(t, hs) { t.textContent = ''; const tr = el('tr'); hs.forEach((h) => tr.append(el('th', '', h))); const th = el('thead'); th.append(tr); t.append(th); const tb = el('tbody'); t.append(tb); return tb; }
  function emptyRow(tb, n) { const tr = el('tr'); const td = el('td', '', '이 시설물로 기록된 손상이 없습니다.'); td.colSpan = n; tr.append(td); tb.append(tr); }
  function drawExtra() {
    const X = calcAll(); const fs = X.fs;
    // 총괄표
    let tb = head($('tSum'), ['부재', '손상내용', '단위', '물량', '개소', '최대 균열폭(㎜)', '사진번호', '메모']);
    X.sm.forEach((r) => { const tr = el('tr'); [r.부재, r.손상, r.단위].forEach((v) => tr.append(el('td', '', v))); tr.append(el('td', 'n', n2(r.물량)), el('td', 'n', String(r.개소)), el('td', 'n', r.최대폭 === null ? '' : String(r.최대폭)), el('td', 'ph', r.사진.join(', ')), el('td', 'ph', r.메모)); tb.append(tr); });
    if (!X.sm.length) emptyRow(tb, 8);
    // 증감
    $('prevInfo').textContent = fs.prev.length ? `전회 물량 ${fs.prev.length}줄${fs.prevName ? ' (' + fs.prevName + ')' : ''}` : '전회 물량이 없습니다. 전회 엑셀을 올리거나 칸에 적으세요.';
    tb = head($('tDiff'), ['부재', '손상내용', '단위', '전회 물량', '금회 물량', '증감']);
    X.df.forEach((r) => {
      const tr = el('tr'); [r.부재, r.손상, r.단위].forEach((v) => tr.append(el('td', '', v)));
      const ip = el('input', 'n'); ip.inputMode = 'decimal'; ip.value = r.전회 === null ? '' : r.전회;
      ip.onchange = () => { const same = (q) => q.부재 === r.부재 && q.손상 === r.손상 && q.단위 === r.단위; const v = Number(String(ip.value).replace(/,/g, '')); fs.prev = fs.prev.filter((q) => !same(q)); if (ip.value.trim() !== '' && isFinite(v)) fs.prev.push({ 부재: r.부재, 손상: r.손상, 단위: r.단위, 물량: v }); rsave(); drawExtra(); };
      const td = el('td'); td.append(ip); tr.append(td, el('td', 'n', r.금회 === null ? '-' : n2(r.금회)));
      tr.append(el('td', 'n ' + (r.증감 > 0 ? 'up' : r.증감 < 0 ? 'dn' : ''), r.증감 > 0 ? '▲ ' + n2(r.증감) : r.증감 < 0 ? '▼ ' + n2(-r.증감) : '-')); tb.append(tr);
    });
    if (!X.df.length) emptyRow(tb, 6);
    // 보수물량
    $('halj').value = fs.할증;
    tb = head($('tRep'), ['부재', '손상내용', '단위', '손상물량', '보수방안', '보수물량', '우선순위', '단가(원)', '개략공사비(원)']);
    const METHODS = ['표면처리', '주입보수', '충전보수', '단면보수', '단면보수(방청)', '재도장', '신축이음 정비', '받침 정비', '배수시설 정비', '포장 보수', '교체', '보수 안 함'];
    X.rep.forEach((r) => {
      const tr = el('tr'); [r.부재, r.손상, r.단위].forEach((v) => tr.append(el('td', '', v))); tr.append(el('td', 'n', n2(r.물량)));
      const ms = el('select'); ms.append(new Option('고르기', '')); [...new Set(METHODS.concat(r.방안 ? [r.방안] : []))].forEach((m) => ms.append(new Option(m, m))); ms.value = r.방안;
      ms.onchange = () => { fs.방안[r.k] = ms.value; if (fs.우선[r.k] === undefined) delete fs.우선[r.k]; rsave(); drawExtra(); };
      let td = el('td'); td.append(ms); tr.append(td, el('td', 'n', n2(r.보수물량) + ' ' + r.보수단위));
      const ps = el('select'); ['', '1', '2', '3'].forEach((q) => ps.append(new Option(q || '-', q))); ps.value = String(r.우선);
      ps.onchange = () => { fs.우선[r.k] = ps.value; rsave(); drawExtra(); };
      td = el('td'); td.append(ps); tr.append(td);
      const up = el('input', 'n'); up.inputMode = 'numeric'; up.value = r.단가 === null ? '' : r.단가; up.disabled = !r.방안 || r.방안 === '보수 안 함';
      up.onchange = () => { const k = r.방안 + '|' + r.보수단위; if (up.value.trim() === '') delete RS.단가[k]; else RS.단가[k] = up.value.replace(/,/g, '').trim(); rsave(); drawExtra(); };
      td = el('td'); td.append(up, document.createTextNode(' /' + r.보수단위)); tr.append(td, el('td', 'n', r.공사비 === null ? '' : n2(r.공사비)));
      tb.append(tr);
    });
    if (!X.rep.length) emptyRow(tb, 9);
    // 개략공사비
    tb = head($('tCost'), ['우선순위', '보수방안', '보수물량', '개소', '단가(원)', '개략공사비(원)']);
    X.cost.rows.filter((g) => g.방안 !== '보수 안 함').forEach((g) => { const tr = el('tr'); tr.append(el('td', '', g.우선 === '' ? '-' : String(g.우선)), el('td', '', g.방안), el('td', 'n', n2(g.물량) + ' ' + g.단위), el('td', 'n', String(g.개소)), el('td', 'n', g.단가 === null ? '단가 없음' : n2(g.단가)), el('td', 'n', n2(g.공사비))); tb.append(tr); });
    const tt = el('tr', 'tot'); tt.append(el('td', '', '합계'), el('td', '', ''), el('td', '', ''), el('td', '', ''), el('td', '', ''), el('td', 'n', n2(X.cost.total))); tb.append(tt);
    const co = $('costOut'); co.textContent = '';
    co.append(el('p', '', '우선순위별: ' + Object.keys(X.cost.byP).sort().map((k) => `${k === '미정' ? '미정' : k + '순위'} ${n2(X.cost.byP[k])}원`).join(', ')));
    if (X.cost.missing) co.append(el('p', 'up', `단가가 없는 보수방안이 ${X.cost.missing}개라 합계에서 빠졌습니다. 보수물량표에서 단가를 넣으세요.`));
    co.append(el('p', 'muted', '개략공사비 = 보수물량 × 단가. 단가·할증률은 근거 없음(사용자 입력), 제경비·부가세는 넣지 않았습니다.'));
  }
  $('halj').onchange = () => { fset().할증 = $('halj').value.trim(); rsave(); drawExtra(); };
  $('prevClear').onclick = () => { if (!confirm('이 시설물의 전회 물량을 모두 비울까요?')) return; fset().prev = []; fset().prevName = ''; rsave(); drawExtra(); };
  $('prevFile').onchange = async () => {
    const f = $('prevFile').files[0]; if (!f) return;
    try {
      const sheets = await window.FieldLib.readXlsx(await f.arrayBuffer());
      let got = null; for (const sh of sheets) { const r = RP.prevFromSheet(sh.rows); if (r && r.rows.length) { got = { sh: sh.name, rows: r.rows }; break; } }
      if (!got) { $('prevInfo').textContent = '부재·손상·물량(또는 길이·면적) 머리줄이 있는 시트를 찾지 못했습니다.'; return; }
      const agg = RP.diff(got.rows, []).map((r) => ({ 부재: r.부재, 손상: r.손상, 단위: r.단위, 물량: r.전회 }));
      fset().prev = agg; fset().prevName = f.name + ' · ' + got.sh; rsave(); drawExtra();
    } catch (e) { $('prevInfo').textContent = '엑셀을 읽지 못했습니다: ' + e.message; }
    $('prevFile').value = '';
  };
  sel.onchange = () => { facs(); draw(); };
  $('fac').onchange = draw; $('bySpan').onchange = draw;
  $('xlsx').onclick = () => {
    const rs = shown(); const by = $('bySpan').checked; const g = T.tally(rs, { bySpan: by });
    const L = window.FieldLib;
    const src = [['사진번호', '구조물명', '조사일시', '부재', '경간', '세부위치', '손상종류', '균열폭(㎜)', '길이(m)', '면적(㎡)', '신규·기존', '전차 사진번호'],
      ...[...rs].sort((a, b) => String(a.구조물명).localeCompare(String(b.구조물명), 'ko') || Number(a.사진번호) - Number(b.사진번호)).map((r) => [String(r.사진번호 || ''), r.구조물명, r.조사일시, r.부재, r.경간, r.세부위치, r.손상종류, T.num(r.균열폭_mm), T.num(r.길이_m), T.num(r.면적_m2), r.신규기존, r.전차사진번호 ? String(r.전차사진번호) : ''])];
    const X = calcAll();
    const sSum = [['부재', '손상내용', '단위', '물량', '개소', '최대 균열폭(㎜)', '사진번호'], ...X.sm.map((r) => [r.부재, r.손상, r.단위, r.물량, r.개소, r.최대폭, r.사진.join(', ')])];
    const sDiff = [['부재', '손상내용', '단위', '전회 물량', '금회 물량', '증감'], ...X.df.map((r) => [r.부재, r.손상, r.단위, r.전회, r.금회, r.증감])];
    const sRep = [['부재', '손상내용', '단위', '손상물량', '보수방안', '보수단위', '보수물량', '우선순위', '단가(원)', '개략공사비(원)'], ...X.rep.map((r) => [r.부재, r.손상, r.단위, r.물량, r.방안, r.보수단위, r.보수물량, r.우선 === '' ? null : Number(r.우선), r.단가, r.공사비]), [], ['할증률(%)', Number(X.fs.할증) || 0], ['근거: 보수방안·할증률·우선순위·단가는 실무 입력값(근거 없음), 균열 표면처리 면적 = 길이×0.25m(교량편 [표 1.11] 주석)']];
    const sCost = [['우선순위', '보수방안', '단위', '보수물량', '개소', '단가(원)', '개략공사비(원)'], ...X.cost.rows.map((g2) => [g2.우선 === '' ? null : Number(g2.우선), g2.방안, g2.단위, g2.물량, g2.개소, g2.단가, g2.공사비]), ['합계', null, null, null, null, null, X.cost.total]];
    const bytes = L.xlsx([{ name: '손상현황표', rows: T.sheetRows(g, by) }, { name: '시설물합계', rows: T.totalRows(g) }, { name: '외관조사총괄표', rows: sSum }, { name: '물량증감표', rows: sDiff }, { name: '보수물량표', rows: sRep }, { name: '개략공사비표', rows: sCost }, { name: '손상목록', rows: src }]);
    const job = db.jobs.find((j) => j.id === sel.value);
    const p2 = (n) => String(n).padStart(2, '0'); const d = new Date();
    const name = `손상물량표_${(job && job.name) || '전체'}_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.xlsx`.replace(/[\\/:*?"<>|\s]+/g, '_');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  facs(); draw();
})();
