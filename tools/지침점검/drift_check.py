#!/usr/bin/env python3
"""세부지침이 개정됐는지 확인하고 규칙의 근거 쪽수를 채운다.

사용 (내 PC에서):
  python drift_check.py <규칙.json> <지침 폴더> [--pages] [--write]

  - 지침 폴더 아래(하위 폴더 포함)에서 번호(01, 02, …)로 hwpx·pdf를 찾습니다.
  - 규칙마다 저장해 둔 원문 구절(cite.quotes)이 새 지침 hwpx에 그대로 있는지 확인합니다.
    없으면 '바뀜' → 그 규칙의 숫자를 새 지침과 대조해 고쳐야 합니다.
  - 원본 파일의 크기·sha1이 규칙 만들 때와 다르면 '파일 바뀜'으로 알려 줍니다.
  - --pages : pdf(pdftotext 필요)에서 구절이 나오는 쪽을 찾아 표시합니다.
  - --write : 찾은 쪽수를 규칙 파일(cite.pdf_pages)에 저장합니다.
종료 코드: 0 이상 없음, 1 바뀐 규칙 있음, 2 원본 파일 못 찾음.
"""
import sys, os, re, json, glob, hashlib, unicodedata, subprocess

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hwpx_tables as H


def norm(s):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', s))


def find(folder, num, ext):
    hits = sorted(glob.glob(os.path.join(folder, '**', num + '. *' + ext), recursive=True))
    return hits[0] if hits else None


def pdf_pages(path):
    out = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True).stdout
    return [norm(p) for p in out.split('\f')]


def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    flags = {x for x in sys.argv[1:] if x.startswith('--')}
    if len(a) < 2:
        print(__doc__); return 2
    rules_path, folder = a[0], a[1]
    data = json.load(open(rules_path, encoding='utf-8'))
    texts, pages, missing, filechg = {}, {}, set(), []
    for num, meta in data['sources'].items():
        p = find(folder, num, '.hwpx')
        if not p:
            missing.add(num); continue
        raw = open(p, 'rb').read()
        if hashlib.sha1(raw).hexdigest() != meta['sha1']:
            filechg.append(f"{num} {os.path.basename(p)} (크기 {meta['size']} → {len(raw)})")
        texts[num] = norm(H.all_text(p))
        if '--pages' in flags:
            q = find(folder, num, '.pdf')
            if q:
                pages[num] = pdf_pages(q)
    changed, nopage = [], 0
    for k, v in (data.get('adjust') or {}).items():
        num0 = os.path.basename(v['cite']['file'])[:2]
        if num0 in texts:
            bad0 = [q for q in v['cite']['quotes'] if norm(q) not in texts[num0]]
            if bad0:
                changed.append(({'id': 'adjust:' + k, 'fac': k, 'test': '연장별 조정비', 'level': '', 'task': '', 'part': ''}, bad0))
    for r in data['rules']:
        num = os.path.basename(r['cite']['file'])[:2]
        if num in missing:
            continue
        bad = [q for q in r['cite']['quotes'] if norm(q) not in texts[num]]
        if bad:
            changed.append((r, bad))
        if num in pages:
            found = sorted({i + 1 for q in r['cite']['quotes'] for i, t in enumerate(pages[num]) if norm(q) in t})
            if found:
                r['cite']['pdf_pages'] = found
            else:
                nopage += 1
    print(f"규칙 {len(data['rules'])}개 점검 / 원본 못 찾음: {sorted(missing) or '없음'}")
    print('파일 바뀜:' if filechg else '파일 바뀜: 없음')
    for f in filechg:
        print('  -', f)
    print(f"원문 구절 바뀜(또는 사라짐): {len(changed)}개")
    for r, bad in changed:
        print(f"  [{r['id']}] {r['fac']} / {r['test']} / {r['level']} {r['task']} / {r['part']}")
        for q in bad:
            print('     못 찾은 구절:', q)
    if '--pages' in flags:
        print(f"쪽수를 못 찾은 규칙: {nopage}개")
    if '--write' in flags:
        json.dump(data, open(rules_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('규칙 파일에 쪽수 저장함')
    return 2 if missing and not texts else (1 if changed else 0)


if __name__ == '__main__':
    sys.exit(main())
