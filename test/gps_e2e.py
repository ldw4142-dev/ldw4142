"""GPS 측량 화면을 헤드리스 크롬으로 실제 조작해 확인합니다."""
import http.server, threading, functools, csv, io
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent.parent
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://localhost:{srv.server_address[1]}"
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base + "/gps/index.html"); pg.wait_for_selector("#guideBox svg")
    t = lambda s: pg.inner_text(s)
    # 처음: 가이드(그림 2개·위치 표) 보이고, 장비 칸은 비어 있고, 연장·간격 없으면 계획표 안 만듦
    assert pg.locator("#guideBox svg").count() == 2 and "상단 전면 모서리" in t("#guideBox") and "배부름" in t("#guideBox")
    assert pg.input_value('[data-k="eqName"]') == "" and "간격은 적용 지침으로" in t("#planBox")
    assert pg.is_disabled("#toRec") and pg.is_disabled("#csvPlan")
    # 사용 순서 5단계, 확인 필요 표시
    assert pg.locator("#stepBox .stp").count() == 5 and "적용 기준 확인" in t("#stepBox")
    # 계획표: 연장 100, 간격 20, T·B → 12개
    pg.fill('[data-k="len"]', "100"); pg.fill('[data-k="gap"]', "20")
    assert "측점 12개" in t("#planBox") and pg.locator("#planBox tbody tr").count() == 12 and "T01" in t("#planBox") and "종점" in t("#planBox")
    pg.check('[data-code="M"]'); assert pg.locator("#planBox tbody tr").count() == 18
    pg.uncheck('[data-code="M"]')
    # 기록표로 보내기 → 12행, 한 번 더 눌러도 중복 안 됨
    pg.click("#toRec"); assert "기록 12건" in t("#recBox"); pg.click("#toRec"); assert "기록 12건" in t("#recBox")
    # 직접 기록 추가
    pg.fill("#rName", "T03"); pg.select_option("#rState", "고정(FIX)"); pg.fill("#rC1", "127.123456"); pg.fill("#rC2", "37.654321"); pg.fill("#rZ", "45.123"); pg.fill("#rMemo", "=cmd 시험")
    pg.click("#addRow"); assert "기록 13건" in t("#recBox") and pg.input_value("#rName") == ""
    # CSV 내려받기: 한글·수식 방지
    with pg.expect_download() as d: pg.click("#csvRec")
    raw = Path(d.value.path()).read_bytes(); assert raw.startswith(b"\xef\xbb\xbf")
    rows = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))
    assert rows[0] == ["측점명", "상태", "좌표①(경도·X)", "좌표②(위도·Y)", "표고(m)", "비고"] and len(rows) == 14, rows[:2]
    assert rows[-1][0] == "T03" and rows[-1][2] == "127.123456" and rows[-1][5] == "'=cmd 시험", rows[-1]
    with pg.expect_download() as d2: pg.click("#csvPlan")
    pr = list(csv.reader(io.StringIO(Path(d2.value.path()).read_bytes().decode("utf-8-sig")))); assert len(pr) == 13 and pr[0][0] == "측점명"
    # 새로고침 후 유지
    pg.fill('[data-k="eqName"]', "TEST-GNSS"); pg.reload(); pg.wait_for_selector("#guideBox svg")
    assert pg.input_value('[data-k="len"]') == "100" and "기록 13건" in t("#recBox") and pg.input_value('[data-k="eqName"]') == "TEST-GNSS"
    # 삭제, 전체 삭제
    pg.click('#recBox button:has-text("삭제") >> nth=0'); assert "기록 12건" in t("#recBox")
    pg.once("dialog", lambda d: d.accept()); pg.click("#clrRec"); assert "아직 기록이 없습니다" in t("#recBox")
    # 교량·터널 선택: 준비 중 안내
    pg.select_option("#kindSel", "bridge"); assert "준비 중" in t("#guideBox") and pg.locator("#guideBox svg").count() == 0
    pg.select_option("#kindSel", "wall"); assert pg.locator("#guideBox svg").count() == 2
    for w in (390, 1024, 1900):
        pg.set_viewport_size({"width": w, "height": 900}); assert pg.evaluate("document.documentElement.scrollWidth") <= w + 1, w
    b.close()
assert not errs, errs
print("GPS e2e 통과")
