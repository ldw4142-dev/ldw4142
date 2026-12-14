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
  const R = await fetch('rules/drone.json', { cache: 'no-cache' }).then((r) => r.json());
  const E = window.DroneEngine;
  const KEY = { draft: 'drone.draft.v1', rig: 'drone.rig.v1', chk: 'drone.check.v1' };
  const DEF = { project: '', facility: '', date: '', t1: '09:00', t2: '11:00', lat: '', lon: '', alt: '', zone: 'unknown', night: false, shoot: true, purpose: '', holidays: '' };
  const RIGDEF = { model: '', maker: '', maxTakeoff: '', selfWeight: '', size: '', regNo: '', pilot: '', licType: '', licNo: '', business: '', insurance: '', bizReg: '' };
  let S = Object.assign({}, DEF, store.get(KEY.draft, {}));
  try { const st = JSON.parse(localStorage.getItem('site.v1')) || {}; if (!S.project && st.name) S.project = st.name; if (!S.facility && st.facility) S.facility = st.facility; if ('date' in S && !S.date && st.date) S.date = st.date; } catch (e) { /* 오늘 현장 값이 없으면 그대로 */ }
  let RG = Object.assign({}, RIGDEF, store.get(KEY.rig, {}));
  let CK = store.get(KEY.chk, {});
  const LEVEL = { req: '필요', rec: '권장', ok: '불필요·해당 없음', check: '확인 필요', na: '해당 없음' };
  const srcById = Object.fromEntries(R.sources.map((s) => [s.id, s]));

  // ---- 입력 ----
  R.zones.forEach((z) => $('zoneSel').append(h('option', { value: z.k, text: z.label })));
  document.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.dataset.k, isCk = el.type === 'checkbox';
    if (isCk) el.checked = !!S[k]; else el.value = S[k] ?? '';
    const on = () => { S[k] = isCk ? el.checked : el.value; store.set(KEY.draft, S); render(); };
    el.addEventListener('input', on); el.addEventListener('change', on);
  });
  document.querySelectorAll('[data-r]').forEach((el) => {
    const k = el.dataset.r; el.value = RG[k] ?? '';
    const on = () => { RG[k] = el.value; store.set(KEY.rig, RG); render(); };
    el.addEventListener('input', on); el.addEventListener('change', on);
  });
  $('resetBtn').addEventListener('click', () => {
    if (!confirm('이 화면의 현장·비행 조건 입력을 지울까요? (기종·조종자 칸은 남습니다)')) return;
    S = Object.assign({}, DEF); store.set(KEY.draft, S);
    document.querySelectorAll('[data-k]').forEach((el) => { if (el.type === 'checkbox') el.checked = !!S[el.dataset.k]; else el.value = S[el.dataset.k] ?? ''; });
    render();
  });
  $('gpsBtn').addEventListener('click', () => {
    const msg = $('gpsMsg');
    if (!navigator.geolocation) { msg.textContent = '이 기기에서는 위치를 못 가져옵니다.'; return; }
    msg.textContent = '위치 확인 중…';
    navigator.geolocation.getCurrentPosition((p) => {
      S.lat = p.coords.latitude.toFixed(6); S.lon = p.coords.longitude.toFixed(6); store.set(KEY.draft, S);
      document.querySelector('[data-k="lat"]').value = S.lat; document.querySelector('[data-k="lon"]').value = S.lon;
      msg.textContent = '채웠습니다.'; render();
    }, () => { msg.textContent = '위치 권한이 없거나 가져오지 못했습니다.'; }, { enableHighAccuracy: true, timeout: 15000 });
  });
  $('mapLink').href = R.links.onestop; $('goOnestop').href = R.links.onestop;

  const copy = async (text, btn) => {
    // 클립보드 쓰기가 막히거나 응답이 없으면 선택-복사 방식으로 대신합니다.
    let ok = false;
    try { ok = await Promise.race([navigator.clipboard.writeText(text).then(() => true), new Promise((r) => setTimeout(() => r(false), 800))]); } catch (e) { ok = false; }
    if (!ok) {
      const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } t.remove();
    }
    const o = btn.textContent; btn.textContent = ok ? '복사됨' : '복사 실패'; setTimeout(() => { btn.textContent = o; }, 1200);
  };
  const chipSrc = (ids) => (ids || []).map((id) => srcById[id] && h('a', { class: 'chip src', href: srcById[id].url, target: '_blank', rel: 'noopener', text: srcById[id].kind + ' · ' + srcById[id].title.replace(/^[^:]+: /, '').slice(0, 14) + (srcById[id].title.length > 20 ? '…' : '') }));

  // ---- 판정 ----
  function renderResult(r) {
    const box = $('resBox'); box.textContent = '';
    r.items.forEach((it) => box.append(h('div', { class: 'card', 'data-key': it.key },
      h('div', { class: 'top' }, h('b', { text: it.title }), h('span', { class: 'chip ' + it.level, text: LEVEL[it.level] })),
      h('p', { text: it.text }),
      it.src.length ? h('p', { class: 'small' }, chipSrc(it.src)) : null)));
    r.notes.forEach((n) => box.append(h('div', { class: 'verdict warn', text: n })));
    if (r.missing.length) box.append(h('div', { class: 'verdict', text: '입력하면 판정이 더 정확해집니다: ' + r.missing.join(', ') }));
  }

  // ---- 신청 방법 ----
  function howPanel(key, open) {
    const D = R[key];
    const d = h('details', { 'data-how': key, open: open ? true : false }, h('summary', { text: D.title }));
    d.append(h('div', { class: 'verdict', text: D.when }));
    if (D.whenSrc && D.whenSrc.length) d.append(h('p', { class: 'small' }, chipSrc(D.whenSrc)));
    D.steps.forEach((s, i) => d.append(h('div', { class: 'stp' }, h('i', { text: i + 1 }),
      h('div', null, h('b', { text: s.t }), s.ok ? null : h('span', { class: 'chip todo', text: s.note || '확인 필요' }), h('p', { text: s.b }), s.src.length ? h('p', { class: 'small' }, chipSrc(s.src)) : null))));
    d.append(h('p', { class: 'small', text: D.time }));
    if (D.warn) d.append(h('div', { class: 'verdict warn', text: D.warn }));
    if (D.stuck) { d.append(h('h3', { text: '막힐 때' })); d.append(h('ul', null, D.stuck.map((t) => h('li', { class: 'small', text: t })))); }
    d.append(h('div', { class: 'btnrow' }, h('a', { class: 'btn', href: R.links.onestop, target: '_blank', rel: 'noopener', text: '드론원스톱 열기' })));
    return d;
  }
  function renderHow() { const b = $('howBox'); b.textContent = ''; b.append(howPanel('howFlight', false), howPanel('howShoot', false)); }
  $('howBtn').addEventListener('click', () => {
    const d = document.querySelector('[data-how="howFlight"]'); d.open = true;
    $('sHow').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ---- 일정 ----
  function renderSchedule(r) {
    const box = $('schBox'); box.textContent = '';
    const sc = E.schedule(S.date, E.parseHolidays(S.holidays), R, r.items);
    if (!sc) { box.append(h('p', { class: 'muted small', text: '현장일을 입력하면 접수일을 계산합니다. 토·일은 쉬는 날로 보고, 공휴일은 위에 입력한 날만 뺍니다.' })); return; }
    const t = h('table', null, h('thead', null, h('tr', null, h('th', { text: '구분' }), h('th', { class: 'n', text: '날짜' }))));
    const tb = h('tbody'); tb.append(h('tr', null, h('td', { text: '현장일' }), h('td', { class: 'n', text: sc.siteDay })));
    sc.rows.filter((x) => x.on).forEach((x) => tb.append(h('tr', null, h('td', { text: x.label }), h('td', { class: 'n', text: x.date }))));
    t.append(tb); box.append(t, h('p', { class: 'muted small', text: '처리기간은 안내 글 기준이며 신청이 몰리면 더 걸립니다. 휴일이 끼면 더 일찍 넣으세요.' }));
  }
  function renderChecklist() {
    const box = $('chkBox'); box.textContent = ''; box.append(h('h3', { text: '체크리스트' }));
    R.checklist.forEach((c) => {
      const cb = h('input', { type: 'checkbox' }); cb.checked = !!CK[c.id];
      cb.addEventListener('change', () => { CK[c.id] = cb.checked; store.set(KEY.chk, CK); });
      box.append(h('label', { class: 'ck' }, cb, h('span', { class: 'when', text: c.when }), c.t));
    });
  }

  // ---- 신청서 값 ----
  function renderValues() {
    const box = $('valBox'); box.textContent = '';
    const pos = S.lat && S.lon ? `${S.lat}, ${S.lon}` : '';
    const when = S.date ? `${S.date} ${S.t1 || ''}~${S.t2 || ''}` : '';
    const rows = [['비행 일시', when], ['비행 좌표', pos], ['최대 고도(m)', S.alt], ['목적', S.purpose || (S.facility ? S.facility + ' 시설물 안전점검' : '')],
      ['기체 모델명', RG.model], ['제작사', RG.maker], ['최대이륙중량(kg)', RG.maxTakeoff], ['규격', RG.size], ['조종자', RG.pilot], ['자격', [RG.licType, RG.licNo].filter(Boolean).join(' ')]];
    rows.forEach(([k, v]) => {
      const btn = h('button', { class: 'ghost', type: 'button', text: '복사', disabled: !v });
      btn.addEventListener('click', () => copy(String(v), btn));
      box.append(h('div', { class: 'kv' }, h('span', { text: k }), h('code', { text: v || '미입력' }), btn));
    });
  }

  function renderSources() {
    $('statusNote').textContent = R.statusNote + ' (조사일 ' + R.checked + ')';
    const box = $('srcBox'); box.textContent = '';
    R.sources.forEach((s) => box.append(h('div', { class: 'law' }, h('b', { text: s.title }), h('span', { class: 'chip ' + (s.kind === '공식 안내' ? 'ok' : 'rec'), text: s.kind }),
      h('p', { class: 'small muted', text: s.date }), h('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.url }))));
  }

  function render() {
    const r = E.judge({ weight: RG.maxTakeoff, alt: S.alt, zone: S.zone, night: S.night, shoot: S.shoot, business: RG.business }, R);
    renderResult(r); renderSchedule(r); renderValues();
  }
  renderHow(); renderChecklist(); renderSources(); render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
