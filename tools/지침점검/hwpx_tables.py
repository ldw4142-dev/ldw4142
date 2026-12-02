"""한글(hwpx) 세부지침에서 표를 칸 단위로 읽는다.
사용: python hwpx_tables.py 파일.hwpx [키워드]   (키워드가 제목이나 칸에 있는 표만 출력)
"""
import sys, zipfile, re
import xml.etree.ElementTree as ET
HP = 'http://www.hancom.co.kr/hwpml/2011/paragraph'


def _t(el):
    return ''.join(t.text or '' for t in el.iter('{%s}t' % HP)).strip()


def _sections(path):
    z = zipfile.ZipFile(path)
    names = sorted(n for n in z.namelist() if re.match(r'Contents/section\d+\.xml$', n))
    return [ET.fromstring(z.read(n)) for n in names]


def tables_of(path):
    out, recent = [], []
    for root in _sections(path):
        for p in root:
            if p.tag != '{%s}p' % HP:
                continue
            tbls = list(p.iter('{%s}tbl' % HP))
            if not tbls:
                s = _t(p)
                if s:
                    recent = (recent + [s])[-4:]
                continue
            for tb in tbls:
                rows = [[' '.join(x for x in (_t(q) for q in tc.iter('{%s}p' % HP)) if x)
                         for tc in tr.findall('{%s}tc' % HP)] for tr in tb.findall('{%s}tr' % HP)]
                out.append({'title': ' / '.join(recent[-2:]), 'rows': rows})
    return out


def all_text(path):
    """문서 전체 글자(표·각주 안 포함)를 줄 단위로 이어 붙인다."""
    parts = []
    for root in _sections(path):
        for p in root.iter('{%s}p' % HP):
            s = ''.join(t.text or '' for t in p.findall('.//{%s}t' % HP))
            if s.strip():
                parts.append(s)
    return '\n'.join(parts)


if __name__ == '__main__':
    kw = sys.argv[2] if len(sys.argv) > 2 else ''
    for i, t in enumerate(tables_of(sys.argv[1])):
        if kw in t['title'] or any(kw in c for r in t['rows'] for c in r):
            print(f"--- 표#{i} [{t['title'][:90]}]")
            for r in t['rows']:
                print(' | '.join(r))
