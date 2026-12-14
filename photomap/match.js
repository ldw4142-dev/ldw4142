/* 사진 폴더 매칭: 파일 이름 끝 번호(뒤에서 최대 4자리)와 손상 기록의 사진번호를 맞춤. 사진은 이 기기 안에서만 읽음. */
(function (root) {
  const numOf = (s) => { const b = String(s == null ? '' : s).replace(/\.[A-Za-z0-9]{2,5}$/, ''); const m = /(\d+)\D*$/.exec(b); if (!m) return null; return Number(m[1].slice(-4)); };
  function match(files, recs) {
    const byNo = new Map(); const dup = [];
    files.forEach((f) => { const n = numOf(f.name); if (n === null) return; if (byNo.has(n)) dup.push(f.name); else byNo.set(n, f); });
    const used = new Set(); const rows = [];
    recs.forEach((r) => { const n = numOf(r.사진번호); const f = n === null ? null : byNo.get(n) || null; if (f) used.add(n); rows.push({ rec: r, no: n, file: f }); });
    const noRec = files.filter((f) => { const n = numOf(f.name); return n === null || !used.has(n); }).filter((f) => !dup.includes(f.name));
    return { rows, matched: rows.filter((x) => x.file).length, recNoPhoto: rows.filter((x) => !x.file).length, photoNoRec: noRec.length, noRec, dup };
  }
  const api = { numOf, match };
  root.PhotoMap = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
