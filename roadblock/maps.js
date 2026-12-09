// 지도 공급자 어댑터: OpenStreetMap / 브이월드(Leaflet), 카카오맵, 네이버 지도.
// 모두 같은 모양으로 쓴다: { setView, setMarker, clear, line, dot, search?, reverse? }.
// 키가 없거나 불러오기에 실패하면 create()가 예외를 던지고, 화면이 OpenStreetMap으로 대체한다.
(function (root) {
  'use strict';
  const loadScript = (src) => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    const t = setTimeout(() => rej(new Error('불러오는 시간 초과')), 10000);
    s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); rej(new Error('스크립트를 불러오지 못함(키·도메인 등록·인터넷 확인)')); };
    document.head.append(s);
  });
  const loadCss = (href) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.append(l); };

  // ---- Leaflet (OSM, 브이월드) ----
  async function leafletMap(kind, K, el, init, h) {
    if (!root.L) { loadCss('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'); await loadScript('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'); }
    if (!root.L) throw new Error('Leaflet을 불러오지 못함');
    const url = kind === 'vworld' ? `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(K.vkey)}/Base/{z}/{y}/{x}.png` : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const map = L.map(el).setView([init.lat, init.lon], init.zoom);
    L.tileLayer(url, { maxZoom: 19, attribution: kind === 'vworld' ? '© 국토교통부 브이월드' : '© OpenStreetMap' }).addTo(map);
    const marker = L.marker([init.lat, init.lon], { draggable: true, opacity: 0 }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    marker.on('dragend', () => { const p = marker.getLatLng(); h.onPick(p.lat, p.lng); });
    map.on('click', (e) => h.onPick(e.latlng.lat, e.latlng.lng));
    return {
      name: kind,
      setView: (la, lo, z) => map.setView([la, lo], z),
      setMarker: (la, lo, show) => { marker.setLatLng([la, lo]); marker.setOpacity(show ? 1 : 0); },
      clear: () => layer.clearLayers(),
      line: (a, b, color, w, tip) => { const l = L.polyline([a, b], { color, weight: w, opacity: .8 }).addTo(layer); if (tip) l.bindTooltip(tip); },
      dot: (p, kindDot) => { L.circleMarker(p, kindDot === 'sign' ? { radius: 5, color: '#1d5b88', fillColor: '#1d5b88', fillOpacity: 1, weight: 1 } : { radius: 3, color: '#e8590c', fillOpacity: 1, weight: 1 }).addTo(layer); }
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
    let shapes = [];
    const S = kakao.maps.services;
    const geo = new S.Geocoder(), places = new S.Places();
    return {
      name: 'kakao',
      setView: (la, lo, z) => { map.setCenter(ll(la, lo)); map.setLevel(Math.max(1, Math.min(14, 19 - z))); },
      setMarker: (la, lo, show) => { marker.setPosition(ll(la, lo)); marker.setMap(show ? map : null); },
      clear: () => { shapes.forEach((s) => s.setMap(null)); shapes = []; },
      line: (a, b, color, w) => { const l = new kakao.maps.Polyline({ path: [ll(a[0], a[1]), ll(b[0], b[1])], strokeWeight: w, strokeColor: color, strokeOpacity: .8 }); l.setMap(map); shapes.push(l); },
      dot: (p, kindDot) => { const c = new kakao.maps.Circle({ center: ll(p[0], p[1]), radius: kindDot === 'sign' ? 3 : 1.5, strokeWeight: 1, strokeColor: kindDot === 'sign' ? '#1d5b88' : '#e8590c', fillColor: kindDot === 'sign' ? '#1d5b88' : '#e8590c', fillOpacity: 1 }); c.setMap(map); shapes.push(c); },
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
    let shapes = [];
    const svc = naver.maps.Service;
    return {
      name: 'naver',
      setView: (la, lo, z) => { map.setCenter(ll(la, lo)); map.setZoom(z); },
      setMarker: (la, lo, show) => { marker.setPosition(ll(la, lo)); marker.setMap(show ? map : null); },
      clear: () => { shapes.forEach((s) => s.setMap(null)); shapes = []; },
      line: (a, b, color, w) => { shapes.push(new naver.maps.Polyline({ map, path: [ll(a[0], a[1]), ll(b[0], b[1])], strokeColor: color, strokeWeight: w, strokeOpacity: .8 })); },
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
