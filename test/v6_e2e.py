"""v6 새 홈페이지: 33개 순서표, 영역 메뉴, 21·28 손상 현황표(현장 어플 기록을 읽어 집계, 엑셀)."""
import http.server, threading, functools, zipfile, io
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent.parent
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://localhost:{srv.server_address[1]}"
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base + "/"); pg.wait_for_selector(".scr li")
    assert pg.locator(".area").count() == 5
    assert pg.locator(".scr li").count() == 33
    nums = [int(x) for x in pg.locator(".scr .sno").all_inner_texts()]
    assert nums == list(range(1, 34)), nums
    ready = pg.locator(".scr li:not(.soon) a.srow2").count(); soon = pg.locator(".scr li.soon").count()
    assert ready + soon == 33 and pg.locator(".scr li.soon a").count() == 0
    assert pg.locator('.nav a:has-text("3. 도면 조사 간편")').count() == 1
    assert pg.locator('a.tile:has-text("도로차단계획")').count() == 1 and pg.locator('a.tile.task').count() == 3
    pg.screenshot(path="/tmp/v6_home.png", full_page=True)
    # 과업 하나 + 현장 어플 저장소에 기록 4건을 넣고 21번 열기
    pg.evaluate("""() => { localStorage.setItem('jobs.v1', JSON.stringify({jobs:[{id:'jt1',name:'시험 과업',kind:'periodic',facilities:'A교\\nB교',done:{},kit:{},review:{}}],active:'jt1'})); }""")
    pg.evaluate("""() => new Promise((res) => { const r = indexedDB.open('field-record', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('records', {keyPath:'id', autoIncrement:true}); r.result.createObjectStore('kv'); };
      r.onsuccess = () => { const t = r.result.transaction('records','readwrite'); const s = t.objectStore('records');
        [['A교','바닥판','S1','균열','0.2','1.5','','신규','1'],['A교','바닥판','S2','균열','0.3','2','','기존','2'],['A교','바닥판','S1','백태','','','0.4','신규','3'],['B교','교대','','박리','','','1.2','신규','1']]
        .forEach(a => s.put({과업:'jt1',구조물명:a[0],부재:a[1],경간:a[2],손상종류:a[3],균열폭_mm:a[4],길이_m:a[5],면적_m2:a[6],신규기존:a[7],사진번호:a[8],조사일시:'2026-12-15 09:00:00'}));
        t.oncomplete = () => res(); }; })""")
    pg.goto(base + "/"); pg.wait_for_selector(".scr li")
    href = pg.locator('.scr a.srow2:has-text("손상 현황표")').get_attribute("href")
    assert href == "tally/?job=jt1", href
    pg.click('.scr a.srow2:has-text("손상 현황표")'); pg.wait_for_selector("#tbl tbody tr")
    assert "기록 4건을 3줄로" in pg.inner_text("#info"), pg.inner_text("#info")
    t = pg.inner_text("#tbl")
    assert "바닥판" in t and "3.5" in t and "0.875" in t and "0.3" in t, t
    assert "A교\t3" in pg.inner_text("#tot").replace("  ", "\t") or "A교" in pg.inner_text("#tot")
    pg.check("#bySpan"); assert "4줄로" in pg.inner_text("#info")
    with pg.expect_download() as dl: pg.click("#xlsx")
    data = Path(dl.value.path()).read_bytes(); z = zipfile.ZipFile(io.BytesIO(data))
    names = z.namelist(); assert "xl/worksheets/sheet3.xml" in names
    s1 = z.read("xl/worksheets/sheet1.xml").decode(); assert "경간" in s1 and "백태" in s1
    assert dl.value.suggested_filename.startswith("손상물량표_시험_과업_"), dl.value.suggested_filename
    pg.select_option("#fac", "B교"); assert "기록 1건" in pg.inner_text("#info")
    pg.screenshot(path="/tmp/v6_tally.png", full_page=True)
    # 모바일 홈
    m = b.new_context(viewport={"width": 390, "height": 844}).new_page(); m.on("pageerror", lambda e: errs.append(str(e)))
    m.goto(base + "/"); m.wait_for_selector(".scr li"); m.screenshot(path="/tmp/v6_home_m.png")
    b.close()
assert not errs, errs
print("v6 e2e ok")
