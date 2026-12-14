/* 도면 조사: 도면(그림·PDF 쪽) 저장은 IndexedDB 'drawings', 손상은 현장 어플과 같은 'field-record'에 한 줄씩.
   그래서 현장 어플(3번)·손상 현황표(21·28번)·이 화면이 같은 손상 대장을 봅니다. */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const G = window.SurveyGeom; const T = window.Tally;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../'); buildNav($('nav'), cfg, '../', 'survey');
  const msg = (t) => { $('msg').textContent = t || ''; };

  /* ---------- 저장소 ---------- */
  const openDb = (name, up) => new Promise((res, rej) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => up(r.result); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const FR = await openDb('field-record', (d) => { d.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); d.createObjectStore('kv'); });
  const DW = await openDb('drawings', (d) => { d.createObjectStore('sheets', { keyPath: 'id', autoIncrement: true }); });
  const tx = (d, st, mode, fn) => new Promise((res, rej) => { const t = d.transaction(st, mode); const q = fn(t.objectStore(st)); t.oncomplete = () => res(q && 'result' in q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  const recAll = () => tx(FR, 'records', 'readonly', (s) => s.getAll());
  const recPut = (r) => tx(FR, 'records', 'readwrite', (s) => s.put(r));
  const recDel = (id) => tx(FR, 'records', 'readwrite', (s) => s.delete(id));
  const shAll = () => tx(DW, 'sheets', 'readonly', (s) => s.getAll());
  const shPut = (r) => tx(DW, 'sheets', 'readwrite', (s) => s.put(r));
  const shDel = (id) => tx(DW, 'sheets', 'readwrite', (s) => s.delete(id));

  /* ---------- 과업·시설물 ---------- */
  const db = J.load(); const qs = new URLSearchParams(location.search);
  let records = await recAll(); let sheets = await shAll();
  const jobSel = $('job');
  db.jobs.forEach((j) => jobSel.append(new Option(j.name || '이름 없는 과업', j.id)));
  jobSel.append(new Option('과업 없이', ''));
  const want = qs.get('job') || db.active || (db.jobs[0] && db.jobs[0].id) || '';
  jobSel.value = [...jobSel.options].some((o) => o.value === want) ? want : '';
  let job = jobSel.value; let fac = '';
  const jobObj = () => db.jobs.find((j) => j.id === job);
  function facNames() {
    const j = jobObj(); const fromJob = j ? String(j.facilities || '').split(/\n/).map((s) => s.trim()).filter(Boolean) : [];
    const used = [...records.filter((r) => (r.과업 || '') === job).map((r) => r.구조물명), ...sheets.filter((s) => (s.과업 || '') === job).map((s) => s.구조물명)];
    return [...new Set([...fromJob, ...used].filter(Boolean))];
  }
  function drawFacs() {
    const f = $('fac'); const names = facNames(); f.textContent = '';
    names.forEach((n) => f.append(new Option(n, n)));
    f.append(new Option('+ 시설물 이름 적기', '__new'));
    if (!names.includes(fac)) fac = names[0] || '';
    f.value = fac || '__new';
  }
  jobSel.onchange = () => { job = jobSel.value; fac = ''; drawFacs(); pickSheet(null); drawSheets(); };
  $('fac').onchange = () => {
    if ($('fac').value === '__new') { const n = (prompt('시설물 이름') || '').trim(); if (n) fac = n; drawFacs(); }
    else fac = $('fac').value;
    pickSheet(null); drawSheets();
  };

  /* ---------- 도면 목록 ---------- */
  const mySheets = () => sheets.filter((s) => (s.과업 || '') === job && s.구조물명 === fac).sort(G.byNo);
  let sheet = null; let img = null;
  function drawSheets() {
    const ol = $('sheetList'); ol.textContent = ''; const list = mySheets();
    $('sheetCount').textContent = list.length ? list.length + '장' : '';
    list.forEach((s) => {
      const li = el('li'); const b = el('button', sheet && sheet.id === s.id ? 'on' : ''); b.type = 'button';
      const n = records.filter((r) => r.도면 === s.id).length;
      b.append(el('b', '', s.도면번호 || '-'), el('span', '', s.제목 || ''), el('small', '', n ? n + '건' : ''));
      b.onclick = () => pickSheet(s.id); li.append(b); ol.append(li);
    });
    if (!list.length) ol.append(el('li', 'muted', fac ? '이 시설물 도면이 없습니다. 위에서 올리세요.' : '시설물을 먼저 고르세요.'));
  }
  async function pickSheet(id, keepView) {
    sheet = id ? sheets.find((s) => s.id === id) : null; img = null; sel = null; pts = []; closeForm();
    $('sheetEdit').hidden = !sheet;
    if (sheet) {
      $('sNo').value = sheet.도면번호 || ''; $('sTitle').value = sheet.제목 || ''; $('sSpan').value = sheet.경간 || '';
      img = await createImageBitmap(sheet.blob); fit();
      $('hint').textContent = sheet.mpp ? '그리기 도구를 고르고 도면을 누르세요. 선·면은 여러 번 누른 뒤 「그리기 끝」(또는 두 번 누르기).' : '먼저 「축척 맞추기」로 길이를 아는 두 점을 누르면 길이·면적이 자동으로 계산됩니다.';
    } else $('hint').textContent = '왼쪽에서 도면을 고르거나 새로 올리세요.';
    scaleText(); drawSheets(); drawMarks(); paint();
    if (dual && !keepView) { if (!vsheet || (sheet && vsheet.id === sheet.id) || !others().some((x) => x.id === vsheet.id)) await setView((others()[0] || {}).id); else drawViewSel(); }
  }
  const scaleText = () => { $('sScale').textContent = sheet ? (sheet.mpp ? `축척: 1px = ${(sheet.mpp * 1000).toFixed(2)}㎜ (${sheet.scaleNote || ''})` : '축척이 아직 없습니다') : ''; };
  const saveSheet = async () => { if (!sheet) return; sheet.도면번호 = $('sNo').value.trim(); sheet.제목 = $('sTitle').value.trim(); sheet.경간 = $('sSpan').value.trim(); await shPut(sheet); drawSheets(); };
  ['sNo', 'sTitle', 'sSpan'].forEach((k) => { $(k).onchange = saveSheet; });
  $('sDel').onclick = async () => {
    if (!sheet || !confirm(`도면 ${sheet.도면번호 || ''}을(를) 지울까요? 손상 기록은 대장에 남고 도면 위치만 지워집니다.`)) return;
    for (const r of records.filter((x) => x.도면 === sheet.id)) { delete r.도면; delete r.도형; await recPut(r); }
    await shDel(sheet.id); sheets = await shAll(); records = await recAll(); pickSheet(null);
  };

  /* ---------- 도면 올리기(그림·PDF) ---------- */
  let pdfjs = null;
  const loadPdfjs = () => pdfjs ? Promise.resolve(pdfjs) : new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = '../lib/pdfjs/pdf.min.js';
    s.onload = () => { pdfjs = window.pdfjsLib; pdfjs.GlobalWorkerOptions.workerSrc = '../lib/pdfjs/pdf.worker.min.js'; res(pdfjs); }; s.onerror = () => rej(new Error('PDF 읽기 도구를 불러오지 못했습니다')); document.head.append(s);
  });
  const toJpeg = (c) => new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  async function rasterImage(file) {
    const bmp = await createImageBitmap(file); const s = Math.min(1, 3200 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    return [{ blob: await toJpeg(c), w: c.width, h: c.height }];
  }
  async function rasterPdf(file) {
    const lib = await loadPdfjs(); const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      msg(`${file.name} ${i}/${doc.numPages}쪽 읽는 중…`);
      const p = await doc.getPage(i); const v0 = p.getViewport({ scale: 1 }); const sc = Math.min(4, 3200 / Math.max(v0.width, v0.height)); const v = p.getViewport({ scale: sc });
      const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: g, viewport: v }).promise;
      out.push({ blob: await toJpeg(c), w: c.width, h: c.height, page: i, pages: doc.numPages });
    }
    return out;
  }
  $('up').onchange = async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return; if (!fac) { msg('시설물을 먼저 고르거나 이름을 적으세요.'); return; }
    let added = 0; let last = null;
    for (const f of files) {
      try {
        const pages = /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name) ? await rasterPdf(f) : await rasterImage(f);
        const base = f.name.replace(/\.[^.]+$/, ''); const m = /(\d+)(?!.*\d)/.exec(base);
        for (const p of pages) {
          const no = pages.length > 1 ? `${m ? m[1] : base}-${p.page}` : (m ? m[1] : String(mySheets().length + 1));
          const rec = { 과업: job, 구조물명: fac, 도면번호: no, 제목: base + (pages.length > 1 ? ` (${p.page}쪽)` : ''), 경간: '', blob: p.blob, w: p.w, h: p.h, mpp: null, 올린날: new Date().toISOString().slice(0, 10) };
          last = await shPut(rec); added++;
        }
      } catch (err) { msg(`${f.name}: 읽지 못했습니다 (${err.message})`); }
    }
    sheets = await shAll(); if (added) { msg(`도면 ${added}장을 올렸습니다. 도면번호는 파일 이름에서 땄으니 맞는지 확인하세요.`); pickSheet(last); } else drawSheets();
  };

  /* ---------- 화면 그리기 ---------- */
  const cv = $('cv'); const ctx = cv.getContext('2d'); let V = { s: 1, ox: 0, oy: 0 };
  const dpr = () => window.devicePixelRatio || 1;
  function sizeCanvas() { const r = $('cvwrap').getBoundingClientRect(); cv.width = Math.round(r.width * dpr()); cv.height = Math.round(r.height * dpr()); }
  function fit() { sizeCanvas(); if (!img) return; const s = Math.min(cv.width / img.width, cv.height / img.height) * 0.96; V = { s, ox: (cv.width - img.width * s) / 2, oy: (cv.height - img.height * s) / 2 }; }
  const toImg = (e) => { const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) * dpr(), y = (e.clientY - r.top) * dpr(); return [(x - V.ox) / V.s, (y - V.oy) / V.s]; };
  const marks = () => (sheet ? records.filter((r) => r.도면 === sheet.id && r.도형) : []);
  // 손상 하나 그리기(g: 그릴 곳, k: 도면 좌표 → 그릴 곳 배율, lw: 선 굵기, fs: 글자 크기)
  function drawMark(g, r, k, ox, oy, lw, fs, hi) {
    const s = r.도형; const col = r.상태 === '보수완료' ? G.FIXED : G.colorOf(r.손상종류); const P = s.pts.map((p) => [ox + p[0] * k, oy + p[1] * k]);
    g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw * (hi ? 1.8 : 1); g.lineJoin = g.lineCap = 'round';
    if (r.상태 === '삭제') { g.globalAlpha = 0.3; g.setLineDash([lw * 3, lw * 3]); } else if (r.상태 === '보수완료') g.setLineDash([lw * 4, lw * 2]);
    if (s.t === 'pt') { g.beginPath(); g.arc(P[0][0], P[0][1], lw * 2.6, 0, Math.PI * 2); g.fill(); }
    else { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (s.t === 'pg') { g.closePath(); g.globalAlpha = 0.22; g.fill(); g.globalAlpha = 1; } g.stroke(); }
    const a = G.anchor({ t: s.t, pts: P }); const t = G.label(r);
    g.font = `600 ${fs}px "Noto Sans KR","Malgun Gothic",sans-serif`; const w = g.measureText(t).width;
    const bx = a[0] + lw * 3, base = a[1] - lw * 2 - fs * 0.4; // 글자는 선 위쪽에 두어 손상선을 가리지 않게
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(bx, base - fs * 1.05, w + fs * 0.5, fs * 1.3);
    g.fillStyle = col; g.fillText(t, bx + fs * 0.25, base);
    g.setLineDash([]); g.restore();
  }
  function paint() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    if (!img) return;
    ctx.drawImage(img, V.ox, V.oy, img.width * V.s, img.height * V.s);
    const lw = 2 * dpr(), fs = 12 * dpr();
    marks().forEach((r) => drawMark(ctx, r, V.s, V.ox, V.oy, lw, fs, sel && sel.id === r.id));
    if (pts.length) {
      const P = pts.map((p) => [V.ox + p[0] * V.s, V.oy + p[1] * V.s]);
      ctx.strokeStyle = tool === 'scale' ? '#0b7285' : '#111'; ctx.setLineDash([6 * dpr(), 4 * dpr()]); ctx.lineWidth = 2 * dpr();
      ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (tool === 'pg' && P.length > 2) ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      P.forEach((p) => { ctx.fillStyle = '#111'; ctx.fillRect(p[0] - 3 * dpr(), p[1] - 3 * dpr(), 6 * dpr(), 6 * dpr()); });
    }
  }
  window.addEventListener('resize', () => { const c = [cv.width, cv.height]; sizeCanvas(); V.ox += (cv.width - c[0]) / 2; V.oy += (cv.height - c[1]) / 2; paint(); if (dual) { fit2(); paint2(); } });

  /* ---------- 듀얼 보기: 두 도면을 나란히(왼쪽 작업, 오른쪽 보기) ---------- */
  let dual = false; let vsheet = null; let vimg = null; let V2 = { s: 1, ox: 0, oy: 0 };
  const cv2 = $('cv2'); const ctx2 = cv2.getContext('2d');
  const others = () => mySheets().filter((x) => !sheet || x.id !== sheet.id);
  function fit2() { const r = $('cv2wrap').getBoundingClientRect(); cv2.width = Math.round(r.width * dpr()); cv2.height = Math.round(r.height * dpr()); if (!vimg) return; const s = Math.min(cv2.width / vimg.width, cv2.height / vimg.height) * 0.96; V2 = { s, ox: (cv2.width - vimg.width * s) / 2, oy: (cv2.height - vimg.height * s) / 2 }; }
  function paint2() {
    ctx2.setTransform(1, 0, 0, 1, 0, 0); ctx2.clearRect(0, 0, cv2.width, cv2.height); if (!vimg || !vsheet) return;
    ctx2.drawImage(vimg, V2.ox, V2.oy, vimg.width * V2.s, vimg.height * V2.s);
    records.filter((r) => r.도면 === vsheet.id && r.도형 && r.상태 !== '삭제').forEach((r) => drawMark(ctx2, r, V2.s, V2.ox, V2.oy, 2 * dpr(), 12 * dpr(), false));
  }
  function drawViewSel() {
    const o = others(); const v = $('vSel'); v.textContent = '';
    o.forEach((x) => { const n = records.filter((r) => r.도면 === x.id && r.상태 !== '삭제').length; v.append(new Option(`보기 · ${x.도면번호 || '-'} ${x.제목 || ''}${n ? ' (' + n + '건)' : ''}`, String(x.id))); });
    if (!o.length) v.append(new Option('다른 도면이 없습니다', ''));
    v.value = vsheet ? String(vsheet.id) : ''; $('vPrev').disabled = $('vNext').disabled = o.length < 2; $('vSwap').disabled = !vsheet;
  }
  async function setView(id) {
    vsheet = id != null ? sheets.find((x) => x.id === id) || null : null; vimg = vsheet ? await createImageBitmap(vsheet.blob) : null;
    fit2(); drawViewSel(); paint2();
  }
  async function setDual(on) {
    dual = on; $('panes').classList.toggle('dual', on); $('vPane').hidden = !on; $('wTag').hidden = !on; $('dualBtn').textContent = on ? '듀얼 끄기' : '듀얼 보기'; $('dualBtn').classList.toggle('on', on);
    fit(); paint();
    if (on) { const o = others(); if (!o.length) msg('이 시설물 도면이 한 장뿐이라 보기 쪽이 비어 있습니다.'); await setView(vsheet && o.some((x) => x.id === vsheet.id) ? vsheet.id : (o[0] || {}).id); }
  }
  $('dualBtn').onclick = () => setDual(!dual);
  const stepView = (d) => { const o = others(); if (!o.length) return; let i = o.findIndex((x) => vsheet && x.id === vsheet.id); i = ((i < 0 ? 0 : i + d) + o.length) % o.length; setView(o[i].id); };
  $('vPrev').onclick = () => stepView(-1); $('vNext').onclick = () => stepView(1);
  $('vSel').onchange = () => { const v = $('vSel').value; setView(v ? Number(v) : null); };
  $('vFit').onclick = () => { fit2(); paint2(); };
  async function swapRoles() {
    if (!$('f').hidden) return msg('손상 입력 창이 열려 있을 때는 역할을 바꿀 수 없습니다. 저장하거나 취소한 뒤 바꾸세요.');
    if (!vsheet) return; const old = sheet ? sheet.id : null; const nv = vsheet.id;
    await pickSheet(nv, true); await setView(old); msg('작업 도면과 보기 도면을 바꿨습니다.');
  }
  $('vSwap').onclick = swapRoles;
  let drag2 = null;
  cv2.addEventListener('pointerdown', (e) => { cv2.setPointerCapture(e.pointerId); drag2 = { x: e.clientX, y: e.clientY, ox: V2.ox, oy: V2.oy, moved: false }; });
  cv2.addEventListener('pointermove', (e) => { if (!drag2) return; const dx = (e.clientX - drag2.x) * dpr(), dy = (e.clientY - drag2.y) * dpr(); if (Math.abs(dx) + Math.abs(dy) > 6 * dpr()) drag2.moved = true; if (drag2.moved) { V2.ox = drag2.ox + dx; V2.oy = drag2.oy + dy; paint2(); } });
  cv2.addEventListener('pointerup', () => { const d = drag2; drag2 = null; if (d && !d.moved) swapRoles(); });
  cv2.addEventListener('wheel', (e) => { e.preventDefault(); if (!vimg) return; const r = cv2.getBoundingClientRect(); const f = e.deltaY < 0 ? 1.15 : 1 / 1.15; const cx = (e.clientX - r.left) * dpr(), cy = (e.clientY - r.top) * dpr(); V2.ox = cx - (cx - V2.ox) * f; V2.oy = cy - (cy - V2.oy) * f; V2.s *= f; paint2(); }, { passive: false });

  /* ---------- 도구 ---------- */
  let tool = 'pan'; let pts = []; let sel = null;
  document.querySelectorAll('[data-tool]').forEach((b) => { b.onclick = () => setTool(b.dataset.tool); });
  function setTool(t) {
    tool = t; pts = []; document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    $('finish').hidden = $('undoPt').hidden = !(t === 'ln' || t === 'pg');
    if (sheet) $('hint').textContent = { pan: '끌어서 옮기고, 휠·＋－로 확대합니다. 손상을 누르면 고칠 수 있습니다.', pt: '손상 자리를 한 번 누르세요.', ln: '균열을 따라 여러 번 누르고 「그리기 끝」.', pg: '손상 둘레를 따라 누르고 「그리기 끝」.', scale: '길이를 아는 두 점(예: 경간 양 끝)을 누르세요.', fix: '보수가 끝난 손상을 누르면 보수완료(보라 점선)로 바뀝니다. 다시 누르면 되돌립니다.', del: '잘못 그린 손상을 누르면 삭제 표시가 됩니다(대장·물량표에는 「삭제」로 남음). 다시 누르면 되살립니다.' }[t];
    paint();
  }
  $('undoPt').onclick = () => { pts.pop(); paint(); };
  $('finish').onclick = () => finishShape();
  function finishShape() {
    if (tool === 'ln' && pts.length < 2) return msg('선은 두 점 이상 누르세요.');
    if (tool === 'pg' && pts.length < 3) return msg('면은 세 점 이상 누르세요.');
    openForm(null, { t: tool, pts: pts.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]) }); pts = []; paint();
  }
  // 포인터: 이동은 끌기, 그리기는 누르기
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, ox: V.ox, oy: V.oy, moved: false }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = (e.clientX - drag.x) * dpr(), dy = (e.clientY - drag.y) * dpr();
    if (Math.abs(dx) + Math.abs(dy) > 6 * dpr()) drag.moved = true;
    if (drag.moved && (tool === 'pan' || e.buttons === 4)) { V.ox = drag.ox + dx; V.oy = drag.oy + dy; paint(); }
  });
  cv.addEventListener('pointerup', (e) => {
    const d = drag; drag = null; if (!img || !d) return;
    if (d.moved && tool === 'pan') return;
    const p = toImg(e); if (p[0] < 0 || p[1] < 0 || p[0] > img.width || p[1] > img.height) return;
    if (tool === 'pan') { pickAt(p); return; }
    if (tool === 'fix' || tool === 'del') { toggleState(p, tool === 'fix' ? '보수완료' : '삭제'); return; }
    if (tool === 'pt') { openForm(null, { t: 'pt', pts: [p.map((v) => Math.round(v * 10) / 10)] }); return; }
    pts.push(p);
    if (tool === 'scale' && pts.length === 2) {
      const m = parseFloat(String(prompt('두 점 사이 실제 거리(m)를 적으세요', '') || '').replace(',', '.'));
      const mpp = G.scaleOf(pts[0], pts[1], m); pts = [];
      if (mpp) { sheet.mpp = mpp; sheet.scaleNote = `두 점 ${m}m`; shPut(sheet); scaleText(); msg('축척을 맞췄습니다. 이 도면의 길이·면적은 이 축척으로 계산합니다.'); setTool('pan'); } else msg('거리를 숫자로 적어 주세요.');
    }
    paint();
  });
  cv.addEventListener('dblclick', () => { if ((tool === 'ln' || tool === 'pg') && pts.length) { pts.pop(); finishShape(); } });
  const zoom = (f, cx, cy) => { if (!img) return; cx = cx === undefined ? cv.width / 2 : cx; cy = cy === undefined ? cv.height / 2 : cy; V.ox = cx - (cx - V.ox) * f; V.oy = cy - (cy - V.oy) * f; V.s *= f; paint(); };
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, (e.clientX - r.left) * dpr(), (e.clientY - r.top) * dpr()); }, { passive: false });
  $('zin').onclick = () => zoom(1.25); $('zout').onclick = () => zoom(0.8); $('zfit').onclick = () => { fit(); paint(); };
  function hitAt(p) {
    const tol = 10 / V.s; let best = null, bd = Infinity;
    for (const r of marks()) {
      const P = r.도형.pts; let d;
      if (r.도형.t === 'pt') d = G.dist(P[0], p);
      else { d = Infinity; const segs = r.도형.t === 'pg' ? P.concat([P[0]]) : P; for (let i = 1; i < segs.length; i++) d = Math.min(d, segDist(p, segs[i - 1], segs[i])); if (r.도형.t === 'pg' && inside(p, P)) d = Math.min(d, tol * 0.5); }
      if (d < bd) { bd = d; best = r; }
    }
    return best && bd <= tol ? best : null;
  }
  function pickAt(p) { const best = hitAt(p); if (best) openForm(best, best.도형); else { sel = null; closeForm(); paint(); } }
  async function toggleState(p, st) {
    const r = hitAt(p); if (!r) return msg('손상 표시를 정확히 눌러 주세요.');
    r.상태 = r.상태 === st ? '' : st; if (r.exportedAt) r.exportedAt = null; await recPut(r); records = await recAll(); drawMarks(); paint();
    msg(r.상태 ? `#${r.사진번호} ${r.손상종류}: ${st} 표시. 금회 물량에서는 빠지고 손상목록 비고에 「${st}」로 남습니다.` : `#${r.사진번호} ${r.손상종류}: ${st} 표시를 풀었습니다.`);
  }
  const segDist = (p, a, b) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2; let t = l ? ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l : 0; t = Math.max(0, Math.min(1, t)); return G.dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); };
  const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < ((P[j][0] - P[i][0]) * (p[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

  /* ---------- 손상 입력 ---------- */
  let shape = null; let lastMem = '';
  const KINDS = ['균열', '망상균열', '누수', '백태', '박리', '박락', '층분리', '철근노출', '파손', '들뜸', '재료분리', '부식'];
  $('fKinds').append(...KINDS.map((k) => { const b = el('button', '', k); b.type = 'button'; b.onclick = () => { $('fKind').value = k; }; return b; }));
  let isNew = '';
  $('fNew').querySelectorAll('button').forEach((b) => { b.onclick = () => { isNew = b.dataset.v; segDraw(); }; });
  const segDraw = () => { $('fNew').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === isNew)); $('fPrevW').hidden = isNew !== '기존'; };
  function openForm(r, s) {
    sel = r; shape = s; $('f').hidden = false;
    const auto = G.measure(s, sheet && sheet.mpp);
    $('fTitle').textContent = r ? `손상 고치기 #${r.사진번호}` : '새 손상';
    $('fShape').textContent = { pt: '점', ln: '선', pg: '면' }[s.t] + (sheet && sheet.mpp ? '' : ' · 축척이 없어 길이·면적은 직접 적으세요');
    const recs = records.filter((x) => (x.과업 || '') === job && x.구조물명 === fac);
    $('memList').innerHTML = [...new Set(recs.map((x) => x.부재).filter(Boolean))].map((v) => `<option value="${v.replace(/"/g, '&quot;')}">`).join('');
    $('spanList').innerHTML = [...new Set(recs.map((x) => x.경간).filter(Boolean))].map((v) => `<option value="${v.replace(/"/g, '&quot;')}">`).join('');
    $('fMem').value = r ? r.부재 || '' : lastMem; $('fSpan').value = r ? r.경간 || '' : (sheet && sheet.경간) || '';
    $('fKind').value = r ? r.손상종류 || '' : (s.t === 'ln' ? '균열' : '');
    $('fW').value = r ? r.균열폭_mm ?? '' : '';
    $('fL').value = r ? r.길이_m ?? '' : (auto.길이 ?? ''); $('fA').value = r ? r.면적_m2 ?? '' : (auto.면적 ?? '');
    $('fNo').value = r ? r.사진번호 || '' : G.nextNo(records, job, fac);
    isNew = r ? r.신규기존 || '' : '신규'; segDraw(); $('fPrev').value = r ? r.전차사진번호 || '' : '';
    $('fDet').value = r ? r.세부위치 || '' : '';
    $('fAuto').textContent = auto.길이 != null ? `도면에서 잰 길이 ${auto.길이}m` : auto.면적 != null ? `도면에서 잰 면적 ${auto.면적}㎡` : '';
    $('fDel').hidden = !r; paint(); $('fMem').focus();
  }
  function closeForm() { $('f').hidden = true; $('fTitle').textContent = '손상 입력'; shape = null; }
  $('fCancel').onclick = () => { sel = null; closeForm(); paint(); };
  $('fDel').onclick = async () => { if (!sel || !confirm(`#${sel.사진번호} 손상을 대장에서 지울까요?`)) return; await recDel(sel.id); records = await recAll(); sel = null; closeForm(); drawMarks(); drawSheets(); paint(); };
  $('f').onsubmit = async (e) => {
    e.preventDefault(); if (!sheet || !shape) return;
    const no = $('fNo').value.trim();
    if (records.some((x) => x.id !== (sel && sel.id) && (x.과업 || '') === job && x.구조물명 === fac && String(x.사진번호) === no)) { if (!confirm(`번호 ${no}이(가) 이미 있습니다. 그대로 저장할까요?`)) return; }
    const p2 = (n) => String(n).padStart(2, '0'); const d = new Date();
    const base = sel ? Object.assign({}, sel) : { 조사일시: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`, photo: null };
    const r = Object.assign(base, { 과업: job, 구조물명: fac, 사진번호: no, 부재: $('fMem').value.trim(), 경간: $('fSpan').value.trim(), 손상종류: $('fKind').value.trim(), 균열폭_mm: $('fW').value.trim(), 길이_m: $('fL').value.trim(), 면적_m2: $('fA').value.trim(), 신규기존: isNew, 전차사진번호: isNew === '기존' ? $('fPrev').value.trim() : '', 세부위치: $('fDet').value.trim(), 도면: sheet.id, 도형: shape });
    if (sel && sel.exportedAt) r.exportedAt = null;
    lastMem = r.부재; await recPut(r); records = await recAll(); sel = null; closeForm(); drawMarks(); drawSheets(); paint();
    msg(`#${no} ${r.손상종류} 저장. 손상 대장·물량표·망도에 바로 반영됩니다.`);
  };
  function drawMarks() {
    const ol = $('markList'); ol.textContent = ''; const ms = marks().sort((a, b) => Number(a.사진번호) - Number(b.사진번호));
    $('markCount').textContent = ms.length ? ms.length + '건' : '';
    ms.forEach((r) => { const li = el('li'); const b = el('button'); b.type = 'button'; const i = el('i'); i.style.background = r.상태 === '보수완료' ? G.FIXED : G.colorOf(r.손상종류); if (r.상태 === '삭제') b.style.opacity = '.55'; b.append(i, document.createTextNode(`${G.label(r)} · ${r.부재 || ''}`)); b.onclick = () => openForm(r, r.도형); li.append(b); ol.append(li); });
    if (!ms.length) ol.append(el('li', 'muted', '아직 없습니다.'));
    if (dual) { drawViewSel(); paint2(); }
    const lg = $('legend'); lg.textContent = ''; G.LEGEND.concat([['보수완료', G.FIXED]]).forEach(([n, c]) => { const s = el('span'); const i = el('i'); i.style.background = c; s.append(i, document.createTextNode(n)); lg.append(s); });
  }

  /* ---------- 내보내기: 외관조사망도 PDF, 물량표 엑셀 ---------- */
  async function compose(s) {
    const bmp = await createImageBitmap(s.blob); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0);
    const lw = Math.max(2, c.width / 900), fs = Math.max(12, c.width / 110);
    const ms = records.filter((r) => r.도면 === s.id && r.도형 && r.상태 !== '삭제'); ms.forEach((r) => drawMark(g, r, 1, 0, 0, lw, fs, false));
    // 표제란과 범례(오른쪽 아래)
    const used = [...new Set(ms.map((r) => r.손상종류))]; const rows = [`${s.구조물명} · 도면 ${s.도면번호 || '-'} ${s.제목 || ''}`, `${(jobObj() && jobObj().name) || ''} · 손상 ${ms.length}건 · ${new Date().toISOString().slice(0, 10)}`];
    g.font = `600 ${fs}px "Noto Sans KR","Malgun Gothic",sans-serif`;
    const bw = Math.max(...rows.map((t) => g.measureText(t).width), 220) + fs * 1.2; const bh = fs * 1.6 * (rows.length + Math.ceil(used.length / 3)) + fs;
    const bx = c.width - bw - fs, by = c.height - bh - fs;
    g.fillStyle = 'rgba(255,255,255,.93)'; g.fillRect(bx, by, bw, bh); g.strokeStyle = '#222'; g.lineWidth = lw * 0.6; g.strokeRect(bx, by, bw, bh);
    g.fillStyle = '#111'; rows.forEach((t, i) => g.fillText(t, bx + fs * 0.6, by + fs * 1.6 * (i + 1)));
    used.forEach((k, i) => { const x = bx + fs * 0.6 + (i % 3) * (bw / 3), y = by + fs * 1.6 * (rows.length + 1 + Math.floor(i / 3)); g.fillStyle = G.colorOf(k); g.fillRect(x, y - fs * 0.45, fs * 1.4, lw * 2); g.fillStyle = '#111'; g.fillText(k, x + fs * 1.8, y); });
    const blob = await toJpeg(c); return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
  }
  const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`; };
  const save = (bytes, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name.replace(/[\\/:*?"<>|\s]+/g, '_'); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
  $('outPdf').onclick = async () => {
    const list = mySheets(); if (!list.length) return msg('이 시설물 도면이 없습니다.');
    msg('외관조사망도를 만드는 중…'); const pages = []; for (const s of list) pages.push(await compose(s));
    save(window.PdfOut.pdf(pages), `외관조사망도_${fac}_${stamp()}.pdf`, 'application/pdf'); msg(`외관조사망도 ${pages.length}장(도면번호 순)을 PDF로 만들었습니다.`);
  };
  $('outXlsx').onclick = () => {
    const rs = records.filter((r) => (r.과업 || '') === job && r.구조물명 === fac); if (!rs.length) return msg('이 시설물 손상 기록이 없습니다.');
    const g = T.tally(rs, { bySpan: true });
    const list = [['번호', '도면번호', '부재', '경간', '손상종류', '균열폭(㎜)', '길이(m)', '면적(㎡)', '신규·기존', '전차 번호', '판정', '세부위치', '비고'], ...rs.sort((a, b) => Number(a.사진번호) - Number(b.사진번호)).map((r) => { const s = sheets.find((x) => x.id === r.도면); return [String(r.사진번호 || ''), s ? s.도면번호 : '', r.부재, r.경간, r.손상종류, T.num(r.균열폭_mm), T.num(r.길이_m), T.num(r.면적_m2), r.신규기존, r.전차사진번호 || '', r.판정 || '', r.세부위치, r.상태 || '']; })];
    let pv = []; try { pv = ((JSON.parse(localStorage.getItem('prev.v1') || '{}') || {})[job + '|' + fac] || {}).rows || []; } catch (e) { pv = []; }
    const fixed = pv.filter((x) => x.상태 === '보수됨');
    const extra = fixed.length ? [{ name: '전차보수완료', rows: [['전차 번호', '부재', '경간', '위치', '손상', '폭(㎜)', '길이(m)', '면적(㎡)', '비고']].concat(fixed.map((x) => [x.no, x.부재, x.경간, x.세부위치, x.손상종류, x.폭, x.길이, x.면적, '보수완료'])) }] : [];
    save(window.FieldLib.xlsx([{ name: '손상현황표', rows: T.sheetRows(g, true) }, { name: '시설물합계', rows: T.totalRows(g) }, { name: '손상목록', rows: list }].concat(extra)), `손상물량표_${fac}_${stamp()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    msg('손상 물량표 엑셀을 만들었습니다.');
  };

  drawFacs(); drawSheets(); drawMarks(); sizeCanvas(); paint();
  const first = mySheets()[0]; if (first) pickSheet(first.id);
})();
