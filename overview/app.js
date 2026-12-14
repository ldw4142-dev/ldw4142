/* 26·27 시설물 개요·유지관리 실적: localStorage 'ovw.v1' = {"과업id|시설물": {ov:{항목:값}, hist:[{구분,기관,기간,결과,등급}], src:{}}} */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const P = window.FmsParse;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../'); buildNav($('nav'), cfg, '../', 'overview');
  const KEY = 'ovw.v1'; let ST = {}; try { ST = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { ST = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { msg('저장 공간이 모자랍니다.'); } };
  const msg = (t) => { $('msg').textContent = t || ''; };
  const db = J.load(); const sj = $('job'); const qs = new URLSearchParams(location.search);
  db.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  const want = qs.get('job') || db.active; sj.value = db.jobs.some((j) => j.id === want) ? want : (db.jobs[0] ? db.jobs[0].id : '');
  const job = () => db.jobs.find((j) => j.id === sj.value) || null;
  function facs() { const f = $('fac'); const cur = f.value; f.textContent = ''; const j = job(); const ns = j ? J.facList(j).map((x) => x.split('(')[0].trim()) : []; ns.forEach((n) => f.append(new Option(n, n))); f.value = ns.includes(cur) ? cur : ns[0] || ''; }
  const k = () => sj.value + '|' + $('fac').value;
  const cur = () => { if (!ST[k()]) { ST[k()] = { ov: {}, hist: [], src: {} }; } return ST[k()]; };
  let got = new Set();
  function draw() {
    const s = cur(); const j = job();
    if (!s.ov.시설물명 && $('fac').value) s.ov.시설물명 = $('fac').value;
    if (!s.ov['경간 구성'] && j && j.spans && j.spans[$('fac').value]) s.ov['경간 구성'] = j.spans[$('fac').value];
    const t = $('tOv'); t.textContent = '';
    P.FIELDS.forEach((f) => { const tr = el('tr'); tr.append(el('th', '', f)); const td = el('td', got.has(f) ? 'got' : ''); const x = el('input'); x.value = s.ov[f] || ''; x.onchange = () => { s.ov[f] = x.value.trim(); save(); }; td.append(x); tr.append(td); t.append(tr); });
    const h = $('tHi'); h.textContent = ''; const hd = el('tr'); ['점검·진단 구분', '수행기관', '기간', '주요 결과', '등급', ''].forEach((x) => hd.append(el('th', '', x))); h.append(hd);
    s.hist.forEach((r, i) => { const tr = el('tr'); ['구분', '기관', '기간', '결과', '등급'].forEach((c) => { const td = el('td'); const x = el('input'); x.value = r[c] || ''; x.onchange = () => { r[c] = x.value.trim(); save(); }; td.append(x); tr.append(td); }); const td = el('td', 'x'); const b = el('button', 'lk', '✕'); b.type = 'button'; b.title = '이 줄 지우기'; b.onclick = () => { s.hist.splice(i, 1); save(); draw(); }; td.append(b); tr.append(td); h.append(tr); });
    if (!s.hist.length) { const tr = el('tr'); const td = el('td', 'muted', '이력이 없습니다. 실적 엑셀을 올리거나 + 줄로 넣으세요.'); td.colSpan = 6; tr.append(td); h.append(tr); }
  }
  async function read(file) { const buf = await file.arrayBuffer(); return FieldLib.readXlsx(buf); }
  $('fOv').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const sh = await read(f); const o = P.overview(sh); const s = cur(); got = new Set(Object.keys(o)); Object.assign(s.ov, o); s.src.ov = f.name; save(); draw(); msg(`${f.name}에서 ${got.size}개 항목을 읽었습니다(초록 칸). 못 찾은 칸은 직접 넣으세요.`); } catch (er) { msg('엑셀을 읽지 못했습니다: ' + er.message + ' (.xls는 엑셀에서 .xlsx로 저장해 올리세요)'); } e.target.value = ''; };
  $('fHi').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const sh = await read(f); const r = P.history(sh); if (!r.rows.length) { msg('실적표 머리줄(점검진단구분·수행기관·기간·결과·등급)을 찾지 못했습니다.'); } else { const s = cur(); if (s.hist.length && !confirm(`이력 ${s.hist.length}줄이 있습니다. 새 ${r.rows.length}줄로 바꿀까요? (취소하면 뒤에 붙입니다)`)) s.hist = s.hist.concat(r.rows); else s.hist = r.rows; s.src.hist = f.name; save(); draw(); msg(`${f.name} '${r.sheet}' 시트에서 이력 ${r.rows.length}줄을 읽었습니다.`); } } catch (er) { msg('엑셀을 읽지 못했습니다: ' + er.message); } e.target.value = ''; };
  $('addH').onclick = () => { cur().hist.push({ 구분: '', 기관: '', 기간: '', 결과: '', 등급: '' }); save(); draw(); };
  $('xlsx').onclick = () => { const s = cur(); const b = FieldLib.xlsx([{ name: '시설물개요', rows: P.FIELDS.map((f) => [f, s.ov[f] || '']) }, { name: '유지관리이력', rows: [['구분', '수행기관', '기간', '주요결과', '등급']].concat(s.hist.map((r) => [r.구분, r.기관, r.기간, r.결과, r.등급])) }]); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b])); a.download = ($('fac').value || '시설물') + '_개요_이력.xlsx'; a.click(); };
  sj.onchange = () => { facs(); got = new Set(); draw(); }; $('fac').onchange = () => { got = new Set(); draw(); };
  facs(); draw();
})();
