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
    pg.goto(base + "/"); pg.wait_for_selector(".tile")
    assert "안전진단 작업대" in pg.inner_text("h1")
    assert pg.locator(".tile").count() == 6, pg.locator(".tile").count()
    assert pg.locator(".grp").count() == 3 and pg.locator(".gh h2").first.inner_text() == "현장 가기 전"
    assert pg.locator("#updates li").count() >= 3
    assert pg.locator(".tile.empty").count() == 1
    assert pg.locator('a.tile:has-text("도로차단계획")').count() == 1
    assert pg.locator('a.tile:has-text("드론 촬영")').count() == 1 and pg.locator('a.tile:has-text("GPS 측량")').count() == 1
    pg.screenshot(path="/tmp/home.png")
    assert pg.locator('.sublist a:has-text("정기안전점검")').count() == 1
    assert pg.locator('.sublist .soon:has-text("정밀안전점검·정밀안전진단")').count() == 1
    pg.click('.sublist a:has-text("정기안전점검")'); pg.wait_for_selector(".step")
    assert pg.url.endswith("/periodic/")
    assert pg.locator(".step").count() == 4 and pg.locator(".step.soon").count() == 2 and pg.locator("#files .rows li").count() == 7
    pg.screenshot(path="/tmp/periodic.png")
    pg.click('.step a.card:has-text("현장 어플")'); pg.wait_for_selector("#fac option", state="attached")
    assert pg.url.endswith("/field/")
    pg.goto(base + "/"); pg.wait_for_selector(".tile")
    pg.click('.sublist a:has-text("수량산출")'); pg.wait_for_selector("#facGrid button")
    assert pg.url.endswith("/nde/")
    pg.click('a.back'); pg.wait_for_selector(".tile")
    assert pg.url.rstrip("/") == base
    assert pg.locator('.sublist a:has-text("데이터 정리")').count() == 1
    # 오늘 현장: 저장하면 드론 촬영 입력 칸에 자동으로 들어간다
    pg.goto(base + "/"); pg.wait_for_selector(".tile")
    pg.click("#site .lnk"); pg.fill("#sName", "시험현장"); pg.fill("#sFac", "시험교"); pg.fill("#sDate", "2026-12-20"); pg.click("#site button[type=submit]")
    assert "시험현장 · 시험교" in pg.inner_text("#site") and "2026-12-20" in pg.inner_text("#site")
    pg.goto(base + "/drone/"); pg.wait_for_selector("input")
    vals = pg.evaluate("[...document.querySelectorAll('input')].map(i => i.value)")
    assert "시험현장" in vals and "시험교" in vals and "2026-12-20" in vals, vals
    b.close()
assert not errs, errs
print("작업대 e2e 통과")
