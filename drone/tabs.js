// 드론 화면 단계 탭(현장 전 확인 → 신청 → 촬영 계획 → 촬영 후)과 맨 위 상태 띠.
// 마지막에 본 탭은 이 기기에만 기억합니다(drone.tab.v1). 주소 끝 #t2 처럼 열면 그 탭으로 엽니다.
(function () {
  'use strict';
  const KEY = 'drone.tab.v1';
  const tabs = [...document.querySelectorAll('[data-tab]')];
  const pans = [...document.querySelectorAll('[data-tabp]')];
  function show(n, scroll) {
    n = String(n);
    if (!pans.some((p) => p.dataset.tabp === n)) n = '1';
    tabs.forEach((t) => { const on = t.dataset.tab === n; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.classList.toggle('on', on); t.tabIndex = on ? 0 : -1; });
    pans.forEach((p) => { p.hidden = p.dataset.tabp !== n; });
    try { localStorage.setItem(KEY, n); } catch (e) { /* 저장 못 해도 탭은 바뀜 */ }
    if (scroll) { const bar = document.querySelector('.tabs'); if (bar && bar.scrollIntoView) bar.scrollIntoView({ block: 'start' }); }
    return n;
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.tab, false));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      const nx = tabs[(i + d + tabs.length) % tabs.length]; show(nx.dataset.tab, false); nx.focus(); e.preventDefault();
    });
  });
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go, true)));
  const m = /^#t([1-4])$/.exec(location.hash);
  let first = m ? m[1] : null;
  if (!first) { try { first = localStorage.getItem(KEY); } catch (e) { first = null; } }
  show(first || '1', false);
  // 상태 띠: tone = 'warn' | 'ok' | '' (색만 바뀜)
  function status(id, value, note, tone) {
    const el = document.getElementById(id); if (!el) return;
    el.querySelector('b').textContent = value || '-';
    el.querySelector('i').textContent = note || '';
    el.classList.toggle('warn', tone === 'warn'); el.classList.toggle('ok', tone === 'ok');
  }
  window.DroneTabs = { show, status };
})();
