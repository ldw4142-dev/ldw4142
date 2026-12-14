"""과업 범위표 화면을 헤드리스 크롬으로 실제 조작해 확인합니다."""
import http.server, threading, functools, io, csv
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
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base + "/scope/index.html?kind=diagnosis"); pg.wait_for_selector("#outBox table")
    t = lambda s: pg.inner_text(s)
    assert pg.input_value("#kindSel") == "diagnosis"
    assert "3.8.3 가 (p.31~32)" in t("#basicCite") and "[표 1.3] (p.199)" in t("#formCite")
    n0 = pg.locator("#outBox tbody tr").count(); assert n0 == 22, n0
    # 기본과업 축소 → 사유 없음 경고, 사유 쓰면 사라짐
    sel = pg.locator("#basicBox select").nth(7); sel.select_option("reduce")
    assert "사유가 없는 항목 1개" in t("#warnBox")
    pg.locator("#basicBox .why input").nth(7).fill("강재 부재 없음")
    assert "변경 1개" in t("#warnBox") and "축소: 강재 부재 없음" in t("#outBox")
    # 선택과업 체크하면 표에 추가
    pg.locator("#optBox input[type=checkbox][aria-label^='수중조사']").check()
    assert pg.locator("#outBox tbody tr").count() == n0 + 1 and "수중조사" in t("#outBox")
    # 추가 과업
    pg.fill("#xT", "드론 촬영"); pg.fill("#xWhy", "교각 상부 접근 곤란"); pg.click("#xAdd")
    assert "추가 1개" in t("#warnBox")
    # 새로고침해도 남음
    pg.reload(); pg.wait_for_selector("#outBox table"); assert "축소: 강재 부재 없음" in t("#outBox") and "드론 촬영" in t("#outBox")
    # CSV
    with pg.expect_download() as d: pg.click("#csv")
    txt = Path(d.value.path()).read_text(encoding="utf-8-sig"); rows = list(csv.reader(io.StringIO(txt)))
    assert rows[0] == ["구분", "과업항목", "지침상 과업", "금회 과업 내용", "비용 반영"] and len(rows) == n0 + 3
    # 정밀점검으로 바꾸면 따로 저장
    pg.select_option("#kindSel", "precise-check"); assert pg.locator("#outBox tbody tr").count() == 14 and "3.8.2 가" in t("#basicCite")
    pg.screenshot(path="/tmp/scope.png", full_page=True)
    # 작업대 업무 화면에서 링크
    pg.goto(base + "/task/?id=precise-check"); pg.wait_for_selector("a[href*='scope/']")
    b.close()
assert not errs, errs
print("과업 범위표 화면 시험 통과")
