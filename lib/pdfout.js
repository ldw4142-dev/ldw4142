/* 그림(JPEG)들을 한 쪽에 하나씩 담는 최소 PDF 작성기. 쪽 크기는 A3 가로(420×297㎜)에 그림을 비율대로 맞춥니다. */
(function (root) {
  const enc = new TextEncoder();
  function pdf(pages, opt) {
    opt = opt || {}; const W = opt.w || 1190.55, H = opt.h || 841.89, M = 18;
    const parts = []; const offs = []; let len = 0;
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'.replace(/[^\x00-\x7F]/g, '')); // 머리말
    const n = pages.length; const kids = [];
    for (let i = 0; i < n; i++) kids.push(`${3 + i * 3} 0 R`);
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${kids.join(' ')}] >>`));
    pages.forEach((p, i) => {
      const pg = 3 + i * 3, im = pg + 1, ct = pg + 2;
      const s = Math.min((W - 2 * M) / p.w, (H - 2 * M) / p.h); const dw = p.w * s, dh = p.h * s; const x = (W - dw) / 2, y = (H - dh) / 2;
      obj(pg, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
      obj(im, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); push('\nendstream'); });
      const c = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;
      obj(ct, () => push(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`));
    });
    const total = 3 + n * 3; const xref = len;
    let t = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let i = 1; i < total; i++) t += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    push(t + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len); let o = 0; parts.forEach((b) => { out.set(b, o); o += b.length; });
    return out;
  }
  root.PdfOut = { pdf };
  if (typeof module !== 'undefined') module.exports = { pdf };
})(typeof window !== 'undefined' ? window : globalThis);
