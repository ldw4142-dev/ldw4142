"""작업대(첫 화면)와 각 프로그램으로 가는 연결을 확인합니다."""
import http.server, threading, functools
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent.parent
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://localhost:{srv.server_address[1]}"
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pg = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base + "/"); pg.wait_for_selector(".ltile")
    assert "안전진단 작업대" in pg.inner_text("h1")
    # v5.10 홈(디자인 3안 큰 버튼 런처): 오늘 현장 띠 / 업무 3칸 / 도구 큰 버튼 / 내 PC 자동화 / 진행 중 과업 / 최근 업데이트 한 줄
    assert pg.locator("#site.band").count() == 1
    assert pg.locator("a.kind-tab").count() == 3
    assert pg.locator('a.jchip.add:has-text("첫 과업 등록")').count() == 1
    assert "최근 업데이트" in pg.inner_text("#updates")
    assert pg.locator(".mtile").count() >= 4 and pg.locator(".tile.empty").count() == 0
    for n in ("현장 어플", "과업 관리", "단계 수행 가이드", "도로차단계획", "드론 촬영", "GPS 측량", "보고서 구성 · 원본 자료"):
        assert pg.locator(f'a.ltile:has-text("{n}")').count() == 1, n
    pg.screenshot(path="/tmp/home.png")
    pg.fill("#searchTools", "gps")
    assert pg.locator(".ltile:visible").count() == 1 and "GPS" in pg.inner_text(".ltile:visible")
    pg.click("#fieldMode")
    assert pg.locator(".ltile:visible").count() == 6 and not pg.is_visible('.ltile[href="job/"]')
    pg.click("#fieldMode")
    pg.set_viewport_size({"width": 1280, "height": 900}); pg.screenshot(path="/tmp/home-pc.png"); pg.set_viewport_size({"width": 390, "height": 844})
    for n in ("정기안전점검", "정밀안전점검", "정밀안전진단"):
        assert pg.locator(f'a.kind-tab:has-text("{n}")').count() == 1, n
    # 정기안전점검 업무 화면 -> 현장 손상기록 -> 정기안전점검 프로그램
    pg.click('a.kind-tab:has-text("정기안전점검")'); pg.wait_for_selector(".prog")
    assert "/task/" in pg.url and pg.inner_text("h1") == "정기안전점검"
    assert pg.locator(".grp.wide").count() == 1 and pg.locator(".grp:not(.wide)").count() == 3 and pg.locator(".card").count() == 5
    assert "재료시험 기준이 없음" in pg.inner_text("body")
    assert pg.locator('a.prog[href="../report/?kind=periodic"]').count() == 1
    assert "완료한 달의 마지막 날" in pg.inner_text(".tright")
    pg.screenshot(path="/tmp/task.png")
    pg.click('a.prog:has-text("현장 손상기록")'); pg.wait_for_selector(".step")
    assert pg.url.endswith("/periodic/")
    assert pg.locator(".step").count() == 4 and pg.locator(".step.soon").count() == 1 and pg.locator("#files .rows li").count() == 7
    pg.screenshot(path="/tmp/periodic.png")
    pg.click('.step a.card:has-text("현장 어플")'); pg.wait_for_selector("#fac option", state="attached")
    assert pg.url.endswith("/field/")
    # 정밀안전점검 업무 화면 -> 비파괴 수량산출
    pg.goto(base + "/task/?id=precise-check"); pg.wait_for_selector(".prog")
    assert pg.inner_text("h1") == "정밀안전점검"
    assert pg.locator('.prog.nolink:has-text("현장 손상기록")').count() == 1
    pg.click('a.prog:has-text("비파괴 수량산출")'); pg.wait_for_selector("#facGrid button")
    assert pg.url.endswith("/nde/")
    pg.click('a.back'); pg.wait_for_selector(".ltile")
    assert pg.url.rstrip("/") == base
    # 정밀안전진단 업무 화면, 알 수 없는 id는 첫 업무로
    pg.goto(base + "/task/?id=diagnosis"); pg.wait_for_selector(".prog")
    assert pg.inner_text("h1") == "정밀안전진단" and pg.locator(".chip.st-design").count() == 2
    assert pg.locator('a.prog[href="../report/?kind=diagnosis"]').count() == 1
    pg.goto(base + "/task/?id=zzz"); pg.wait_for_selector(".prog"); assert pg.inner_text("h1") == "정기안전점검"
    # 데이터 정리(log)는 정밀안전점검 화면의 비파괴 시험 기록에서
    pg.goto(base + "/task/?id=precise-check"); pg.wait_for_selector(".prog")
    assert pg.locator('a.prog[href="../log/"]').count() == 1
    # 오늘 현장: 저장하면 드론 촬영 입력 칸에 자동으로 들어간다
    pg.goto(base + "/"); pg.wait_for_selector(".ltile")
    # 첫 .lnk는 '+ 새 과업' 링크라서 '직접 입력' 버튼을 누름. 과업이 없을 때는 점검일이 #site에 보이지 않음
    pg.click("#site button.lnk"); pg.fill("#sName", "시험현장"); pg.fill("#sFac", "시험교"); pg.fill("#sDate", "2026-12-20"); pg.click("#site button[type=submit]")
    assert "시험현장 · 시험교" in pg.inner_text("#site")
    pg.goto(base + "/drone/"); pg.wait_for_selector("input")
    vals = pg.evaluate("[...document.querySelectorAll('input')].map(i => i.value)")
    assert "시험현장" in vals and "시험교" in vals and "2026-12-20" in vals, vals
    pg.goto(base + "/")
    pg.wait_for_selector(".ltile")
    pg.evaluate("JOBS.save({jobs:[{...JOBS.blank(), id:'j1', name:'시험교'}], active:''})")
    pg.reload()
    pg.select_option("#site select", "j1")
    assert pg.get_attribute("#tools a:first-child", "href") == "field/?job=j1"
    assert "시험교" in pg.inner_text(".jchip.on")
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
    b.close()
assert not errs, errs
print("작업대 e2e 통과")
