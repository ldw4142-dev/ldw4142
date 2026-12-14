/* 도면 조사(11·12·13·16·17·22번)의 순수 계산: 축척, 길이·면적, 범례 색, 표시 글자, 다음 번호.
   근거: 외관조사망도 작성 범위는 세부지침 공통편(쪽수 확인 필요), 범례 색·기호는 실무(근거 없음) — 회사 범례를 받으면 바꿉니다. */
(function (root) {
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const polyLen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };
  // 신발끈 공식(다각형 면적, 픽셀²)
  const polyArea = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
  // 축척: 도면 위 두 점과 실제 거리(m) → m/px
  const scaleOf = (p1, p2, meters) => { const d = dist(p1, p2); return d > 0 && meters > 0 ? meters / d : null; };
  const r2 = (x) => Math.round(x * 100) / 100;
  // 도형 → 길이(m)·면적(㎡). 축척이 없으면 null
  function measure(shape, mpp) {
    if (!shape || !mpp) return { 길이: null, 면적: null };
    if (shape.t === 'ln') return { 길이: r2(polyLen(shape.pts) * mpp), 면적: null };
    if (shape.t === 'pg' && shape.pts.length >= 3) {
      return { 길이: null, 면적: r2(polyArea(shape.pts) * mpp * mpp) };
    }
    return { 길이: null, 면적: null };
  }
  // 범례(실무, 근거 없음): 손상종류 → 색과 기본 도형
  const LEGEND = [
    ['균열', '#d62828', 'ln'], ['망상균열', '#d62828', 'pg'], ['누수', '#1d7bd8', 'pg'], ['백태', '#2a9d3f', 'pg'],
    ['박리', '#7b2cbf', 'pg'], ['박락', '#7b2cbf', 'pg'], ['층분리', '#7b2cbf', 'pg'], ['철근노출', '#e85d04', 'pg'], ['파손', '#e85d04', 'pg'],
    ['들뜸', '#6c757d', 'pg'], ['재료분리', '#9c6644', 'pg'], ['부식', '#b5651d', 'pg'], ['도장박리', '#b5651d', 'pg']
  ];
  const colorOf = (kind) => { const k = String(kind || ''); const hit = LEGEND.find(([n]) => k.indexOf(n) >= 0 && (n !== '균열' || k.indexOf('망상') < 0)); return hit ? hit[1] : '#343a40'; };
  const shapeOf = (kind) => { const hit = LEGEND.find(([n]) => String(kind || '') === n); return hit ? hit[2] : 'pt'; };
  // 도면에 붙는 글자: 번호 종류 규격
  function label(r) {
    const sz = [];
    if (r.균열폭_mm !== '' && r.균열폭_mm != null) sz.push('w=' + r.균열폭_mm);
    if (r.길이_m !== '' && r.길이_m != null) sz.push('L=' + r.길이_m);
    if (r.면적_m2 !== '' && r.면적_m2 != null) sz.push('A=' + r.면적_m2);
    const tag = r.판정 && r.판정 !== '변화없음' ? '[' + r.판정 + ']' : '';
    const st = r.상태 === '보수완료' ? '(보수완료)' : r.상태 === '삭제' ? '(삭제)' : '';
    return [r.사진번호 ? '#' + r.사진번호 : '', r.손상종류 || '', sz.join(' '), tag, st].filter(Boolean).join(' ');
  }
  // 다음 번호: 같은 과업·시설물의 숫자 번호 중 가장 큰 값 + 1 (현장 어플과 같은 규칙)
  function nextNo(records, job, fac) {
    let m = 0; for (const r of records) if ((r.과업 || '') === (job || '') && r.구조물명 === fac && /^\d+$/.test(String(r.사진번호))) m = Math.max(m, +r.사진번호);
    return String(m + 1);
  }
  // 도면번호 순 정렬(숫자 섞인 번호를 자연 순서로)
  const byNo = (a, b) => String(a.도면번호 || '').localeCompare(String(b.도면번호 || ''), 'ko', { numeric: true }) || (a.id - b.id);
  // 도형 가운데(글자 놓을 자리)
  const anchor = (s) => { const p = s.pts; if (s.t === 'pt' || p.length === 1) return p[0]; if (s.t === 'ln') return p[Math.floor((p.length - 1) / 2)]; const c = p.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]); return [c[0] / p.length, c[1] / p.length]; };
  const FIXED = '#c026d3'; // 보수완료 표시색(보라)
  const api = { FIXED, dist, polyLen, polyArea, scaleOf, measure, LEGEND, colorOf, shapeOf, label, nextNo, byNo, anchor };
  root.SurveyGeom = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
