/* 8 사진첩: 사진번호 순 정렬, 쪽 나누기, 사진 설명 글. 그리기는 app.js(캔버스). */
(function (root) {
  const numOf = (s) => { const m = /(\d+)\D*$/.exec(String(s == null ? '' : s)); return m ? Number(m[1]) : Infinity; };
  const f = (v, u) => (v === '' || v === null || v === undefined || Number(v) === 0 ? '' : v + u);
  function caption(r, ov) {
    const size = [f(r.균열폭_mm, '㎜'), f(r.길이_m, 'm'), f(r.면적_m2, '㎡')].filter(Boolean).join(', ');
    const c = { no: String(r.사진번호 || ''), where: [r.부재, r.경간, r.세부위치].filter(Boolean).join(' · '), what: [r.손상종류, size ? '(' + size + ')' : '', r.신규기존 ? '[' + r.신규기존 + ']' : ''].filter(Boolean).join(' ') };
    if (ov && ov.where) c.where = ov.where; if (ov && ov.what) c.what = ov.what;
    return c;
  }
  // 전경·손상·제외: 고른 값이 없으면 손상종류가 비었거나 '전경'이면 전경, 아니면 손상
  const kindOf = (r, pick) => (pick && pick[r.id]) || (!r.손상종류 || /전경/.test(r.손상종류) ? '전경' : '손상');
  // 전경 쪽들 다음에 손상 쪽들(각각 사진번호 순)
  function sections(recs, per, opts) {
    opts = opts || {}; const out = [];
    ['전경', '손상'].forEach((k) => { const P = pages(recs.filter((r) => kindOf(r, opts.pick) === k), per, opts); if (P.length) out.push({ kind: k, pages: P }); });
    return out;
  }
  function pages(recs, per, opts) {
    opts = opts || {};
    const list = recs.filter((r) => r.photo && r.상태 !== '삭제' && (!opts.newOnly || /신규/.test(r.신규기존 || ''))).slice().sort((a, b) => numOf(a.사진번호) - numOf(b.사진번호) || String(a.사진번호).localeCompare(String(b.사진번호)));
    const out = []; for (let i = 0; i < list.length; i += per) out.push(list.slice(i, i + per));
    return out;
  }
  const GRID = { 2: [1, 2], 4: [2, 2], 6: [2, 3] };
  const api = { caption, pages, sections, kindOf, GRID, numOf };
  root.Album = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
