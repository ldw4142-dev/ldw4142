/* 엑셀(.xlsx) 읽기: zip 목차를 읽고 deflate 칸은 브라우저 DecompressionStream('deflate-raw')로 풉니다.
   첫 시트(또는 모든 시트)를 [[칸,...],...]로 돌려줍니다. 서식·수식은 읽지 않고 값만 씁니다. */
(function (root) {
  const td = new TextDecoder('utf-8');
  async function inflateRawBrowser(u8) {
    const ds = new DecompressionStream('deflate-raw');
    const out = await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(out);
  }
  async function unzip(buf, inflateRaw) {
    const u8 = new Uint8Array(buf); const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('엑셀(xlsx) 파일이 아닙니다');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const files = {};
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true); const csize = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true); const el = dv.getUint16(p + 30, true); const cl = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true); const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + el + cl;
      const lnl = dv.getUint16(off + 26, true); const lel = dv.getUint16(off + 28, true);
      const data = u8.subarray(off + 30 + lnl + lel, off + 30 + lnl + lel + csize);
      files[name] = { method, data };
    }
    const get = async (name) => { const f = files[name]; if (!f) return null; const raw = f.method === 0 ? f.data : await (inflateRaw || inflateRawBrowser)(f.data); return td.decode(raw); };
    return { names: Object.keys(files), get };
  }
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
  const texts = (x) => { const out = []; x.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (m, t) => { out.push(unesc(t)); return m; }); return out.join(''); };
  const colIdx = (ref) => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return null; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  function parseSheet(xml, shared) {
    const rows = [];
    xml.replace(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g, (m, body) => {
      const rm = /\br="(\d+)"/.exec(m); const ri = rm ? +rm[1] - 1 : rows.length;
      const row = [];
      (body || '').replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (cm, attrs, inner) => {
        const r = /\br="([A-Z]+\d+)"/.exec(attrs); const t = /\bt="(\w+)"/.exec(attrs); const ci = r ? colIdx(r[1]) : row.length;
        let v = null; inner = inner || '';
        if (t && t[1] === 'inlineStr') v = texts(inner);
        else { const vm = /<v>([\s\S]*?)<\/v>/.exec(inner); if (vm) { const s = unesc(vm[1]); if (t && t[1] === 's') v = shared[+s] ?? ''; else if (t && (t[1] === 'str' || t[1] === 'e')) v = s; else if (t && t[1] === 'b') v = s === '1'; else v = s === '' ? null : (isFinite(+s) ? +s : s); } }
        row[ci] = v; return cm;
      });
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = null;
      rows[ri] = row; return m;
    });
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    return rows;
  }
  async function readXlsx(buf, opts) {
    opts = opts || {};
    const z = await unzip(buf, opts.inflateRaw);
    const ssx = await z.get('xl/sharedStrings.xml');
    const shared = []; if (ssx) ssx.replace(/<si\b[^>]*>([\s\S]*?)<\/si>/g, (m, b) => { shared.push(texts(b)); return m; });
    const wb = (await z.get('xl/workbook.xml')) || '';
    const rels = (await z.get('xl/_rels/workbook.xml.rels')) || '';
    const sheets = [];
    wb.replace(/<sheet\b([^>]*)\/?>/g, (m, a) => { const nm = /\bname="([^"]*)"/.exec(a); const id = /\br:id="([^"]*)"/.exec(a); sheets.push({ name: nm ? unesc(nm[1]) : '', rid: id ? id[1] : '' }); return m; });
    const out = [];
    for (const s of sheets) {
      const rm = new RegExp('<Relationship\\b[^>]*Id="' + s.rid + '"[^>]*>').exec(rels) || new RegExp('<Relationship\\b[^>]*Target="([^"]*)"[^>]*Id="' + s.rid + '"').exec(rels);
      let target = rm ? (/Target="([^"]*)"/.exec(rm[0]) || [])[1] : null;
      if (!target) continue; target = target.replace(/^\/?xl\//, '').replace(/^\//, '');
      const xml = await z.get('xl/' + target); if (!xml) continue;
      out.push({ name: s.name, rows: parseSheet(xml, shared) });
    }
    if (!out.length) { const first = z.names.find((n) => /^xl\/worksheets\/sheet\d*\.xml$/.test(n)); if (first) out.push({ name: 'Sheet1', rows: parseSheet(await z.get(first), shared) }); }
    return out;
  }
  const api = { readXlsx, parseSheet, unzip };
  root.FieldLib = Object.assign(root.FieldLib || {}, api);
  if (typeof module !== 'undefined') module.exports = Object.assign(module.exports || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
