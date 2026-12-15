// 드론 촬영 계획(사진 수·배터리)과 사진 이름 붙이기 계산 (브라우저와 node 모두에서 사용)
// 기준값(목표 해상도·중복률·배터리 시간 등)은 공식 근거가 없어 사용자가 넣는 값으로만 계산합니다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.DronePlan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = (v) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(',', '.').trim());
    return Number.isFinite(n) ? n : null;
  };
  const pos = (v) => { const n = num(v); return n !== null && n > 0 ? n : null; };

  // 카메라: sensorW·sensorH(mm), focal(mm), imgW·imgH(px). 거리 d(m).
  // 지상 표본 거리(1픽셀이 덮는 크기, mm/px) = 센서 가로 × 거리 / (초점거리 × 사진 가로 픽셀)
  function gsd(cam, d) {
    const sw = pos(cam.sensorW), f = pos(cam.focal), iw = pos(cam.imgW), dd = pos(d);
    if (!sw || !f || !iw || !dd) return null;
    return (sw * dd * 1000) / (f * iw);
  }
  // 원하는 1픽셀 크기(mm/px)에서 거리(m)
  function distFor(cam, g) {
    const sw = pos(cam.sensorW), f = pos(cam.focal), iw = pos(cam.imgW), gg = pos(g);
    if (!sw || !f || !iw || !gg) return null;
    return (gg * f * iw) / (sw * 1000);
  }
  // 사진 한 장이 덮는 크기(m): 가로 = 센서 가로 × 거리 / 초점거리
  function footprint(cam, d) {
    const sw = pos(cam.sensorW), sh = pos(cam.sensorH), f = pos(cam.focal), dd = pos(d);
    if (!sw || !sh || !f || !dd) return null;
    return { w: (sw * dd) / f, h: (sh * dd) / f };
  }
  // 한 방향으로 길이 L을 덮는 장수: 첫 장 + 나머지 길이 / 간격
  const countAlong = (L, cover, step) => (L <= cover ? 1 : Math.ceil((L - cover) / step - 1e-9) + 1);

  // inp: { cam, mode:'dist'|'gsd', dist, gsd, front(%), side(%), secPerPhoto, batMin, surfaces:[{name,len,band,count}] }
  function plan(inp) {
    const need = [], warn = [];
    const cam = inp.cam || {};
    ['sensorW', 'sensorH', 'focal', 'imgW', 'imgH'].forEach((k) => { if (!pos(cam[k])) need.push(LBL[k]); });
    let d = null;
    if (inp.mode === 'gsd') { if (!pos(inp.gsd)) need.push('원하는 1픽셀 크기'); else d = distFor(cam, inp.gsd); }
    else { if (!pos(inp.dist)) need.push('촬영 거리'); else d = pos(inp.dist); }
    const front = num(inp.front), side = num(inp.side);
    if (front === null) need.push('진행 방향 중복률'); if (side === null) need.push('옆줄 중복률');
    if ((front !== null && (front < 0 || front >= 100)) || (side !== null && (side < 0 || side >= 100))) warn.push('중복률은 0 이상 100 미만으로 넣으세요.');
    const g = d ? gsd(cam, d) : null, fp = d ? footprint(cam, d) : null;
    const out = { dist: d, gsd: g, fp, need, warn, rows: [], total: null, minutes: null, batteries: null };
    if (!fp || front === null || side === null || warn.length) return out;
    // 사진 가로를 비행 방향(부재 길이 방향)에 둔다고 봅니다.
    const stepA = fp.w * (1 - front / 100), stepB = fp.h * (1 - side / 100);
    out.stepA = stepA; out.stepB = stepB;
    let total = 0, anyRow = false;
    (inp.surfaces || []).forEach((s, i) => {
      const L = pos(s.len), B = pos(s.band), n = s.count === '' || s.count === undefined ? 1 : num(s.count);
      if (!L || !B || n === null || n < 0 || !Number.isInteger(n)) { out.rows.push({ i, name: s.name, ok: false }); return; }
      const per = countAlong(L, fp.w, stepA), lines = countAlong(B, fp.h, stepB), photos = per * lines * n;
      out.rows.push({ i, name: s.name, ok: true, per, lines, n, photos });
      total += photos; anyRow = true;
    });
    if (!anyRow) { need.push('촬영 면(길이·폭)'); return out; }
    out.total = total;
    const sp = pos(inp.secPerPhoto), bm = pos(inp.batMin);
    if (sp) out.minutes = (total * sp) / 60; else need.push('사진 한 장당 걸리는 시간');
    if (sp && bm) out.batteries = Math.ceil(out.minutes / bm - 1e-9); else if (!bm) need.push('배터리 1개로 촬영할 수 있는 시간');
    return out;
  }
  const LBL = { sensorW: '센서 가로', sensorH: '센서 세로', focal: '초점거리', imgW: '사진 가로 픽셀', imgH: '사진 세로 픽셀' };

  // 교량 제원으로 촬영 면 줄 만들기(사용자가 고쳐 씀). 하부구조 수 = 경간 수 + 1(교대 2 + 교각).
  function bridgeRows(b) {
    const L = pos(b.length), W = pos(b.width), H = pos(b.depth), sp = pos(b.spans), sh = pos(b.subH), sw = pos(b.subW);
    const rows = [];
    if (L && W) rows.push({ name: '상부 하면', len: String(L), band: String(W), count: '1' });
    if (L && H) rows.push({ name: '상부 측면(좌·우)', len: String(L), band: String(H), count: '2' });
    if (sp && sh && sw && Number.isInteger(sp)) rows.push({ name: '하부구조 전면', len: String(sw), band: String(sh), count: String(sp + 1) });
    return rows;
  }

  // ---- 사진 이름 ----
  // 공통편 7.3.1: 파일명에 외관조사망도 도면번호를 기입, 형식 jpg·bmp·gif·tiff(사진)·wmv·avi(동영상), 1개 50MB 이하
  const IMG = ['jpg', 'jpeg', 'bmp', 'gif', 'tif', 'tiff'], VID = ['wmv', 'avi'];
  const MAXB = 50 * 1024 * 1024;
  const BAD = /[\\/:*?"<>|\s]+/g;
  const clean = (s) => String(s || '').trim().replace(BAD, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const extOf = (n) => { const m = /\.([^.]+)$/.exec(String(n || '')); return m ? m[1].toLowerCase() : ''; };
  const pad3 = (n) => String(n).padStart(3, '0');
  // g: { sheet(도면번호), span(경간), member(부재), start(시작 번호) }, files: [{name,size}]
  function names(g, files) {
    const need = [];
    const sheet = clean(g.sheet), span = clean(g.span), member = clean(g.member);
    if (!sheet) need.push('외관조사망도 도면번호');
    if (!span) need.push('경간'); if (!member) need.push('부재');
    let start = num(g.start); if (start === null || start < 1 || !Number.isInteger(start)) start = 1;
    const list = (files || []).map((f, i) => {
      const ext = extOf(f.name), issues = [];
      if (!IMG.includes(ext) && !VID.includes(ext)) issues.push('지침의 파일 형식(jpg·bmp·gif·tiff·wmv·avi)이 아님');
      if (num(f.size) !== null && f.size > MAXB) issues.push('50MB 초과');
      const base = [sheet, span, member, pad3(start + i)].filter(Boolean).join('_');
      return { from: f.name, to: need.length ? '' : base + '.' + (ext === 'jpeg' ? 'jpg' : ext === 'tif' ? 'tiff' : ext), ext, issues };
    });
    const seen = new Set(), dup = [];
    list.forEach((x) => { if (x.to && seen.has(x.to.toLowerCase())) dup.push(x.to); seen.add(x.to.toLowerCase()); });
    return { need, list, dup };
  }
  // 망도 연결표(CSV): rows = [{sheet, span, member, no, to, from}]
  const q = (s) => '"' + String(s === null || s === undefined ? '' : s).replace(/"/g, '""') + '"';
  function csv(rows) {
    const head = ['외관조사망도 도면번호', '경간', '부재', '번호', '새 파일 이름', '원래 파일 이름'];
    const lines = (rows || []).map((x) => [x.sheet, x.span, x.member, pad3(x.no), x.to, x.from].map(q).join(','));
    return '\ufeff' + [head.map(q).join(',')].concat(lines).join('\r\n') + '\r\n';
  }
  // 윈도우 이름 바꾸기 파일(.bat): 사진 폴더에 넣고 더블클릭. 같은 이름이 이미 있으면 건너뜀.
  function bat(r) {
    const esc = (s) => String(s).replace(/%/g, '%%').replace(/"/g, '');
    const body = r.list.filter((x) => x.to && x.to !== x.from).map((x) => `if exist "${esc(x.from)}" if not exist "${esc(x.to)}" ren "${esc(x.from)}" "${esc(x.to)}"`);
    return ['@echo off', 'chcp 65001 >nul', 'cd /d "%~dp0"', 'rem 안전진단 작업대 드론 촬영: 사진 이름 바꾸기', ...body, 'echo 끝났습니다. 이름이 이미 있는 파일은 건너뛰었습니다.', 'pause', ''].join('\r\n');
  }
  return { num, gsd, distFor, footprint, countAlong, plan, bridgeRows, names, csv, bat, clean, extOf, MAXB };
});
