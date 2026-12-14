"""도로차단계획 화면을 헤드리스 크롬으로 실제 조작해 확인합니다.
인터넷 밖 주소(지도 타일·주소 검색)는 막은 상태로 시험하므로 지도 화면 자체는 시험하지 못합니다(지도 없이도 계산·저장·계획서가 되는지 확인)."""
import http.server, threading, functools
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://localhost:{srv.server_address[1]}"
PHONE = "010-9876-5432"
errs, reqs = [], []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    pg = ctx.new_page()
    pg.add_init_script("window.print = () => { window.__printed = (window.__printed||0)+1; };")
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("request", lambda r: reqs.append((r.url, r.post_data or "")))
    pg.goto(base + "/roadblock/index.html"); pg.wait_for_selector("#resBox table")
    txt = lambda sel: pg.inner_text(sel)
    # 기본값(일반국도·지방부·60km/h·편도2차로·1차로 차단·작업구간 100 m)
    assert "500" in txt("#resBox") and "85" in txt("#resBox"), txt("#resBox")
    assert "15 EA" in txt("#resBox"), txt("#resBox")
    assert "4 EA" in txt("#resBox") and "500 m, 350 m, 200 m, 50 m" in txt("#resBox")   # 표 3.3 자동, 지침 그림 3.3 방식
    assert "확인 필요" in txt("#resBox")
    pg.fill('[data-k="signGap"]', "100"); assert "표 3.3 값은 150" in txt("#resBox")
    pg.fill('[data-k="signGap"]', "")
    pg.click('#typeSeg button:has-text("단시간")'); assert "작업보호자동차만 배치" not in txt("#resBox") and "1대 이상" in txt("#resBox") and "30 m 이상" in txt("#resBox"), txt("#resBox")
    pg.click('#typeSeg button:has-text("고정")')
    # 고속도로 선택 → 주의구간 1,500
    pg.click('#roadSeg button:has-text("고속도로")'); assert "1,500" in txt("#resBox"), txt("#resBox")
    assert "한국도로공사" in txt("#lawBox")
    # 법령 칸: 상태 표시와 확인일
    assert "원문 대조" in txt("#lawBox") and "검색본 확인" in txt("#lawBox") and "확인 필요" in txt("#lawBox") and "2026-12-09" in txt("#lawBox")
    pg.click('#roadSeg button:has-text("시군도")'); assert pg.input_value('[data-k="area"]') == "urban"
    # 2차로 차단은 편도 1차로에서 거부
    pg.fill('[data-k="lanes"]', "1"); pg.click('#closureSeg button:has-text("2차로")')
    assert "2차로 차단은" in txt("#resBox") or "계산에 필요한 값" in txt("#resBox"), txt("#resBox")
    pg.fill('[data-k="lanes"]', "2"); pg.click('#closureSeg button:has-text("전면")')
    assert "전면 차단은" in txt("#resBox"); pg.click('#closureSeg button:has-text("1차로")')
    # 연락처: 저장 → 전화 링크 → 새로고침 후 유지 → 삭제
    card = pg.locator('.ct:has(b:text-is("교량점검차"))')
    card.locator('input[placeholder="업체·기관명"]').fill("○○특수장비"); card.locator('input[placeholder="전화번호"]').fill(PHONE)
    card.locator("button:has-text('저장')").click()
    assert pg.locator('.ct:has(b:text-is("교량점검차")) a.call').get_attribute("href") == "tel:01098765432"
    pg.reload(); pg.wait_for_selector("#resBox table")
    assert pg.locator('.ct:has(b:text-is("교량점검차")) input[placeholder="전화번호"]').input_value() == PHONE
    pg.once("dialog", lambda d: d.accept()); pg.locator('.ct:has(b:text-is("고소작업차")) button:has-text("삭제")').click()
    assert pg.locator('.ct:has(b:text-is("고소작업차"))').count() == 0
    pg.select_option("#newRole", "기타"); pg.click("#addContact"); assert pg.locator('.ct:has(b:text-is("기타"))').count() == 1
    # 계획 저장·불러오기
    pg.fill('[data-k="project"]', "시험 프로젝트"); pg.fill('[data-k="facility"]', "시험교"); pg.fill('[data-k="speed"]', "80")
    pg.click("#saveBtn"); pg.fill('[data-k="speed"]', "50")
    pg.click("#loadBtn"); pg.wait_for_selector("#plans .pl"); pg.click('#plans .pl button:has-text("불러오기")')
    assert pg.input_value('[data-k="speed"]') == "80", pg.input_value('[data-k="speed"]')
    # 좌표 직접 입력 + 계획서
    pg.fill('[data-k="lat"]', "37.9"); pg.fill('[data-k="lon"]', "127.06"); pg.fill('[data-k="date"]', "2026-12-20")
    pg.click("#pdfBtn")
    assert pg.evaluate("window.__printed") == 1
    rep = pg.inner_text("#report")
    for need in ["도로차단계획서", "시험교", "2026-12-20", "37.9, 127.06", "점검자가 합니다", "교량점검차", PHONE, "근거 법령"]:
        assert need in rep, need
    pg.emulate_media(media="print"); pg.pdf(path="/tmp/rb_plan.pdf", format="A4")
    pg.emulate_media(media="screen"); pg.screenshot(path="/tmp/rb.png", full_page=True)
    # 지도 앱 연결 주소(좌표가 있을 때만 활성)
    nav = pg.get_attribute("#extNaver", "href"); kak = pg.get_attribute("#extKakao", "href")
    assert nav.startswith("nmap://route/car?dlat=37.9&dlng=127.06") and "appname=" in nav, nav
    assert kak == "kakaomap://route?ep=37.9,127.06&by=CAR", kak
    # 카카오 키를 넣었지만 불러오지 못하면 OpenStreetMap으로 대체 안내, 키는 계획에 저장되지 않음
    pg.click("summary:has-text('지도 설정')"); pg.select_option("#prov", "kakao"); pg.fill("#k_kakao", "TESTKEY1234")
    pg.click("#applyMap"); pg.wait_for_load_state(); pg.wait_for_function("document.getElementById('provNote').textContent.includes('대체') || document.getElementById('provNote').textContent.includes('키가 없어')", timeout=15000)
    pn = pg.text_content("#provNote"); assert "카카오맵" in pn and "OpenStreetMap" in pn, pn
    assert "TESTKEY1234" not in pg.evaluate("localStorage.getItem('rbplan.plans.v1')||''") and "TESTKEY1234" not in pg.evaluate("localStorage.getItem('rbplan.draft.v1')||''")
    assert "TESTKEY1234" in pg.evaluate("localStorage.getItem('rbplan.keys.v1')")
    # 전화번호는 서버로 나가지 않음
    assert not [r for r in reqs if PHONE in r[0] or PHONE in r[1] or "01098765432" in r[0]], "전화번호가 요청에 실림"
    assert not [r for r in reqs if r[1]], "본문이 있는 요청이 있음"
    b.close()
assert not errs, errs
import os; assert os.path.getsize("/tmp/rb_plan.pdf") > 5000
print("도로차단계획 e2e 통과")
