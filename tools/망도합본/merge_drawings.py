#!/usr/bin/env python3
"""여러 외관조사망도 PDF를 도면번호(예: 007/013, 003-1/013) 순서로 하나의 PDF로 합본한다.

규칙(지침 내용 삭제 금지):
- 도면번호는 각 페이지 텍스트에서 정규식으로 읽는다. 표지(도면번호 없음)는 첫 파일의 것 1장만 쓴다.
- 같은 도면번호가 여러 파일에 있으면, 렌더링이 완전히 같으면 하나만 쓰고,
  다르면 pypdf merge_page로 그대로 겹쳐 손상·조사 내용을 하나도 지우지 않는다.
- content stream을 직접 고치지 않는다(손상 사례 있음).
- 도면번호를 못 읽은 페이지는 버리지 않고 보고서에 '확인 필요'로 적고 맨 뒤에 붙인다.
사용: python3 merge_drawings.py out.pdf in1.pdf in2.pdf ...
"""
import re, subprocess, sys, tempfile, json
from pathlib import Path
from pypdf import PdfReader, PdfWriter
from PIL import Image, ImageChops

NUM = re.compile(r'(\d{3})(?:-(\d))?\s*/\s*(\d{3})')


def page_text(path, i):
    return subprocess.run(['pdftotext', '-layout', '-f', str(i + 1), '-l', str(i + 1), str(path), '-'],
                          capture_output=True, text=True).stdout


def read_number(text):
    # 표제란은 보통 마지막에 나오므로 마지막 일치를 쓴다
    m = list(NUM.finditer(text))
    if not m:
        return None
    m = m[-1]
    return (int(m.group(1)), int(m.group(2) or 0), int(m.group(3)))


def render(path, i, tmp, dpi=60):
    base = Path(tmp) / f'{Path(path).stem}_{i}'
    subprocess.run(['pdftoppm', '-r', str(dpi), '-f', str(i + 1), '-l', str(i + 1), '-png', str(path), str(base)], check=True)
    f = sorted(Path(tmp).glob(base.name + '-*.png'))[0]
    return Image.open(f).convert('L')


def same_look(a, b):
    if a.size != b.size:
        return False
    return ImageChops.difference(a, b).getbbox() is None


def merge(out, files):
    log = {'files': [], 'cover': None, 'pages': [], 'duplicates': [], 'unread': [], 'missing': []}
    by = {}          # 도면번호 -> [(파일, idx)]
    covers = []
    unread = []
    total = None
    for f in files:
        n = len(PdfReader(f).pages)
        log['files'].append({'file': str(f), 'pages': n})
        for i in range(n):
            num = read_number(page_text(f, i))
            if num is None:
                (covers if i == 0 else unread).append((f, i))
            else:
                by.setdefault(num[:2], []).append((f, i))
                total = max(total or 0, num[2])
    w = PdfWriter()
    cache = {}
    def pg(f, i):
        if f not in cache:
            cache[f] = PdfReader(f)
        return cache[f].pages[i]
    if covers:
        w.add_page(pg(*covers[0])); log['cover'] = f'{covers[0][0]} p{covers[0][1] + 1}'
    with tempfile.TemporaryDirectory() as tmp:
        for key in sorted(by):
            srcs = by[key]
            label = f'{key[0]:03d}' + (f'-{key[1]}' if key[1] else '')
            base_f, base_i = srcs[0]
            keep = [srcs[0]]
            rimg = [render(base_f, base_i, tmp)] if len(srcs) > 1 else []
            for f, i in srcs[1:]:
                im = render(f, i, tmp)
                if any(same_look(im, r) for r in rimg):
                    continue  # 완전히 같은 사본
                keep.append((f, i)); rimg.append(im)
            page = pg(base_f, base_i)
            # 같은 PdfReader 페이지를 겹치면 원본 객체가 바뀌므로, 겹침 대상은 새로 읽은 복사본을 쓴다
            if len(keep) > 1:
                page = PdfReader(base_f).pages[base_i]
                for f, i in keep[1:]:
                    page.merge_page(PdfReader(f).pages[i])
                log['duplicates'].append({'도면번호': label, '겹친 소스': [f'{Path(f).name} p{i + 1}' for f, i in keep], '동일 사본 제외': len(srcs) - len(keep)})
            w.add_page(page)
            log['pages'].append(label)
    for f, i in unread:
        w.add_page(pg(f, i)); log['unread'].append(f'{Path(f).name} p{i + 1}')
    # 빠진 번호 확인(총 매수 기준; 서브페이지 -1,-2는 같은 번호로 본다)
    have = {k[0] for k in by}
    if total:
        log['missing'] = [f'{n:03d}' for n in range(1, total + 1) if n not in have]
    log['total_declared'] = total
    with open(out, 'wb') as fh:
        w.write(fh)
    return log


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    r = merge(sys.argv[1], sys.argv[2:])
    print(json.dumps(r, ensure_ascii=False, indent=1))
    if r['missing'] or r['unread']:
        print('\n[확인 필요] 빠진 도면번호/읽지 못한 페이지가 있습니다.', file=sys.stderr)
