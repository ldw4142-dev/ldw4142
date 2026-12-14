/* 28번 외관조사 집계 ②: 외관조사 총괄표 → 물량증감표(전회·금회) → 보수물량표 → 개략공사비표.
   근거: 물량 묶기·보수방안 기본값·할증률·우선순위·단가는 지침에 정한 값이 없어 모두 '근거 없음(실무 기본값)'이고 표에서 고칩니다.
   균열 표면처리 면적 = 길이 × 0.25m 는 교량편 [표 1.11] 주석(균열 면적 환산)을 따랐습니다. */
(function (root) {
  const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(String(v).replace(/,/g, '')); return isFinite(n) ? n : null; };
  const r2 = (x) => Math.round(x * 100 + 1e-9) / 100;
  const r0 = (x) => Math.round(x);
  // 손상내용 이름(균열은 폭으로 나눔: 보수방법이 달라서)
  function label(r) {
    const k = String(r.손상종류 || '(종류 없음)').trim();
    if (/균열/.test(k) && !/망상|2방향|거북/.test(k)) {
      const w = num(r.균열폭_mm);
      if (w === null) return '균열(폭 미상)';
      return w < 0.3 ? '균열(0.3㎜ 미만)' : '균열(0.3㎜ 이상)';
    }
    return k;
  }
  // 외관조사 총괄표: 부재 × 손상내용, 단위는 면적이 있으면 ㎡, 길이면 m, 둘 다 없으면 개소
  function summary(records) {
    const map = new Map();
    records.forEach((r) => {
      const 부재 = String(r.부재 || '(부재 없음)').trim(); const 손상 = label(r);
      const key = 부재 + '\u0001' + 손상;
      let g = map.get(key); if (!g) { g = { 부재, 손상, L: 0, A: 0, nL: 0, nA: 0, 개소: 0, 최대폭: null, 사진: [] }; map.set(key, g); }
      g.개소 += 1;
      const L = num(r.길이_m), A = num(r.면적_m2), W = num(r.균열폭_mm);
      if (A !== null) { g.A += A; g.nA += 1; } else if (L !== null) { g.L += L; g.nL += 1; }
      if (W !== null) g.최대폭 = g.최대폭 === null ? W : Math.max(g.최대폭, W);
      if (r.사진번호 !== undefined && r.사진번호 !== '') g.사진.push(String(r.사진번호));
    });
    return [...map.values()].map((g) => {
      const 단위 = g.nA && g.nA >= g.nL ? '㎡' : g.nL ? 'm' : '개소';
      const 물량 = 단위 === '㎡' ? r2(g.A) : 단위 === 'm' ? r2(g.L) : g.개소;
      const extra = 단위 === '㎡' && g.nL ? `길이로만 적은 ${g.nL}건(${r2(g.L)}m)은 빠짐` : 단위 === 'm' && g.nA ? `면적으로 적은 ${g.nA}건(${r2(g.A)}㎡)은 빠짐` : '';
      return { 부재: g.부재, 손상: g.손상, 단위, 물량, 개소: g.개소, 최대폭: g.최대폭, 사진: g.사진, 메모: extra };
    }).sort((a, b) => a.부재.localeCompare(b.부재, 'ko') || a.손상.localeCompare(b.손상, 'ko'));
  }
  const key = (r) => [r.부재, r.손상, r.단위].join('\u0001');
  // 물량증감: 전회 행 [{부재,손상,단위,물량}]
  function diff(prev, cur) {
    const P = new Map(); (prev || []).forEach((r) => { const k = key(r); P.set(k, (P.get(k) || 0) + (num(r.물량) || 0)); });
    const out = cur.map((r) => { const k = key(r); const p = P.has(k) ? r2(P.get(k)) : null; P.delete(k); return { 부재: r.부재, 손상: r.손상, 단위: r.단위, 전회: p, 금회: r.물량, 증감: r2(r.물량 - (p || 0)) }; });
    P.forEach((v, k) => { const [부재, 손상, 단위] = k.split('\u0001'); out.push({ 부재, 손상, 단위, 전회: r2(v), 금회: null, 증감: r2(-v) }); });
    return out.sort((a, b) => a.부재.localeCompare(b.부재, 'ko') || a.손상.localeCompare(b.손상, 'ko'));
  }
  // 전회 엑셀 표 → 전회 행. 머리줄에서 부재·손상·단위·물량 칸을 찾습니다(없으면 null).
  function prevFromSheet(rows) {
    const s = (v) => String(v == null ? '' : v).replace(/\s/g, '');
    for (let h = 0; h < Math.min(rows.length, 15); h++) {
      const hd = (rows[h] || []).map(s);
      const fi = (re) => hd.findIndex((x) => re.test(x));
      const cB = fi(/^부재/); const cS = fi(/손상(내용|종류)?$|^손상/); const cU = fi(/^단위/);
      let cQ = fi(/금회.*물량|^물량|손상물량|^수량/); const cL = fi(/^길이/); const cA = fi(/^면적/);
      if (cB < 0 || cS < 0 || (cQ < 0 && cL < 0 && cA < 0)) continue;
      const out = [];
      rows.slice(h + 1).forEach((r) => {
        if (!r) return; const b = String(r[cB] == null ? '' : r[cB]).trim(); const d = String(r[cS] == null ? '' : r[cS]).trim();
        if (!b || !d) return;
        let q = cQ >= 0 ? num(r[cQ]) : null; let u = cU >= 0 ? String(r[cU] || '').trim() : '';
        if (q === null && cA >= 0 && num(r[cA]) !== null) { q = num(r[cA]); u = u || '㎡'; }
        if (q === null && cL >= 0 && num(r[cL]) !== null) { q = num(r[cL]); u = u || 'm'; }
        if (q === null) return;
        u = u.replace(/^m2$|^㎡$|^m²$/i, '㎡').replace(/^ea$|^개$|^개소$/i, '개소') || '㎡';
        out.push({ 부재: b, 손상: d, 단위: u, 물량: q });
      });
      return { head: h, rows: out };
    }
    return null;
  }
  // 보수방안 기본값(실무, 근거 없음)
  function defaultMethod(부재, 손상) {
    const b = String(부재), d = String(손상);
    if (/신축/.test(b)) return '신축이음 정비';
    if (/받침/.test(b)) return '받침 정비';
    if (/배수/.test(b) || /막힘|토사/.test(d)) return '배수시설 정비';
    if (/포장/.test(b) || /포트홀|소성변형|포장/.test(d)) return '포장 보수';
    if (/0\.3㎜ 이상/.test(d)) return '주입보수';
    if (/균열|백태|누수|유리석회|오염/.test(d)) return '표면처리';
    if (/철근노출|철근부식/.test(d)) return '단면보수(방청)';
    if (/박리|박락|파손|층분리|재료분리|들뜸|마모|침식|공동/.test(d)) return '단면보수';
    if (/부식|도장/.test(d)) return '재도장';
    return '';
  }
  const defaultPriority = (m) => (/방청/.test(m) ? 1 : /표면처리/.test(m) ? 3 : m ? 2 : '');
  // 보수물량표. set = {할증(%), 방안{k}, 우선{k}, 단가{방안}}
  function repair(rows, set) {
    set = set || {}; const p = num(set.할증); const f = 1 + (p === null ? 20 : p) / 100;
    return rows.map((r) => {
      const k = r.부재 + '\u0001' + r.손상;
      let 방안 = (set.방안 && set.방안[k] !== undefined ? set.방안[k] : defaultMethod(r.부재, r.손상));
      if (r.단위 === '개소' && !(set.방안 && set.방안[k] !== undefined) && !/정비|교체/.test(방안)) 방안 = ''; // 물량 없는 면·선 손상은 사람이 정함
      const 우선 = (set.우선 && set.우선[k] !== undefined ? set.우선[k] : defaultPriority(방안));
      let 보수단위 = r.단위; let 보수물량;
      if (r.단위 === '개소') 보수물량 = r.물량;
      else if (r.단위 === 'm' && /표면처리/.test(방안)) { 보수단위 = '㎡'; 보수물량 = r2(r.물량 * 0.25 * f); }
      else 보수물량 = r2(r.물량 * f);
      const 단가 = set.단가 && num(set.단가[방안 + '|' + 보수단위]) !== null ? num(set.단가[방안 + '|' + 보수단위]) : null;
      return Object.assign({}, r, { k, 방안, 우선, 보수단위, 보수물량, 단가, 공사비: 단가 === null ? null : r0(보수물량 * 단가) });
    });
  }
  // 개략공사비표: 보수방안·단위별 합계, 우선순위는 그 방안의 가장 급한 값
  function cost(rep) {
    const m = new Map();
    rep.forEach((r) => {
      if (!r.방안) return; const k = r.방안 + '|' + r.보수단위;
      let g = m.get(k); if (!g) { g = { 방안: r.방안, 단위: r.보수단위, 물량: 0, 단가: r.단가, 공사비: 0, 우선: r.우선, 개소: 0, 빠진단가: 0 }; m.set(k, g); }
      g.물량 = r2(g.물량 + r.보수물량); g.개소 += r.개소;
      if (r.공사비 === null) g.빠진단가 += 1; else g.공사비 += r.공사비;
      if (r.우선 !== '' && (g.우선 === '' || Number(r.우선) < Number(g.우선))) g.우선 = r.우선;
    });
    const rows = [...m.values()].sort((a, b) => (Number(a.우선) || 9) - (Number(b.우선) || 9) || a.방안.localeCompare(b.방안, 'ko'));
    const total = rows.reduce((s, g) => s + g.공사비, 0);
    const byP = {}; rows.forEach((g) => { const q = g.우선 === '' ? '미정' : String(g.우선); byP[q] = (byP[q] || 0) + g.공사비; });
    return { rows, total, byP, missing: rows.filter((g) => g.빠진단가).length };
  }
  const api = { label, summary, diff, prevFromSheet, defaultMethod, defaultPriority, repair, cost };
  root.Repair = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
