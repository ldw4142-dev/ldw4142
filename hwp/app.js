/* 32 보고서 만들기(한글): 앞 단계 저장소를 읽기만 하고 hwpx·xlsx를 만듭니다. */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const RS = window.ReportSec;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../');
  buildNav($('nav'), cfg, '../', 'hwp');
  const msg = (t) => { $('msg').textContent = t || ''; };
  let all = [];
  try {
    const d = await new Promise((res, rej) => { const r = indexedDB.open('field-record', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    all = await new Promise((res, rej) => { const q = d.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
    all = all.map((r) => { const x = Object.assign({}, r); delete x.photo; return x; });
  } catch (e) { msg('현장 기록 저장소를 열 수 없습니다: ' + e.message); }
  let expR = null; try { expR = await fetch('../expansion/rules/expansion.json', { cache: 'no-cache' }).then((r) => r.json()); } catch (e) { /* 7장 준비 안 됨으로 표시 */ }
  const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const db = J.load(); const sj = $('job');
  const qs = new URLSearchParams(location.search);
  db.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  sj.value = [...sj.options].some((o) => o.value === (qs.get('job') || db.active)) ? (qs.get('job') || db.active) : (db.jobs[0] ? db.jobs[0].id : '');
  const job = () => db.jobs.find((j) => j.id === sj.value) || null;
  function facs() {
    const f = $('fac'); const cur = f.value; f.textContent = '';
    const j = job(); const names = j ? J.facList(j).map((x) => x.split('(')[0].trim()) : [];
    all.filter((r) => j && r.과업 === j.id).forEach((r) => { if (r.구조물명 && !names.includes(r.구조물명)) names.push(r.구조물명); });
    names.forEach((n) => f.append(new Option(n, n)));
    f.value = names.includes(cur) ? cur : (j && j.siteFac && names.includes(j.siteFac.split('(')[0].trim()) ? j.siteFac.split('(')[0].trim() : names[0] || '');
  }
  function ctx() {
    const j = job(); const fac = $('fac').value;
    const recs = all.filter((r) => j && r.과업 === j.id && (r.구조물명 || '') === fac);
    const DS = window.DuraStore; let dura = null;
    if (j && DS) { const s = DS.summary(DS.load(), j.id, fac); dura = s; }
    const cond = ((ls('cond.v1', {})[(j ? j.id : '') + '|' + fac]) || {}).last || null;
    const exp = j ? ls('exp.v1:' + j.id, null) : null;
    const expOk = exp && (!exp.facility || exp.facility === fac) ? exp : null;
    return { job: j, fac, kinds: cfg.kinds || {}, recs, dura, cond, ovw: (ls('ovw.v1', {})[(j ? j.id : '') + '|' + fac]) || null, rep: ls('repair.v1', { 단가: {}, f: {} }), exp: expOk, expR, concl: (ls('concl.v1', {})[(j ? j.id : '') + '|' + fac]) || null, chk3: ((ls('chk3.v1', {})[(j ? j.id : '') + '|' + fac]) || {}).last || null };
  }
  const safe = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '_').trim() || '보고서';
  function dl(bytes, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const HW = 'application/hwp+zip', XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function draw() {
    const c = ctx(); const box = $('cards'); box.textContent = '';
    RS.S.forEach((s) => {
      let st; try { st = s.ready(c); } catch (e) { st = { ok: false, text: '읽기 오류: ' + e.message }; }
      const card = el('section', 'card sc');
      const h = el('h3'); h.append(el('span', 'no', String(s.no)), document.createTextNode(s.title)); card.append(h);
      card.append(el('div', 'st ' + (st.ok ? 'ok' : 'no'), st.text));
      const src = el('div', 'src'); src.append(el('span', 'bt bt-' + s.basis[0], { doc: '지침 원문', chk: '확인 필요', none: '근거 없음' }[s.basis[0]]), document.createTextNode(' ' + s.basis[1])); card.append(src);
      const act = el('div', 'act');
      const b = el('button', 'pri', '한글(hwpx)'); b.type = 'button'; b.disabled = !st.ok;
      b.onclick = () => { try { dl(RS.build(HWPX, [s], ctx()), `${safe(c.fac)}_${s.no}장_${s.title}.hwpx`, HW); msg(`${s.no}장 한글 파일을 만들었습니다.`); } catch (e) { msg('만들지 못했습니다: ' + e.message); } };
      act.append(b);
      let sh = []; try { sh = st.ok ? s.sheets(c) : []; } catch (e) { sh = []; }
      if (sh.length) { const x = el('button', '', '부록 엑셀'); x.type = 'button'; x.onclick = () => dl(FieldLib.xlsx(s.sheets(ctx())), `${safe(c.fac)}_${s.no}장_부록.xlsx`, XL); act.append(x); }
      card.append(act); box.append(card);
    });
  }
  $('all').onclick = () => {
    const c = ctx(); const ok = RS.S.filter((s) => { try { return s.ready(c).ok; } catch (e) { return false; } });
    if (!ok.length) { msg('준비된 장이 없습니다.'); return; }
    try { dl(RS.build(HWPX, ok, c), `${safe(c.fac)}_보고서_초안.hwpx`, HW); msg(`${ok.map((s) => s.no).join('·')}장을 한 파일로 만들었습니다. 빠진 장: ${RS.S.filter((s) => !ok.includes(s)).map((s) => s.no + '장').join(', ') || '없음'}`); } catch (e) { msg('만들지 못했습니다: ' + e.message); }
  };
  $('allx').onclick = () => {
    const c = ctx(); let sh = [];
    RS.S.forEach((s) => { try { if (s.ready(c).ok) sh = sh.concat(s.sheets(c)); } catch (e) { /* 건너뜀 */ } });
    if (!sh.length) { msg('부록으로 낼 표가 없습니다.'); return; }
    dl(FieldLib.xlsx(sh), `${safe(c.fac)}_부록.xlsx`, XL);
  };
  // 4 종합 결론 초안
  const ck = () => sj.value + '|' + $('fac').value;
  function drawConcl() {
    const c = ctx(); const saved = c.concl && c.concl.text;
    $('cText').value = saved || window.Concl.draft(c).text;
    $('cInfo').textContent = saved ? `저장한 글(${c.concl.at || ''})을 보여 줍니다. 자료가 바뀌었으면 '초안 다시 만들기'를 누르세요.` : '자동 초안입니다. 고친 뒤 저장하면 5장에 들어갑니다.';
  }
  $('cNew').onclick = () => { if ((ctx().concl || {}).text && !confirm('저장한 글 대신 새 초안을 보여 줄까요? (저장 전에는 바뀌지 않습니다)')) return; $('cText').value = window.Concl.draft(ctx()).text; $('cInfo').textContent = '새 초안입니다. 저장해야 5장에 들어갑니다.'; };
  $('cSave').onclick = () => { const all2 = ls('concl.v1', {}); const t = $('cText').value.trim(); if (t) all2[ck()] = { text: t, at: new Date().toLocaleString('ko-KR') }; else delete all2[ck()]; localStorage.setItem('concl.v1', JSON.stringify(all2)); drawConcl(); draw(); msg(t ? '결론 글을 저장했습니다. 5장에 들어갑니다.' : '저장한 글을 지웠습니다. 5장은 자동 초안을 씁니다.'); };
  $('cCopy').onclick = async () => { try { await navigator.clipboard.writeText($('cText').value); $('cInfo').textContent = '복사했습니다.'; } catch (e) { $('cText').select(); $('cInfo').textContent = '글을 골라 두었습니다. Ctrl+C로 복사하세요.'; } };
  sj.onchange = () => { facs(); draw(); drawConcl(); }; $('fac').onchange = () => { draw(); drawConcl(); };
  facs(); draw(); drawConcl();
})();
