// 도구 화면(도로차단·드론·GPS 등)이 같이 쓰는 '오늘 현장' 도우미. 서버로 보내지 않습니다.
// 1) fill: 프로젝트·시설물명·날짜 칸을 오늘 현장 값으로 채움. 비어 있거나, 전에 자동으로 넣은 값을 손대지 않았으면 새 오늘 현장을 따라감.
// 2) bar: 칸 값이 오늘 현장과 다르면 알려 주고 한 번에 바꾸는 버튼(직접 고친 값은 그대로 둠).
// 3) jobLink: 머리말에 '오늘 과업' 링크를 붙여 과업 화면으로 바로 돌아가게 함.
(function (root) {
  const read = (k) => { try { return JSON.parse(root.localStorage.getItem(k)) || null; } catch (e) { return null; } };
  const site = () => read('site.v1') || {};
  const FIELDS = { project: 'name', facility: 'facility', date: 'date' };
  const LABEL = { project: '프로젝트', facility: '시설물명', date: '현장일' };
  const keysOf = (S, keys) => (keys || Object.keys(FIELDS)).filter((k) => k in S);

  function fill(S, keys, st) {
    st = st || site(); const prev = S._site || {};
    keysOf(S, keys).forEach((k) => {
      const v = st[FIELDS[k]]; if (!v) return;
      if (!S[k] || S[k] === v || (prev[k] !== undefined && S[k] === prev[k])) { S[k] = v; prev[k] = v; }
    });
    S._site = prev; return S;
  }
  function diff(S, keys, st) {
    st = st || site();
    return keysOf(S, keys).filter((k) => st[FIELDS[k]] && S[k] && S[k] !== st[FIELDS[k]]).map((k) => ({ k, cur: S[k], site: st[FIELDS[k]] }));
  }
  function apply(S, keys, st) {
    st = st || site(); const prev = S._site || {};
    diff(S, keys, st).forEach((d) => { S[d.k] = d.site; prev[d.k] = d.site; }); S._site = prev; return S;
  }
  function bar(S, keys, onApply) {
    const ds = diff(S, keys); if (!ds.length || !root.document) return null;
    const doc = root.document; const b = doc.createElement('div'); b.className = 'sitebar';
    b.style.cssText = 'margin:10px auto;max-width:1100px;padding:10px 14px;border:1px solid #e8c77a;background:#fff8e6;border-radius:8px;font-size:13px;display:flex;flex-wrap:wrap;gap:8px;align-items:center';
    const t = doc.createElement('span'); t.textContent = '오늘 현장과 다른 값: ' + ds.map((d) => `${LABEL[d.k]} "${d.cur}" → "${d.site}"`).join(', ');
    const btn = doc.createElement('button'); btn.type = 'button'; btn.textContent = '오늘 현장 값으로 바꾸기';
    btn.style.cssText = 'min-height:36px;border:1px solid #c9a24a;background:#fff;border-radius:6px;font-weight:700;padding:0 12px;cursor:pointer';
    btn.onclick = () => { apply(S, keys); onApply(); };
    b.append(t, btn);
    const h = doc.querySelector('header'); if (h && h.parentNode) h.parentNode.insertBefore(b, h.nextSibling); else doc.body.prepend(b);
    return b;
  }
  function jobLink(base) {
    base = base || '../'; const db = read('jobs.v1'); if (!db || !db.active || !root.document) return null;
    const j = (db.jobs || []).find((x) => x.id === db.active); const back = root.document.querySelector('header .back'); if (!j || !back) return null;
    const a = root.document.createElement('a'); a.className = 'back joblink'; a.href = base + 'job/?id=' + encodeURIComponent(j.id);
    a.textContent = '오늘 과업: ' + (j.name || '이름 없는 과업') + ' →'; a.style.marginLeft = '14px';
    back.after(a); return a;
  }
  const api = { site, fill, diff, apply, bar, jobLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WBSITE = api;
})(typeof window !== 'undefined' ? window : globalThis);
