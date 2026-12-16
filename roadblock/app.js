(async function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v); });
    kids.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  };
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const [G, LAW] = await Promise.all([fetch('rules/guideline.json', { cache: 'no-cache' }).then((r) => r.json()), fetch('rules/law.json', { cache: 'no-cache' }).then((r) => r.json())]);
  const DEF = { project: '', facility: '', lat: '', lon: '', bearing: '90', addr: '', road: 'national', area: 'rural', routeName: '', agency: '', lanes: '2', laneW: '3.5', speed: '60', aadt: '', closure: 'lane1', night: false, date: '', t1: '09:00', t2: '11:00', workLen: '100', signGap: '', workType: 'fixed', aLat: '', aLon: '', bLat: '', bLon: '', dir: 'AB', dirName: '', workSrc: '', roadKey: '', roadOk: '' };
  let S = Object.assign({}, DEF, store.get('rbplan.draft.v1', {}));
  if (window.WBSITE) { WBSITE.fill(S); WBSITE.bar(S, null, () => { store.set('rbplan.draft.v1', S); location.reload(); }); WBSITE.jobLink('../'); } // 오늘 현장 값(site.js)
  let contacts = store.get('rbplan.contacts.v1', null);
  if (!contacts) contacts = ['차단업체', '교량점검차', '고소작업차', '관할 경찰서', '도로관리청'].map((r, i) => ({ id: 'c' + i, role: r, company: '', person: '', phone: '', memo: '' }));
  const ROADS = LAW.roads;
  const CLOSURES = [['shoulder', '갓길'], ['lane1', '1차로'], ['lane2', '2차로'], ['full', '전면']];
  let last = null; // 마지막 계산 결과

  const persist = () => store.set('rbplan.draft.v1', S);
  const f = (v, d = 0) => (v === null || v === undefined || v === '' ? '-' : Number(v).toLocaleString('ko-KR', { maximumFractionDigits: d }));

  // ---- 입력 묶음 ----
  function bindFields() {
    document.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k;
      el.value = S[k] ?? '';
      const on = () => { S[k] = el.value; if ((k === 'lat' || k === 'lon' || k === 'bearing') && hasAB()) clearAB(); if (k === 'workLen') S.workSrc = 'manual'; persist(); render(); };
      el.addEventListener('input', on); el.addEventListener('change', on);
    });
  }
  function segs() {
    const rs = $('roadSeg'); rs.textContent = '';
    Object.entries(ROADS).forEach(([k, v]) => rs.append(h('button', { class: S.road === k ? 'on' : '', type: 'button', 'data-road': k, text: v.label, onclick: null })));
    rs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      S.road = b.dataset.road; S.area = S.road === 'city' ? 'urban' : 'rural'; S.agency = '';
      document.querySelector('[data-k="area"]').value = S.area; persist(); segs(); render();
    }));
    const cs = $('closureSeg'); cs.textContent = '';
    CLOSURES.forEach(([k, t]) => { const b = h('button', { class: S.closure === k ? 'on' : '', type: 'button', text: t }); b.addEventListener('click', () => { S.closure = k; persist(); segs(); render(); }); cs.append(b); });
    const ns = $('nightSeg'); ns.textContent = '';
    [[false, '주간'], [true, '야간']].forEach(([v, t]) => { const b = h('button', { class: S.night === v ? 'on' : '', type: 'button', text: t }); b.addEventListener('click', () => { S.night = v; persist(); segs(); render(); }); ns.append(b); });
    const ts = $('typeSeg'); ts.textContent = '';
    TYPES.forEach(([v, t]) => { const b = h('button', { class: S.workType === v ? 'on' : '', type: 'button', text: t }); b.addEventListener('click', () => { S.workType = v; persist(); segs(); render(); }); ts.append(b); });
  }
  const TYPES = [['fixed', '고정(단기 이상)'], ['short', '단시간'], ['mobile', '이동']];
  // 지침 표 3.1(p.14): 단시간 = 1일 주간 1시간 이내 동일지점, 1시간 초과·야간 = 단기
  function minutes() { const m = (t) => { const a = String(t || '').split(':').map(Number); return a.length === 2 && a.every(isFinite) ? a[0] * 60 + a[1] : null; }; const a = m(S.t1), b = m(S.t2); return a === null || b === null ? null : (b - a + 1440) % 1440; }
  function typeNote() {
    const mn = minutes(); let t = '공사 구분(지침 표 3.1, p.14): 단시간은 1일 주간 1시간 이내 동일지점, 1시간 초과나 야간은 단기(고정) 공사, 이동은 이동하거나 정지·이동을 반복하는 작업입니다.';
    if (S.workType === 'short' && (S.night || (mn !== null && mn > 60))) t += ` 지금 입력은 ${S.night ? '야간' : '작업 ' + mn + '분'}이라 단시간 공사 조건에 맞지 않습니다.`;
    $('typeNote').textContent = t;
  }

  // ---- 지도 (OpenStreetMap / 브이월드 / 카카오맵 / 네이버 지도) ----
  const K = Object.assign({ provider: 'osm', vkey: '', kakao: '', naver: '' }, store.get('rbplan.keys.v1', {})); // 키는 계획·서버와 따로, 이 기기에만 저장
  const PNAME = { osm: 'OpenStreetMap', vworld: '브이월드', kakao: '카카오맵', naver: '네이버 지도' };
  let M = null; // 지도 어댑터
  const hasPos = () => isFinite(parseFloat(S.lat)) && isFinite(parseFloat(S.lon));
  const note = (t) => { $('provNote').textContent = t; };
  const num = (v) => parseFloat(v);
  const D2R = Math.PI / 180;
  const distM = (a, b) => Math.hypot((b[0] - a[0]) * 111320, (b[1] - a[1]) * 111320 * Math.cos(a[0] * D2R));
  const hasAB = () => [S.aLat, S.aLon, S.bLat, S.bLon].every((v) => isFinite(parseFloat(v)));
  const ptA = () => [num(S.aLat), num(S.aLon)], ptB = () => [num(S.bLat), num(S.bLon)];
  const MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  let pick = hasAB() ? 'done' : 'A'; // 다음에 지도를 누르면 찍을 점
  let OSM = null, osmState = ''; // 오픈스트리트맵 도로 자료(이 화면에서만 보관)
  let RP = null, RP2 = null, sel = null; // 진행 방향 도로선, 양방향일 때 반대 방향, 고른 구간·핀
  const dirText = () => (S.dir === 'both' ? '양방향' : S.dir === 'BA' ? 'B→A로 진행' : 'A→B로 진행') + (S.dirName ? ' (' + S.dirName + ')' : '');

  // 지도가 없을 때 검색·현재 위치로 좌표만 넣는다
  function setPos(lat, lon) {
    clearAB();
    S.lat = lat.toFixed(6); S.lon = lon.toFixed(6);
    document.querySelector('[data-k="lat"]').value = S.lat; document.querySelector('[data-k="lon"]').value = S.lon;
    persist(); render(); reverse(lat, lon);
  }
  function goTo(lat, lon) {
    if (!M) { setPos(lat, lon); return; }
    M.setView(lat, lon, 17);
    if (!hasAB()) { pick = 'A'; pickBar(); }
  }
  function clearAB() {
    S.aLat = S.aLon = S.bLat = S.bLon = ''; S.roadKey = ''; S.roadOk = '';
    if (S.workSrc === 'road' || S.workSrc === 'line') S.workSrc = 'manual';
    pick = 'A'; RP = RP2 = null; sel = null;
    if (M) { M.ab('A', null); M.ab('B', null); }
  }
  function onPick(la, lo) {
    if (pick === 'A') {
      S.aLat = la.toFixed(6); S.aLon = lo.toFixed(6); S.bLat = S.bLon = ''; pick = 'B'; sel = null; RP = RP2 = null; persist();
      if (M) { M.clear(); M.ab('B', null); M.ab('A', [la, lo]); }
      pickBar(); showInfo(); showOsm(); return;
    }
    if (pick === 'B') { S.bLat = la.toFixed(6); S.bLon = lo.toFixed(6); pick = 'done'; if (M) M.ab('B', [la, lo]); abChanged(true); }
    // A·B를 다 찍은 뒤의 지도 누르기는 아무것도 바꾸지 않는다(구간·핀 누르기와 헷갈리지 않게)
  }
  function onAB(which, la, lo) {
    const k = which === 'A' ? 'a' : 'b'; S[k + 'Lat'] = la.toFixed(6); S[k + 'Lon'] = lo.toFixed(6);
    if (hasAB()) { pick = 'done'; abChanged(false); } else persist();
  }
  async function abChanged(fit) {
    sel = null; persist(); measure(); render();
    await loadRoad(); measure(); render(); if (fit) fitRoad();
    if (hasPos()) reverse(num(S.lat), num(S.lon));
  }
  // A·B 사이 길이를 재서 작업구간 길이·가운데 좌표·방향을 채운다
  function measure() {
    computeRoad(); if (!RP || RP.legacy) return;
    S.workLen = String(Math.max(1, Math.round(RP.ab))); S.workSrc = RP.mode === 'road' ? 'road' : 'line';
    const mid = RBPath.pointAt(RP, RP.ab / 2, 0);
    S.lat = mid[0].toFixed(6); S.lon = mid[1].toFixed(6); S.bearing = String(Math.round(RBPath.headingDeg(RP, RP.ab / 2)) % 360);
    ['lat', 'lon', 'bearing', 'workLen'].forEach((k) => { const el = document.querySelector(`[data-k="${k}"]`); if (el) el.value = S[k]; });
    persist();
  }
  const upNeed = (r) => (r ? r.C + r.T + r.B : 1500) + 60;
  function computeRoad() {
    RP = RP2 = null;
    const r = last && last.ok ? last : null;
    if (!hasAB()) {
      // 예전 방식(가운데 좌표 + 방향): 곧게 그린다
      if (!hasPos() || !r) return;
      const la = num(S.lat), lo = num(S.lon), b = (num(S.bearing) || 0) * D2R;
      const at = (d) => [la + d * Math.cos(b) / 111320, lo + d * Math.sin(b) / (111320 * Math.cos(la * D2R))];
      RP = RBPath.make(null, at(-r.W / 2), at(r.W / 2), upNeed(r), r.Tm + 60); RP.legacy = true; return;
    }
    const ab0 = distM(ptA(), ptB());
    const dn = (r ? r.Tm + Math.max(0, r.W - ab0) : 100) + 60;
    const [p, q] = S.dir === 'BA' ? [ptB(), ptA()] : [ptA(), ptB()];
    const data = OSM ? OSM.data : null;
    RP = RBPath.make(data, p, q, upNeed(r), dn, { only: S.roadKey });
    if (S.dir === 'both') RP2 = RBPath.make(data, q, p, upNeed(r), dn, { only: S.roadKey });
  }
  // 오픈스트리트맵 도로선(키 없음). 받지 못하면 곧은 선으로 그린다.
  // 서버 여러 곳에 조금씩 늦춰 물어보고 먼저 온 답을 쓴다(공용 서버는 자주 바쁘다).
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  let osmWhy = '';
  function needLen() { const r = last && last.ok ? last : null; return Math.round(Math.max(upNeed(r), r ? r.Tm + r.W : 200) + 150); }
  const sigOf = () => [ptA(), ptB()].map((p) => p.map((v) => v.toFixed(4)).join(',')).join('|');
  function whyText(e) {
    const m = String(e && e.message || e);
    if (/HTTP 429/.test(m)) return '서버에 요청이 몰려 거절됨';
    if (/HTTP 50[234]/.test(m)) return '서버가 시간 안에 답하지 못함';
    if (/HTTP/.test(m)) return '서버 오류 ' + m;
    if (/abort|시간/i.test(m)) return '20초 안에 답이 없음';
    if (/빈 답/.test(m)) return m;
    return '서버에 연결하지 못함, 인터넷 연결 확인';
  }
  async function overpass(q) {
    const ctls = [], errs = [];
    try {
      return await new Promise((resolve, reject) => {
        let next = 0, open = 0, done = false, timer = null;
        const launch = () => {
          clearTimeout(timer);
          if (done || next >= OVERPASS.length) { if (!done && open === 0) reject(errs); return; }
          const ep = OVERPASS[next++]; open++;
          timer = setTimeout(launch, 2500); // 2.5초 안에 답이 없으면 다음 서버에도 묻는다
          const ctl = new AbortController(); ctls.push(ctl); const t = setTimeout(() => ctl.abort(), 20000);
          fetch(ep + '?data=' + encodeURIComponent(q), { signal: ctl.signal })
            .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
            .then((js) => { if (js.remark && !(js.elements || []).length) throw new Error('빈 답: ' + String(js.remark).slice(0, 60)); if (!done) { done = true; clearTimeout(timer); resolve(js); } })
            .catch((e) => { errs.push(e); open--; if (!done) launch(); }) // 실패하면 바로 다음 서버
            .finally(() => clearTimeout(t));
        };
        launch();
      });
    } finally { ctls.forEach((c) => c.abort()); }
  }
  function merge(d1, d2) {
    const seen = new Set(), out = [];
    [d1, d2].forEach((d) => (d && d.elements || []).forEach((e) => { const k = e.type + e.id; if (!seen.has(k)) { seen.add(k); out.push(e); } }));
    return { elements: out };
  }
  async function loadRoad(force) {
    if (!hasAB()) return;
    const sig = sigOf(), need = needLen(), a0 = ptA(), b0 = ptB();
    if (!force && OSM && OSM.sig === sig && OSM.need >= need) return;
    if (osmState === 'loading') return;
    osmState = 'loading'; osmWhy = ''; showOsm(); showInfo();
    try {
      let data = await overpass(RBPath.corridor(a0, b0, need, need, 300));
      // 도로가 굽어 띠 밖으로 나가면 모자란 끝에서 두 번까지 더 받는다
      for (let k = 0; k < 2; k++) {
        const r = last && last.ok ? last : null;
        const t1 = RBPath.make(data, a0, b0, upNeed(r), need, { only: S.roadKey });
        const t2 = RBPath.make(data, b0, a0, upNeed(r), need, { only: S.roadKey });
        const sh = [].concat(t1.short || [], t2.short || []).filter((x) => x.len > 30);
        if (!sh.length) break;
        for (const x of sh) { try { data = merge(data, await overpass(RBPath.ahead(x.at, x.h, x.len + 200, 300))); } catch (e) { /* 받은 만큼 쓴다 */ } }
      }
      OSM = { sig, need, data, a: a0, b: b0 }; osmState = 'ok';
    } catch (errs) {
      osmWhy = whyText([].concat(errs).pop());
      // 조금 옮긴 경우에는 받아 둔 자료를 그대로 쓴다
      if (OSM && distM(OSM.a, a0) < 150 && distM(OSM.b, b0) < 150) osmState = 'ok';
      else { OSM = null; osmState = 'fail'; }
    }
    if (hasAB() && sigOf() !== sig) return loadRoad(); // 받는 동안 A·B를 옮겼으면 다시 받는다
  }
  function fitRoad() {
    if (!M || !RP || !last || !last.ok) return;
    const s0 = last.C + last.T + last.B; let pts = RBPath.offsetPath(RP, -s0, last.total - s0, 0, 50);
    if (RP2) pts = pts.concat(RBPath.offsetPath(RP2, -s0, last.total - s0, 0, 50));
    M.fit(pts);
  }
  async function reverse(lat, lon) {
    let a = '';
    try { if (M && M.reverse) a = await M.reverse(lat, lon); } catch (e) { /* 다음 방법 */ }
    if (!a) { try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=ko&lat=${lat}&lon=${lon}`); a = (await r.json()).display_name || ''; } catch (e) { /* 주소 조회 실패는 무시 */ } }
    S.addr = a; $('addr').textContent = a ? '주소: ' + a : ''; persist();
  }
  async function makeMap(prov) {
    const box = $('map'); box.textContent = '';
    const init = { lat: hasPos() ? parseFloat(S.lat) : 36.5, lon: hasPos() ? parseFloat(S.lon) : 127.9, zoom: hasPos() ? 16 : 7 };
    const hd = { onPick, onAB, onFail: (m) => fallback(m) };
    return RBMaps.create(prov, K, box, init, hd);
  }
  async function fallback(reason) {
    note(`${PNAME[K.provider]}를 쓰지 못해 OpenStreetMap으로 대체했습니다: ${reason}`);
    try { M = await makeMap('osm'); afterMap(); } catch (e) { M = null; mapFail(); }
  }
  function mapFail() { const box = $('map'); box.textContent = ''; box.append(h('p', { class: 'muted small mapmsg', text: '지도를 불러오지 못했습니다(인터넷 연결 확인). 위도·경도를 직접 입력해도 계산과 계획서는 그대로 됩니다.' })); pickBar(); }
  function afterMap() {
    pickBar(); drawOnMap();
    if (hasAB()) loadRoad().then(() => { render(); fitRoad(); });
  }
  async function initMap() {
    const prov = K.provider || 'osm';
    const key = { vworld: K.vkey, kakao: K.kakao, naver: K.naver }[prov];
    if (prov !== 'osm' && !key) { note(`${PNAME[prov]} 키가 없어 OpenStreetMap을 씁니다.`); try { M = await makeMap('osm'); afterMap(); } catch (e) { mapFail(); } return; }
    try { M = await makeMap(prov); note(`지도: ${PNAME[prov]}`); afterMap(); } catch (e) { await fallback(e.message); }
  }

  // 닫는 차로의 가로 위치(진행 방향 오른쪽 +, m). 양방향 길의 도로선은 가운데선, 일방통행 길은 그 차도 가운데로 본다.
  function laneOffsets(rp) {
    const n = Math.max(1, parseInt(S.lanes, 10) || 1), w = num(S.laneW) || 3.5;
    const base = rp.info && rp.info.oneway ? -n * w / 2 : 0;
    let c, openRight = false, half = w / 2;
    if (S.closure === 'shoulder') { c = base + n * w + 1; half = 1; }
    else if (S.closure === 'full') c = base + n * w / 2;
    else { const k = S.closure === 'lane2' ? 2 : 1; c = base + (k - 0.5) * w; openRight = k < n; }
    const sg = openRight ? 1 : -1;
    return { c, near: c + sg * half, far: c - sg * half, edge: base + n * w + 2.5 };
  }
  const SEGCOL = { caution: '#e0a800', taper: '#e8590c', buffer: '#d6336c', work: '#c92a2a', term: '#e8590c' };
  function drawOne(rp, tag) {
    const r = last, s0 = r.C + r.T + r.B, o = laneOffsets(rp), P = RBPath;
    M.path(P.offsetPath(rp, -s0 - 40, r.total - s0 + 40, 0, 10), '#6c757d', 2, '', null, true);
    r.segments.forEach((x) => M.path(P.offsetPath(rp, x.from - s0, x.to - s0, o.c, 5), SEGCOL[x.id] || '#555', 7, `${tag}${x.name} ${f(x.to - x.from)} m`, () => select({ t: 'zone', id: x.id, tag })));
    const T = r.segments.find((x) => x.id === 'taper'), E = r.segments.find((x) => x.id === 'term');
    (r.items || []).forEach((it) => {
      if (it.k === 'sign') return;
      let off = o.near;
      if (it.k === 'taper' && T) off = o.far + (o.near - o.far) * (it.s - T.from) / ((T.to - T.from) || 1);
      if (it.k === 'term' && E) off = o.near + (o.far - o.near) * (it.s - E.from) / ((E.to - E.from) || 1);
      M.dot(P.pointAt(rp, it.s - s0, off), 'cone');
    });
    r.signPlan.list.forEach((x, i) => M.pin(P.pointAt(rp, x.s - s0, o.edge), String(i + 1), tag ? 'sign rev' : 'sign', `${tag}${i + 1}. ${x.name} · 완화구간 시점 전방 ${f(x.d)} m`, () => select({ t: 'sign', i, tag })));
  }
  function drawOnMap() {
    if (!M) return;
    try {
      M.clear(); computeRoad();
      if (hasAB()) { M.ab('A', ptA()); M.ab('B', ptB()); } else if (pick !== 'B') { M.ab('A', null); M.ab('B', null); }
      if (last && last.ok && RP) { drawOne(RP, ''); if (RP2) drawOne(RP2, '반대 방향 '); }
    } catch (e) { note('지도에 그리지 못했습니다: ' + e.message); }
    showInfo(); showOsm(); renderPlans();
    if (hasAB() && OSM && osmState === 'ok' && last && last.ok && OSM.sig === sigOf() && needLen() > OSM.need && !(OSM.tried >= needLen())) { OSM.tried = needLen(); loadRoad(true).then(() => { measure(); render(); }); }
  }
  function select(o) { sel = o; showInfo(); }
  // ---- 맞춘 도로 확인(한 번 누르기): 확인한 도로·A·B·방향이 바뀌면 다시 확인 ----
  const roadSig = () => (RP && RP.mode === 'road' ? RP.used : 'line') + '|' + [S.aLat, S.aLon, S.bLat, S.bLon].join(',') + '|' + S.dir;
  const roadConfirmed = () => !M || !hasAB() || (!!RP && !RP.legacy && S.roadOk === roadSig());
  function roadOkBox() {
    const road = RP.mode === 'road';
    const d = h('div', { class: 'roadok' + (roadConfirmed() ? ' done' : '') });
    if (roadConfirmed()) {
      const b = h('button', { class: 'ghost', type: 'button', text: '다시 확인' });
      b.addEventListener('click', () => { S.roadOk = ''; persist(); render(); });
      d.append(h('b', { text: '✓ 도로 확인함: ' + (road ? RP.usedLabel || '이름 없음' : '도로선 없이 곧게 그린 그대로') + ' ' }), b);
      return d;
    }
    const y = h('button', { class: 'primary', type: 'button', text: road ? '맞아요' : '이대로 쓰기' });
    y.addEventListener('click', () => { S.roadOk = roadSig(); persist(); render(); });
    d.append(h('b', { text: road ? `이 도로가 맞나요? ${RP.usedLabel || '이름 없음'}` : '도로선 없이 곧게 그린 그대로 쓸까요?' }),
      h('div', { class: 'small', text: road ? '지도에서 색 띠가 실제 도로 위에 있는지 보고 누르세요. 확인해야 차단 시안 4개가 나옵니다.' : '실제 도로와 다를 수 있습니다. 가능하면 "도로선 다시 받기"를 먼저 눌러 보세요.' }),
      h('div', { class: 'row' }, y, road && (RP.cands || []).length > 1 ? h('span', { class: 'small muted', text: '다른 도로면 아래 "맞출 도로"에서 바꾸세요.' }) : null));
    return d;
  }
  // ---- 차단 시안 4개: ②·③ 입력으로 차단 방식만 바꿔 계산한다(엔진·기준값은 그대로) ----
  const CLN = { shoulder: '갓길', lane1: '1차로', lane2: '2차로', full: '전면' };
  function planKinds() {
    const n = parseInt(S.lanes, 10) || 0;
    return n >= 2 ? [['lane2', 'fixed'], ['lane1', 'fixed'], ['shoulder', 'fixed'], ['lane2', 'short']] : [['lane1', 'fixed'], ['shoulder', 'fixed'], ['lane1', 'short'], ['lane1', 'mobile']];
  }
  function planText(c, t, r, n) {
    const mn = minutes();
    if (t === 'short') return ['콘 설치·철거 시간을 줄입니다.', '1일 주간 1시간 이내, 같은 지점 작업만 해당합니다(표 3.1, p.14).' + (S.night || (mn !== null && mn > 60) ? ` 지금 입력(${S.night ? '야간' : '작업 ' + mn + '분'})으로는 맞지 않습니다.` : '')];
    if (t === 'mobile') return ['이동하거나 멈췄다 가기를 되풀이하는 작업에 맞습니다.', '작업보호자동차 기준을 따릅니다.'];
    if (c === 'shoulder') return ['차로를 막지 않아 교통 영향이 가장 적습니다.', '점검차와 작업자가 갓길 폭 안에 들어갈 때만 씁니다. 종결구간은 차로 1개분 값을 쓴 추정입니다.'];
    if (c === 'lane1' && n >= 2) return ['중앙분리대 쪽 부재를 볼 때 점검차 자리가 가깝습니다.', '빠른 차로를 막으므로 도로관리청과 협의할 때 확인하세요.'];
    if (c === 'lane2') return ['차로 1개가 열려 있어 통행이 이어집니다.', n >= 3 ? '3차로 이상이면 2차로를 막고 안쪽으로 합류하는 것으로 계산했습니다.' : `통행 차가 1차로로 합류합니다. 테이퍼 ${f(r.T)} m가 필요합니다.`];
    return ['한 방향 차로를 막습니다.', '반대 방향 차로나 우회로로 통행을 넘기는 계획이 따로 필요합니다.'];
  }
  function renderPlans() {
    const box = $('planBox'); if (!box) return; box.textContent = '';
    if (!hasAB() && !hasPos()) { box.append(h('p', { class: 'small muted', text: '지도에서 작업구간 A·B를 찍으면 차단 시안 4개가 나옵니다.' })); return; }
    if (!roadConfirmed()) { box.append(h('p', { class: 'small muted', text: osmState === 'loading' ? '도로선을 받는 중입니다. 받은 뒤 지도 아래 "이 도로가 맞나요?"에서 확인하면 시안 4개가 나옵니다.' : '지도 아래 "이 도로가 맞나요?"에서 맞춘 도로를 확인하면 시안 4개가 나옵니다.' })); return; }
    const base = inputsOf(), n = parseInt(S.lanes, 10) || 0;
    const grid = h('div', { class: 'plans' });
    planKinds().forEach(([c, t], i) => {
      const r = RB.compute(Object.assign({}, base, { closure: c, workType: t }), G);
      const cur = S.closure === c && S.workType === t;
      let title = c === 'shoulder' ? '갓길만 막기' : CLN[c] + ' 막기';
      if (n === 2 && c === 'lane2') title += ' (바깥 차로)'; if (n >= 2 && c === 'lane1') title += ' (안쪽 차로)';
      const sub = t === 'fixed' ? '고정 공사' : t === 'short' ? '단시간 공사 · 작업보호자동차' : '이동 공사 · 작업보호자동차';
      const card = h('article', { class: 'plan' + (cur ? ' cur' : '') },
        h('div', { class: 'ph' }, h('span', { class: 'no', text: String(i + 1) }), h('div', { class: 'pt' }, h('h3', { text: title }), h('div', { class: 'small muted', text: sub })),
          i === 0 ? h('span', { class: 'badge', text: '추천' }) : null, cur ? h('span', { class: 'badge cur', text: '지금 쓰는 시안' }) : null));
      if (!r.ok) { card.append(h('div', { class: 'verdict warn', text: '계산할 수 없음: ' + r.missing.join(', ') })); grid.append(card); return; }
      if (r.geom && r.items.length) { const sv = RB.startView(r); const fg = h('div', { class: 'fig' }); fg.innerHTML = RB.svg(r, ...sv, 360, 130); card.append(fg); if (sv[1] < r.total) card.append(h('div', { class: 'small muted', text: `막기 시작하는 앞부분만 그렸습니다. 작업구간 전체 ${f(r.W)} m는 ③에서 볼 수 있습니다.` })); }
      const nums = [['전체 길이', f(r.total), 'm']];
      if (r.counts.cone !== null) nums.push(['콘', f(r.counts.cone), '개']);
      nums.push(['주의표지', f(r.counts.sign), '개']);
      if (r.guard) nums.push(['보호차', r.guard.protect, ''], ['안전거리', r.guard.crash, 'm 이상']);
      else nums.push(['테이퍼', f(r.T), 'm']);
      card.append(h('div', { class: 'nums' }, nums.map(([a, b, u]) => h('div', null, h('span', { class: 'small muted', text: a }), h('b', { text: b }), h('span', { class: 'small', text: u })))));
      const [good, care] = planText(c, t, r, n);
      card.append(h('div', { class: 'small' }, h('b', { class: 'good', text: '좋은 점 ' }), good), h('div', { class: 'small' }, h('b', { class: 'care', text: '주의 ' }), care));
      const bs = [...new Set(r.segments.map((z) => z.basis).concat(r.guard ? [r.guard.basis, r.guard.crashBasis] : []).filter(Boolean))];
      card.append(h('details', null, h('summary', { class: 'small', text: `근거 ${bs.length}건` }), h('ul', { class: 'small' }, bs.map((b) => h('li', { text: b })))));
      const use = h('button', { class: cur ? 'ghost' : 'primary', type: 'button', text: cur ? '지금 쓰는 시안' : '이 시안 쓰기', disabled: cur });
      use.addEventListener('click', () => { S.closure = c; S.workType = t; persist(); segs(); render(); });
      card.append(use); grid.append(card);
    });
    box.append(grid, h('p', { class: 'small muted', text: '추천은 1번이며 점검차를 바깥 차로에 세우는 경우를 가정했습니다. 숫자는 ② 도로 정보와 ③의 날짜·시간·작업구간 값으로 같은 지침 표에 따라 계산합니다. 고른 시안은 ③ 차단 방식과 ④ 계산 결과, 계획서에 들어갑니다.' }));
  }

  // ---- 핀 정보 칸 ----
  function linksAt(p, name) {
    const la = p[0].toFixed(6), lo = p[1].toFixed(6), nm = encodeURIComponent(String(name).replace(/,/g, ' '));
    const a = (href, text, blank) => h('a', { class: 'call', href, target: blank ? '_blank' : null, rel: blank ? 'noopener' : null, text });
    return [h('div', { class: 'links' },
      a(`https://map.kakao.com/link/map/${nm},${la},${lo}`, '카카오맵에서 보기', true),
      a(`https://map.kakao.com/link/roadview/${la},${lo}`, '카카오 로드뷰', true),
      MOBILE ? a(`nmap://place?lat=${la}&lng=${lo}&name=${nm}&appname=${encodeURIComponent(location.origin)}`, '네이버 지도 앱에서 보기') : null),
    h('p', { class: 'small muted' }, MOBILE ? '' : '네이버 지도는 폰 앱으로만 열 수 있습니다(PC용 공식 연결 주소 안내 없음). ', '카카오 연결 주소 형식은 ', h('span', { class: 'chip todo', text: '확인 필요' }))];
  }
  function showInfo() {
    const box = $('pinInfo'); if (!box) return; box.textContent = '';
    const r = last && last.ok ? last : null;
    if (!hasAB() && !(RP && RP.legacy)) {
      box.append(h('b', { text: '지도에서 작업구간 양 끝을 찍으세요' }), h('ol', { class: 'small' }, h('li', { text: '작업구간 한쪽 끝 A를 누릅니다.' }), h('li', { text: '다른 끝 B를 누릅니다.' }), h('li', { text: '차가 가는 방향(A→B, B→A, 양방향)과 하행·상행을 고릅니다.' })),
        h('p', { class: 'small muted', text: '지침 표 값으로 주의·완화·완충·종결 구간과 표지 위치를 도로를 따라 그립니다. 구간이나 번호 핀을 누르면 길이와 근거가 여기 나옵니다.' }));
      return;
    }
    if (!r || !RP) { box.append(h('p', { class: 'small muted', text: '계산에 필요한 값이 없어 그리지 못했습니다(④ 계산 결과 확인).' })); return; }
    const s0 = r.C + r.T + r.B; const rp = sel && sel.tag && RP2 ? RP2 : RP;
    const fd = (d) => (Math.abs(d) < 0.5 ? '시점' : d < 0 ? `뒤 ${f(-d)} m` : `앞 ${f(d)} m`);
    const head = (S.dirName ? S.dirName + ' · ' : '') + (sel && sel.tag ? '반대 방향' : dirText());
    if (sel && sel.t === 'zone') {
      const x = r.segments.find((z) => z.id === sel.id); if (x) {
        box.append(h('div', { class: 'small muted', text: head }), h('b', null, h('i', { class: 'sw', style: 'background:' + (SEGCOL[x.id] || '#555') }), x.name),
          h('table', null, h('tr', null, h('th', { text: '길이' }), h('td', { text: f(x.to - x.from) + ' m' })), h('tr', null, h('th', { text: '위치' }), h('td', { text: `작업구간 시점에서 ${fd(x.from - s0)} ~ ${fd(x.to - s0)}` })), h('tr', null, h('th', { text: '근거' }), h('td', { text: x.basis }))),
          ...linksAt(RBPath.pointAt(rp, (x.from + x.to) / 2 - s0, 0), `${x.name}`));
      }
    } else if (sel && sel.t === 'sign') {
      const x = r.signPlan.list[sel.i]; if (x) {
        const rows = [['위치', `완화구간 시점 전방 ${f(x.d)} m`], ['표지 간격', `${r.signPlan.gap} m`], ['근거', r.signPlan.basis]];
        if (/전용/.test(x.name)) rows.push(['규제표지', r.signPlan.reg.text]);
        box.append(h('div', { class: 'small muted', text: head }), h('b', { text: `${sel.i + 1}. ${x.name}` }), h('table', null, rows.map(([a, b]) => h('tr', null, h('th', { text: a }), h('td', { text: b })))),
          ...linksAt(RBPath.pointAt(rp, x.s - s0, 0), `${sel.i + 1}번 표지`));
      }
    } else {
      const src = RP.legacy ? '좌표와 방향으로 곧게 그림' : RP.mode === 'road' ? '도로 따라 잰 A~B ' + f(RP.ab) + ' m' : '곧게 잰 A~B ' + f(RP.ab) + ' m';
      box.append(h('div', { class: 'small muted', text: head }), h('b', { text: `차단 전체 ${f(r.total)} m · 작업구간 ${f(r.W)} m` }), h('p', { class: 'small', text: src + '. 구간이나 번호 핀을 누르면 길이와 근거가 여기 나옵니다.' }));
      const chk = [];
      if (!RP.legacy && RP.mode !== 'road') chk.push(osmState === 'loading' ? '도로선을 받는 중이라 잠시 곧게 그렸습니다.' : osmState === 'fail' ? '도로선을 받지 못해 곧게 그렸습니다: ' + (osmWhy || '이유 모름') + '. 지도 아래 "도로선 다시 받기"를 눌러 보세요.' : '도로선을 쓰지 못해 곧게 그렸습니다: ' + RP.why + '.');
      if (RP.mode === 'road' && (RP.cands || []).length > 1) chk.push(`찍은 점 가까이에 도로가 ${RP.cands.length}개 있습니다. 지금은 "${RP.usedLabel}"에 맞췄습니다. 다른 도로면 지도 아래에서 바꾸세요.`);
      if (RP.mode === 'road' && RP.why) chk.push(RP.why + '.');
      if (RP.mode === 'road' && Math.max(RP.snapA, RP.snapB) > 12) chk.push(`찍은 점이 도로선에서 최대 ${f(Math.max(RP.snapA, RP.snapB))} m 떨어져 가까운 도로에 맞췄습니다. 맞는 도로인지 보세요.`);
      if (hasAB() && S.workSrc === 'manual' && Math.abs(r.W - RP.ab) > 2) chk.push(`작업구간 길이 입력값 ${f(r.W)} m가 지도에서 잰 A~B ${f(RP.ab)} m와 다릅니다. 그림은 입력값으로 그렸습니다.`);
      if (S.dir === 'both') chk.push('양방향은 반대 방향도 같은 차로 수·제한속도·차단 차로로 그렸습니다. 반대 방향 조건이 다르면 따로 계산하세요.');
      chk.push('주의구간이나 작업구간 안에 교차로·진출입로가 있으면 지침 3.2.1 다에 따라 현장 여건에 맞게 조정합니다(쪽 번호 원문 미대조).');
      box.append(h('div', { class: 'check' }, h('b', { class: 'small', text: '확인할 곳' }), h('ul', { class: 'small' }, chk.map((m) => h('li', { text: m })))));
      box.append(...linksAt([num(S.lat), num(S.lon)], S.facility || '작업구간'));
    }
    if (sel) { const bk = h('button', { class: 'ghost', type: 'button', text: '전체 요약 보기' }); bk.addEventListener('click', () => select(null)); box.append(bk); }
  }
  function showOsm() {
    const box = $('osmInfo'); if (!box) return; box.textContent = '';
    if (!hasAB()) return;
    const retry = () => { const b = h('button', { class: 'ghost', type: 'button', text: '도로선 다시 받기' }); b.addEventListener('click', () => { OSM = null; osmState = ''; loadRoad(true).then(() => { measure(); render(); fitRoad(); }); }); return b; };
    if (osmState === 'loading') { box.append(h('span', { text: '오픈스트리트맵에서 도로선을 받는 중입니다. 받기 전까지는 곧게 그립니다…' })); return; }
    if (!OSM) { box.append(h('span', { text: `도로선을 받지 못해 A·B를 곧게 이어 그렸습니다(${osmWhy || '이유 모름'}). ` }), retry()); if (osmState === 'fail' && RP && !RP.legacy) box.append(roadOkBox()); return; }
    // 찍은 점 가까이에 도로가 여럿이면 고를 수 있게(나란한 도로, 고속도로 옆 국도 등)
    const roadPick = () => {
      const c = (RP && RP.cands) || []; if (c.length < 2 && !S.roadKey) return null;
      const sl = h('select', { 'aria-label': '맞출 도로' });
      [{ key: '', label: '가장 가까운 도로(자동)' }].concat(c).forEach((x) => { const o = h('option', { value: x.key, text: x.label + (x.d != null ? ` · 찍은 점에서 ${x.d} m` : '') }); if ((S.roadKey || '') === x.key) o.selected = true; sl.append(o); });
      sl.addEventListener('change', () => { S.roadKey = sl.value; sel = null; persist(); measure(); render(); fitRoad(); });
      return h('div', { class: 'roadpick' }, h('b', { class: 'small', text: '맞출 도로: ' }), sl);
    };
    if (!RP || RP.mode !== 'road') { box.append(h('span', { text: `도로선을 받았지만 ${RP ? RP.why : '맞는 길이 없음'}. A·B를 곧게 이어 그렸습니다. ` }), retry()); const rp0 = roadPick(); if (rp0) box.append(rp0); if (RP && !RP.legacy) box.append(roadOkBox()); return; }
    box.append(roadOkBox());
    const rp1 = roadPick(); if (rp1) box.append(rp1);
    const i = RP.info || {};
    const parts = [i.lanes ? `편도 ${i.lanes}차로` : '차로 수 정보 없음', i.speed ? `제한속도 ${i.speed} km/h` : '제한속도 정보 없음'];
    const nm = [i.ref ? '노선번호 ' + i.ref : '', i.name || ''].filter(Boolean).join(' · ');
    box.append(h('b', { text: '오픈스트리트맵 도로 정보: ' }), parts.join(' · ') + (nm ? ' · ' + nm : ''), h('span', { class: 'chip todo', text: '확인 필요' }));
    const diff = (i.lanes && String(i.lanes) !== String(S.lanes)) || (i.speed && String(i.speed) !== String(S.speed));
    if (diff) {
      const b = h('button', { class: 'ghost', type: 'button', text: '이 값 넣기' });
      b.addEventListener('click', () => {
        if (i.lanes) S.lanes = String(i.lanes); if (i.speed) S.speed = String(i.speed); if (!S.routeName && (i.name || i.ref)) S.routeName = i.name || i.ref;
        ['lanes', 'speed', 'routeName'].forEach((k) => { const el = document.querySelector(`[data-k="${k}"]`); if (el) el.value = S[k]; });
        persist(); render();
      });
      box.append(' ', b);
    }
    box.append(h('div', { class: 'muted', text: '국내 오픈스트리트맵 자료는 비어 있거나 틀릴 수 있습니다. 현장이나 도로대장으로 확인하고 넣으세요. 도로선 © OpenStreetMap 기여자(ODbL).' }));
  }
  function pickBar() {
    const box = $('pickBar'); if (!box) return; box.textContent = '';
    const aOk = isFinite(num(S.aLat)), bOk = hasAB();
    const st = (n, t, on, done) => h('span', { class: 'st' + (on ? ' on' : '') + (done ? ' done' : '') }, h('b', { text: done ? '✓' : n }), t);
    const rok = bOk && roadConfirmed();
    box.append(st('1', 'A 찍기', pick === 'A', aOk && pick !== 'A'), st('2', 'B 찍기', pick === 'B', bOk), st('3', '도로 확인', pick === 'done' && !rok, rok), st('4', '시안 고르기', rok, false));
    const msg = !M ? '지도가 없으면 아래 위도·경도·방향을 직접 넣으세요.' : pick === 'A' ? '지도에서 작업구간 한쪽 끝 A를 누르세요.' : pick === 'B' ? '작업구간 다른 끝 B를 누르세요.' : 'A·B 표시는 끌어 옮길 수 있습니다.';
    box.append(h('span', { class: 'msg small', text: msg }));
    if (bOk) {
      const seg = h('div', { class: 'seg dirseg' });
      [['AB', 'A→B로 진행'], ['BA', 'B→A로 진행'], ['both', '양방향']].forEach(([v, t]) => { const b = h('button', { type: 'button', class: S.dir === v ? 'on' : '', text: t }); b.addEventListener('click', () => { S.dir = v; sel = null; measure(); render(); }); seg.append(b); });
      const nm = h('select', { 'aria-label': '진행 방향 이름' }); [['', '방향 이름 없음'], ['하행', '하행'], ['상행', '상행']].forEach(([v, t]) => { const o = h('option', { value: v, text: t }); if (S.dirName === v) o.selected = true; nm.append(o); });
      nm.addEventListener('change', () => { S.dirName = nm.value; persist(); showInfo(); });
      box.append(seg, h('label', { class: 'dirname' }, '그린 방향 이름', nm));
    }
    if (aOk) { const b = h('button', { class: 'ghost', type: 'button', text: 'A·B 다시 찍기' }); b.addEventListener('click', () => { clearAB(); persist(); render(); }); box.append(b); }
  }
  async function nominatim(q) {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=kr&accept-language=ko&limit=6&q=${encodeURIComponent(q)}`);
    return (await r.json()).map((x) => ({ name: x.display_name, lat: parseFloat(x.lat), lon: parseFloat(x.lon) }));
  }
  async function search() {
    const q = $('q').value.trim(); if (!q) return; const box = $('hits'); box.hidden = false; box.textContent = '검색 중…';
    let list = [];
    try { if (M && M.search) list = await M.search(q); } catch (e) { /* 다음 방법 */ }
    if (!list.length) { try { list = await nominatim(q); } catch (e) { box.textContent = ''; box.append(h('p', { class: 'small muted mapmsg', text: '주소 검색에 실패했습니다(인터넷 연결 확인). 지도를 눌러 핀을 찍거나 좌표를 입력하세요.' })); return; } }
    box.textContent = '';
    if (!list.length) { box.append(h('p', { class: 'small muted mapmsg', text: '검색 결과가 없습니다. 주소를 더 자세히 쓰거나 지도를 눌러 핀을 찍으세요.' })); return; }
    list.forEach((x) => { const bt = h('button', { type: 'button', text: x.name }); bt.addEventListener('click', () => { box.hidden = true; goTo(x.lat, x.lon); }); box.append(bt); });
  }
  function gps() {
    if (!navigator.geolocation) { alert('이 기기는 위치 확인을 지원하지 않습니다.'); return; }
    navigator.geolocation.getCurrentPosition((p) => goTo(p.coords.latitude, p.coords.longitude), () => alert('현재 위치를 가져오지 못했습니다. 위치 권한을 확인하세요.'), { enableHighAccuracy: true, timeout: 15000 });
  }
  // 지도 앱 열기(길 안내). 키 없이 쓰는 앱 연결 주소.
  function extLinks() {
    const ok = hasPos(); const la = S.lat, lo = S.lon;
    const nm = encodeURIComponent(S.facility || '점검 위치');
    const set = (id, href) => { const a = $(id); a.href = ok ? href : '#'; a.classList.toggle('off', !ok); };
    set('extNaver', `nmap://route/car?dlat=${la}&dlng=${lo}&dname=${nm}&appname=${encodeURIComponent(location.origin)}`);
    set('extKakao', `kakaomap://route?ep=${la},${lo}&by=CAR`);
  }
  function mapSettings() {
    const sel = $('prov'); sel.value = K.provider;
    ['vkey', 'kakao', 'naver'].forEach((k) => { const i = $('k_' + k); i.value = K[k] || ''; });
    $('domainNote').textContent = location.hostname;
    $('applyMap').addEventListener('click', () => {
      K.provider = sel.value; ['vkey', 'kakao', 'naver'].forEach((k) => { K[k] = $('k_' + k).value.trim(); });
      store.set('rbplan.keys.v1', K); location.reload();
    });
  }

  // ---- 계산·표시 ----
  const inputsOf = () => ({ road: S.road, area: S.area, speed: S.speed, lanes: S.lanes, laneW: S.laneW, workLen: S.workLen, signGap: S.signGap, closure: S.closure, night: S.night, workType: S.workType });
  function render() {
    const rd = ROADS[S.road];
    const ag = $('agency'); ag.placeholder = rd.agency; if (document.activeElement !== ag) ag.value = S.agency || '';
    $('areaNote').textContent = S.road === 'expressway' ? '고속도로는 지침 표의 고속도로 행(주의구간 1.5 km, 종결구간 차로당 30 m)을 적용합니다.' : '지방부·도시부에 따라 주의구간 길이가 다릅니다. 시군도 선택 시 도시부로 바뀝니다. 직접 바꿀 수 있습니다.';
    last = RB.compute(inputsOf(), G);
    typeNote(); renderResult(); renderLaw(); drawOnMap(); extLinks(); pickBar(); workNote(); if (!M) renderPlans();
  }
  function workNote() {
    $('workNote').textContent = S.workSrc === 'road' ? '작업구간 길이는 지도에서 A~B를 도로 따라 잰 값입니다. 고치면 고친 값을 씁니다.' : S.workSrc === 'line' ? '작업구간 길이는 지도에서 A~B를 곧게 잰 값입니다(도로선 없음). 고치면 고친 값을 씁니다.' : '';
  }
  function renderResult() {
    const box = $('resBox'); box.textContent = '';
    const r = last;
    if (!r.ok) { box.append(h('div', { class: 'verdict warn', text: '계산에 필요한 값이 없습니다: ' + r.missing.join(', ') })); return; }
    box.append(h('div', { class: 'verdict', text: `${ROADS[S.road].label} · ${S.closure === 'full' ? '전면' : S.closure === 'shoulder' ? '갓길' : S.closure === 'lane1' ? '1차로' : '2차로'} 차단 · 제한속도 ${r.speed} km/h · 전체 ${f(r.total)} m` }));
    const t = h('table', null, h('tr', null, h('th', { text: '구간' }), h('th', { class: 'n', text: '길이(m)' }), h('th', { class: 'n', text: '시작~끝(m)' })));
    r.segments.forEach((sg) => t.append(h('tr', null, h('td', null, sg.name, h('div', { class: 'small muted', text: sg.basis })), h('td', { class: 'n', text: f(sg.to - sg.from) }), h('td', { class: 'n', text: `${f(sg.from)}~${f(sg.to)}` }))));
    box.append(t);
    const c = r.counts;
    const t2 = h('table', null, h('tr', null, h('th', { text: '안전시설' }), h('th', { class: 'n', text: '수량' }), h('th', { text: '간격·근거' })));
    if (c.cone !== null) {
      t2.append(h('tr', null, h('td', { text: '도류화시설(콘) 완화구간' }), h('td', { class: 'n', text: f(c.coneTaper) + ' EA' }), h('td', { class: 'small', text: `${r.spacing.transition} m 간격 (표 3.5)` })));
      t2.append(h('tr', null, h('td', { text: '도류화시설(콘) 완충·작업구간' }), h('td', { class: 'n', text: f(c.coneWork) + ' EA' }), h('td', { class: 'small', text: `${r.spacing.work} m 간격 (표 3.7)` })));
      t2.append(h('tr', null, h('td', { text: '도류화시설(콘) 종결구간' }), h('td', { class: 'n', text: f(c.coneTerm) + ' EA' }), h('td', { class: 'small', text: `${r.spacing.transition} m 간격 (준용)` })));
      t2.append(h('tr', null, h('td', null, h('b', { text: '콘 합계' })), h('td', { class: 'n' }, h('b', { text: f(c.cone) + ' EA' })), h('td')));
    }
    const sp = r.signPlan;
    t2.append(h('tr', null, h('td', { text: '주의표지(도로공사중·전용·차로없어짐)' }), h('td', { class: 'n', text: f(c.sign) + ' EA' }), h('td', { class: 'small', text: `완화구간 시점 전방 ${sp.list.map((x) => f(x.d) + ' m').join(', ')} · 전용 표지 간격 ${sp.gap} m (${sp.basis})` })));
    t2.append(h('tr', null, h('td', { text: '규제표지(제한속도 등)' }), h('td', { class: 'n', text: f(c.reg) + ' EA' }), h('td', { class: 'small', text: sp.reg.text })));
    if (r.guard) {
      const g = r.guard;
      t2.append(h('tr', null, h('td', { text: '작업보호자동차' }), h('td', { class: 'n', text: g.protect }), h('td', { class: 'small', text: g.basis })));
      t2.append(h('tr', null, h('td', { text: '충돌 안전거리(작업보호자동차~작업)' }), h('td', { class: 'n', text: g.crash + ' m 이상' }), h('td', { class: 'small', text: g.crashBasis })));
    }
    (r.guard ? ['유도차량', '신호수·안전요원', '회전경광등·야간 조명'] : ['작업보호차량·TMA', '유도차량', '신호수·안전요원', '회전경광등·야간 조명']).forEach((n) => t2.append(h('tr', null, h('td', { text: n }), h('td', { class: 'n', text: '-' }), h('td', { class: 'small' }, h('span', { class: 'chip todo', text: '확인 필요' }), ' 기준을 읽지 못해 계산하지 않음'))));
    box.append(h('h3', { text: '필요 안전시설' }), t2);
    if (r.guard) {
      const g = r.guard;
      const gl = g.type === 'short' ? [g.def, '표지: ' + g.sign, g.noProtect, `작업보호자동차 간 거리·표지 이격은 판단시거(표 3.3) ${g.signGap} m입니다.`] : [g.note, `작업보호자동차 간 거리는 판단시거(표 3.3) ${g.signGap} m입니다.`];
      box.append(h('div', { class: 'verdict', text: (g.type === 'short' ? '단시간 공사' : '이동 공사') + ' 기준 (' + g.basis + ')' }), h('ul', { class: 'small' }, gl.map((m) => h('li', { text: m }))));
      box.append(h('p', { class: 'small muted', text: '아래 구간·콘 계산은 고정 공사 기준입니다. 작업보호자동차를 두지 않을 때 이 배치를 따릅니다.' }));
    }
    if (r.geom && r.items.length) {
      const f1 = h('div', { class: 'fig' }); f1.innerHTML = RB.svg(r, 0, r.total, 640, 150);
      const sv = RB.startView(r), cut = sv[1] < r.total;
      const f2 = h('div', { class: 'fig' }); f2.innerHTML = RB.svg(r, ...sv, 640, 190);
      box.append(h('h3', { text: '전체 도식 (위에서 본 모습, 주황 점=콘, 파랑=표지판)' }), f1, h('h3', { text: cut ? '시작부 상세 (완화구간~작업구간 앞부분)' : '완화구간~종결구간 상세' }), f2);
      if (cut) { const f3 = h('div', { class: 'fig' }); f3.innerHTML = RB.svg(r, ...RB.endView(r), 640, 190); box.append(h('h3', { text: '끝부분 상세 (작업구간 끝~종결구간)' }), f3); }
    }
    (r.notes || []).forEach((n) => box.append(h('div', { class: 'verdict warn', text: n })));
    const msgs = [...(r.assumptions || [])];
    if (r.missing && r.missing.length) box.append(h('div', { class: 'verdict warn', text: '빠진 값: ' + r.missing.join(', ') }));
    if (msgs.length) box.append(h('details', null, h('summary', { class: 'small', text: `적용한 가정·안내 ${msgs.length}건` }), h('ul', { class: 'small' }, msgs.map((m) => h('li', { text: m })))));
    box.append(h('p', { class: 'small muted', text: G.source + ' 확인하지 못한 항목: ' + G.unverified.join(' / ') }));
  }
  const STL = { orig: '원문 대조', search: '검색본 확인', todo: '확인 필요' };
  const chip = (st) => h('span', { class: 'chip ' + (st === 'orig' ? 'search' : st), text: STL[st] || '확인 필요' });
  function lawCard(l) {
    return h('div', { class: 'law' }, h('b', { text: l.name + ' ' + l.article }), chip(l.status), h('p', { text: l.body }), h('p', { class: 'muted', text: '주의: ' + l.caution }), h('p', { class: 'small muted', text: '확인일 ' + (l.status === 'orig' ? '2026-12-14' : LAW.checked) }), h('a', { href: l.url, target: '_blank', rel: 'noopener', text: l.url }));
  }
  function renderLaw() {
    const box = $('lawBox'); box.textContent = '';
    const rd = ROADS[S.road];
    box.append(h('div', { class: 'verdict', text: LAW.statusNote }));
    box.append(h('h3', { text: `${rd.label} 협의처` }));
    box.append(h('table', null,
      h('tr', null, h('th', { text: '도로관리청' }), h('td', null, rd.agency, chip(rd.agencyStatus))),
      h('tr', null, h('th', { text: '경찰' }), h('td', null, rd.police, chip('todo')))));
    box.append(h('h3', { text: '진행 순서' }));
    const byId = Object.fromEntries(LAW.laws.map((l) => [l.id, l]));
    box.append(h('ol', { class: 'steps' }, LAW.steps.map((st) => h('li', null, st.text, h('div', { class: 'small muted' }, '근거: ' + st.laws.map((i) => byId[i].name + ' ' + byId[i].article).join(' · '))))));
    box.append(h('h3', { text: '근거 법령·지침' }));
    rd.laws.map((i) => byId[i]).forEach((l) => box.append(lawCard(l)));
    box.append(h('details', null, h('summary', { class: 'small', text: '내용을 확인하지 못한 항목' }), byId.workzone ? lawCard(byId.workzone) : '', byId.road76 ? lawCard(byId.road76) : '', byId.fsa ? lawCard(byId.fsa) : '', byId.moleg ? lawCard(byId.moleg) : ''));
  }

  // ---- 연락처 ----
  function saveContacts() { return store.set('rbplan.contacts.v1', contacts); }
  function renderContacts() {
    const box = $('contacts'); box.textContent = '';
    contacts.forEach((c) => {
      const v = {}; const inp = (k, label, extra) => { const i = h('input', Object.assign({ value: c[k] || '', 'aria-label': c.role + ' ' + label, placeholder: label }, extra || {})); v[k] = i; return h('label', null, label, i); };
      const tel = h('a', { class: 'call' + (c.phone ? '' : ' off'), href: c.phone ? 'tel:' + c.phone.replace(/[^0-9+]/g, '') : '#', text: '전화' });
      const card = h('div', { class: 'ct', 'data-id': c.id },
        h('div', { class: 'top' }, h('b', { text: c.role }), tel),
        h('div', { class: 'fields' }, inp('company', '업체·기관명'), inp('person', '담당자'), inp('phone', '전화번호', { inputmode: 'tel' }), inp('memo', '메모')));
      const ok = h('button', { class: 'primary', type: 'button', text: '저장' });
      ok.addEventListener('click', () => { ['company', 'person', 'phone', 'memo'].forEach((k) => { c[k] = v[k].value.trim(); }); saveContacts(); renderContacts(); });
      const del = h('button', { class: 'danger', type: 'button', text: '삭제' });
      del.addEventListener('click', () => { if (confirm(`${c.role} 연락처를 삭제할까요?`)) { contacts = contacts.filter((x) => x.id !== c.id); saveContacts(); renderContacts(); } });
      card.append(h('div', { class: 'btns' }, ok, del)); box.append(card);
    });
  }

  // ---- 계획 저장·불러오기 ----
  const planKey = () => (S.project || '(프로젝트 미입력)') + ' / ' + (S.facility || '(시설물 미입력)');
  function savePlan() {
    if (!S.project.trim() && !S.facility.trim()) { alert('프로젝트나 시설물명을 먼저 입력하세요.'); return; }
    const all = store.get('rbplan.plans.v1', {}); all[planKey()] = Object.assign({}, S, { savedAt: new Date().toISOString() });
    if (!store.set('rbplan.plans.v1', all)) alert('저장하지 못했습니다(저장 공간 부족 또는 시크릿 모드).'); else { $('saveBtn').textContent = '저장됨'; setTimeout(() => { $('saveBtn').textContent = '계획 저장'; }, 1500); }
    listPlans();
  }
  function listPlans() {
    const box = $('plans'); const all = store.get('rbplan.plans.v1', {}); box.textContent = '';
    const keys = Object.keys(all);
    if (!keys.length) { box.append(h('p', { class: 'small muted', text: '저장한 계획이 없습니다.' })); return; }
    keys.sort().forEach((k) => {
      const ld = h('button', { class: 'ghost', type: 'button', text: '불러오기' }); const rm = h('button', { class: 'danger', type: 'button', text: '삭제' });
      ld.addEventListener('click', () => { S = Object.assign({}, DEF, all[k]); persist(); bindFields(); segs(); pick = hasAB() ? 'done' : 'A'; OSM = null; osmState = ''; sel = null; if (M) { M.ab('A', null); M.ab('B', null); } if (M && hasPos()) M.setView(parseFloat(S.lat), parseFloat(S.lon), 16); render(); box.hidden = true; if (hasAB()) loadRoad().then(() => { render(); fitRoad(); }); });
      rm.addEventListener('click', () => { if (confirm(`'${k}' 계획을 삭제할까요?`)) { delete all[k]; store.set('rbplan.plans.v1', all); listPlans(); } });
      box.append(h('div', { class: 'pl' }, h('span', { text: k + (all[k].savedAt ? '  (' + all[k].savedAt.slice(0, 10) + ')' : '') }), ld, rm));
    });
  }

  // ---- 계획서(인쇄) ----
  function buildReport() {
    const R = $('report'); R.textContent = ''; const r = last; const rd = ROADS[S.road];
    const kv = (rows) => h('table', null, rows.map(([a, b]) => h('tr', null, h('th', { text: a }), h('td', { text: b }))));
    const cl = { shoulder: '갓길', lane1: '1차로', lane2: '2차로', full: '전면' }[S.closure];
    R.append(h('h1', { text: '도로차단계획서' }));
    R.append(kv([['프로젝트', S.project || '-'], ['시설물', S.facility || '-'], ['점검 일시', `${S.date || '(날짜 미입력)'} ${S.t1}~${S.t2} (${S.night ? '야간' : '주간'})`],
      ['위치', S.lat && S.lon ? `${S.lat}, ${S.lon}  https://www.openstreetmap.org/?mlat=${S.lat}&mlon=${S.lon}#map=17/${S.lat}/${S.lon}` : '(좌표 미입력)'], ['작업구간 양 끝(A·B)', hasAB() ? `A ${S.aLat}, ${S.aLon} / B ${S.bLat}, ${S.bLon} · ${dirText()}` : '(지도에서 찍지 않음)'], ['맞춘 도로', !hasAB() || !RP ? '-' : (RP.mode === 'road' ? (RP.usedLabel || '이름 없음') : '도로선 없이 곧게 그림') + (roadConfirmed() ? ' (현장 담당자 확인)' : ' (확인 안 함)')], ['주소', S.addr || '-'],
      ['도로', `${rd.label} ${S.routeName || ''} · ${S.area === 'urban' ? '도시부' : '지방부'} · 편도 ${S.lanes}차로 · 차로 폭 ${S.laneW} m · 제한속도 ${S.speed} km/h${S.aadt ? ' · 교통량 ' + f(S.aadt) + ' 대/일' : ''}`],
      ['도로관리청', S.agency || rd.agency], ['차단 방식', `${cl} 차단 · 작업구간 ${S.workLen} m${S.workSrc === 'road' ? ' (지도에서 도로 따라 잰 값)' : S.workSrc === 'line' ? ' (지도에서 곧게 잰 값)' : ''}`]]));
    if (r.ok) {
      const sec = h('div', null, h('h3', { text: '차단 구간과 안전시설 (지침 표 기준 계산값)' }));
      const t = h('table', null, h('tr', null, h('th', { text: '구간' }), h('th', { class: 'n', text: '길이(m)' }), h('th', { text: '근거' })));
      r.segments.forEach((sg) => t.append(h('tr', null, h('td', { text: sg.name }), h('td', { class: 'n', text: f(sg.to - sg.from) }), h('td', { text: sg.basis }))));
      sec.append(t);
      sec.append(kv([['콘', r.counts.cone === null ? '계산하지 않음(전면 차단)' : `${f(r.counts.cone)} EA (완화 ${r.counts.coneTaper}, 완충·작업 ${r.counts.coneWork}, 종결 ${r.counts.coneTerm})`], ['주의표지', `${r.counts.sign} EA (완화구간 시점 전방 ${r.signPlan.list.map((x) => x.d + ' m').join(', ')}, ${r.signPlan.basis})`], ['규제표지', `${r.counts.reg} EA (${r.signPlan.reg.text})`],
        ...(r.guard ? [['공사 구분', r.guard.type === 'short' ? '단시간 공사' : '이동 공사'], ['작업보호자동차', `${r.guard.protect} (${r.guard.basis})`], ['충돌 안전거리', `${r.guard.crash} m 이상 (${r.guard.crashBasis})`]] : []),
        ['유도차량·신호수·야간 시설', '기준 확인 필요(계산하지 않음)']]));
      if (r.geom && r.items.length) { const fg = h('div', { class: 'fig' }); fg.innerHTML = RB.svg(r, 0, r.total, 700, 150); const sv = RB.startView(r); const fg2 = h('div', { class: 'fig' }); fg2.innerHTML = RB.svg(r, ...sv, 700, 200); sec.append(fg, fg2); if (sv[1] < r.total) { const fg3 = h('div', { class: 'fig' }); fg3.innerHTML = RB.svg(r, ...RB.endView(r), 700, 200); sec.append(fg3); } }
      R.append(sec);
      const msgs = [...(r.notes || []), ...(r.assumptions || []), ...(r.missing || []).map((m) => '빠진 값: ' + m)];
      if (msgs.length) R.append(h('div', { class: 'box rsec' }, h('b', { text: '가정·유의 사항' }), h('ul', null, msgs.map((m) => h('li', { text: m })))));
    }
    const byId = Object.fromEntries(LAW.laws.map((l) => [l.id, l]));
    const lt = h('table', null, h('tr', null, h('th', { text: '근거' }), h('th', { text: '내용' }), h('th', { text: '상태' })));
    rd.laws.map((i) => byId[i]).forEach((l) => lt.append(h('tr', null, h('td', { text: l.name + ' ' + l.article }), h('td', { text: l.body + ' (' + l.caution + ')' }), h('td', { text: (STL[l.status] || '확인 필요') + ' · 확인일 ' + (l.status === 'orig' ? '2026-12-14' : LAW.checked) }))));
    R.append(h('div', { class: 'rsec' }, h('h3', { text: '근거 법령·지침' }), lt, h('p', { class: 'small', text: LAW.statusNote })));
    const ct = h('table', null, h('tr', null, h('th', { text: '구분' }), h('th', { text: '업체·기관' }), h('th', { text: '담당자' }), h('th', { text: '전화' }), h('th', { text: '메모' })));
    contacts.forEach((c) => ct.append(h('tr', null, h('td', { text: c.role }), h('td', { text: c.company }), h('td', { text: c.person }), h('td', { text: c.phone }), h('td', { text: c.memo }))));
    R.append(h('div', { class: 'rsec' }, h('h3', { text: '연락처' }), ct));
    R.append(h('div', { class: 'box rsec', text: '이 계획서는 참고용입니다. 최종 판단과 도로 점용 허가·경찰 신고 등 허가 신청은 점검자가 합니다. 지침 수치는 원문과 대조해 확인하세요.' }));
    R.append(h('p', { class: 'small', text: '작성: ' + new Date().toLocaleString('ko-KR') }));
  }

  // ---- 시작 ----
  bindFields(); segs(); renderContacts(); listPlans(); mapSettings();
  $('qBtn').addEventListener('click', search); $('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
  $('gpsBtn').addEventListener('click', gps);
  $('saveBtn').addEventListener('click', savePlan);
  $('loadBtn').addEventListener('click', () => { listPlans(); $('plans').hidden = !$('plans').hidden; });
  $('addContact').addEventListener('click', () => { contacts.push({ id: 'c' + Date.now(), role: $('newRole').value, company: '', person: '', phone: '', memo: '' }); saveContacts(); renderContacts(); });
  $('pdfBtn').addEventListener('click', () => { buildReport(); window.print(); });
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  initMap();
})();
