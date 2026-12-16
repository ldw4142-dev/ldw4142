// 지도 공급자 어댑터: OpenStreetMap / 브이월드(Leaflet), 카카오맵, 네이버 지도.
// 모두 같은 모양으로 쓴다: { setView, setMarker, clear, line, dot, path, pin, ab, fit, search?, reverse? }.
// path·pin은 도로선을 따라 그린 구간과 표지 핀, ab는 끌어 옮길 수 있는 작업구간 양 끝 A·B 표시.
// 키가 없거나 불러오기에 실패하면 create()가 예외를 던지고, 화면이 OpenStreetMap으로 대체한다.
(function (root) {
  'use strict';
  const loadScript = (src) => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    const t = setTimeout(() => rej(new Error('불러오는 시간 초과')), 10000);
    s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); rej(new Error('스크립트를 불러오지 못함(키·도메인 등록·인터넷 확인)')); };
    document.head.append(s);
  });
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pinEl = (label, cls, big) => { const d = document.createElement('div'); d.className = (big ? 'rbab ' : 'rbpin ') + (cls || ''); const sp = document.createElement('span'); sp.textContent = label; d.append(sp); return d; };
  // 지도 모양 파일(css)을 다 받은 뒤에 지도를 만든다. 못 받아도 5초 뒤 진행.
  const loadCss = (href) => new Promise((res) => {
    if ([...document.styleSheets].some((x) => x.href === href)) return res();
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href;
    const t = setTimeout(res, 5000); l.onload = l.onerror = () => { clearTimeout(t); res(); };
    document.head.append(l);
  });
  // 지도를 누르거나 끌 때 브라우저가 지도 칸으로 화면을 끌어 올리지 않게, 지도 칸에 포커스가 갈 때 화면 이동을 막는다.
  const noScrollFocus = (c) => { const f = HTMLElement.prototype.focus; c.focus = function (o) { f.call(this, Object.assign({ preventScroll: true }, o || {})); }; };

  // ---- Leaflet (OSM, 브이월드) ----
  async function leafletMap(kind, K, el, init, h) {
    if (!root.L) await Promise.all([loadCss('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'), loadScript('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js')]);
    if (!root.L) throw new Error('Leaflet을 불러오지 못함');
    const url = kind === 'vworld' ? `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(K.vkey)}/Base/{z}/{y}/{x}.png` : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    el.textContent = '';
    const map = L.map(el, { dragging: true, inertia: true }).setView([init.lat, init.lon], init.zoom);
    noScrollFocus(map.getContainer());
    L.tileLayer(url, { maxZoom: 19, attribution: kind === 'vworld' ? '© 국토교통부 브이월드' : '© OpenStreetMap' }).addTo(map);
    const marker = L.marker([init.lat, init.lon], { opacity: 0, interactive: false }).addTo(map); // 예전 한 점 표시(지금은 A·B 표시를 씀)
    const layer = L.layerGroup().addTo(map); const abm = {};
    map.on('click', (e) => h.onPick(e.latlng.lat, e.latlng.lng));
    return {
      name: kind,
      setView: (la, lo, z) => map.setView([la, lo], z),
      setMarker: (la, lo, show) => { marker.setLatLng([la, lo]); marker.setOpacity(show ? 1 : 0); },
      clear: () => layer.clearLayers(),
      line: (a, b, color, w, tip) => { const l = L.polyline([a, b], { color, weight: w, opacity: .8 }).addTo(layer); if (tip) l.bindTooltip(tip); },
      dot: (p, kindDot) => { L.circleMarker(p, kindDot === 'sign' ? { radius: 5, color: '#1d5b88', fillColor: '#1d5b88', fillOpacity: 1, weight: 1 } : { radius: 3, color: '#e8590c', fillOpacity: 1, weight: 1, bubblingMouseEvents: false }).addTo(layer); },
      path: (pts, color, w, tip, onClick, dash) => {
        const l = L.polyline(pts, { color, weight: w, opacity: .85, dashArray: dash ? '6 6' : null, bubblingMouseEvents: false }).addTo(layer);
        if (tip) l.bindTooltip(tip, { sticky: true }); if (onClick) l.on('click', onClick);
      },
      pin: (p, label, cls, tip, onClick) => {
        const m = L.marker(p, { keyboard: false, icon: L.divIcon({ className: 'rbpin ' + (cls || ''), html: '<span>' + esc(label) + '</span>', iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(layer);
        if (tip) m.bindTooltip(tip); if (onClick) m.on('click', onClick);
      },
      ab: (which, p) => {
        const m = abm[which];
        if (!p) { if (m) { map.removeLayer(m); delete abm[which]; } return; }
        if (m) { m.setLatLng(p); return; }
        abm[which] = L.marker(p, { draggable: true, keyboard: false, autoPanOnFocus: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'rbab', html: '<span>' + which + '</span>', iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(map);
        abm[which].on('dragend', () => { const q = abm[which].getLatLng(); if (h.onAB) h.onAB(which, q.lat, q.lng); });
      },
      fit: (pts) => { if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 17 }); }
    };
  }

  // ---- 카카오맵 ----
  async function kakaoMap(K, el, init, h) {
    await loadScript(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(K.kakao)}&libraries=services&autoload=false`);
    if (!root.kakao || !kakao.maps) throw new Error('카카오 지도 스크립트가 없음');
    await new Promise((r) => kakao.maps.load(r));
    const ll = (la, lo) => new kakao.maps.LatLng(la, lo);
    const level = Math.max(1, Math.min(14, 19 - init.zoom));
    const map = new kakao.maps.Map(el, { center: ll(init.lat, init.lon), level });
    const marker = new kakao.maps.Marker({ position: ll(init.lat, init.lon), draggable: true });
    kakao.maps.event.addListener(marker, 'dragend', () => { const p = marker.getPosition(); h.onPick(p.getLat(), p.getLng()); });
    kakao.maps.event.addListener(map, 'click', (e) => h.onPick(e.latLng.getLat(), e.latLng.getLng()));
    let shapes = []; const abm = {};
    const S = kakao.maps.services;
    const geo = new S.Geocoder(), places = new S.Places();
    return {
      name: 'kakao',
      setView: (la, lo, z) => { map.setCenter(ll(la, lo)); map.setLevel(Math.max(1, Math.min(14, 19 - z))); },
      setMarker: (la, lo, show) => { marker.setPosition(ll(la, lo)); marker.setMap(show ? map : null); },
      clear: () => { shapes.forEach((s) => s.setMap(null)); shapes = []; },
      line: (a, b, color, w) => { const l = new kakao.maps.Polyline({ path: [ll(a[0], a[1]), ll(b[0], b[1])], strokeWeight: w, strokeColor: color, strokeOpacity: .8 }); l.setMap(map); shapes.push(l); },
      dot: (p, kindDot) => { const c = new kakao.maps.Circle({ center: ll(p[0], p[1]), radius: kindDot === 'sign' ? 3 : 1.5, strokeWeight: 1, strokeColor: kindDot === 'sign' ? '#1d5b88' : '#e8590c', fillColor: kindDot === 'sign' ? '#1d5b88' : '#e8590c', fillOpacity: 1 }); c.setMap(map); shapes.push(c); },
      path: (pts, color, w, tip, onClick, dash) => { const l = new kakao.maps.Polyline({ path: pts.map((q) => ll(q[0], q[1])), strokeWeight: w, strokeColor: color, strokeOpacity: .85, strokeStyle: dash ? 'shortdash' : 'solid' }); l.setMap(map); shapes.push(l); if (onClick) kakao.maps.event.addListener(l, 'click', onClick); },
      pin: (p, label, cls, tip, onClick) => { const el2 = pinEl(label, cls); if (tip) el2.title = tip; if (onClick) el2.addEventListener('click', (e) => { e.stopPropagation(); onClick(); }); const o = new kakao.maps.CustomOverlay({ position: ll(p[0], p[1]), content: el2, xAnchor: .5, yAnchor: .5 }); o.setMap(map); shapes.push(o); },
      ab: (which, p) => {
        const m = abm[which];
        if (!p) { if (m) { m.mk.setMap(null); m.lb.setMap(null); delete abm[which]; } return; }
        if (m) { m.mk.setPosition(ll(p[0], p[1])); m.lb.setPosition(ll(p[0], p[1])); return; }
        const mk = new kakao.maps.Marker({ position: ll(p[0], p[1]), draggable: true, title: which }); mk.setMap(map);
        const lb = new kakao.maps.CustomOverlay({ position: ll(p[0], p[1]), content: pinEl(which, '', true), yAnchor: 2.2 }); lb.setMap(map);
        kakao.maps.event.addListener(mk, 'dragend', () => { const q = mk.getPosition(); lb.setPosition(q); if (h.onAB) h.onAB(which, q.getLat(), q.getLng()); });
        abm[which] = { mk, lb };
      },
      fit: (pts) => { if (!pts.length) return; const b = new kakao.maps.LatLngBounds(); pts.forEach((q) => b.extend(ll(q[0], q[1]))); map.setBounds(b); },
      search: (q) => new Promise((res) => {
        places.keywordSearch(q, (data, st) => {
          if (st === S.Status.OK && data.length) return res(data.slice(0, 6).map((d) => ({ name: `${d.place_name} (${d.address_name})`, lat: parseFloat(d.y), lon: parseFloat(d.x) })));
          geo.addressSearch(q, (d2, st2) => res(st2 === S.Status.OK ? d2.slice(0, 6).map((d) => ({ name: d.address_name, lat: parseFloat(d.y), lon: parseFloat(d.x) })) : []));
        });
      }),
      reverse: (la, lo) => new Promise((res) => geo.coord2Address(lo, la, (r, st) => res(st === S.Status.OK && r[0] ? ((r[0].road_address && r[0].road_address.address_name) || (r[0].address && r[0].address.address_name) || '') : '')))
    };
  }

  // ---- 네이버 지도 ----
  async function naverMap(K, el, init, h) {
    root.navermap_authFailure = () => { if (h.onFail) h.onFail('네이버 인증 실패(서비스 URL 등록·키 확인)'); };
    await loadScript(`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(K.naver)}&submodules=geocoder`);
    if (!root.naver || !naver.maps) throw new Error('네이버 지도 스크립트가 없음');
    const ll = (la, lo) => new naver.maps.LatLng(la, lo);
    const map = new naver.maps.Map(el, { center: ll(init.lat, init.lon), zoom: init.zoom });
    const marker = new naver.maps.Marker({ position: ll(init.lat, init.lon), draggable: true });
    naver.maps.Event.addListener(marker, 'dragend', () => { const p = marker.getPosition(); h.onPick(p.lat(), p.lng()); });
    naver.maps.Event.addListener(map, 'click', (e) => h.onPick(e.coord.lat(), e.coord.lng()));
    let shapes = []; const abm = {};
    const svc = naver.maps.Service;
    return {
      name: 'naver',
      setView: (la, lo, z) => { map.setCenter(ll(la, lo)); map.setZoom(z); },
      setMarker: (la, lo, show) => { marker.setPosition(ll(la, lo)); marker.setMap(show ? map : null); },
      clear: () => { shapes.forEach((s) => s.setMap(null)); shapes = []; },
      line: (a, b, color, w) => { shapes.push(new naver.maps.Polyline({ map, path: [ll(a[0], a[1]), ll(b[0], b[1])], strokeColor: color, strokeWeight: w, strokeOpacity: .8 })); },
      path: (pts, color, w, tip, onClick, dash) => { const l = new naver.maps.Polyline({ map, path: pts.map((q) => ll(q[0], q[1])), strokeColor: color, strokeWeight: w, strokeOpacity: .85, strokeStyle: dash ? 'shortdash' : 'solid', clickable: !!onClick }); shapes.push(l); if (onClick) naver.maps.Event.addListener(l, 'click', onClick); },
      pin: (p, label, cls, tip, onClick) => { const m = new naver.maps.Marker({ map, position: ll(p[0], p[1]), title: tip || '', icon: { content: pinEl(label, cls).outerHTML, anchor: new naver.maps.Point(12, 12) } }); shapes.push(m); if (onClick) naver.maps.Event.addListener(m, 'click', onClick); },
      ab: (which, p) => {
        const m = abm[which];
        if (!p) { if (m) { m.setMap(null); delete abm[which]; } return; }
        if (m) { m.setPosition(ll(p[0], p[1])); return; }
        const mk = new naver.maps.Marker({ map, position: ll(p[0], p[1]), draggable: true, zIndex: 1000, icon: { content: pinEl(which, '', true).outerHTML, anchor: new naver.maps.Point(15, 15) } });
        naver.maps.Event.addListener(mk, 'dragend', () => { const q = mk.getPosition(); if (h.onAB) h.onAB(which, q.lat(), q.lng()); });
        abm[which] = mk;
      },
      fit: (pts) => { if (!pts.length) return; const la = pts.map((q) => q[0]), lo = pts.map((q) => q[1]); map.fitBounds(new naver.maps.LatLngBounds(ll(Math.min(...la), Math.min(...lo)), ll(Math.max(...la), Math.max(...lo)))); },
      dot: (p, kindDot) => { shapes.push(new naver.maps.Circle({ map, center: ll(p[0], p[1]), radius: kindDot === 'sign' ? 3 : 1.5, strokeWeight: 1, strokeColor: kindDot === 'sign' ? '#1d5b88' : '#e8590c', fillColor: kindDot === 'sign' ? '#1d5b88' : '#e8590c', fillOpacity: 1 })); },
      // 네이버 지오코딩은 주소 검색용이라 시설물 이름은 못 찾는다(결과가 없으면 OpenStreetMap 검색으로 보충).
      search: (q) => new Promise((res) => svc.geocode({ query: q }, (st, r) => {
        const a = st === svc.Status.OK && r && r.v2 && r.v2.addresses ? r.v2.addresses : [];
        res(a.slice(0, 6).map((d) => ({ name: d.roadAddress || d.jibunAddress, lat: parseFloat(d.y), lon: parseFloat(d.x) })));
      })),
      reverse: (la, lo) => new Promise((res) => svc.reverseGeocode({ coords: ll(la, lo), orders: 'roadaddr,addr' }, (st, r) => {
        try { const rs = r.v2.address; res(st === svc.Status.OK ? (rs.roadAddress || rs.jibunAddress || '') : ''); } catch (e) { res(''); }
      }))
    };
  }

  async function create(kind, K, el, init, h) {
    if (kind === 'kakao') return kakaoMap(K, el, init, h);
    if (kind === 'naver') return naverMap(K, el, init, h);
    return leafletMap(kind, K, el, init, h);
  }
  root.RBMaps = { create };
})(typeof self !== 'undefined' ? self : this);
