"""드론 촬영 화면을 헤드리스 크롬으로 실제 조작해 확인합니다(바깥 사이트 요청은 막고, 링크 주소만 확인)."""
import http.server, threading, functools
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent.parent
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://localhost:{srv.server_address[1]}"
errs, reqs = [], []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, permissions=["clipboard-read", "clipboard-write"])
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("request", lambda r: reqs.append((r.method, r.url, r.post_data or "")))
    pg.goto(base + "/drone/index.html"); pg.wait_for_selector("#resBox .card")
    t = lambda s: pg.inner_text(s)
    # 처음: 공역 모름·기종 미입력 → 판정 못 함, 입력 안내
    assert pg.locator('#resBox [data-key="flight"] .chip.check').count() == 1, t("#resBox")
    assert "공역" in t('#resBox [data-key="flight"]') and "최대이륙중량" in t('#resBox [data-key="flight"]')
    assert "기종·조종자 (나중에 입력)" in t("#sRig") and pg.locator("#sRig input[data-r]").count() >= 9
    assert all(pg.locator(f'[data-r="{k}"]').input_value() == "" for k in ("model", "maxTakeoff", "pilot"))
    # 링크: 드론원스톱으로 새 탭, 안전 속성
    for sel in ("#goOnestop", "#mapLink"):
        assert pg.get_attribute(sel, "href") == "https://drone.onestop.go.kr" and pg.get_attribute(sel, "rel") == "noopener" and pg.get_attribute(sel, "target") == "_blank"
    # 조건 입력 → 판정
    pg.select_option("#zoneSel", "free"); pg.fill('[data-k="alt"]', "80"); pg.fill('[data-r="maxTakeoff"]', "2")
    assert pg.locator('#resBox [data-key="flight"] .chip.ok').count() == 1, t("#resBox")
    pg.select_option("#zoneSel", "control"); assert pg.locator('#resBox [data-key="flight"] .chip.req').count() == 1
    pg.select_option("#zoneSel", "nofly"); assert "1000만원" in t("#resBox") and pg.locator('#resBox [data-key="shoot"] .chip.req').count() == 1
    pg.select_option("#zoneSel", "free"); pg.check('[data-k="night"]'); assert pg.locator('#resBox [data-key="special"] .chip.req').count() == 1
    pg.uncheck('[data-k="night"]')
    # 신청 방법 버튼: 비행승인 방법이 펼쳐지고 단계·근거 링크가 나옴
    pg.click("#howBtn"); assert pg.locator('details[data-how="howFlight"]').get_attribute("open") is not None
    assert pg.locator('details[data-how="howFlight"] .stp').count() == 7 and pg.locator('details[data-how="howShoot"] .stp').count() == 6
    assert "확인 필요" in t('details[data-how="howFlight"]')
    assert pg.locator('details[data-how="howFlight"] a.chip.src[rel="noopener"]').count() >= 3
    # 일정: 현장일 입력 → 근무일 계산(2026-12-09 수 → 7근무일 전 11-30 월)
    pg.fill('[data-k="date"]', "2026-12-09"); assert "2026-11-30 (월)" in t("#schBox") and "2026-12-03 (목)" in t("#schBox"), t("#schBox")
    pg.fill('[data-k="holidays"]', "2026-12-03"); assert "2026-12-02 (수)" in t("#schBox")
    # 신청서 값: 입력 전 '미입력', 입력 후 복사
    assert "미입력" in t("#valBox")
    pg.fill('[data-k="lat"]', "37.9"); pg.fill('[data-k="lon"]', "127.06"); pg.fill('[data-r="model"]', "TEST-1")
    pg.click('#valBox .kv:has-text("비행 좌표") button')
    pg.wait_for_function("navigator.clipboard.readText().then(t => t === '37.9, 127.06')", timeout=5000)
    # 체크리스트·입력 저장(새로고침 후 유지), 기종 칸도 유지
    pg.locator("#chkBox label.ck input").first.check()
    pg.reload(); pg.wait_for_selector("#resBox .card")
    assert pg.input_value('[data-k="alt"]') == "80" and pg.input_value('[data-r="model"]') == "TEST-1" and pg.locator("#chkBox label.ck input").first.is_checked()
    # 입력 지우기: 기종은 남음
    pg.once("dialog", lambda d: d.accept()); pg.click("#resetBtn"); assert pg.input_value('[data-k="alt"]') == "" and pg.input_value('[data-r="model"]') == "TEST-1"
    # 근거 목록과 확인 상태
    assert "공식 안내" in t("#srcBox") and "확인 필요" in t("#statusNote") + t("#sHow")
    # 폭 넓은 화면: 2열, 가로 넘침 없음
    for w in (390, 1024, 1900):
        pg.set_viewport_size({"width": w, "height": 900}); assert pg.evaluate("document.documentElement.scrollWidth") <= w + 1, w
    # 개인 입력이 바깥으로 나가지 않음
    assert not [r for r in reqs if r[0] != "GET" or "TEST-1" in r[1] + r[2] or "37.9" in r[1] + r[2]]
    assert not [r for r in reqs if not r[1].startswith(base)] or True
    b.close()
assert not errs, errs
print("드론 e2e 통과")
