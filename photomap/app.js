/* 사진 폴더 매칭: IndexedDB 'field-record'의 기록에 사진(Blob)을 넣습니다(버튼을 눌렀을 때만). */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const PM = window.PhotoMap;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../'); buildNav($('nav'), cfg, '../', 'photomap');
  const msg = (t) => { $('msg').textContent = t || ''; };
  const open = () => new Promise((res, rej) => { const r = indexedDB.open('field-record', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  let D = null, all = [];
  async function loadAll() { D = D || await open(); all = await new Promise((res, rej) => { const q = D.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); }
  try { await loadAll(); } catch (e) { msg('현장 기록 저장소를 열 수 없습니다: ' + e.message); }
  const db = J.load(); const sj = $('job'); const qs = new URLSearchParams(location.search);
  db.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  const want = qs.get('job') || db.active; sj.value = db.jobs.some((j) => j.id === want) ? want : (db.jobs[0] ? db.jobs[0].id : '');
  function facs() { const f = $('fac'); const cur = f.value; f.textContent = ''; const j = db.jobs.find((x) => x.id === sj.value); const ns = j ? J.facList(j).map((x) => x.split('(')[0].trim()) : []; all.filter((r) => r.과업 === sj.value && r.구조물명 && !ns.includes(r.구조물명)).forEach((r) => ns.push(r.구조물명)); [...new Set(ns)].forEach((n) => f.append(new Option(n, n))); f.value = ns.includes(cur) ? cur : ns[0] || ''; }
  const recs = () => all.filter((r) => r.과업 === sj.value && (r.구조물명 || '') === $('fac').value).sort((a, b) => (PM.numOf(a.사진번호) || 0) - (PM.numOf(b.사진번호) || 0));
  let files = [], R = null, urls = [];
  function draw() {
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
    R = PM.match(files, recs());
    const st = $('stat'); st.textContent = '';
    [['기록', recs().length], ['맞은 사진', R.matched], ['사진 못 찾은 기록', R.recNoPhoto], ['기록 없는 사진', R.photoNoRec]].forEach(([t, n]) => { const s = el('span'); s.append(el('b', '', String(n)), document.createTextNode(' ' + t)); st.append(s); });
    $('put').disabled = !R.matched;
    const t = $('tbl'); t.textContent = ''; const h = el('tr'); ['사진번호', '부재', '경간', '손상', '지금 사진', '맞은 파일'].forEach((x) => h.append(el('th', '', x))); t.append(h);
    R.rows.forEach((x) => {
      const tr = el('tr'); [x.rec.사진번호 || '', x.rec.부재 || '', x.rec.경간 || '', x.rec.손상종류 || ''].forEach((v) => tr.append(el('td', '', String(v))));
      const td1 = el('td'); if (x.rec.photo) { const u = URL.createObjectURL(x.rec.photo); urls.push(u); const im = el('img'); im.src = u; im.alt = '지금 사진'; td1.append(im); } else td1.append(el('span', 'no', '없음')); tr.append(td1);
      const td2 = el('td'); if (x.file) { const u = URL.createObjectURL(x.file); urls.push(u); const im = el('img'); im.src = u; im.alt = x.file.name; td2.append(im, el('small', '', x.file.name)); } else td2.append(el('span', 'muted', files.length ? '맞는 번호 없음' : '')); tr.append(td2);
      t.append(tr);
    });
    $('extra').textContent = (R.noRec.length ? `기록 없는 사진: ${R.noRec.slice(0, 20).map((f) => f.name).join(', ')}${R.noRec.length > 20 ? ' 외 ' + (R.noRec.length - 20) + '장' : ''}. ` : '') + (R.dup.length ? `번호가 겹쳐 뺀 사진: ${R.dup.join(', ')}` : '');
  }
  const pick = (e) => { files = [...e.target.files].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name)); msg(`사진 ${files.length}장을 읽었습니다.`); draw(); e.target.value = ''; };
  $('dir').onchange = pick; $('files').onchange = pick;
  // 긴 변 1600px로 줄여 저장(현장 어플과 같은 크기 감각)
  async function shrink(f) {
    try { const bm = await createImageBitmap(f); const k = Math.min(1, 1600 / Math.max(bm.width, bm.height)); const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); return await new Promise((r) => c.toBlob((b) => r(b || f), 'image/jpeg', 0.85)); } catch (e) { return f; }
  }
  $('put').onclick = async () => {
    const over = $('over').checked; const todo = R.rows.filter((x) => x.file && (over || !x.rec.photo));
    if (!todo.length) { msg('넣을 사진이 없습니다(이미 사진이 있는 기록은 "바꾸기"를 켜야 합니다).'); return; }
    if (!confirm(`기록 ${todo.length}건에 사진을 넣을까요?`)) return;
    let n = 0;
    for (const x of todo) { const b = await shrink(x.file); const rec = Object.assign({}, x.rec, { photo: b }); await new Promise((res, rej) => { const tx = D.transaction('records', 'readwrite'); tx.objectStore('records').put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); n++; }
    await loadAll(); draw(); msg(`기록 ${n}건에 사진을 넣었습니다. 현장 어플·사진첩·보고서에서 바로 보입니다.`);
  };
  sj.onchange = () => { facs(); draw(); }; $('fac').onchange = draw;
  facs(); draw();
})();
