// 과업(용역) 보관함: 이 기기 브라우저(localStorage 'jobs.v1')에만 저장하고 서버로 보내지 않습니다.
// 화면과 분리한 순수 로직이라 node에서도 시험합니다(test/jobs.test.js).
(function (root) {
  const KEY = 'jobs.v1';
  const SITE = 'site.v1'; // 드론·도로차단·GPS가 읽는 '오늘 현장' 값

  const store = () => (typeof localStorage !== 'undefined' ? localStorage : null);
  function load() {
    try { const v = JSON.parse(store().getItem(KEY)); if (v && Array.isArray(v.jobs)) return v; } catch (e) { /* 비어 있음 */ }
    return { jobs: [], active: '' };
  }
  function save(db) { try { store().setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; } }

  const p2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const parse = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const newId = () => 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function blank(kind) {
    return { id: newId(), name: '', client: '', kind: kind || 'periodic', facilities: '', start: '', siteDate: '', due: '', completed: '', grade: '', done: {}, kit: {}, review: {}, memo: '', created: ymd(new Date()) };
  }
  const applies = (item, kind) => !item.for || item.for.indexOf(kind) >= 0;

  // 진행률: 이 업무에 해당하는 공정 항목만 셉니다.
  function progress(job, stages) {
    let done = 0, total = 0, cur = null, next = null;
    (stages || []).forEach((s) => {
      const items = s.items.filter((it) => applies(it, job.kind));
      const d = items.filter((it) => job.done[it.id]).length;
      done += d; total += items.length;
      if (!cur && d < items.length) { cur = s; next = itemFor(items.find((it) => !job.done[it.id]), job.kind); }
    });
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0, stage: cur, next };
  }

  // 남은 날(오늘 0, 지남은 음수)
  function dday(s, today) {
    const d = parse(s); if (!d) return null;
    const t = today || new Date(); const t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    return Math.round((d - t0) / 86400000);
  }
  const ddayText = (n) => (n === null ? '' : n === 0 ? 'D-day' : n > 0 ? 'D-' + n : 'D+' + -n);

  // 차기 점검 시기(참고). 근거: 시행령 별표 3, 2026.8.28 시행 개정(기준일 = 완료한 달의 마지막 날).
  // 정기안전점검 A·B·C: 반기에 1회 이상 → 다음 반기 말일까지.
  // 정기안전점검 D·E: 해빙기·우기·동절기 전 각 1회(2~3월, 5~6월, 11~12월, 비고 3) → 다음 시기 창.
  // 정밀안전점검·정밀안전진단: 완료한 달의 마지막 날 + 주기(개월).
  function nextDue(kind, grade, completed, cycles) {
    const d = parse(completed); const rule = cycles && cycles[kind] && cycles[kind][grade];
    if (!d || !rule) return null;
    const y = d.getFullYear(), mo = d.getMonth() + 1; // 1~12
    const base = new Date(y, mo, 0); // 완료한 달의 마지막 날
    if (rule === 'half') {
      const due = mo <= 6 ? new Date(y, 12, 0) : new Date(y + 1, 6, 0);
      return { base: ymd(base), due: ymd(due), rule: 'half', text: '다음 반기 안' };
    }
    if (rule === 'season') {
      const ss = cycles.seasons || [];
      let w = ss.find((x) => x[0] > mo); let yy = y;
      if (!w) { w = ss[0]; yy = y + 1; }
      if (!w) return null;
      return { base: ymd(base), from: ymd(new Date(yy, w[0] - 1, 1)), due: ymd(new Date(yy, w[1], 0)), rule: 'season', text: w[2] };
    }
    const m = Number(rule); if (!m) return null;
    const due = new Date(base.getFullYear(), base.getMonth() + m + 1, 0); // m개월 뒤 같은 달 말일
    return { base: ymd(base), due: ymd(due), months: m, rule: 'months', text: m + '개월' };
  }

  // 시설물 목록: 입력 칸 안내대로 한 줄에 하나. 쉼표·괄호는 이름의 일부로 둡니다(예: "가람교 (2종, PSC)").
  const facList = (job) => String((job && job.facilities) || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  // 오늘 현장 시설물: 고른 것이 목록에 있으면 그것, 없으면 첫 줄
  function todayFac(job) { const l = facList(job); return l.indexOf(job.siteFac) >= 0 ? job.siteFac : (l[0] || ''); }

  function setActive(db, id) {
    db.active = id; save(db);
    const j = db.jobs.find((x) => x.id === id);
    if (!j) return;
    try { store().setItem(SITE, JSON.stringify({ name: j.name, facility: todayFac(j), date: j.siteDate })); } catch (e) { /* 무시 */ }
  }

  // 업무별로 문구·근거·연결이 다른 공정 항목: item.by[kind]가 있으면 덮어씀
  function itemFor(it, kind) { const o = it.by && it.by[kind]; return o ? Object.assign({}, it, o, { by: undefined }) : it; }

  // 항목 기한: item.due = { from: 'start'|'completed', days: N } → 기준일 다음 날부터 N일째(초일 불산입)
  function itemDue(it, job) {
    if (!it.due) return null; const d = parse(job[it.due.from]); if (!d) return null;
    return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + it.due.days));
  }

  // 시설물별 등급(여러 시설물 과업). 따로 고르지 않은 시설물은 예전 grade 칸 값을 씁니다.
  function gradeOf(job, fac) { const g = job.grades || {}; return (fac && g[fac] !== undefined ? g[fac] : job.grade) || ''; }

  // 진행 중 과업을 마감 가까운 순으로(마감 없는 것은 뒤로, 납품 끝난 것은 맨 뒤)
  function sorted(db, stages) {
    const key = (j) => { const p = progress(j, stages); const n = dday(j.due); return [p.pct === 100 ? 1 : 0, n === null ? 99999 : n]; };
    return db.jobs.slice().sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1]; });
  }

  function exportText(db) { return JSON.stringify({ app: '안전진단 작업대', kind: 'jobs', v: 1, saved: new Date().toISOString(), data: db }, null, 1); }
  function importText(text, db) {
    const v = JSON.parse(text); const inc = v && v.data && Array.isArray(v.data.jobs) ? v.data.jobs : null;
    if (!inc) throw new Error('작업대 백업 파일이 아닙니다');
    let added = 0, updated = 0;
    inc.forEach((j) => { if (!j || !j.id) return; const k = db.jobs.findIndex((x) => x.id === j.id); if (k >= 0) { db.jobs[k] = j; updated++; } else { db.jobs.push(j); added++; } });
    return { added, updated };
  }

  const api = { KEY, load, save, blank, applies, progress, dday, ddayText, nextDue, setActive, sorted, exportText, importText, ymd, parse, facList, todayFac, itemFor, itemDue, gradeOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JOBS = api;
})(typeof window !== 'undefined' ? window : globalThis);
