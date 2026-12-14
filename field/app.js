/* 현장 손상 기록 — 폰에 저장(IndexedDB)이 원본입니다. 네트워크 없이 모든 기능이 동작합니다. */
(function () {
  'use strict';
  const L = window.FieldLib;
  const VER = '2026-12-02a';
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
  const facRecs = () => records.filter((r) => r.구조물명 === facility);

  /* ---------- 화면: 시설물·목록 ---------- */
  function renderFac() {
    const names = Object.keys(cfg.시설물 || {});
    $('fac').innerHTML = names.length ? names.map((n) => `<option ${n === facility ? 'selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">설정에서 목록을 불러오세요</option>';
    if (!names.includes(facility)) facility = names[0] || '';
    $('fac').value = facility;
  }
  function opts(list, val, first) {
    return `<option value="">${first}</option>` + (list || []).map((v) => `<option ${v === val ? 'selected' : ''}>${esc(v)}</option>`).join('');
  }
  function renderForm() {
    const fc = (cfg.시설물 || {})[facility] || {};
    $('member').innerHTML = opts(fc.부재, cur.부재, '선택');
    $('span').innerHTML = opts(fc.경간, cur.경간, '선택');
    $('kinds').innerHTML = (cfg.손상종류 || []).map((k) => `<button type="button" data-k="${esc(k)}" class="${k === cur.손상종류 ? 'on' : ''}">${esc(k)}</button>`).join('');
    $('detail').value = cur.세부위치; $('cw').value = cur.균열폭_mm; $('len').value = cur.길이_m; $('area').value = cur.면적_m2; $('prev').value = cur.전차사진번호;
    for (const b of $('isnew').children) b.classList.toggle('on', b.dataset.v === cur.신규기존);
    $('prev-wrap').hidden = cur.신규기존 !== '기존';
    const img = $('preview');
    if (cur.photo) { if (cur._url) URL.revokeObjectURL(cur._url); cur._url = URL.createObjectURL(cur.photo); img.src = cur._url; img.hidden = false; $('photo-empty').hidden = true; }
    else { img.hidden = true; $('photo-empty').hidden = false; }
    $('no-label').textContent = '사진번호 ' + (cur.사진번호 || '-');
    $('when-label').textContent = cur.when ? cur.when : '촬영 시각이 자동 기록됩니다';
    $('save').textContent = cur.id ? '수정 저장' : '저장';
    $('cancel-edit').hidden = $('del').hidden = !cur.id;
    renderWarn();
  }
  function formRecord() {
    return { id: cur.id, hasPhoto: !!cur.photo, 구조물명: facility, 사진번호: cur.사진번호, 부재: cur.부재, 경간: cur.경간, 세부위치: cur.세부위치.trim(), 손상종류: cur.손상종류, 균열폭_mm: cur.균열폭_mm, 길이_m: cur.길이_m, 면적_m2: cur.면적_m2, 신규기존: cur.신규기존, 전차사진번호: String(cur.전차사진번호 || '').trim() };
  }
  function renderWarn() {
    const w = L.warnings(formRecord(), cfg, records);
    $('warn').innerHTML = w.map((t) => `<li>${esc(t)}</li>`).join('');
  }
  async function newNo() {
    const start = parseInt(await kvGet('start:' + facility), 10) || 1;
    cur.사진번호 = L.nextNo(records, facility, start);
  }
  function renderList() {
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
    const rs = [...facRecs()].sort((a, b) => Number(b.사진번호) - Number(a.사진번호));
    const n = rs.length, nw = rs.filter((r) => r.신규기존 === '신규').length, ol = rs.filter((r) => r.신규기존 === '기존').length;
    const chk = rs.filter((r) => L.warnings({ ...r, hasPhoto: !!r.photo }, cfg, records).length).length;
    const out = rs.filter((r) => r.exportedAt).length;
    $('summary').innerHTML = `<span class="chip">${esc(facility || '시설물 없음')} ${n}건</span><span class="chip">신규 ${nw}</span><span class="chip">기존 ${ol}</span><span class="chip ${chk ? '' : 'off'}">확인 ${chk}</span><span class="chip off">내보냄 ${out}</span>`;
    $('list').innerHTML = rs.map((r) => {
      const u = r.photo ? URL.createObjectURL(r.photo) : ''; if (u) urls.push(u);
      const bad = L.warnings({ ...r, hasPhoto: !!r.photo }, cfg, records).length;
      const size = [r.균열폭_mm !== '' && r.균열폭_mm != null ? 'cw=' + r.균열폭_mm + '㎜' : '', r.길이_m ? 'L=' + r.길이_m + 'm' : '', r.면적_m2 ? 'A=' + r.면적_m2 + '㎡' : ''].filter(Boolean).join(' ');
      return `<li><button class="row" type="button" data-id="${r.id}"><img alt="" src="${u}"><span><b class="mono">${esc(r.사진번호)}</b> ${esc(r.부재)} ${esc(r.손상종류)}<span class="tag">${esc(r.신규기존 || '-')}</span>${bad ? '<span class="tag w">확인</span>' : ''}<small>${esc(r.경간)} ${esc(r.세부위치)} ${esc(size)}</small><small class="mono">${esc(r.조사일시)}${r.exportedAt ? ' · 내보냄' : ''}</small></span></button></li>`;
    }).join('') || '<li class="hint">아직 기록이 없습니다.</li>';
    $('count').textContent = records.length ? String(records.length) : '';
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
    if (cur.id) rec.id = cur.id; else delete rec.id;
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
    cur = { id: r.id, photo: r.photo, when: r.조사일시, 부재: r.부재, 경간: r.경간, 세부위치: r.세부위치, 손상종류: r.손상종류, 균열폭_mm: r.균열폭_mm ?? '', 길이_m: r.길이_m ?? '', 면적_m2: r.면적_m2 ?? '', 신규기존: r.신규기존, 전차사진번호: r.전차사진번호 || '', 사진번호: r.사진번호, _exportedAt: r.exportedAt };
    tab('input'); renderForm();
  }
  async function buildZip() {
    const photos = {}; const recs = [];
    for (const r of records) {
      const { photo, ...rest } = r; recs.push({ ...rest, hasPhoto: !!photo });
      if (photo) { const b = await withOverlay(photo, r); photos[`${r.구조물명}|${r.사진번호}`] = new Uint8Array(await b.arrayBuffer()); }
    }
    return L.buildExport(recs, photos, VER);
  }
  async function doExport(share) {
    if (!records.length) return alert('내보낼 기록이 없습니다');
    $('export').disabled = true; $('export').textContent = '만드는 중...';
    try {
      const z = await buildZip(); const blob = new Blob([z.bytes], { type: 'application/zip' });
      const now = new Date().toISOString();
      if (share) { const f = new File([blob], z.name, { type: 'application/zip' }); await navigator.share({ files: [f], title: z.name }); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = z.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
      for (const r of records) { r.exportedAt = now; await recPut(r); }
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
    $('cfg-info').textContent = `시설물 ${names.length}곳, 손상종류 ${(cfg.손상종류 || []).length}개. ` + ((await kvGet('cfgName')) ? '불러온 파일: ' + (await kvGet('cfgName')) : '기본 예시 목록을 쓰는 중입니다.');
    $('overlay').checked = overlayOn;
    $('start').value = (await kvGet('start:' + facility)) || '';
    let t = '기록은 이 폰에만 저장됩니다.';
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); t += ` 사용 ${(e.usage / 1048576).toFixed(1)}MB / 한도 ${(e.quota / 1048576).toFixed(0)}MB.`; }
    if (navigator.storage && navigator.storage.persisted) t += (await navigator.storage.persisted()) ? ' 삭제 방지 켜짐.' : ' 삭제 방지 꺼짐(브라우저가 공간 부족 시 지울 수 있으니 자주 내보내세요).';
    $('store-info').textContent = t;
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    document.querySelectorAll('.bar button').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));
    $('fac').addEventListener('change', async () => { facility = $('fac').value; await kvSet('facility', facility); cur = blank(); await newNo(); renderForm(); renderList(); });
    $('file').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      cur.photo = await resize(f); if (!cur.when || !cur.id) cur.when = L.dateText(new Date());
      if (!cur.사진번호) await newNo(); renderForm(); e.target.value = '';
    });
    const sync = () => { cur.부재 = $('member').value; cur.경간 = $('span').value; cur.세부위치 = $('detail').value; cur.균열폭_mm = $('cw').value; cur.길이_m = $('len').value; cur.면적_m2 = $('area').value; cur.전차사진번호 = $('prev').value; renderWarn(); };
    for (const id of ['member', 'span', 'detail', 'cw', 'len', 'area', 'prev']) $(id).addEventListener('input', sync);
    $('kinds').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur.손상종류 = cur.손상종류 === b.dataset.k ? '' : b.dataset.k; renderForm(); });
    $('isnew').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur.신규기존 = b.dataset.v; if (cur.신규기존 === '신규') cur.전차사진번호 = ''; renderForm(); });
    $('save').addEventListener('click', save);
    $('cancel-edit').addEventListener('click', async () => { cur = blank(); await newNo(); renderForm(); });
    $('del').addEventListener('click', async () => { if (!confirm('이 기록을 지울까요? 되돌릴 수 없습니다.')) return; await recDel(cur.id); records = await recAll(); cur = blank(); await newNo(); renderForm(); renderList(); });
    $('list').addEventListener('click', (e) => { const b = e.target.closest('.row'); if (b) edit(Number(b.dataset.id)); });
    $('export').addEventListener('click', () => doExport(false));
    $('share').addEventListener('click', () => doExport(true));
    $('overlay').addEventListener('change', async () => { overlayOn = $('overlay').checked; await kvSet('overlay', overlayOn); });
    $('start').addEventListener('change', async () => { await kvSet('start:' + facility, $('start').value.trim()); await newNo(); renderForm(); });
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

  /* ---------- 오늘 과업과 맞추기 ---------- */
  // 과업 시설물 이름(괄호 앞)과 목록 이름(괄호 앞)이 같으면 같은 시설물로 봄
  const base = (n) => String(n || '').split('(')[0].trim();
  function jobNote() {
    const W = window.WBSITE; const box = $('jobnote'); if (!W || !box) return;
    const P = W.pickJob(location.search); const j = P.job; if (!j) { box.hidden = true; return; }
    const names = Object.keys(cfg.시설물 || {}); const have = new Set(names.map(base));
    const miss = W.facNames(j).filter((n) => !have.has(n));
    const src = cfgName ? '불러온 파일(' + cfgName + ')' : '예시 목록';
    box.innerHTML = `<a href="../job/?id=${encodeURIComponent(j.id)}">${esc((j.id === activeId() ? '오늘 과업: ' : '과업: ') + (j.name || '이름 없는 과업'))} →</a>`
      + (miss.length ? `<div class="w">이 과업 시설물 중 ${esc(miss.join(', '))}이(가) 아래 목록에 없습니다. 지금 목록은 ${esc(src)}입니다. 그대로 저장하면 다른 시설물로 기록됩니다. 설정 → 목록 파일 불러오기에서 이 과업의 가져오기설정.json을 넣어 주세요.</div>` : '');
    box.hidden = false;
  }
  // 오늘 갈 시설물이 목록에 있으면 그 시설물로 시작
  function todayFacility() {
    const W = window.WBSITE; if (!W) return '';
    const want = base(W.site().facility); if (!want) return '';
    return Object.keys(cfg.시설물 || {}).find((n) => base(n) === want) || '';
  }
  let cfgName = '';
  const activeId = () => { try { return (JSON.parse(localStorage.getItem('jobs.v1')) || {}).active || ''; } catch (e) { return ''; } };

  /* ---------- 시작 ---------- */
  async function init() {
    $('ver').textContent = VER;
    bind();
    const saved = await kvGet('cfg');
    if (saved) cfg = saved; else { try { cfg = await (await fetch('config.sample.json')).json(); } catch (e) { /* 기본값 유지 */ } }
    cfgName = (await kvGet('cfgName')) || '';
    // 오늘 갈 시설물이 바뀐 때만 그쪽으로 맞춤(현장에서 직접 바꾼 시설물은 다시 열어도 유지)
    const tf = todayFacility(); const seen = await kvGet('todaySeen');
    if (tf && tf !== seen) { await kvSet('todaySeen', tf); await kvSet('facility', tf); }
    facility = (await kvGet('facility')) || ''; overlayOn = (await kvGet('overlay')) !== false;
    records = await recAll(); renderFac(); await newNo(); renderForm(); renderList(); jobNote();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  init();
})();
