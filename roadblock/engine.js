// 도로차단계획 계산 엔진: 국토교통부 「도로 공사장 교통관리지침」 표(rules/guideline.json)로
// 주의구간·완화구간(테이퍼)·완충구간·작업구간·종결구간 길이와 도류화시설(콘) 위치를 계산한다.
// 브라우저와 node 모두에서 쓴다. 표에 없는 값은 만들어 내지 않고 missing/assumptions에 적는다.
(function (root) {
  'use strict';
  const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(v); return isFinite(n) ? n : null; };
  const keysOf = (t) => Object.keys(t).map(Number).sort((a, b) => a - b);
  // 내림차순 [[최소속도, 값], …]에서 제한속도에 해당하는 행
  const rowDesc = (rows, v) => { for (const r of rows) if (v >= r[0]) return r; return rows[rows.length - 1]; };
  // 표에 나열된 속도 중 제한속도 이상인 가장 작은 행(없으면 가장 큰 행)
  function pickUp(table, v) {
    const ks = keysOf(table); let k = ks.find((x) => x >= v); let over = false;
    if (k === undefined) { k = ks[ks.length - 1]; over = v > k; }
    return { key: k, val: table[String(k)], exact: k === v, over };
  }
  const WIDTHS = [3.0, 3.25, 3.5];

  function taperLen(tbl, speed, laneW, assume) {
    const p = pickUp(tbl, speed);
    if (!p.exact) assume.push(`제한속도 ${speed} km/h는 표에 없어 ${p.key} km/h 행을 적용했습니다(안전 쪽).`);
    if (p.over) assume.push(`제한속도 ${speed} km/h가 표 범위(최대 ${p.key} km/h)를 넘습니다. 표 최대 행을 적용했으니 지침 원문을 확인하세요.`);
    let w = WIDTHS.find((x) => x >= laneW); if (w === undefined) w = 3.5;
    if (laneW < 3.0) assume.push(`차로 폭 ${laneW} m는 표 최소(3.0 m) 미만이라 3.0 m 열을 적용했습니다.`);
    const wk = { 3: '3.0', 3.25: '3.25', 3.5: '3.5' }[w];
    let cell = p.val[wk];
    if (cell === undefined) { // 고속 행은 3.5 m 열만 있다
      cell = p.val['3.5']; assume.push(`${p.key} km/h 행에는 3.5 m 열만 있어 그 값을 적용했습니다.`);
    }
    return cell;
  }

  // 주의구간 교통안전표지 배치: 지침 3.2.1 나(p.17~18)와 표 3.3(p.19), 그림 3.2·3.3(p.20)
  // d는 완화구간 시점(=주의구간 끝)에서 전방으로 잰 거리, s는 주의구간 시점에서 잰 위치
  function signPlan(G, area, speed, C, inGap, assume) {
    const SG = G.signs;
    const tGap = rowDesc(SG.gap[area], speed)[1];
    let gap = tGap;
    if (inGap > 0 && inGap !== tGap) { gap = inGap; assume.push(`표지 간격은 입력값 ${inGap} m를 썼습니다. 지침 표 3.3 값은 ${tGap} m입니다.`); }
    if (area === 'expressway' && speed < 80) assume.push(`제한속도 ${speed} km/h는 표 3.3 고속국도 행(80~110 km/h)에 없어 300 m를 적용했습니다.`);
    const fin = rowDesc(SG.final[area], speed)[1];
    const firsts = area === 'expressway' ? SG.first.expressway.filter((d) => d <= C) : [C];
    const list = [];
    const at = (d, name) => list.push({ d, s: Math.round((C - d) * 100) / 100, name });
    firsts.forEach((d) => at(d, '‘도로공사중’ 주의표지'));
    const d0 = Math.min(...firsts);
    const rep = [d0 - gap, d0 - 2 * gap];
    rep.forEach((d) => at(d, '공사구간 전용 주의표지'));
    if (rep[1] - fin < 1) assume.push(`전용 주의표지 두 번째 위치(전방 ${rep[1]} m)가 마지막 표지(전방 ${fin} m)와 겹치거나 앞서지 않습니다. 지침 3.2.1 다(주의구간 기준 적용이 어려운 경우)를 확인하세요.`);
    at(fin, '‘차로없어짐’ 주의표지(또는 전용 주의표지)');
    list.sort((a, b) => b.d - a.d);
    const reg = area === 'expressway'
      ? { count: 2, text: '규제표지(제한속도 등)는 전용 주의표지 후방 100 m에 1개씩 둡니다(그림 3.2).' }
      : { count: 2, text: '규제표지(제한속도 등)는 전용 주의표지 후방 20~100 m 범위에 1개씩 둡니다(위치는 현장 판단, 그림 3.3).' };
    return { gap, tableGap: tGap, final: fin, list, reg, basis: SG.table };
  }

  // 단시간·이동 공사의 작업보호자동차와 충돌 안전거리: 지침 3.3(p.29~31), 표 3.8~3.10
  function guardPlan(G, workType, road, area, speed, gap) {
    if (workType === 'fixed') return null;
    if (workType === 'short') {
      const row = (road === 'expressway' || speed >= 80) ? G.short.rows[0] : speed >= 60 ? G.short.rows[1] : G.short.rows[2];
      const cr = rowDesc(G.crash.fixed.rows, speed)[1];
      return { type: 'short', protect: row.protect, sign: row.sign, crash: cr, crashBasis: G.crash.fixed.table, basis: G.short.table, def: G.short.def, noProtect: G.short.noProtect, signGap: gap };
    }
    const cr = rowDesc(G.crash.mobile.rows, speed)[1];
    return { type: 'mobile', protect: road === 'expressway' ? G.mobile.protect.expressway : G.mobile.protect.general, crash: cr, crashBasis: G.crash.mobile.table, basis: G.mobile.table, note: G.mobile.note, signGap: gap };
  }

  function compute(inp, G) {
    const notes = [], assume = [], missing = [];
    const speed = num(inp.speed), lanes = num(inp.lanes), laneW = num(inp.laneW) || 3.5;
    const workLen = num(inp.workLen), signGap = num(inp.signGap);
    const closure = inp.closure; // shoulder | lane1 | lane2 | full
    const road = inp.road; // expressway | national | local | city
    if (!(speed > 0)) missing.push('제한속도');
    if (!(lanes >= 1)) missing.push('편도 차로 수');
    if (workLen === null || workLen < 0) missing.push('점검 작업구간 길이');
    if (closure === 'lane2' && lanes < 2) missing.push('2차로 차단은 편도 차로 수가 2 이상이어야 합니다');
    if (missing.length) return { ok: false, missing, notes, assumptions: assume };

    const area = road === 'expressway' ? 'expressway' : (inp.area === 'urban' ? 'urban' : 'rural');
    const C = rowDesc(G.caution[area], speed)[1];
    if (area === 'rural' && speed < 60) assume.push(G.caution.assumed);
    const r = { C, area, speed, lanes, laneW, workLen, closure, road };
    const workType = ['short', 'mobile'].includes(inp.workType) ? inp.workType : 'fixed';
    r.workType = workType;
    r.signPlan = signPlan(G, area, speed, C, signGap, assume);
    r.guard = guardPlan(G, workType, road, area, speed, r.signPlan.gap);

    // 형상: y는 중앙분리대(또는 중앙선) 쪽 0에서 갓길 쪽으로 증가
    const S = 2.0; // 도식용 갓길 폭
    const Wd = lanes * laneW;
    r.geom = { lanes, laneW, Wd, S };
    if (closure === 'full') {
      r.T = 0; r.B = 0; r.W = workLen; r.Tm = 0; r.total = C + workLen;
      r.segments = [{ id: 'caution', name: '주의구간', from: 0, to: C, basis: G.caution.table }, { id: 'work', name: '차단구간', from: C, to: C + workLen, basis: '입력값' }];
      r.items = [];
      notes.push('전면 차단은 테이퍼로 처리하지 않고 정지·우회를 계획해야 합니다. 우회로와 교통통제 방식은 경찰서·관리청과 협의한 내용으로 직접 정하세요(이 프로그램은 길이·시설 수를 계산하지 않습니다).');
      r.items = r.signPlan.list.map((x) => ({ k: 'sign', s: x.s, y: Wd + S + 1, name: x.name }));
      r.counts = { cone: null, sign: r.signPlan.list.length, reg: r.signPlan.reg.count };
      r.notes = notes; r.assumptions = assume; r.missing = missing; r.ok = true; return r;
    }

    const ttable = closure === 'shoulder' ? G.taper.shoulder : G.taper.merge;
    const T = taperLen(ttable, speed, laneW, assume);
    const B = rowDesc(G.buffer.rows, speed)[1];
    const tsp = rowDesc(G.transition.rows, speed)[1];
    const wsp = pickUp(G.work.rows, speed);
    if (!wsp.exact) assume.push(`작업구간 콘 간격은 ${speed} km/h가 표에 없어 ${wsp.key} km/h 행(${wsp.val} m)을 적용했습니다.`);
    const termPer = road === 'expressway' ? G.termination.expressway : G.termination.general;
    const Tm = termPer * 1;
    assume.push(closure === 'shoulder' ? '갓길 차단의 종결구간은 차로 1개분 값을 적용했습니다(추정).' : '종결구간은 닫힌 차로 1개분 값을 적용했습니다.');
    assume.push('종결구간 콘 간격은 완화구간 표(표 3.5)를 준용했습니다(추정).');
    if (closure === 'lane2' && lanes >= 3) assume.push('3차로 이상에서 2차로를 닫을 때 통행은 안쪽(1차로)으로 합류하는 것으로 가정했습니다.');
    if (lanes === 1) notes.push('편도 1차로 도로의 차로 차단은 양방향 교대통행(신호수 등)이 필요합니다. 이 프로그램은 교대통행 방식을 계산하지 않습니다.');

    // 닫히는 영역과 콘 선의 시작(far)·끝(near) 위치
    let a, b, near, far;
    if (closure === 'shoulder') { a = Wd; b = Wd + S; near = a; far = b; }
    else if (closure === 'lane1') { a = 0; b = laneW; near = b; far = a; }
    else { a = laneW; b = 2 * laneW; near = a; far = b; }
    r.geom.closed = { a, b, near, far };

    const s0 = C, s1 = C + T, s2 = s1 + B + workLen, s3 = s2 + Tm;
    r.T = T; r.B = B; r.W = workLen; r.Tm = Tm; r.total = s3;
    r.spacing = { transition: tsp, work: wsp.val };
    r.segments = [
      { id: 'caution', name: '주의구간', from: 0, to: s0, basis: G.caution.table },
      { id: 'taper', name: '완화구간(테이퍼)', from: s0, to: s1, basis: G.taper.table },
      { id: 'buffer', name: '완충구간', from: s1, to: s1 + B, basis: G.buffer.table },
      { id: 'work', name: '작업구간(점검)', from: s1 + B, to: s2, basis: '입력값' },
      { id: 'term', name: '종결구간', from: s2, to: s3, basis: G.termination.table }
    ];
    const items = [];
    const lerp = (s, sa, sb, ya, yb) => ya + (yb - ya) * ((s - sa) / (sb - sa));
    const nT = Math.ceil(T / tsp);
    for (let i = 0; i <= nT; i++) { const s = Math.min(s0 + i * tsp, s1); items.push({ k: 'taper', s, y: lerp(s, s0, s1, far, near) }); }
    const nW = Math.ceil((B + workLen) / wsp.val);
    for (let i = 1; i <= nW; i++) { const s = Math.min(s1 + i * wsp.val, s2); items.push({ k: 'work', s, y: near }); }
    const nM = Math.ceil(Tm / tsp);
    for (let i = 1; i <= nM; i++) { const s = Math.min(s2 + i * tsp, s3); items.push({ k: 'term', s, y: lerp(s, s2, s3, near, far) }); }
    const signs = r.signPlan.list.map((x) => ({ k: 'sign', s: x.s, y: Wd + S + 1, name: x.name }));
    items.push(...signs);
    r.items = items;
    const cnt = (k) => items.filter((x) => x.k === k).length;
    r.counts = { coneTaper: cnt('taper'), coneWork: cnt('work'), coneTerm: cnt('term'), cone: cnt('taper') + cnt('work') + cnt('term'), sign: signs.length, reg: r.signPlan.reg.count };
    if (inp.night) notes.push('야간 작업: 회전경광등 등 야간 안전시설은 경찰 지침 별표 1 예시에 있으나 기준을 확인하지 못해 개수를 계산하지 않았습니다.');
    r.notes = notes; r.assumptions = assume; r.missing = missing; r.ok = true;
    return r;
  }

  // 위에서 내려다본 도식(SVG 문자열). 진행방향은 왼쪽 → 오른쪽.
  function svg(r, from, to, W, H) {
    if (!r || !r.ok || !r.geom) return '';
    const g = r.geom, padL = 8, padR = 8, padT = 14, padB = 18;
    const wM = to - from, hM = g.Wd + g.S + 2.5;
    const sx = (W - padL - padR) / wM, sy = Math.min((H - padT - padB) / hM, sx * 6);
    H = Math.min(H, Math.ceil(padT + hM * sy + padB + 6)); // 길이가 길어 납작해지면 아래 빈칸을 줄인다
    const X = (s) => padL + (s - from) * sx, Y = (y) => padT + y * sy;
    const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="차단 구간 도식" font-family="sans-serif">`;
    o += `<rect width="${W}" height="${H}" fill="#fff"/>`;
    o += `<rect x="${X(from)}" y="${Y(0)}" width="${(to - from) * sx}" height="${g.Wd * sy}" fill="#e9edf2"/>`;
    o += `<rect x="${X(from)}" y="${Y(g.Wd)}" width="${(to - from) * sx}" height="${g.S * sy}" fill="#f6f1e4"/>`;
    for (let i = 1; i < g.lanes; i++) o += `<line x1="${X(from)}" x2="${X(to)}" y1="${Y(i * g.laneW)}" y2="${Y(i * g.laneW)}" stroke="#8a95a3" stroke-dasharray="6 5"/>`;
    const colors = { caution: '#fff2cc', taper: '#ffd9b3', buffer: '#ffe6e6', work: '#f4b6b6', term: '#ffe0cc' };
    (r.segments || []).forEach((sg) => {
      const x1 = Math.max(sg.from, from), x2 = Math.min(sg.to, to);
      if (x2 <= x1) return;
      o += `<rect x="${X(x1)}" y="${padT - 11}" width="${(x2 - x1) * sx}" height="8" fill="${colors[sg.id] || '#eee'}" stroke="#8a95a3" stroke-width=".5"/>`;
      if ((x2 - x1) * sx > 46) o += `<text x="${X(x1) + 2}" y="${padT - 4.5}" font-size="6.5" fill="#18222d">${e(sg.name)}</text>`;
    });
    if (g.closed) o += `<rect x="${X(Math.max(r.C + r.T, from))}" y="${Y(g.closed.a)}" width="${Math.max(0, (Math.min(r.total - r.Tm, to) - Math.max(r.C + r.T, from)) * sx)}" height="${(g.closed.b - g.closed.a) * sy}" fill="#f4b6b6" fill-opacity=".55"/>`;
    (r.items || []).forEach((it) => {
      if (it.s < from || it.s > to) return;
      if (it.k === 'sign') o += `<rect x="${X(it.s) - 3}" y="${Y(it.y) - 3}" width="6" height="6" fill="#1d5b88"/>`;
      else o += `<circle cx="${X(it.s)}" cy="${Y(it.y)}" r="${Math.max(1.4, Math.min(3.2, sx * 0.9))}" fill="#e8590c"/>`;
    });
    // 눈금: 글자끼리 겹치지 않게 칸 폭에 맞춰 간격을 고르고, 오른쪽 '진행방향' 글자 자리는 비운다.
    const step = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((x) => x * sx >= 38) || 10000; const st0 = Math.ceil(from / step) * step;
    const label = (s) => (step >= 1000 ? s / 1000 + 'km' : s + 'm');
    for (let s = st0; s <= to; s += step) {
      o += `<line x1="${X(s)}" x2="${X(s)}" y1="${H - padB + 1}" y2="${H - padB + 5}" stroke="#5a6775"/>`;
      if (X(s) < W - 52 && X(s) > 10) o += `<text x="${X(s)}" y="${H - 3}" font-size="7" text-anchor="middle" fill="#5a6775">${label(s)}</text>`;
    }
    o += `<text x="${W - 6}" y="${H - 3}" font-size="7" text-anchor="end" fill="#5a6775">→ 진행방향</text></svg>`;
    return o;
  }

  // 시작부 확대 범위: 주의구간 끝 20 m 앞부터 테이퍼·완충구간을 지나 작업구간 앞부분까지.
  // 작업구간이 길면 전체를 한 칸에 넣을 때 그림이 납작해지므로, 시안 비교용 그림은 이 범위만 그린다.
  function startView(r) {
    const from = Math.max(0, r.C - 20);
    if (r.total - from <= 400) return [from, r.total];
    const to = Math.min(r.total, r.C + (r.T || 0) + (r.B || 0) + Math.max(80, 0.2 * ((r.T || 0) + (r.B || 0))));
    return [from, to];
  }
  // 끝부분 확대 범위: 작업구간 끝 앞쪽부터 종결구간 끝까지.
  function endView(r) {
    const to = r.total, from = Math.max(0, to - (r.Tm || 0) - Math.max(80, 0.2 * (r.Tm || 0)));
    return [from, to];
  }

  const api = { compute, svg, startView, endView, pickUp, rowDesc, signPlan, guardPlan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RB = api;
})(typeof self !== 'undefined' ? self : this);
