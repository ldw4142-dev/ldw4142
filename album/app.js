/* 사진첩: 기록의 사진(Blob)을 캔버스에 A4로 그려 JPEG → PdfOut. 한글 글자는 캔버스가 그리므로 PDF 글꼴이 필요 없습니다. */
(async function () {
  'use strict';
  const { el, buildNav, loadCfg } = WB; const J = window.JOBS; const A = window.Album;
  const $ = (id) => document.getElementById(id);
  const cfg = await loadCfg('../'); buildNav($('nav'), cfg, '../', 'album');
  const msg = (t) => { $('msg').textContent = t || ''; };
  const open = () => new Promise((res, rej) => { const r = indexedDB.open('field-record', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  let all = [];
  try { const D = await open(); all = await new Promise((res, rej) => { const q = D.transaction('records', 'readonly').objectStore('records').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); } catch (e) { msg('현장 기록 저장소를 열 수 없습니다: ' + e.message); }
  const db = J.load(); const sj = $('job'); const qs = new URLSearchParams(location.search);
  db.jobs.forEach((j) => sj.append(new Option(j.name || '이름 없는 과업', j.id)));
  const want = qs.get('job') || db.active; sj.value = db.jobs.some((j) => j.id === want) ? want : (db.jobs[0] ? db.jobs[0].id : '');
  function facs() { const f = $('fac'); f.textContent = ''; const j = db.jobs.find((x) => x.id === sj.value); const ns = j ? J.facList(j).map((x) => x.split('(')[0].trim()) : []; all.filter((r) => r.과업 === sj.value && r.구조물명 && !ns.includes(r.구조물명)).forEach((r) => ns.push(r.구조물명)); [...new Set(ns)].forEach((n) => f.append(new Option(n, n))); }
  const recs = () => all.filter((r) => r.과업 === sj.value && (r.구조물명 || '') === $('fac').value);
  // 고르기·설명 저장: localStorage 'album.v1' = {"과업|시설물": {pick:{기록id:'전경'|'손상'|'제외'}, cap:{기록id:{where,what}}}}
  const KEY = 'album.v1'; let ST = {}; try { ST = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { ST = {}; }
  const st = () => { const k = sj.value + '|' + $('fac').value; if (!ST[k]) ST[k] = { pick: {}, cap: {} }; return ST[k]; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { msg('저장 공간이 모자랍니다.'); } };
  const NEXT = { 전경: '손상', 손상: '제외', 제외: '전경' };
  const urls = [];
  function drawPick() {
    urls.splice(0).forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) { /* 없음 */ } });
    const s = st(); const box = $('pick'); box.textContent = '';
    const list = recs().filter((r) => r.photo && r.상태 !== '삭제').sort((a, b) => A.numOf(a.사진번호) - A.numOf(b.사진번호));
    const n = { 전경: 0, 손상: 0, 제외: 0 }; list.forEach((r) => { n[A.kindOf(r, s.pick)]++; });
    $('cnt').textContent = list.length ? `전경 ${n.전경} · 손상 ${n.손상} · 제외 ${n.제외}` : '';
    if (!list.length) { box.append(el('p', 'muted', '사진이 붙은 기록이 없습니다.')); return; }
    list.forEach((r) => {
      const k = A.kindOf(r, s.pick); const card = el('div', 'ph k-' + k); const t = A.caption(r);
      const th = el('button', 'th'); th.type = 'button'; th.setAttribute('aria-label', `사진 ${t.no} ${k}, 누르면 바뀜`);
      try { const u = URL.createObjectURL(r.photo); urls.push(u); const im = el('img'); im.src = u; im.alt = ''; th.append(im); } catch (e) { th.append('사진 ' + t.no); }
      th.append(el('span', 'bd', `${k} · ${t.no}`));
      th.onclick = () => { s.pick[r.id] = NEXT[k]; save(); drawPick(); build(true); };
      const ov = s.cap[r.id] || {};
      const mk = (f, ph) => { const ip = el('input'); ip.value = ov[f] || ''; ip.placeholder = ph; ip.setAttribute('aria-label', `사진 ${t.no} ${f === 'where' ? '위치' : '내용'}`); ip.onchange = () => { const c = s.cap[r.id] || (s.cap[r.id] = {}); c[f] = ip.value.trim(); if (!c.where && !c.what) delete s.cap[r.id]; save(); build(true); }; return ip; };
      card.append(th, mk('where', '위치: ' + (t.where || '-')), mk('what', '내용: ' + (t.what || '-'))); box.append(card);
    });
  }
  const bulk = (v) => { const s = st(); recs().filter((r) => r.photo).forEach((r) => { if (v) s.pick[r.id] = v; else delete s.pick[r.id]; }); save(); drawPick(); build(true); };
  $('allF').onclick = () => bulk('전경'); $('allD').onclick = () => bulk('손상'); $('allX').onclick = () => bulk('제외'); $('allR').onclick = () => bulk(null);
  const PW = 1240, PH = 1754; // A4 150dpi
  async function bitmap(b) { try { return await createImageBitmap(b); } catch (e) { return null; } }
  async function page(list, per, idx, total, title, ovs) {
    const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText(title, PW / 2, 80);
    g.font = '22px sans-serif'; g.fillText(`- ${idx} / ${total} -`, PW / 2, PH - 40);
    const [cols, rows] = A.GRID[per]; const M = 70, top = 120, cw = (PW - 2 * M) / cols, ch = (PH - top - 90) / rows, cap = 70;
    for (let i = 0; i < list.length; i++) {
      const r = list[i]; const x = M + (i % cols) * cw, y = top + Math.floor(i / cols) * ch;
      g.strokeRect(x, y, cw, ch); g.strokeRect(x, y + ch - cap, cw, cap);
      const bm = await bitmap(r.photo); const bw = cw - 16, bh = ch - cap - 16;
      if (bm) { const k = Math.min(bw / bm.width, bh / bm.height); const w = bm.width * k, h = bm.height * k; g.drawImage(bm, x + 8 + (bw - w) / 2, y + 8 + (bh - h) / 2, w, h); }
      else { g.font = '24px sans-serif'; g.fillText('사진을 읽을 수 없음', x + cw / 2, y + bh / 2); }
      const t = A.caption(r, ovs[r.id]); g.textAlign = 'left'; g.font = 'bold 22px sans-serif'; g.fillText(`사진 ${t.no}  ${t.where}`, x + 12, y + ch - cap + 28, cw - 24);
      g.font = '21px sans-serif'; g.fillText(t.what, x + 12, y + ch - cap + 58, cw - 24); g.textAlign = 'center';
    }
    return c;
  }
  const jpegOf = (c) => new Promise((res) => c.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', 0.85));
  async function build(preview) {
    const per = Number($('per').value); const s = st();
    const S = A.sections(recs(), per, { newOnly: $('newOnly').checked, pick: s.pick });
    const fac = $('fac').value || '시설물'; const P = []; S.forEach((x) => x.pages.forEach((p) => P.push({ kind: x.kind, list: p })));
    if (!P.length) { msg('사진이 붙은 손상 기록이 없습니다. 현장 어플이나 사진 폴더 매칭으로 사진을 먼저 붙이세요.'); $('prev').textContent = ''; return null; }
    const cs = []; for (let i = 0; i < P.length; i++) cs.push(await page(P[i].list, per, i + 1, P.length, `${fac} 사진첩 · ${P[i].kind} 사진`, s.cap));
    const pv = $('prev'); pv.textContent = ''; cs.slice(0, 4).forEach((c) => pv.append(c));
    msg(`${S.map((x) => `${x.kind} ${x.pages.reduce((a, p) => a + p.length, 0)}장`).join(', ')}, 모두 ${P.length}쪽입니다.`);
    if (preview) return null;
    const pages = []; for (const c of cs) pages.push({ w: PW, h: PH, jpeg: await jpegOf(c) });
    return { bytes: PdfOut.pdf(pages, { w: 595.28, h: 841.89 }), name: `${fac}_사진첩.pdf` };
  }
  $('make').onclick = async () => { const r = await build(false); if (!r) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' })); a.download = r.name; document.body.append(a); a.click(); a.remove(); msg($('msg').textContent + ' PDF를 내려받았습니다.'); };
  sj.onchange = () => { facs(); drawPick(); build(true); }; $('fac').onchange = () => { drawPick(); build(true); }; $('per').onchange = () => build(true); $('newOnly').onchange = () => build(true);
  facs(); drawPick(); build(true);
})();
