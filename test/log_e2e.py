"""데이터 정리: 수량산출 결과에 맞춰 기록 칸이 생기고, 입력·엑셀 내보내기가 되는지 확인합니다."""
import http.server, threading, functools, zipfile, re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent.parent
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://localhost:{srv.server_address[1]}"
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, accept_downloads=True)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base + "/log/"); pg.wait_for_selector("#empty:not([hidden])")
    pg.goto(base + "/nde/"); pg.wait_for_selector("#facGrid button")
    pg.click('#facGrid button:has-text("교량")'); pg.click('#structGrid button:has-text("철근콘크리트교")')
    pg.fill("#newName", "시험교"); pg.click("#addBtn"); pg.wait_for_selector("#detail:not([hidden])")
    pg.fill('#detail input >> nth=0', "120"); pg.fill('#detail input >> nth=1', "3"); pg.fill('#detail input >> nth=2', "2")
    pg.wait_for_timeout(300)
    pg.goto(base + "/log/"); pg.wait_for_selector(".grp")
    n = pg.locator(".grp").count(); assert n > 3, n
    # 시험별 입력 칸 종류
    g_rebound = pg.locator('.grp:has-text("반발경도시험")').first
    assert g_rebound.locator(".ent.k-pos").count() >= 1
    g_rebar = pg.locator('.grp:has-text("철근탐사시험")').first
    g_rebar.locator(".add").click()  # 선택과업은 수량이 정해지지 않아 줄을 직접 추가
    g_rebar = pg.locator('.grp:has-text("철근탐사시험")').first
    assert g_rebar.locator(".ent.k-id").count() == 1
    g_carb = pg.locator('.grp:has-text("탄산화")').first
    assert g_carb.locator(".ent.k-val").count() >= 1
    # 입력 -> 진행 수 증가, 새로고침 후 유지
    g_rebound.locator(".ent input").first.fill("P1 거더 하면")
    g_rebar.locator(".ent input").nth(0).fill("T-01"); g_rebar.locator(".ent input").nth(1).fill("S1 슬래브")
    g_carb.locator(".ent input").nth(0).fill("P2 기둥"); g_carb.locator(".ent input").nth(1).fill("12.5")
    assert re.search(r"전체 기록 [1-9]\d* /", pg.inner_text("#sum")) or "3 /" in pg.inner_text("#sum"), pg.inner_text("#sum")
    pg.reload(); pg.wait_for_selector(".grp")
    assert pg.locator('.grp:has-text("탄산화") .ent input').nth(1).input_value() == "12.5"
    # 한 줄 추가
    before = g_rebound.locator(".ent").count(); g_rebound.locator(".add").click()
    assert pg.locator('.grp:has-text("반발경도시험")').first.locator(".ent").count() == before + 1
    pg.screenshot(path="/tmp/log.png")
    with pg.expect_download() as d: pg.click("#xlsxBtn")
    path = d.value.path(); z = zipfile.ZipFile(path); names = z.read("xl/workbook.xml").decode()
    assert "요약" in names and "철근탐사시험" in names and "탄산화깊이측정" in names, names
    ss = z.read("xl/sharedStrings.xml").decode() if "xl/sharedStrings.xml" in z.namelist() else "".join(z.read(n).decode() for n in z.namelist() if n.startswith("xl/worksheets"))
    assert "T-01" in ss and "P2 기둥" in ss
    b.close()
assert not errs, errs
print("데이터 정리 e2e 통과")
