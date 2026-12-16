// 지도에서 찍은 작업구간 시작점 A·끝점 B를 실제 도로선에 맞춰, 차단 구간과 표지 위치를 도로를 따라 놓는다.
// 도로선은 OpenStreetMap(Overpass, 키 없음)에서 받는다. 받지 못하면 A→B 직선을 늘려 쓴다(화면에 표시).
// 차로 수·제한속도도 OpenStreetMap 태그에서 읽지만, 국내 자료는 비거나 틀릴 수 있어 '확인 필요'로만 제안한다.
// 브라우저와 node 모두에서 쓴다(계산만, 화면 없음).
(function (root) {
  'use strict';
  const R = 6371008.8, D2R = Math.PI / 180;
  // 기준점 둘레의 평면 좌표(m). 수 km 안에서는 오차가 무시할 만하다.
  function proj(lat0, lon0) {
    const kx = Math.cos(lat0 * D2R) * R * D2R, ky = R * D2R;
    return { fw: (la, lo) => [(lo - lon0) * kx, (la - lat0) * ky], bw: (x, y) => [lat0 + y / ky, lon0 + x / kx] };
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const hdg = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]); // 북=0, 동=+π/2
  const turn = (h1, h2) => { let d = Math.abs(h1 - h2) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };

  // 큰길 위주로 받는다(주거지 골목·주차장 통로 제외).
  const HW = 'motorway|trunk|primary|secondary|tertiary|unclassified|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|road|residential';
  function query(lat, lon, radius) {
    return `[out:json][timeout:25];way(around:${Math.round(radius)},${lat.toFixed(6)},${lon.toFixed(6)})[highway~"^(${HW})$"];out body geom;`;
  }
  // A·B를 지나는 직선을 위·아래로 늘린 띠 안의 도로만 받는다(원으로 받는 것보다 자료가 훨씬 적어 빠르다).
  function corridor(a, b, back, fwd, radius) {
    const P = proj(a[0], a[1]); const pa = P.fw(a[0], a[1]), pb = P.fw(b[0], b[1]);
    const h = hdg(pa, pb); const sx = Math.sin(h), sy = Math.cos(h);
    const p1 = P.bw(pa[0] - sx * back, pa[1] - sy * back), p2 = P.bw(pb[0] + sx * fwd, pb[1] + sy * fwd);
    const c = [p1, a, b, p2].map((q) => `${q[0].toFixed(6)},${q[1].toFixed(6)}`).join(',');
    return `[out:json][timeout:20];way(around:${Math.round(radius)},${c})[highway~"^(${HW})$"];out body geom;`;
  }
  // 한 점에서 방위각(도) 방향으로 len m 늘린 띠(모자란 끝을 더 받을 때)
  function ahead(at, deg, len, radius) {
    const P = proj(at[0], at[1]), h = deg * Math.PI / 180;
    const q = P.bw(Math.sin(h) * len, Math.cos(h) * len);
    return `[out:json][timeout:20];way(around:${Math.round(radius)},${at[0].toFixed(6)},${at[1].toFixed(6)},${q[0].toFixed(6)},${q[1].toFixed(6)})[highway~"^(${HW})$"];out body geom;`;
  }
  // 도로 하나를 가리키는 이름(노선번호 > 도로명 > 길 번호)
  const KO = { motorway: '고속도로', trunk: '주간선도로', primary: '주요 도로', secondary: '보조 도로', tertiary: '일반 도로', unclassified: '소로', residential: '동네 길', road: '도로' };
  function roadKey(t, id) { return t.ref ? 'ref:' + t.ref : t.name ? 'name:' + t.name : 'way:' + id; }
  function roadLabel(t) {
    const hw = KO[(t.highway || '').replace('_link', '')] || '도로';
    return [t.name || '', t.ref ? '노선 ' + t.ref : '', !t.name && !t.ref ? hw + '(이름 없음)' : ''].filter(Boolean).join(' · ');
  }
  function onewayOf(t) {
    const o = (t.oneway || '').toLowerCase();
    if (o === '-1' || o === 'reverse') return -1;
    if (o === 'yes' || o === 'true' || o === '1') return 1;
    if (o === 'no') return 0;
    if (t.highway === 'motorway' || t.junction === 'roundabout') return 1;
    return 0;
  }
  // Overpass 결과 → 방향 그래프. 노드 id → 평면좌표, 간선 id → {to, len, way, fwd}
  function build(osm, P) {
    const pos = {}, out = {}, inn = {}, ways = [], segs = [];
    const add = (u, v, w, fwd) => { const len = dist(pos[u], pos[v]); (out[u] = out[u] || []).push({ to: v, len, way: w, fwd }); (inn[v] = inn[v] || []).push({ to: u, len, way: w, fwd }); };
    (osm.elements || []).forEach((e) => {
      if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) return;
      // 노드 번호가 없으면(서버 출력 방식에 따라) 좌표로 이름을 붙여 같은 점끼리 잇는다
      if (!e.nodes || e.nodes.length !== e.geometry.length) e = Object.assign({}, e, { nodes: e.geometry.map((g) => 'g' + g.lat.toFixed(7) + ',' + g.lon.toFixed(7)) });
      const w = ways.length; const t = e.tags || {}; ways.push({ id: e.id, tags: t, ow: onewayOf(t), key: roadKey(t, e.id), label: roadLabel(t) });
      e.nodes.forEach((n, i) => { if (!pos[n]) pos[n] = P.fw(e.geometry[i].lat, e.geometry[i].lon); });
      for (let i = 0; i + 1 < e.nodes.length; i++) {
        const u = e.nodes[i], v = e.nodes[i + 1]; if (u === v) continue;
        const ow = ways[w].ow;
        if (ow >= 0) add(u, v, w, true);
        if (ow <= 0) add(v, u, w, false);
        segs.push({ u, v, w });
      }
    });
    return { pos, out, inn, ways, segs };
  }
  // 점 p에서 가까운 선분 후보(가까운 순)
  function nearSegs(G, p, max, k) {
    const res = [];
    G.segs.forEach((s) => {
      const a = G.pos[s.u], b = G.pos[s.v]; const dx = b[0] - a[0], dy = b[1] - a[1]; const L2 = dx * dx + dy * dy || 1;
      let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2; t = Math.max(0, Math.min(1, t));
      const q = [a[0] + t * dx, a[1] + t * dy]; const d = dist(p, q);
      if (d <= max) res.push({ s, t, q, d });
    });
    res.sort((x, y) => x.d - y.d);
    return res.slice(0, k);
  }
  // 선분 위 가상 노드의 간선(그 길의 일방통행 방향을 따른다)
  function virt(G, id, c) {
    const { u, v, w } = c.s; const ow = G.ways[w].ow; const L = dist(G.pos[u], G.pos[v]);
    const o = [], i = [];
    if (ow >= 0) { o.push({ to: v, len: (1 - c.t) * L, way: w, fwd: true }); i.push({ to: u, len: c.t * L, way: w, fwd: true }); }
    if (ow <= 0) { o.push({ to: u, len: c.t * L, way: w, fwd: false }); i.push({ to: v, len: (1 - c.t) * L, way: w, fwd: false }); }
    return { id, p: c.q, out: o, inn: i, c };
  }
  // A에서 B까지 가장 짧은 길(방향 지킴). 같은 선분 위면 바로 잇는다.
  function shortest(G, A, B) {
    if (A.c.s === B.c.s) {
      const ow = G.ways[A.c.s.w].ow; const fwd = B.c.t >= A.c.t;
      if ((fwd && ow >= 0) || (!fwd && ow <= 0)) return { len: dist(A.p, B.p), nodes: ['A', 'B'], edges: [{ way: A.c.s.w, fwd }] };
    }
    const posOf = (n) => (n === 'A' ? A.p : n === 'B' ? B.p : G.pos[n]);
    const outOf = (n) => {
      if (n === 'A') return A.out;
      const base = G.out[n] || []; const extra = B.inn.filter((e) => e.to === n).map((e) => ({ to: 'B', len: e.len, way: e.way, fwd: e.fwd }));
      return extra.length ? base.concat(extra) : base;
    };
    const dd = { A: 0 }, prev = {}, done = new Set(); const q = [['A', 0]];
    while (q.length) {
      let bi = 0; for (let i = 1; i < q.length; i++) if (q[i][1] < q[bi][1]) bi = i;
      const [n, dn] = q.splice(bi, 1)[0]; if (done.has(n)) continue; done.add(n);
      if (n === 'B') break;
      if (dn > 20000) break;
      outOf(n).forEach((e) => { const nd = dn + e.len; if (dd[e.to] === undefined || nd < dd[e.to]) { dd[e.to] = nd; prev[e.to] = { n, e }; q.push([e.to, nd]); } });
    }
    if (dd.B === undefined) return null;
    const nodes = ['B'], edges = []; let c = 'B';
    while (c !== 'A') { const p = prev[c]; edges.unshift({ way: p.e.way, fwd: p.e.fwd }); nodes.unshift(p.n); c = p.n; }
    void posOf;
    return { len: dd.B, nodes, edges };
  }
  // 한쪽으로 도로를 따라 L m까지 걸어간다(갈림길에서는 가장 덜 꺾이는 길, 같은 이름·노선번호 우선).
  function walk(G, start, startHead, way0, L, back) {
    const pts = []; let cur = start, h = startHead, w = way0, acc = 0; const seen = new Set([cur.id]);
    const name = (wi) => { const t = G.ways[wi].tags; return t.ref || t.name || ''; };
    const nm0 = name(way0);
    while (acc < L) {
      const cand = back ? (cur.id === 'A' || cur.id === 'B' ? cur.inn : (G.inn[cur.id] || [])) : (cur.id === 'A' || cur.id === 'B' ? cur.out : (G.out[cur.id] || []));
      let best = null, bs = Infinity;
      cand.forEach((e) => {
        if (seen.has(e.to) || !G.pos[e.to]) return;
        const p = G.pos[e.to]; const eh = back ? hdg(p, cur.p) : hdg(cur.p, p);
        const a = turn(eh, h); if (a > 1.75) return; // 100° 넘게 꺾이면 다른 길
        const sc = a + (nm0 && name(e.way) !== nm0 ? 0.5 : 0) + (e.way !== w ? 0.05 : 0);
        if (sc < bs) { bs = sc; best = e; }
      });
      if (!best) break;
      const p = G.pos[best.to]; const step = dist(cur.p, p);
      h = back ? hdg(p, cur.p) : hdg(cur.p, p); w = best.way; seen.add(best.to);
      pts.push(p); acc += step; cur = { id: best.to, p };
    }
    return { pts, len: acc };
  }

  // 결과: 진행 방향(A→B)을 따른 한 줄 선. at(d)는 A에서 진행 방향으로 d m(뒤쪽은 음수) 떨어진 점.
  function lineOf(points, sA) {
    const cum = [0]; for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + dist(points[i - 1], points[i]));
    const total = cum[cum.length - 1];
    function at(d) {
      let s = sA + d; let i;
      if (s <= 0) { const h = hdg(points[0], points[1]); return { p: [points[0][0] + Math.sin(h) * s, points[0][1] + Math.cos(h) * s], h, ext: s < -0.5 }; }
      if (s >= total) { const n = points.length; const h = hdg(points[n - 2], points[n - 1]); const e = s - total; return { p: [points[n - 1][0] + Math.sin(h) * e, points[n - 1][1] + Math.cos(h) * e], h, ext: e > 0.5 }; }
      for (i = 1; i < cum.length && cum[i] < s; i++);
      const f = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
      const a = points[i - 1], b = points[i];
      return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], h: hdg(a, b), ext: false };
    }
    return { at, total, sA, cum, points };
  }

  // 차로 수·제한속도 읽기(A→B 사이 길에서). 양방향 길은 lanes:forward/backward, 없으면 lanes÷2.
  function roadInfo(G, edges) {
    const out = { lanes: null, speed: null, ref: '', name: '', highway: '', oneway: edges.length ? G.ways[edges[0].way].ow !== 0 : false };
    const seen = new Set();
    edges.forEach((e) => {
      if (seen.has(e.way)) return; seen.add(e.way);
      const t = G.ways[e.way].tags; const ow = G.ways[e.way].ow;
      if (!out.highway) out.highway = t.highway || '';
      if (!out.ref && t.ref) out.ref = t.ref; if (!out.name && t.name) out.name = t.name;
      let ln = null;
      if (ow !== 0 && t.lanes) ln = parseInt(t.lanes, 10);
      else if (e.fwd && t['lanes:forward']) ln = parseInt(t['lanes:forward'], 10);
      else if (!e.fwd && t['lanes:backward']) ln = parseInt(t['lanes:backward'], 10);
      else if (t.lanes && parseInt(t.lanes, 10) % 2 === 0) ln = parseInt(t.lanes, 10) / 2;
      if (out.lanes === null && isFinite(ln) && ln > 0) out.lanes = ln;
      const ms = (e.fwd ? t['maxspeed:forward'] : t['maxspeed:backward']) || t.maxspeed;
      const sp = ms && /^\d+$/.test(ms.trim()) ? parseInt(ms, 10) : null;
      if (out.speed === null && sp) out.speed = sp;
    });
    return out;
  }

  // 메인: A·B(위경도)와 위·아래로 필요한 길이(m)로 도로선을 만든다.
  // osm이 없거나 길을 못 찾으면 직선(mode 'straight').
  function make(osm, a, b, upLen, downLen, opts) {
    opts = opts || {};
    const P = proj((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    const pa = P.fw(a[0], a[1]), pb = P.fw(b[0], b[1]);
    const straight = (why) => {
      const h = hdg(pa, pb); const s = [Math.sin(h), Math.cos(h)];
      const pts = [[pa[0] - s[0] * upLen, pa[1] - s[1] * upLen], pa, pb, [pb[0] + s[0] * downLen, pb[1] + s[1] * downLen]];
      return { mode: 'straight', why, P, line: lineOf(pts, upLen), ab: dist(pa, pb), info: null, snapA: 0, snapB: 0 };
    };
    if (!osm) return straight('도로 자료 없음');
    const G = build(osm, P);
    if (!G.segs.length) return straight('주변에 도로 자료가 없음');
    let ca = nearSegs(G, pa, 40, 10), cb = nearSegs(G, pb, 40, 10);
    // 찍은 점 근처 도로 후보(나란한 도로가 있을 때 고를 수 있게)
    const cm = {}; ca.concat(cb).forEach((x) => { const wy = G.ways[x.s.w]; if (!cm[wy.key] || cm[wy.key].d > x.d) cm[wy.key] = { key: wy.key, label: wy.label, d: Math.round(x.d) }; });
    const cands = Object.values(cm).sort((x, y) => x.d - y.d);
    if (opts.only) { ca = ca.filter((x) => G.ways[x.s.w].key === opts.only); cb = cb.filter((x) => G.ways[x.s.w].key === opts.only); }
    if (!ca.length || !cb.length) { const r0 = straight(opts.only && cands.length ? '고른 도로가 찍은 점 40 m 안에 없음' : '찍은 점 40 m 안에 도로가 없음'); r0.cands = cands; return r0; }
    const sAB = dist(pa, pb); let best = null;
    ca.forEach((x) => cb.forEach((y) => {
      const A = virt(G, 'A', x), B = virt(G, 'B', y); const r = shortest(G, A, B);
      if (!r || r.len > sAB * 3 + 100) return;
      const sc = r.len + 3 * (x.d + y.d);
      if (!best || sc < best.sc) best = { sc, A, B, r };
    }));
    if (!best) { const r0 = straight('A에서 B로 이어지는 같은 방향 도로를 찾지 못함'); r0.cands = cands; return r0; }
    const { A, B, r } = best;
    const mid = r.nodes.slice(1, -1).map((n) => G.pos[n]);
    const path = [A.p, ...mid, B.p];
    const h0 = hdg(path[0], path[1] || B.p), h1 = hdg(path[path.length - 2] || A.p, B.p);
    const up = walk(G, { id: 'A', p: A.p, inn: A.inn, out: A.out }, h0, r.edges[0].way, upLen, true);
    const dn = walk(G, { id: 'B', p: B.p, inn: B.inn, out: B.out }, h1, r.edges[r.edges.length - 1].way, downLen, false);
    const pts = [...up.pts.slice().reverse(), ...path, ...dn.pts];
    // 같은 점이 이어지면 뺀다
    const clean = pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 0.01);
    const sA = up.len;
    const n = clean.length, upShort = up.len + 0.5 < upLen, dnShort = dn.len + 0.5 < downLen;
    // 자료가 모자란 끝: 그 점과 진행 방향, 모자란 길이(더 받을 때 쓴다)
    const short = [];
    if (upShort && n > 1) short.push({ at: P.bw(clean[0][0], clean[0][1]), h: (hdg(clean[1], clean[0]) * 180 / Math.PI + 360) % 360, len: upLen - up.len });
    if (dnShort && n > 1) short.push({ at: P.bw(clean[n - 1][0], clean[n - 1][1]), h: (hdg(clean[n - 2], clean[n - 1]) * 180 / Math.PI + 360) % 360, len: downLen - dn.len });
    return { mode: 'road', why: upShort ? `도로 자료가 A 앞 ${Math.round(up.len)} m까지만 있어 그 뒤는 직선으로 늘림` : '', short, P, line: lineOf(clean, sA), ab: r.len, info: roadInfo(G, r.edges), snapA: A.c.d, snapB: B.c.d, cands, used: G.ways[r.edges[0].way].key, usedLabel: G.ways[r.edges[0].way].label };
  }

  // 선을 따라 d1~d2 구간을 off m(진행 방향 오른쪽 +) 떨어뜨린 위경도 점 목록
  function offsetPath(R0, d1, d2, off, step) {
    const n = Math.max(1, Math.ceil(Math.abs(d2 - d1) / (step || 5)));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const d = d1 + (d2 - d1) * i / n; const k = R0.line.at(d);
      const x = k.p[0] + Math.cos(k.h) * off, y = k.p[1] - Math.sin(k.h) * off; // 오른쪽 법선
      out.push(R0.P.bw(x, y));
    }
    return out;
  }
  function pointAt(R0, d, off) { return offsetPath(R0, d, d, off || 0, 1)[0]; }
  function headingDeg(R0, d) { return ((R0.line.at(d).h / D2R) + 360) % 360; }

  root.RBPath = { query, corridor, ahead, make, offsetPath, pointAt, headingDeg, _t: { build, nearSegs, onewayOf, roadInfo, proj } };
  if (typeof module !== 'undefined') module.exports = root.RBPath;
})(typeof self !== 'undefined' ? self : this);
