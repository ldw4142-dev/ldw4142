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
  const PW = 1240, PH = 1754; // A4 150dpi
  async function bitmap(b) { try { return await createImageBitmap(b); } catch (e) { return null; } }
  async function page(list, per, idx, total, title) {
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
      const t = A.caption(r); g.textAlign = 'left'; g.font = 'bold 22px sans-serif'; g.fillText(`사진 ${t.no}  ${t.where}`, x + 12, y + ch - cap + 28, cw - 24);
      g.font = '21px sans-serif'; g.fillText(t.what, x + 12, y + ch - cap + 58, cw - 24); g.textAlign = 'center';
    }
    return c;
  }
  const jpegOf = (c) => new Promise((res) => c.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', 0.85));
  async function build(preview) {
    const per = Number($('per').value); const P = A.pages(recs(), per, { newOnly: $('newOnly').checked });
    const fac = $('fac').value || '시설물'; const title = `${fac} 손상 사진첩`;
    if (!P.length) { msg('사진이 붙은 손상 기록이 없습니다. 현장 어플이나 사진 폴더 매칭으로 사진을 먼저 붙이세요.'); $('prev').textContent = ''; return null; }
    const cs = []; for (let i = 0; i < P.length; i++) cs.push(await page(P[i], per, i + 1, P.length, title));
    const pv = $('prev'); pv.textContent = ''; cs.slice(0, 4).forEach((c) => pv.append(c));
    msg(`사진 ${P.reduce((s, p) => s + p.length, 0)}장, ${P.length}쪽입니다.`);
    if (preview) return null;
    const pages = []; for (const c of cs) pages.push({ w: PW, h: PH, jpeg: await jpegOf(c) });
    return { bytes: PdfOut.pdf(pages, { w: 595.28, h: 841.89 }), name: `${fac}_사진첩.pdf` };
  }
  $('make').onclick = async () => { const r = await build(false); if (!r) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' })); a.download = r.name; document.body.append(a); a.click(); a.remove(); msg($('msg').textContent + ' PDF를 내려받았습니다.'); };
  sj.onchange = () => { facs(); build(true); }; $('fac').onchange = () => build(true); $('per').onchange = () => build(true); $('newOnly').onchange = () => build(true);
  facs(); build(true);
})();
