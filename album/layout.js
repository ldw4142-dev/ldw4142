/* 8 사진첩: 사진번호 순 정렬, 쪽 나누기, 사진 설명 글. 그리기는 app.js(캔버스). */
(function (root) {
  const numOf = (s) => { const m = /(\d+)\D*$/.exec(String(s == null ? '' : s)); return m ? Number(m[1]) : Infinity; };
  const f = (v, u) => (v === '' || v === null || v === undefined || Number(v) === 0 ? '' : v + u);
  function caption(r) {
    const size = [f(r.균열폭_mm, '㎜'), f(r.길이_m, 'm'), f(r.면적_m2, '㎡')].filter(Boolean).join(', ');
    return { no: String(r.사진번호 || ''), where: [r.부재, r.경간, r.세부위치].filter(Boolean).join(' · '), what: [r.손상종류, size ? '(' + size + ')' : '', r.신규기존 ? '[' + r.신규기존 + ']' : ''].filter(Boolean).join(' ') };
  }
  function pages(recs, per, opts) {
    opts = opts || {};
    const list = recs.filter((r) => r.photo && r.상태 !== '삭제' && (!opts.newOnly || /신규/.test(r.신규기존 || ''))).slice().sort((a, b) => numOf(a.사진번호) - numOf(b.사진번호) || String(a.사진번호).localeCompare(String(b.사진번호)));
    const out = []; for (let i = 0; i < list.length; i += per) out.push(list.slice(i, i + per));
    return out;
  }
  const GRID = { 2: [1, 2], 4: [2, 2], 6: [2, 3] };
  const api = { caption, pages, GRID, numOf };
  root.Album = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
