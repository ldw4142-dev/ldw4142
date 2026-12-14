/* 현장 손상 기록 — 폰에 저장(IndexedDB)이 원본입니다. 네트워크 없이 모든 기능이 동작합니다. */
(function () {
  'use strict';
  const L = window.FieldLib;
  const VER = '2026-12-15a';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 저장소 ---------- */
  let dbp;
  function db() {
    return dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('field-record', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  }
  function run(store, mode, fn) {
    return db().then((d) => new Promise((res, rej) => {
      const t = d.transaction(store, mode); const q = fn(t.objectStore(store));
      t.oncomplete = () => res(q && 'result' in q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));
  }
  const kvGet = (k) => run('kv', 'readonly', (s) => s.get(k));
  const kvSet = (k, v) => run('kv', 'readwrite', (s) => s.put(v, k));
  const recAll = () => run('records', 'readonly', (s) => s.getAll());
  const recPut = (r) => run('records', 'readwrite', (s) => s.put(r));
  const recDel = (id) => run('records', 'readwrite', (s) => s.delete(id));

  /* ---------- 상태 ---------- */
  let cfg = { 시설물: {}, 손상종류: [] };
  let records = [];
  let facility = '';
  let overlayOn = true;
  let cur = blank();
  function blank() { return { id: undefined, photo: null, when: null, 부재: '', 경간: '', 세부위치: '', 손상종류: '', 균열폭_mm: '', 길이_m: '', 면적_m2: '', 신규기존: '', 전차사진번호: '', 사진번호: '' }; }
  let urls = [];
  // 과업별로 기록을 나눔: 과업에서 연 어플은 그 과업 기록만 보고, 번호를 매기고, 내보냅니다.
  let JOB = null; let jobId = '';
  const jrecs = () => records.filter((r) => (r.과업 || '') === jobId);
  const facRecs = () => jrecs().filter((r) => r.구조물명 === facility);
  const kFac = () => (jobId ? 'facility:' + jobId : 'facility');
  const kStart = (f) => (jobId ? 'start:' + jobId + ':' + f : 'start:' + f);
  // 화면에 쓰는 시설물 목록: 과업이 있으면 과업 시설물, 없으면 불러온 목록(또는 예시)
  let view = cfg;

  /* ---------- 화면: 시설물·목록 ---------- */
  function renderFac() {
    view = makeView();
    const names = Object.keys(view.시설물 || {});
    $('fac').innerHTML = names.length ? names.map((n) => `<option ${n === facility ? 'selected' : ''}>${esc(n)}</option>`).join('') : `<option value="">${JOB ? '과업에 시설물을 적어 주세요' : '설정에서 목록을 불러오세요'}</option>`;
    if (!names.includes(facility)) facility = names[0] || '';
    $('fac').value = facility;
  }
  function opts(list, val, first) {
    return `<option value="">${first}</option>` + (list || []).map((v) => `<option ${v === val ? 'selected' : ''}>${esc(v)}</option>`).join('');
  }
  function renderForm() {
    const fc = (view.시설물 || {})[facility] || {};
    // 목록이 있으면 고르고, 없으면 직접 적습니다(직접 적은 부재는 같은 시설물에서 다시 고를 수 있게 제안).
    const pick = (sel, txt, list, val) => { const has = !!(list && list.length); $(sel).hidden = !has; $(txt).hidden = has; if (has) $(sel).innerHTML = opts(list, val, '선택'); else $(txt).value = val || ''; };
    pick('member', 'member-t', fc.부재, cur.부재);
    pick('span', 'span-t', fc.경간, cur.경간);
    $('member-dl').innerHTML = [...new Set(facRecs().map((r) => r.부재).filter(Boolean))].map((v) => `<option value="${esc(v)}">`).join('');
    $('kinds').innerHTML = (cfg.손상종류 || []).map((k) => `<button type="button" data-k="${esc(k)}" class="${k === cur.손상종류 ? 'on' : ''}">${esc(k)}</button>`).join('');
    $('detail').value = cur.세부위치; $('cw').value = cur.균열폭_mm; $('len').value = cur.길이_m; $('area').value = cur.면적_m2; $('prev').value = cur.전차사진번호;
    for (const b of $('isnew').children) b.classList.toggle('on', b.dataset.v === cur.신규기존);
    $('prev-wrap').hidden = cur.신규기존 !== '기존';
    const img = $('preview');
    if (cur.photo) { if (cur._url) URL.revokeObjectURL(cur._url); cur._url = URL.createObjectURL(cur.photo); img.src = cur._url; img.hidden = false; $('photo-empty').hidden = true; }
    else { img.hidden = true; $('photo-empty').hidden = false; }
    $('ann-open').hidden = !cur.photo;
    $('ann-msg-main').textContent = '';
    $('no-label').textContent = '사진번호 ' + (cur.사진번호 || '-');
    $('when-label').textContent = cur.when ? cur.when : '촬영 시각이 자동 기록됩니다';
    $('save').textContent = cur.id ? '수정 저장' : '저장';
    $('cancel-edit').hidden = $('del').hidden = !cur.id;
    renderWarn();
  }
  function formRecord() {
    return { id: cur.id, hasPhoto: !!cur.photo, 과업: jobId, 구조물명: facility, 사진번호: cur.사진번호, 부재: cur.부재, 경간: cur.경간, 세부위치: cur.세부위치.trim(), 손상종류: cur.손상종류, 균열폭_mm: cur.균열폭_mm, 길이_m: cur.길이_m, 면적_m2: cur.면적_m2, 신규기존: cur.신규기존, 전차사진번호: String(cur.전차사진번호 || '').trim() };
  }
  function renderWarn() {
    const w = L.warnings(formRecord(), view, jrecs());
    $('warn').innerHTML = w.map((t) => `<li>${esc(t)}</li>`).join('');
  }
  async function newNo() {
    const start = parseInt(await kvGet(kStart(facility)), 10) || 1;
    cur.사진번호 = L.nextNo(jrecs(), facility, start);
  }
  function renderList() {
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
    const rs = [...facRecs()].sort((a, b) => Number(b.사진번호) - Number(a.사진번호));
    const n = rs.length, nw = rs.filter((r) => r.신규기존 === '신규').length, ol = rs.filter((r) => r.신규기존 === '기존').length;
    const chk = rs.filter((r) => L.warnings({ ...r, hasPhoto: !!r.photo }, view, jrecs()).length).length;
    const out = rs.filter((r) => r.exportedAt).length;
    $('summary').innerHTML = `<span class="chip">${esc(facility || '시설물 없음')} ${n}건</span><span class="chip">신규 ${nw}</span><span class="chip">기존 ${ol}</span><span class="chip ${chk ? '' : 'off'}">확인 ${chk}</span><span class="chip off">내보냄 ${out}</span>`;
    $('list').innerHTML = rs.map((r) => {
      const u = r.photo ? URL.createObjectURL(r.photo) : ''; if (u) urls.push(u);
      const bad = L.warnings({ ...r, hasPhoto: !!r.photo }, view, jrecs()).length;
      const size = [r.균열폭_mm !== '' && r.균열폭_mm != null ? 'cw=' + r.균열폭_mm + '㎜' : '', r.길이_m ? 'L=' + r.길이_m + 'm' : '', r.면적_m2 ? 'A=' + r.면적_m2 + '㎡' : ''].filter(Boolean).join(' ');
      return `<li><button class="row" type="button" data-id="${r.id}"><img alt="" src="${u}"><span><b class="mono">${esc(r.사진번호)}</b> ${esc(r.부재)} ${esc(r.손상종류)}<span class="tag">${esc(r.신규기존 || '-')}</span>${bad ? '<span class="tag w">확인</span>' : ''}<small>${esc(r.경간)} ${esc(r.세부위치)} ${esc(size)}</small><small class="mono">${esc(r.조사일시)}${r.exportedAt ? ' · 내보냄' : ''}</small></span></button></li>`;
    }).join('') || '<li class="hint">아직 기록이 없습니다.</li>';
    const nj = jrecs().length; $('count').textContent = nj ? String(nj) : '';
  }

  /* ---------- 사진 ---------- */
  async function resize(file) {
    let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await createImageBitmap(file); }
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  }
  async function withOverlay(blob, r) {
    if (!overlayOn) return blob;
    const bmp = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const px = Math.max(16, Math.round(c.width * 0.028)); g.font = `700 ${px}px sans-serif`;
    const text = [r.구조물명, [r.부재, r.경간].filter(Boolean).join(' '), String(r.조사일시).slice(0, 16)].filter(Boolean).join(' · ');
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, c.height - px * 1.9, c.width, px * 1.9);
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, px * 0.6, c.height - px * 0.95, c.width - px * 1.2);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.88));
  }

  /* ---------- 사진에 표시(펜·화살표·원·네모, 6색) ---------- */
  const ANN = { tool: 'pen', color: '#e03131', shapes: [], drawing: null, bmp: null };
  const annCv = () => $('ann-cv');
  function annLw() { return Math.max(4, Math.round(Math.max(ANN.bmp.width, ANN.bmp.height) / 220)); }
  function annDrawShape(g, s, lw) {
    g.strokeStyle = s.c; g.fillStyle = s.c; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round';
    const P = s.p; if (!P.length) return; const a = P[0], b = P[P.length - 1];
    g.beginPath();
    if (s.t === 'pen') { P.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke(); }
    else if (s.t === 'rect') { g.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); }
    else if (s.t === 'circle') { g.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2 || 1, Math.abs(b[1] - a[1]) / 2 || 1, 0, 0, Math.PI * 2); g.stroke(); }
    else if (s.t === 'arrow') {
      g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), h = lw * 4;
      g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(b[0] - h * Math.cos(ang - 0.45), b[1] - h * Math.sin(ang - 0.45)); g.lineTo(b[0] - h * Math.cos(ang + 0.45), b[1] - h * Math.sin(ang + 0.45)); g.closePath(); g.fill();
    }
  }
  function annPaint() {
    const c = annCv(); const g = c.getContext('2d'); g.drawImage(ANN.bmp, 0, 0, c.width, c.height);
    const lw = annLw(); ANN.shapes.concat(ANN.drawing ? [ANN.drawing] : []).forEach((s) => annDrawShape(g, s, lw));
    $('ann-undo').disabled = !ANN.shapes.length; $('ann-reset').hidden = !cur.photo0;
  }
  async function annOpen() {
    if (!cur.photo) return; ANN.shapes = []; ANN.drawing = null;
    ANN.bmp = await createImageBitmap(cur.photo); const c = annCv(); c.width = ANN.bmp.width; c.height = ANN.bmp.height;
    $('ann').hidden = false; annPaint();
  }
  const annPt = (e) => { const c = annCv(); const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * c.width, ((e.clientY - r.top) / (r.height || 1)) * c.height]; };
  function annBind() {
    const c = annCv();
    c.addEventListener('pointerdown', (e) => { if (!ANN.bmp) return; if (c.setPointerCapture) c.setPointerCapture(e.pointerId); const p = annPt(e); ANN.drawing = { t: ANN.tool, c: ANN.color, p: [p, p] }; if (ANN.tool === 'pen') ANN.drawing.p = [p]; annPaint(); });
    c.addEventListener('pointermove', (e) => { if (!ANN.drawing) return; const p = annPt(e); if (ANN.tool === 'pen') ANN.drawing.p.push(p); else ANN.drawing.p[1] = p; annPaint(); });
    const end = () => { if (!ANN.drawing) return; const d = ANN.drawing; ANN.drawing = null; const a = d.p[0], b = d.p[d.p.length - 1]; if (d.t === 'pen' ? d.p.length > 1 : Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 4) ANN.shapes.push(d); annPaint(); };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    $('ann-tools').addEventListener('click', (e) => { const b = e.target.closest('button[data-t]'); if (!b) return; ANN.tool = b.dataset.t; [...$('ann-tools').querySelectorAll('button[data-t]')].forEach((x) => x.classList.toggle('on', x === b)); });
    $('ann-colors').addEventListener('click', (e) => { const b = e.target.closest('button[data-c]'); if (!b) return; ANN.color = b.dataset.c; [...$('ann-colors').children].forEach((x) => x.classList.toggle('on', x === b)); });
    $('ann-undo').addEventListener('click', () => { ANN.shapes.pop(); annPaint(); });
    $('ann-cancel').addEventListener('click', () => { $('ann').hidden = true; ANN.bmp = null; });
    $('ann-reset').addEventListener('click', async () => { if (!cur.photo0 || !confirm('표시를 모두 지우고 처음 찍은 사진으로 되돌릴까요?')) return; cur.photo = cur.photo0; cur.photo0 = null; $('ann').hidden = true; renderForm(); $('ann-msg-main').textContent = '처음 사진으로 되돌렸습니다. 「저장」을 눌러야 기록에 남습니다.'; });
    $('ann-save').addEventListener('click', async () => {
      if (!ANN.shapes.length) { $('ann').hidden = true; return; }
      const blob = await new Promise((r) => annCv().toBlob(r, 'image/jpeg', 0.88));
      if (!cur.photo0) cur.photo0 = cur.photo; cur.photo = blob; $('ann').hidden = true; ANN.bmp = null; renderForm();
      $('ann-msg-main').textContent = `표시 ${ANN.shapes.length}개를 사진에 넣었습니다. 「저장」을 눌러야 기록에 남습니다.`;
    });
    $('ann-open').addEventListener('click', annOpen);
  }

  /* ---------- 동작 ---------- */
  let saving = false;
  async function save() {
    if (saving) return; saving = true;
    try { await doSave(); } finally { saving = false; }
  }
  async function doSave() {
    if (!cur.when) cur.when = L.dateText(new Date());
    const rec = { ...formRecord(), 조사일시: cur.when, photo: cur.photo || null };
    delete rec.hasPhoto;
    if (cur.photo0) rec.photo0 = cur.photo0; // 표시 넣기 전 원본 사진
    if (cur.id) { rec.id = cur.id; const old = records.find((x) => x.id === cur.id); if (old) for (const k of Object.keys(old)) if (!(k in rec) && k !== 'exportedAt' && !(k === 'photo0' && !cur.photo0)) rec[k] = old[k]; } else delete rec.id; // 도면 자리·판정·보수/삭제 표시 등 다른 화면에서 넣은 값 유지
    if (cur._exportedAt) rec.exportedAt = null;
    const id = await recPut(rec);
    records = await recAll();
    const keep = { 부재: cur.부재, 경간: cur.경간 };
    cur = Object.assign(blank(), cur.id ? {} : keep);
    await newNo(); renderForm(); renderList();
    toast(id ? '저장했습니다' : '');
  }
  function toast(t) { if (!t) return; const e = $('net'); const o = e.textContent; e.textContent = t; setTimeout(() => (e.textContent = navigator.onLine ? '오프라인 저장' : '오프라인 저장'), 1500); }
  async function edit(id) {
    const r = records.find((x) => x.id === id); if (!r) return;
    facility = r.구조물명; $('fac').value = facility;
    cur = { id: r.id, photo: r.photo, photo0: r.photo0 || null, when: r.조사일시, 부재: r.부재 || '', 경간: r.경간 || '', 세부위치: r.세부위치 || '', 손상종류: r.손상종류 || '', 균열폭_mm: r.균열폭_mm ?? '', 길이_m: r.길이_m ?? '', 면적_m2: r.면적_m2 ?? '', 신규기존: r.신규기존 || '', 전차사진번호: r.전차사진번호 || '', 사진번호: r.사진번호 || '', _exportedAt: r.exportedAt };
    tab('input'); renderForm();
  }
  async function buildZip() {
    const photos = {}; const recs = [];
    for (const r of jrecs()) {
      const { photo, photo0, 과업, ...rest } = r; recs.push({ ...rest, hasPhoto: !!photo });
      if (photo) { const b = await withOverlay(photo, r); photos[`${r.구조물명}|${r.사진번호}`] = new Uint8Array(await b.arrayBuffer()); }
    }
    return L.buildExport(recs, photos, VER);
  }
  async function doExport(share) {
    if (!jrecs().length) return alert('내보낼 기록이 없습니다');
    $('export').disabled = true; $('export').textContent = '만드는 중...';
    try {
      const z = await buildZip(); const blob = new Blob([z.bytes], { type: 'application/zip' });
      const now = new Date().toISOString();
      if (share) { const f = new File([blob], z.name, { type: 'application/zip' }); await navigator.share({ files: [f], title: z.name }); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = z.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
      for (const r of jrecs()) { r.exportedAt = now; await recPut(r); }
      records = await recAll(); renderList();
    } catch (e) { if (e && e.name !== 'AbortError') alert('내보내기에 실패했습니다: ' + e.message); }
    finally { $('export').disabled = false; $('export').textContent = '내보내기 (엑셀 + 사진)'; }
  }
  function tab(name) {
    for (const t of ['input', 'list', 'set']) $('tab-' + t).hidden = t !== name;
    document.querySelectorAll('.bar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    if (name === 'list') renderList();
    if (name === 'set') renderSettings();
  }
  async function renderSettings() {
    const names = Object.keys(cfg.시설물 || {});
    const src = (await kvGet('cfgName')) ? '불러온 파일: ' + (await kvGet('cfgName')) : '기본 예시 목록을 쓰는 중입니다.';
    $('cfg-info').textContent = JOB
      ? `시설물은 과업(${JOB.name || '이름 없는 과업'})에서 가져옵니다. 불러온 목록은 부재·경간을 채우는 데만 씁니다. ${src}`
      : `시설물 ${names.length}곳, 손상종류 ${(cfg.손상종류 || []).length}개. ` + src;
    $('overlay').checked = overlayOn;
    $('start').value = (await kvGet(kStart(facility))) || '';
    let t = '기록은 이 폰에만 저장됩니다.';
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); t += ` 사용 ${(e.usage / 1048576).toFixed(1)}MB / 한도 ${(e.quota / 1048576).toFixed(0)}MB.`; }
    if (navigator.storage && navigator.storage.persisted) t += (await navigator.storage.persisted()) ? ' 삭제 방지 켜짐.' : ' 삭제 방지 꺼짐(브라우저가 공간 부족 시 지울 수 있으니 자주 내보내세요).';
    $('store-info').textContent = t;
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    annBind();
    document.querySelectorAll('.bar button').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));
    $('fac').addEventListener('change', async () => { facility = $('fac').value; await kvSet(kFac(), facility); cur = blank(); await newNo(); renderForm(); renderList(); });
    $('file').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      cur.photo = await resize(f); if (!cur.when || !cur.id) cur.when = L.dateText(new Date());
      if (!cur.사진번호) await newNo(); renderForm(); e.target.value = '';
    });
    const sync = () => { cur.부재 = $('member').hidden ? $('member-t').value.trim() : $('member').value; cur.경간 = $('span').hidden ? $('span-t').value.trim() : $('span').value; cur.세부위치 = $('detail').value; cur.균열폭_mm = $('cw').value; cur.길이_m = $('len').value; cur.면적_m2 = $('area').value; cur.전차사진번호 = $('prev').value; renderWarn(); };
    for (const id of ['member', 'member-t', 'span', 'span-t', 'detail', 'cw', 'len', 'area', 'prev']) $(id).addEventListener('input', sync);
    $('kinds').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur.손상종류 = cur.손상종류 === b.dataset.k ? '' : b.dataset.k; renderForm(); });
    $('isnew').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur.신규기존 = b.dataset.v; if (cur.신규기존 === '신규') cur.전차사진번호 = ''; renderForm(); });
    $('save').addEventListener('click', save);
    $('cancel-edit').addEventListener('click', async () => { cur = blank(); await newNo(); renderForm(); });
    $('del').addEventListener('click', async () => { if (!confirm('이 기록을 지울까요? 되돌릴 수 없습니다.')) return; await recDel(cur.id); records = await recAll(); cur = blank(); await newNo(); renderForm(); renderList(); });
    $('list').addEventListener('click', (e) => { const b = e.target.closest('.row'); if (b) edit(Number(b.dataset.id)); });
    $('export').addEventListener('click', () => doExport(false));
    $('share').addEventListener('click', () => doExport(true));
    $('overlay').addEventListener('change', async () => { overlayOn = $('overlay').checked; await kvSet('overlay', overlayOn); });
    $('start').addEventListener('change', async () => { await kvSet(kStart(facility), $('start').value.trim()); await newNo(); renderForm(); });
    $('cfg-file').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!j.시설물 || typeof j.시설물 !== 'object') throw new Error('"시설물" 항목이 없습니다');
        cfg = j; await kvSet('cfg', j); await kvSet('cfgName', f.name + ' (' + L.dateText(new Date()).slice(0, 10) + ')');
        cfgName = await kvGet('cfgName'); renderFac(); cur = blank(); await newNo(); renderForm(); renderSettings(); jobNote();
      } catch (err) { alert('목록 파일을 읽지 못했습니다: ' + err.message); }
      e.target.value = '';
    });
    const net = () => { $('net').classList.toggle('off', !navigator.onLine); $('net').textContent = '오프라인 저장'; };
    addEventListener('online', net); addEventListener('offline', net); net();
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [new File(['x'], 'a.zip', { type: 'application/zip' })] })) $('share').hidden = false;
  }

  /* ---------- 과업과 맞추기 ---------- */
  // 과업 시설물 한 줄 ↔ 목록 이름: 같은 이름 먼저, 아니면 괄호 앞 이름이 서로 하나씩만 있을 때 같은 시설물로 봄
  const base = (n) => String(n || '').split('(')[0].trim();
  const lines = (j) => String((j && j.facilities) || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const split = (t) => String(t || '').split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
  function matchKey(line, ls) {
    const keys = Object.keys(cfg.시설물 || {}); if (keys.includes(line)) return line;
    const b = base(line); if (ls.filter((x) => base(x) === b).length !== 1) return '';
    const hit = keys.filter((k) => base(k) === b); return hit.length === 1 ? hit[0] : '';
  }
  // 줄 → 기록에 쓸 구조물명: 목록에 있으면 그 이름(작성기 가져오기와 같게), 없으면 괄호 앞 이름(겹치면 줄 전체)
  function nameOf(line, ls) { const k = matchKey(line, ls); if (k) return k; const b = base(line); return b && ls.filter((x) => base(x) === b).length === 1 ? b : line; }
  function makeView() {
    if (!JOB) return cfg;
    const ls = lines(JOB); const map = {};
    ls.forEach((line) => {
      const k = matchKey(line, ls); const fc = k ? cfg.시설물[k] || {} : {};
      const sp = split(JOB.spans && JOB.spans[line]);
      map[nameOf(line, ls)] = { 부재: fc.부재 || [], 경간: sp.length ? sp : (fc.경간 || []), _line: line };
    });
    return { ...cfg, 시설물: map };
  }
  function jobNote() {
    const box = $('jobnote'); if (!box) return;
    const others = records.filter((r) => (r.과업 || '') !== jobId).length;
    if (!JOB) {
      box.innerHTML = others ? `<span>과업별로 저장한 기록 ${others}건은 과업 화면의 현장 어플 열기에서 보입니다.</span>` : '';
      box.hidden = !others; return;
    }
    const noMem = Object.keys(view.시설물 || {}).filter((n) => !(view.시설물[n].부재 || []).length);
    const noSpan = Object.keys(view.시설물 || {}).filter((n) => !(view.시설물[n].경간 || []).length);
    let h = `<a href="../job/?id=${encodeURIComponent(JOB.id)}">${esc((JOB.id === activeId() ? '오늘 과업: ' : '과업: ') + (JOB.name || '이름 없는 과업'))} →</a>`;
    h += `<span>시설물은 이 과업에서 가져옵니다. 기록도 이 과업 것만 보이고 내보냅니다.</span>`;
    if (noMem.length || noSpan.length) h += `<div class="w">${noMem.length ? `부재 목록이 없어 직접 적습니다: ${esc(noMem.join(', '))}. 설정 → 목록 파일 불러오기에서 가져오기설정.json을 넣으면 목록에서 고릅니다.` : ''}${noMem.length && noSpan.length ? ' ' : ''}${noSpan.length ? `경간은 과업 화면의 경간 구성에 적으면 목록이 됩니다(비우면 직접 입력): ${esc(noSpan.join(', '))}.` : ''}</div>`;
    if (others) h += `<span>다른 과업이나 과업 없이 저장한 기록 ${others}건은 여기서 보이지 않습니다. <a href="./?job=">과업 없이 열기</a></span>`;
    box.innerHTML = h; box.hidden = false;
  }
  // 오늘 갈 시설물: 과업이 오늘 과업이면 그 과업의 오늘 시설물, 아니면 오늘 현장 이름과 같은 목록 이름
  function todayFacility() {
    const W = window.WBSITE; if (!W) return '';
    const sf = W.site().facility; if (!sf) return '';
    if (JOB) { if (JOB.id !== activeId()) return ''; const ls = lines(JOB); return ls.includes(sf) ? nameOf(sf, ls) : ''; }
    const want = base(sf);
    return Object.keys(cfg.시설물 || {}).find((n) => base(n) === want) || '';
  }
  let cfgName = '';
  const activeId = () => { try { return (JSON.parse(localStorage.getItem('jobs.v1')) || {}).active || ''; } catch (e) { return ''; } };

  /* ---------- 시작 ---------- */
  // 여는 중에 멈추거나 오류가 나면 빈 화면 대신 이유를 보여 줌
  let stage = '시작';
  function showFail(msg) {
    const box = $('jobnote'); if (!box) return;
    box.innerHTML = `<div class="w">현장 어플을 여는 중 문제가 생겼습니다(${esc(stage)}): ${esc(msg)}. 화면을 새로 고쳐 보시고, 그래도 같으면 이 문장을 알려 주세요.</div>`; box.hidden = false;
  }
  async function init() {
    $('ver').textContent = VER;
    let done = false; setTimeout(() => { if (!done) showFail('응답이 없습니다'); }, 6000);
    try { await start(); done = true; } catch (e) { done = true; showFail((e && (e.name + ': ' + e.message)) || String(e)); }
  }
  async function start() {
    stage = '버튼 연결';
    bind();
    stage = '목록 읽기'; const saved = await kvGet('cfg');
    if (saved) cfg = saved; else { try { cfg = await (await fetch('config.sample.json')).json(); } catch (e) { /* 기본값 유지 */ } }
    cfgName = (await kvGet('cfgName')) || '';
    // 오늘 갈 시설물이 바뀐 때만 그쪽으로 맞춤(현장에서 직접 바꾼 시설물은 다시 열어도 유지)
    stage = '과업 확인'; if (window.WBSITE && typeof window.WBSITE.pickJob === 'function') { JOB = window.WBSITE.pickJob(location.search).job || null; jobId = JOB ? JOB.id : ''; }
    const kSeen = jobId ? 'todaySeen:' + jobId : 'todaySeen';
    stage = '오늘 시설물'; const tf = todayFacility(); const seen = await kvGet(kSeen);
    if (tf && tf !== seen) { await kvSet(kSeen, tf); await kvSet(kFac(), tf); }
    facility = (await kvGet(kFac())) || ''; overlayOn = (await kvGet('overlay')) !== false;
    stage = '기록 읽기'; records = await recAll(); stage = '화면 그리기'; renderFac(); await newNo(); renderForm(); renderList(); jobNote(); stage = '끝';
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  init();
})();
