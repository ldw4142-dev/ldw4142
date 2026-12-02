"""샘플 현장기록을 만들고(일부러 틀린 행 포함) 가져오기 결과가 기대와 같은지 확인합니다."""
import datetime as dt, shutil, subprocess, sys, tempfile, json
from pathlib import Path
import openpyxl
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import 현장기록가져오기 as G

T = Path(tempfile.mkdtemp())
(T / "사진").mkdir()
H = ["사진번호", "구조물명", "조사일시", "부재", "경간", "세부위치", "손상종류", "균열폭_mm", "길이_m", "면적_m2", "신규기존", "전차사진번호", "GPS(참고)", "파일명"]
D = dt.datetime(2026, 12, 2, 10, 30)
F = "학야교 (광주방향)"
rows = [
 ["107", F, D, "거더", "P1-P2", "G2 하면 중앙", "균열", 0.3, 1.2, None, "신규", "", "", "107.jpg"],           # 정상
 ["106", F, D, "교면포장", "A1-P1", "A1 부근", "균열", None, 3.0, 0.5, "기존", "52", "", "106.jpg"],         # 정상
 ["105", F, D, "신축이음장치", "P2-A2", "A2", "누수", None, None, None, "기존", "40", "", "105.jpg"],      # 별칭 부재 → 정상
 ["104", F, D, "교대", "A1-P1", "", "크랙", 0.2, None, None, "신규", "", "", "104.jpg"],                   # 별칭 손상 → 정상
 ["103", F, D, "받침", "P1-P2", "", "백태", None, None, 0.2, "기존", "", "", "103.jpg"],                    # 기존인데 전차번호 없음
 ["102", F, D, "난간", "P1-P2", "", "균열", 12, None, None, "신규", "", "", "102.jpg"],                    # 균열폭 범위 밖
 ["101", F, D, "방호벽", "P1-P2", "", "박락", None, None, None, "신규", "", "", "101.jpg"],                # 부재 없음
 ["100", F, D, "거더", "P1-P2", "", "균열", "0.3?", None, None, "신규", "", "", "100.jpg"],               # 숫자 아님
 ["099", F, D, "거더", "P1-P2", "", "균열", 0.1, None, None, "신규", "", "", "없는사진.jpg"],            # 사진 없음
 ["107", F, D, "거더", "P1-P2", "", "균열", 0.1, None, None, "신규", "", "", "107.jpg"],                  # 사진번호 중복
 ["098", "학야고", D, "거더", "P1-P2", "", "균열", 0.1, None, None, "신규", "", "", "107.jpg"],           # 구조물 미등록
 ["097", F, dt.datetime(2027, 6, 1), "거더", "P1-P2", "", "균열", 0.1, None, None, "신규", "", "", "107.jpg"],  # 미래 날짜
]
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "손상"; ws.append(H)
for r in rows: ws.append(r)
m = wb.create_sheet("메타"); m.append(["스키마", 1])
xl = T / "현장기록.xlsx"; wb.save(xl)
for n in ("107", "106", "105", "104", "103", "102", "101", "100"):
    Image.new("RGB", (64, 48), (120, 130, 140)).save(T / "사진" / f"{n}.jpg")

cfg = G.load_config(Path(__file__).parent / "가져오기설정.예시.json")
today = dt.datetime(2026, 12, 2, 18, 0)
meta, recs, prob = G.process(xl, T / "사진", cfg, today=today)
by = {r["행"]: r for r in recs}
st = [by[i]["상태"] for i in range(2, 14)]
exp = ["정상", "정상", "정상", "정상", "확인필요", "확인필요", "확인필요", "확인필요", "확인필요", "제외", "제외", "확인필요"]
assert st == exp, (st, exp)
assert by[2]["균열폭표기"] == "cw=0.3㎜" and by[3]["균열폭표기"] is None
assert by[4]["부재"] == "신축이음" and by[5]["손상종류"] == "균열"
assert by[9]["균열폭_mm"] is None, "숫자가 아니면 빈칸"
out = T / "결과"
run, made = G.write_out(recs, out, "A")
assert set(made) == {F} and len(made[F]) == 10
wb2 = openpyxl.load_workbook(run / "학야교 (광주방향)" / "금회손상.xlsx"); w = wb2.active
assert w.max_row == 11 and len(list((run / "학야교 (광주방향)" / "사진").iterdir())) == 9
assert all(r["변경"] == "새 기록" for r in made[F])
# 같은 파일을 다시 가져오면 모두 '그대로', 한 행을 고치면 '이전과 다름'
meta, recs2, _ = G.process(xl, T / "사진", cfg, today=today)
G.write_out(recs2, out, "B")
assert all(r["변경"] == "그대로" for r in recs2 if r["상태"] != "제외")
wb3 = openpyxl.load_workbook(xl); wb3["손상"].cell(2, 8).value = 0.4; wb3.save(xl)
meta, recs3, _ = G.process(xl, T / "사진", cfg, today=today)
G.write_out(recs3, out, "C")
assert [r["사진번호"] for r in recs3 if r.get("변경") == "이전과 다름"] == ["107"]
# 원본은 바뀌지 않음(읽기 전용 원칙): 결과 폴더 밖에 새 파일이 생기지 않았는지
assert sorted(p.name for p in T.iterdir()) == ["결과", "사진", "현장기록.xlsx"]
# 열 이름만 달라도 읽힘 + 필수 열 없음 보고
wb4 = openpyxl.Workbook(); w4 = wb4.active; w4.title = "손상"; w4.append(["사진 번호", "구조물명", "조사 일시", "부재"]); w4.append(["1", F, D, "거더"]); wb4.save(T / "x.xlsx")
_, r4, p4 = G.process(T / "x.xlsx", None, cfg, today=today)
assert any("필수 열이 없습니다" in p and "손상종류" in p for p in p4), p4
print("시험 모두 통과")
print(G.report(xl, meta, recs, [], run, made)[:1800])
