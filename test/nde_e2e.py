"""비파괴 수량산출 화면을 헤드리스 크롬으로 실제 조작해 확인합니다."""
import http.server, threading, functools, zipfile, re, io, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://localhost:{srv.server_address[1]}/nde/index.html"
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(url); pg.wait_for_selector("#facGrid button")
    assert "규칙" in pg.inner_text("#edition")
    # 미등록 시설물
    pg.click('#facGrid button:has-text("댐")')
    assert "기준 미등록" in pg.inner_text("#structBox"), pg.inner_text("#structBox")
    # 교량 / PSC교
    pg.click('#facGrid button:has-text("교량")'); pg.click('#structGrid button:has-text("PSC교")')
    pg.fill("#newName", "학야교"); pg.click("#addBtn")
    pg.wait_for_selector("#res .item", state="attached")
    pg.click('.seg button:has-text("정밀안전진단")')
    pg.wait_for_selector("#res .item", state="attached")
    assert "점검자 선택" in pg.inner_text("#detail")
    pg.click('.choice label:has-text("거더 상부로 봄")')
    pg.fill('label:has-text("총연장") input', "300"); pg.fill('label:has-text("경간수") input', "3")
    pg.fill('label:has-text("경간장 50m") input', "8")
    pg.wait_for_function("[...document.querySelectorAll('[data-final]')].some(e=>e.textContent.includes('12'))", timeout=4000)
    item = pg.locator('.item:has-text("반발경도시험"):has-text("상부구조")').first
    assert item.locator(".final").inner_text().strip().startswith("12"), item.inner_text()
    low = pg.locator('.item:has-text("반발경도시험"):has-text("하부구조")').first
    assert low.locator(".final").inner_text().strip().startswith("8")
    # 시험별 한 줄: 칸에 값이 보이고, 칸을 누르면 입력창이 열림
    assert pg.locator(".mxrow").count() >= 3
    rid0 = item.get_attribute("data-id")
    assert not item.is_visible()
    assert pg.locator(f'[data-cell="{rid0}"]').inner_text().strip().endswith("12")
    pg.click(f'[data-cell="{rid0}"]'); assert item.is_visible()
    pg.screenshot(path="/tmp/nde_rows.png", full_page=True)
    # 과업지시서 값이 더 크면 채택
    item.locator(".srcs input").nth(0).fill("20")
    pg.wait_for_function("[...document.querySelectorAll('.final')].some(e=>e.textContent.includes('과업지시서'))", timeout=4000)
    txt = item.locator(".final").inner_text()
    assert txt.strip().startswith("20") and "과업지시서" in txt, txt
    # 근거 보기: 세부지침 숫자를 누르면 근거, 과업지시서는 값이 있을 때만, 없는 자료는 눌러도 열리지 않음
    rid = item.get_attribute("data-id")
    item.locator('[data-src="plan"]').click()
    assert not item.locator(f'[data-bsec="{rid}plan"]').is_visible()
    item.locator(f'[data-guide="{rid}"]').click()
    assert item.locator(f'[data-bsec="{rid}guide"]').is_visible()
    assert "정밀안전진단 기본과업" in item.locator(f'[data-bsec="{rid}guide"]').inner_text()
    assert "쪽" in item.locator(f'[data-bsec="{rid}guide"]').inner_text()
    item.locator('[data-src="task"]').click()
    assert item.locator(f'[data-bsec="{rid}task"]').is_visible() and not item.locator(f'[data-bsec="{rid}guide"]').is_visible()
    item.locator(f'[data-bsec="{rid}task"] textarea').fill("과업지시서 p.12 비파괴시험")
    # 개략도
    assert pg.locator("#fig svg").count() == 1
    fig = pg.locator("#fig svg").text_content()
    assert "상부구조" in fig and "하부구조" in fig and "반발경도 20" in fig and "반발경도 8" in fig, fig
    # 연장별 조정비: 기본 해제, 켜면 비율 선택 칸이 나타남
    assert pg.locator('label:has-text("조정비") select').count() == 0
    pg.locator('label:has-text("연장별 조정비 적용") input').check()
    pg.wait_for_selector('label:has-text("조정 적용 항목") select')
    pg.select_option('label:has-text("조정 적용 항목") select', "all")
    pg.wait_for_function("document.querySelector('[data-guide]') !== null")
    pg.wait_for_function("[...document.querySelectorAll('b.gv')].some(e=>e.textContent.trim()==='10')", timeout=4000)   # ⌈12×0.8⌉
    pg.locator('label:has-text("연장별 조정비 적용") input').uncheck()
    pg.wait_for_function("[...document.querySelectorAll('b.gv')].some(e=>e.textContent.trim()==='12')", timeout=4000)
    # 라멘식 하부구조
    pg.select_option('label:has-text("하부구조 형식") select', "라멘식")
    pg.wait_for_function("[...document.querySelectorAll('.item')].some(i=>i.textContent.includes('하부구조(라멘식)'))", timeout=4000)
    pg.select_option('label:has-text("하부구조 형식") select', "일반")
    # 지침이 정하지 않은 항목은 비어 있음
    crack = pg.locator('.item:has-text("균열깊이 조사")').first
    assert "입력 필요" in crack.locator(".final").inner_text() or "수량" in crack.locator(".final").inner_text()
    # 터널 추가
    pg.click('#facGrid button:has-text("터널")'); pg.click('#structGrid button >> nth=0')
    pg.fill("#newName", "S14터널"); pg.click("#addBtn")
    pg.fill('label:has-text("총연장") input', "1500")
    pg.wait_for_function("document.querySelector('#res .item')!==null")
    t = pg.locator('.item:has-text("탄산화 깊이 측정")').first.locator(".final").inner_text()
    assert t.strip().startswith("4"), t     # 점검: 2 + ceil(1500/1000)
    pg.select_option("#addRound", "floor")
    pg.wait_for_function("[...document.querySelectorAll('.item')].some(i=>i.textContent.includes('탄산화')&&/^3/.test(i.querySelector('.final').textContent.trim()))", timeout=4000)
    pg.select_option("#addRound", "ceil")
    # 엑셀
    with pg.expect_download() as d:
        pg.click("#xlsxBtn")
    z = zipfile.ZipFile(d.value.path())
    s1 = z.read("xl/worksheets/sheet1.xml").decode(); s2 = z.read("xl/worksheets/sheet2.xml").decode()
    assert "학야교" in s1 and "S14터널" in s1 and "반발경도시험" in s1 and "정밀안전진단" in s1
    assert "콘크리트(RC) 구조로 해석" in s2, "PSC 선택 기록 없음"
    assert "세부지침" in s1 and "쪽" in s1
    assert "과업지시서 p.12 비파괴시험" in s1, "과업지시서 근거 메모가 엑셀에 없음"
    # 새로 고침해도 남음
    pg.reload(); pg.wait_for_selector("#tabs button")
    assert pg.locator("#tabs button").count() == 2
    # 서비스워커 → 오프라인
    pg.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    ctx.set_offline(True); pg.reload(); pg.wait_for_selector("#tabs button")
    assert "규칙" in pg.inner_text("#edition")
    pg.screenshot(path="/tmp/nde_shot.png", full_page=False)
    b.close()
real = [e for e in errs if "Failed to load resource" not in e]
assert not real, real
print("nde e2e 통과")
