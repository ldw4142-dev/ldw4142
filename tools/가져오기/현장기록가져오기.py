#!/usr/bin/env python3
"""현장 어플 내보내기(현장기록.xlsx + 사진 폴더)를 검증하고 작성기 '04 금회 현장조사' 칸 형태로 정리합니다.

원칙
- 읽기만 합니다. 원본 엑셀·사진은 건드리지 않고, 결과는 항상 새 폴더(시각 이름)에 만듭니다.
- 값을 만들어 내지 않습니다. 비어 있으면 빈칸으로 두고, 확인이 필요한 행은 '상태' 열과 보고서에 적습니다.
- 크기 표기는 규칙이 있는 균열폭 'cw=0.3㎜'만 만듭니다. 길이·면적은 숫자 그대로 둡니다.
사용: python 현장기록가져오기.py 현장기록.xlsx --사진 사진폴더 --설정 가져오기설정.json --출력 가져오기결과
"""
import argparse, datetime as dt, hashlib, json, re, shutil, sys
from pathlib import Path
import openpyxl

SCHEMA = 1
COLS = ["사진번호", "구조물명", "조사일시", "부재", "경간", "세부위치", "손상종류",
        "균열폭_mm", "길이_m", "면적_m2", "신규기존", "전차사진번호", "GPS(참고)", "파일명"]
REQUIRED = ["사진번호", "구조물명", "조사일시", "부재", "손상종류", "신규기존"]
OUT_COLS = ["사진번호", "구조물명", "조사일", "부재", "경간", "세부위치", "손상종류", "균열폭표기",
            "균열폭_mm", "길이_m", "면적_m2", "신규기존", "전차사진번호", "사진파일", "상태", "사유"]
BAD, CHECK, OK = "제외", "확인필요", "정상"


def norm(s):
    return re.sub(r"\s+", "", str(s)).strip() if s is not None else ""


def fix_name(s):
    return re.sub(r"\s+", " ", str(s)).strip() if s is not None else ""


def to_num(v):
    """숫자로 읽습니다. 비어 있으면 (None, None), 읽을 수 없으면 (None, 원문)."""
    if v is None or str(v).strip() == "":
        return None, None
    if isinstance(v, (int, float)):
        return float(v), None
    t = str(v).strip().replace(",", "")
    t = re.sub(r"(㎜|mm|m²|㎡|m2|m)$", "", t, flags=re.I).strip()
    try:
        return float(t), None
    except ValueError:
        return None, str(v)


def to_date(v):
    if isinstance(v, dt.datetime):
        return v
    if isinstance(v, dt.date):
        return dt.datetime(v.year, v.month, v.day)
    t = str(v or "").strip()
    for f in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d", "%Y.%m.%d", "%Y/%m/%d"):
        try:
            return dt.datetime.strptime(t, f)
        except ValueError:
            pass
    return None


def cw_text(mm):
    return None if mm is None else f"cw={mm:g}㎜"


def load_config(p):
    cfg = json.loads(Path(p).read_text(encoding="utf-8"))
    cfg.setdefault("균열폭_허용범위_mm", [0.05, 10.0])
    cfg.setdefault("별칭", {}).setdefault("열", {})
    cfg["별칭"].setdefault("부재", {})
    cfg["별칭"].setdefault("손상종류", {})
    return cfg


def read_sheet(path, cfg):
    wb = openpyxl.load_workbook(path, data_only=True)
    meta = {}
    if "메타" in wb.sheetnames:
        for r in wb["메타"].iter_rows(min_row=1, values_only=True):
            if r and r[0] is not None:
                meta[str(r[0]).strip()] = r[1] if len(r) > 1 else None
    name = "손상" if "손상" in wb.sheetnames else wb.sheetnames[0]
    ws = wb[name]
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return meta, [], [], ["빈 시트입니다"]
    alias = {norm(k): v for k, v in cfg["별칭"]["열"].items()}
    head = []
    for h in rows[0]:
        n = norm(h)
        head.append(alias.get(n, next((c for c in COLS if norm(c) == n), None)))
    problems = []
    missing = [c for c in REQUIRED if c not in head]
    if missing:
        problems.append("필수 열이 없습니다: " + ", ".join(missing))
    unknown = [str(h) for h, k in zip(rows[0], head) if k is None and h not in (None, "")]
    if unknown:
        problems.append("모르는 열(무시함): " + ", ".join(unknown))
    out = []
    for i, r in enumerate(rows[1:], start=2):
        if all(c in (None, "") for c in r):
            continue
        out.append((i, {k: c for k, c in zip(head, r) if k}))
    return meta, out, head, problems


def find_photo(photo_dir, name, no):
    if not photo_dir:
        return None
    base = Path(photo_dir)
    for cand in ([name] if name else []) + [f"{no}.jpg", f"{no}.jpeg", f"{no}.png", f"{no}.JPG"]:
        if cand and (base / str(cand)).is_file():
            return base / str(cand)
    return None


def process(xlsx, photo_dir, cfg, today=None):
    today = today or dt.datetime.now()
    meta, raw, head, problems = read_sheet(xlsx, cfg)
    facs = {norm(k): k for k in cfg["시설물"]}
    amap = {norm(k): v for k, v in cfg["별칭"]["부재"].items()}
    dmap = {norm(k): v for k, v in cfg["별칭"]["손상종류"].items()}
    lo, hi = cfg["균열폭_허용범위_mm"]
    recs, seen = [], {}
    for rowno, d in raw:
        iss, level = [], OK

        def flag(msg, lv=CHECK):
            nonlocal level
            iss.append(msg)
            if lv == BAD or level == OK:
                level = lv

        no = str(d.get("사진번호") or "").strip()
        fac_in = fix_name(d.get("구조물명"))
        fac = facs.get(norm(fac_in))
        if not no:
            flag("사진번호가 비어 있습니다", BAD)
        if not fac:
            flag(f"구조물명 '{fac_in}'이(가) 등록된 시설물이 아닙니다", BAD)
        key = (fac or fac_in, no)
        if no and key in seen:
            flag(f"사진번호 {no}이(가) {seen[key]}행과 겹칩니다", BAD)
        elif no:
            seen[key] = rowno
        when = to_date(d.get("조사일시"))
        if when is None:
            flag("조사일시를 읽을 수 없습니다")
        elif when > today + dt.timedelta(days=1):
            flag(f"조사일시 {when:%Y-%m-%d}이(가) 미래입니다")
        fcfg = cfg["시설물"].get(fac, {}) if fac else {}
        member = fix_name(d.get("부재"))
        member = amap.get(norm(member), member)
        if not member:
            flag("부재가 비어 있습니다")
        elif fcfg.get("부재") and member not in fcfg["부재"]:
            flag(f"부재 '{member}'이(가) 점검표 항목에 없습니다")
        span = fix_name(d.get("경간"))
        if span and fcfg.get("경간") and span not in fcfg["경간"]:
            flag(f"경간 '{span}'이(가) 이 시설물 경간 목록에 없습니다")
        kind = fix_name(d.get("손상종류"))
        kind = dmap.get(norm(kind), kind)
        if not kind:
            flag("손상종류가 비어 있습니다")
        elif cfg.get("손상종류") and kind not in cfg["손상종류"]:
            flag(f"손상종류 '{kind}'이(가) 목록에 없습니다")
        nums = {}
        for col in ("균열폭_mm", "길이_m", "면적_m2"):
            v, bad = to_num(d.get(col))
            if bad:
                flag(f"{col} '{bad}'을(를) 숫자로 읽을 수 없습니다 (빈칸으로 둠)")
            elif v is not None and v < 0:
                flag(f"{col}이(가) 음수입니다")
                v = None
            nums[col] = v
        cw = nums["균열폭_mm"]
        if cw is not None and not (lo <= cw <= hi):
            flag(f"균열폭 {cw:g}㎜이(가) 허용 범위 {lo:g}~{hi:g}㎜ 밖입니다 (입력 확인)")
        if cw is not None and "균열" not in kind:
            flag("균열폭이 있는데 손상종류가 균열이 아닙니다")
        ne = fix_name(d.get("신규기존"))
        prev = str(d.get("전차사진번호") or "").strip()
        if ne not in ("신규", "기존"):
            flag("신규/기존이 비어 있거나 '신규'·'기존'이 아닙니다")
        elif ne == "기존" and not prev:
            flag("기존 손상인데 전차 사진번호가 없습니다")
        elif ne == "신규" and prev:
            flag("신규 손상인데 전차 사진번호가 적혀 있습니다")
        photo = find_photo(photo_dir, d.get("파일명"), no)
        if photo is None:
            flag("사진 파일을 찾지 못했습니다")
        recs.append(dict(행=rowno, 사진번호=no, 구조물명=fac or fac_in, 조사일시=when, 부재=member,
                         경간=span, 세부위치=fix_name(d.get("세부위치")), 손상종류=kind,
                         균열폭표기=cw_text(cw), 균열폭_mm=cw, 길이_m=nums["길이_m"], 면적_m2=nums["면적_m2"],
                         신규기존=ne, 전차사진번호=prev, 사진=photo, 상태=level, 사유="; ".join(iss)))
    return meta, recs, problems


def sha(path):
    h = hashlib.sha1()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def safe(s):
    return re.sub(r'[\\/:*?"<>|]', "_", s).strip()


def write_out(recs, out_root, stamp):
    """구조물마다 폴더를 만들고 정리 엑셀과 사진을 둡니다. 이전 가져오기 기록과 비교해 바뀐 행을 알려 줍니다."""
    out_root = Path(out_root)
    out_root.mkdir(parents=True, exist_ok=True)
    ledger_p = out_root / "_가져오기기록.json"
    ledger = json.loads(ledger_p.read_text(encoding="utf-8")) if ledger_p.exists() else {}
    run = out_root / stamp
    made = {}
    for r in recs:
        if r["상태"] == BAD:
            r["변경"] = ""
            continue
        key = f"{r['구조물명']}|{r['사진번호']}"
        sig = hashlib.sha1(json.dumps([str(r[c]) for c in
              ("조사일시", "부재", "경간", "세부위치", "손상종류", "균열폭_mm", "길이_m", "면적_m2", "신규기존", "전차사진번호")],
              ensure_ascii=False).encode()).hexdigest() + "|" + (sha(r["사진"]) if r["사진"] else "")
        old = ledger.get(key)
        r["변경"] = "새 기록" if old is None else ("그대로" if old == sig else "이전과 다름")
        ledger[key] = sig
        made.setdefault(r["구조물명"], []).append(r)
    for fac, rs in made.items():
        d = run / safe(fac)
        (d / "사진").mkdir(parents=True, exist_ok=True)
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "금회손상"
        ws.append(OUT_COLS + ["변경"])
        for r in sorted(rs, key=lambda x: (x["조사일시"] or dt.datetime.max, x["사진번호"])):
            name = ""
            if r["사진"]:
                name = r["사진번호"] + Path(r["사진"]).suffix.lower()
                shutil.copy2(r["사진"], d / "사진" / name)
            ws.append([r["사진번호"], r["구조물명"], r["조사일시"].strftime("%Y-%m-%d") if r["조사일시"] else None,
                       r["부재"], r["경간"], r["세부위치"], r["손상종류"], r["균열폭표기"], r["균열폭_mm"],
                       r["길이_m"], r["면적_m2"], r["신규기존"], r["전차사진번호"], name, r["상태"], r["사유"], r["변경"]])
        for col, w in zip("ABCDEFGHIJKLMNOPQ", (10, 18, 12, 14, 8, 20, 12, 12, 10, 8, 10, 8, 12, 12, 10, 40, 10)):
            ws.column_dimensions[col].width = w
        ws.freeze_panes = "A2"
        wb.save(d / "금회손상.xlsx")
    ledger_p.write_text(json.dumps(ledger, ensure_ascii=False, indent=1), encoding="utf-8")
    return run, made


def report(xlsx, meta, recs, problems, run, made):
    n = len(recs)
    c = {k: sum(1 for r in recs if r["상태"] == k) for k in (OK, CHECK, BAD)}
    L = ["# 현장기록 가져오기 보고", f"파일: {Path(xlsx).name}  / 어플 기록 {n}건",
         f"스키마: 파일 {meta.get('스키마', '(없음)')} / 이 프로그램 {SCHEMA}"]
    if str(meta.get("스키마", SCHEMA)) != str(SCHEMA):
        L.append("  ※ 스키마가 다릅니다. 열 이름 대응을 먼저 확인하세요.")
    L += ["", "## 한 것", f"- 정상 {c[OK]}건 / 확인필요 {c[CHECK]}건(정리표에 포함, 사유 표시) / 제외 {c[BAD]}건(정리표에 없음)"]
    if run:
        L.append(f"- 결과 폴더: {run}")
    L += ["", "## 구조물별"]
    for fac, rs in made.items():
        new = sum(r["신규기존"] == "신규" for r in rs)
        old = sum(r["신규기존"] == "기존" for r in rs)
        cws = [r["균열폭_mm"] for r in rs if r["균열폭_mm"] is not None]
        days = sorted({r["조사일시"].date() for r in rs if r["조사일시"]})
        span = f"{days[0]} ~ {days[-1]}" if days else "(날짜 없음)"
        L.append(f"- {fac}: {len(rs)}건 (신규 {new} / 기존 {old}), 조사일 {span}" + (f", 최대 {cw_text(max(cws))}" if cws else ""))
    L += ["", "## 확인이 필요한 행"]
    bad = [r for r in recs if r["상태"] != OK]
    L += [f"- {r['행']}행 [{r['상태']}] 사진 {r['사진번호'] or '(없음)'}: {r['사유']}" for r in bad] or ["- 없음"]
    changed = [r for r in recs if r.get("변경") == "이전과 다름"]
    if changed:
        L += ["", "## 이전 가져오기와 달라진 기록"] + [f"- 사진 {r['사진번호']} ({r['구조물명']})" for r in changed]
    if problems:
        L += ["", "## 파일 문제"] + [f"- {p}" for p in problems]
    L += ["", "## 확인 못 함", "- 부재·손상종류 목록은 설정 파일 기준입니다. 실제 점검표 항목과 맞는지는 연결 점검 결과로 확인하세요.",
          "- 길이·면적의 보고서 표기 문구는 규칙이 없어 숫자만 옮겼습니다.", "",
          "## 다음", "- 정리표(금회손상.xlsx)를 작성기 04 금회 현장조사 칸에 넣고 [연결 점검]을 돌립니다."]
    return "\n".join(L)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("xlsx")
    ap.add_argument("--사진", dest="photos")
    ap.add_argument("--설정", dest="cfg", required=True)
    ap.add_argument("--출력", dest="out", default="가져오기결과")
    a = ap.parse_args(argv)
    cfg = load_config(a.cfg)
    meta, recs, problems = process(a.xlsx, a.photos, cfg)
    stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    run, made = write_out(recs, a.out, stamp) if recs else (None, {})
    txt = report(a.xlsx, meta, recs, problems, run, made)
    if run:
        (run / "가져오기보고.txt").write_text(txt, encoding="utf-8")
    print(txt)
    return 0


if __name__ == "__main__":
    sys.exit(main())
