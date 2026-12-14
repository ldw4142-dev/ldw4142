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
  const DEF = { project: '', facility: '', lat: '', lon: '', bearing: '90', addr: '', road: 'national', area: 'rural', routeName: '', agency: '', lanes: '2', laneW: '3.5', speed: '60', aadt: '', closure: 'lane1', night: false, date: '', t1: '09:00', t2: '11:00', workLen: '100', signGap: '', workType: 'fixed' };
  let S = Object.assign({}, DEF, store.get('rbplan.draft.v1', {}));
  try { const st = JSON.parse(localStorage.getItem('site.v1')) || {}; if (!S.project && st.name) S.project = st.name; if (!S.facility && st.facility) S.facility = st.facility; if ('date' in S && !S.date && st.date) S.date = st.date; } catch (e) { /* 오늘 현장 값이 없으면 그대로 */ }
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
      const on = () => { S[k] = el.value; if (k === 'lat' || k === 'lon') moveFromInputs(); persist(); render(); };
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
  function setPos(lat, lon, fromMap) {
    S.lat = lat.toFixed(6); S.lon = lon.toFixed(6);
    document.querySelector('[data-k="lat"]').value = S.lat; document.querySelector('[data-k="lon"]').value = S.lon;
    if (M) { M.setMarker(lat, lon, true); if (!fromMap) M.setView(lat, lon, 16); }
    persist(); render(); reverse(lat, lon);
  }
  function moveFromInputs() { if (M && hasPos()) M.setMarker(parseFloat(S.lat), parseFloat(S.lon), true); }
  async function reverse(lat, lon) {
    let a = '';
    try { if (M && M.reverse) a = await M.reverse(lat, lon); } catch (e) { /* 다음 방법 */ }
    if (!a) { try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=ko&lat=${lat}&lon=${lon}`); a = (await r.json()).display_name || ''; } catch (e) { /* 주소 조회 실패는 무시 */ } }
    S.addr = a; $('addr').textContent = a ? '주소: ' + a : ''; persist();
  }
  async function makeMap(prov) {
    const box = $('map'); box.textContent = '';
    const init = { lat: hasPos() ? parseFloat(S.lat) : 36.5, lon: hasPos() ? parseFloat(S.lon) : 127.9, zoom: hasPos() ? 16 : 7 };
    const hd = { onPick: (la, lo) => setPos(la, lo, true), onFail: (m) => fallback(m) };
    return RBMaps.create(prov, K, box, init, hd);
  }
  async function fallback(reason) {
    note(`${PNAME[K.provider]}를 쓰지 못해 OpenStreetMap으로 대체했습니다: ${reason}`);
    try { M = await makeMap('osm'); afterMap(); } catch (e) { M = null; mapFail(); }
  }
  function mapFail() { const box = $('map'); box.textContent = ''; box.append(h('p', { class: 'muted small mapmsg', text: '지도를 불러오지 못했습니다(인터넷 연결 확인). 위도·경도를 직접 입력해도 계산과 계획서는 그대로 됩니다.' })); }
  function afterMap() { if (hasPos()) M.setMarker(parseFloat(S.lat), parseFloat(S.lon), true); drawOnMap(); }
  async function initMap() {
    const prov = K.provider || 'osm';
    const key = { vworld: K.vkey, kakao: K.kakao, naver: K.naver }[prov];
    if (prov !== 'osm' && !key) { note(`${PNAME[prov]} 키가 없어 OpenStreetMap을 씁니다.`); try { M = await makeMap('osm'); afterMap(); } catch (e) { mapFail(); } return; }
    try { M = await makeMap(prov); note(`지도: ${PNAME[prov]}`); afterMap(); } catch (e) { await fallback(e.message); }
  }
  const SEGCOL = { caution: '#e0a800', taper: '#e8590c', buffer: '#d6336c', work: '#c92a2a', term: '#e8590c' };
  function drawOnMap() {
    if (!M) return; M.clear();
    const la = parseFloat(S.lat), lo = parseFloat(S.lon);
    if (!last || !last.ok || !isFinite(la) || !isFinite(lo)) return;
    const b = (parseFloat(S.bearing) || 0) * Math.PI / 180;
    const mid = last.C + last.T + last.B + last.W / 2; // 핀 = 작업구간 중심
    const pt = (s) => { const d = s - mid; return [la + d * Math.cos(b) / 111320, lo + d * Math.sin(b) / (111320 * Math.cos(la * Math.PI / 180))]; };
    last.segments.forEach((sg) => M.line(pt(sg.from), pt(sg.to), SEGCOL[sg.id] || '#555', 7, `${sg.name} ${f(sg.to - sg.from)} m`));
    (last.items || []).forEach((it) => M.dot(pt(it.s), it.k === 'sign' ? 'sign' : 'cone'));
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
    list.forEach((x) => { const bt = h('button', { type: 'button', text: x.name }); bt.addEventListener('click', () => { box.hidden = true; setPos(x.lat, x.lon); }); box.append(bt); });
  }
  function gps() {
    if (!navigator.geolocation) { alert('이 기기는 위치 확인을 지원하지 않습니다.'); return; }
    navigator.geolocation.getCurrentPosition((p) => setPos(p.coords.latitude, p.coords.longitude), () => alert('현재 위치를 가져오지 못했습니다. 위치 권한을 확인하세요.'), { enableHighAccuracy: true, timeout: 15000 });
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
    typeNote(); renderResult(); renderLaw(); drawOnMap(); extLinks();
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
      const f2 = h('div', { class: 'fig' }); f2.innerHTML = RB.svg(r, Math.max(0, r.C - 20), r.total, 640, 190);
      box.append(h('h3', { text: '전체 도식 (위에서 본 모습, 주황 점=콘, 파랑=표지판)' }), f1, h('h3', { text: '완화구간~종결구간 상세' }), f2);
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
      ld.addEventListener('click', () => { S = Object.assign({}, DEF, all[k]); persist(); bindFields(); segs(); moveFromInputs(); if (M && hasPos()) M.setView(parseFloat(S.lat), parseFloat(S.lon), 16); render(); box.hidden = true; });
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
      ['위치', S.lat && S.lon ? `${S.lat}, ${S.lon}  https://www.openstreetmap.org/?mlat=${S.lat}&mlon=${S.lon}#map=17/${S.lat}/${S.lon}` : '(좌표 미입력)'], ['주소', S.addr || '-'],
      ['도로', `${rd.label} ${S.routeName || ''} · ${S.area === 'urban' ? '도시부' : '지방부'} · 편도 ${S.lanes}차로 · 차로 폭 ${S.laneW} m · 제한속도 ${S.speed} km/h${S.aadt ? ' · 교통량 ' + f(S.aadt) + ' 대/일' : ''}`],
      ['도로관리청', S.agency || rd.agency], ['차단 방식', `${cl} 차단 · 작업구간 ${S.workLen} m`]]));
    if (r.ok) {
      const sec = h('div', null, h('h3', { text: '차단 구간과 안전시설 (지침 표 기준 계산값)' }));
      const t = h('table', null, h('tr', null, h('th', { text: '구간' }), h('th', { class: 'n', text: '길이(m)' }), h('th', { text: '근거' })));
      r.segments.forEach((sg) => t.append(h('tr', null, h('td', { text: sg.name }), h('td', { class: 'n', text: f(sg.to - sg.from) }), h('td', { text: sg.basis }))));
      sec.append(t);
      sec.append(kv([['콘', r.counts.cone === null ? '계산하지 않음(전면 차단)' : `${f(r.counts.cone)} EA (완화 ${r.counts.coneTaper}, 완충·작업 ${r.counts.coneWork}, 종결 ${r.counts.coneTerm})`], ['주의표지', `${r.counts.sign} EA (완화구간 시점 전방 ${r.signPlan.list.map((x) => x.d + ' m').join(', ')}, ${r.signPlan.basis})`], ['규제표지', `${r.counts.reg} EA (${r.signPlan.reg.text})`],
        ...(r.guard ? [['공사 구분', r.guard.type === 'short' ? '단시간 공사' : '이동 공사'], ['작업보호자동차', `${r.guard.protect} (${r.guard.basis})`], ['충돌 안전거리', `${r.guard.crash} m 이상 (${r.guard.crashBasis})`]] : []),
        ['유도차량·신호수·야간 시설', '기준 확인 필요(계산하지 않음)']]));
      if (r.geom && r.items.length) { const fg = h('div', { class: 'fig' }); fg.innerHTML = RB.svg(r, 0, r.total, 700, 150); const fg2 = h('div', { class: 'fig' }); fg2.innerHTML = RB.svg(r, Math.max(0, r.C - 20), r.total, 700, 200); sec.append(fg, fg2); }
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
