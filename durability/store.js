/* 내구성 시험 저장소(localStorage 'dura.v1')와 시설물별 요약. 30번 결과 정리와 31번 상태평가가 같이 씁니다. */
(function (root) {
  'use strict';
  const D = root.Dura || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const KEY = 'dura.v1';
  const st = () => (typeof localStorage !== 'undefined' ? localStorage : null);
  function load() { try { const x = JSON.parse(st().getItem(KEY) || 'null'); if (x && x.items) return Object.assign({ facs: {} }, x); } catch (e) { /* 새로 */ } return { facs: {}, items: [] }; }
  function save(db) { try { st().setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; } }
  const fkey = (job, fac) => (job || '') + '|' + (fac || '');
  // 준공일: 'YYYY'(그해 7월 1일로 봄, 근거 없음) 또는 'YYYY-MM-DD'
  function builtDate(s) {
    const t = String(s || '').trim(); let m = /^(\d{4})$/.exec(t); if (m) return new Date(+m[1], 6, 1);
    m = /^(\d{4})[-.](\d{1,2})[-.](\d{1,2})$/.exec(t); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function ageOf(fv, date) {
    const b = builtDate(fv && fv.built); if (!b) return { days: null, years: null };
    const d = date ? new Date(date + 'T00:00:00') : new Date();
    const days = Math.max(0, Math.round((d - b) / 86400000));
    return { days, years: Math.round(days / 365.25 * 100) / 100 };
  }
  function compute(it, fv) {
    fv = fv || {}; const a = ageOf(fv, it.date); const i = it.inp || {};
    if (it.kind === 'rb') return D.rebound(Object.assign({}, i, { ageDays: a.days, fck: fv.fck }));
    if (it.kind === 'cb') return D.carbonation(Object.assign({}, i, { years: a.years, coverDesign: fv.cover }));
    if (it.kind === 'cl') return D.chloride(i);
    return null;
  }
  // 부재별 요약(가장 나쁜 측점 등급, 실무 기본값)
  function summary(db, job, fac) {
    const fv = db.facs[fkey(job, fac)] || {};
    const its = db.items.filter((x) => x.job === job && x.fac === fac);
    const by = new Map();
    const row = (m) => { if (!by.has(m)) by.set(m, { 부재: m, rb: [], cb: [], cl: [] }); return by.get(m); };
    its.forEach((it) => { const r = compute(it, fv); if (r && r.ok) row(it.부재 || '(부재 없음)')[it.kind].push({ it, r }); });
    const rows = [...by.values()].map((g) => {
      const fcs = g.rb.map((x) => x.r.fcAvg).filter((v) => v !== null);
      const rems = g.cb.map((x) => x.r.remain).filter((v) => v !== undefined && v !== null);
      return {
        부재: g.부재, 반발측점: g.rb.length,
        강도평균: fcs.length ? D.r2(fcs.reduce((s, v) => s + v, 0) / fcs.length) : null,
        강도최소: fcs.length ? Math.min(...fcs) : null,
        탄산화측점: g.cb.length, 탄산화최대: g.cb.length ? Math.max(...g.cb.map((x) => x.r.max)) : null,
        잔여최소: rems.length ? Math.min(...rems) : null, 탄산화등급: D.worst(g.cb.map((x) => x.r.grade)),
        염화물측점: g.cl.length, 염화물최대: g.cl.length ? Math.max(...g.cl.map((x) => x.r.kg)) : null, 염화물등급: D.worst(g.cl.map((x) => x.r.grade))
      };
    }).sort((a, b) => a.부재.localeCompare(b.부재, 'ko'));
    return { fv, rows, items: its };
  }
  const api = { KEY, load, save, fkey, builtDate, ageOf, compute, summary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DuraStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
