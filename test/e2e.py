"""헤드리스 크롬으로 어플을 실제로 조작하고, 내보낸 zip을 가져오기 프로그램에 넣어 끝까지 확인합니다."""
import http.server, threading, functools, zipfile, subprocess, sys, tempfile, json, io
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMP = ROOT / "tools" / "가져오기"
IMPORTER = IMP / "현장기록가져오기.py"
CFG = IMP / "가져오기설정.예시.json"
T = Path(tempfile.mkdtemp())

h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://localhost:{srv.server_address[1]}/field/index.html"

img = T / "p.jpg"; Image.new("RGB", (3000, 2000), (110, 120, 130)).save(img)
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(url); pg.wait_for_selector("#fac option", state="attached")
    assert pg.inner_text("#no-label").strip() == "사진번호 1", pg.inner_text("#no-label")
    pg.evaluate("navigator.serviceWorker.ready.then(() => 1)")   # 처음 열 때 캐시가 끝나야 오프라인에서 열림
    ctx.set_offline(True)                               # 이후는 모두 오프라인

    def record(member, span, detail, kind, cw, ln, ar, ne, prev):
        pg.set_input_files("#file", str(img))
        pg.wait_for_function("(()=>{const i=document.getElementById('preview');return !i.hidden && i.getBoundingClientRect().width>0})()", timeout=8000)
        pg.select_option("#member", member); pg.select_option("#span", span)
        pg.fill("#detail", detail)
        if kind: pg.click(f'#kinds button[data-k="{kind}"]')
        pg.fill("#cw", cw); pg.fill("#len", ln); pg.fill("#area", ar)
        pg.click(f'#isnew button[data-v="{ne}"]')
        if ne == "기존": pg.fill("#prev", prev)

    record("거더", "P1-P2", "G2 하면 중앙", "균열", "0.3", "1.2", "", "신규", "")
    assert pg.locator("#warn li").count() == 0, pg.locator("#warn").inner_text()
    pg.click("#save")
    pg.wait_for_function("document.getElementById('no-label').textContent.trim()==='사진번호 2'", timeout=4000)
    assert pg.input_value("#member") == "거더"           # 부재·경간은 이어서 유지
    record("교면포장", "A1-P1", "A1 부근", "균열", "0.2", "", "", "기존", "52")
    pg.click("#save")
    pg.wait_for_function("document.getElementById('no-label').textContent.trim()==='사진번호 3'", timeout=4000)
    record("받침", "P1-P2", "", "백태", "", "", "0.2", "기존", "")   # 기존인데 전차번호 없음 → 경고
    assert "전차 사진번호가 필요" in pg.locator("#warn").inner_text()
    pg.click("#save")                                    # 경고여도 저장은 됨
    pg.wait_for_function("document.getElementById('no-label').textContent.trim()==='사진번호 4'", timeout=4000)
    # 수정: 3번 기록에 전차번호 채우기
    pg.click('.bar button[data-tab="list"]')
    assert "3건" in pg.inner_text("#summary") and "확인 1" in pg.inner_text("#summary"), pg.inner_text("#summary")
    pg.click('.row:has-text("받침")'); pg.fill("#prev", "40"); pg.click("#save")
    pg.click('.bar button[data-tab="list"]')
    assert "확인 0" in pg.inner_text("#summary"), pg.inner_text("#summary")
    # 새로 고침해도 기록이 남는지(오프라인 상태에서 서비스워커 캐시로 열림)
    pg.reload(); pg.wait_for_selector("#fac option", state="attached")
    pg.click('.bar button[data-tab="list"]'); assert "3건" in pg.inner_text("#summary")
    pg.screenshot(path="/tmp/shot_list.png")
    pg.click('.bar button[data-tab="input"]'); pg.wait_for_timeout(300)
    pg.screenshot(path="/tmp/shot_input.png")
    pg.click('.bar button[data-tab="list"]')
    with pg.expect_download() as d:
        pg.click("#export")
    out = T / "내보내기.zip"; d.value.save_as(out)
    b.close()
assert not errs, errs

# 내보낸 파일을 풀어서 가져오기 프로그램에 넣음
X = T / "풀기"; zipfile.ZipFile(out).extractall(X)
names = sorted(p.relative_to(X).as_posix() for p in X.rglob("*") if p.is_file())
print("zip 내용:", names)
im = Image.open(X / "사진/학야교_광주방향_1.jpg"); print("사진 크기", im.size); assert max(im.size) == 1600
assert "현장기록.xlsx" in names and sum(n.startswith("사진/") for n in names) == 3
r = subprocess.run([sys.executable, str(IMPORTER), str(X / "현장기록.xlsx"), "--사진", str(X / "사진"), "--설정", str(CFG), "--출력", str(T / "결과")], capture_output=True, text=True)
print(r.stdout[:1500], r.stderr[-500:])
assert "정상 3건 / 확인필요 0건" in r.stdout, r.stdout
assert "신규 1 / 기존 2" in r.stdout and "cw=0.3㎜" in r.stdout
print("끝에서 끝까지 시험 통과")
