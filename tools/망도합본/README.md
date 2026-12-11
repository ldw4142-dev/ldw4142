# 외관조사망도 합본

여러 장의 외관조사망도 PDF를 도면번호(예: 007/013, 003-1/013) 순서로 하나의 PDF로 합칩니다.

```
python3 tools/망도합본/merge_drawings.py 합본.pdf 파일1.pdf 파일2.pdf ...
```

- 표지(도면번호 없는 첫 페이지)는 첫 파일의 것 1장만 씁니다.
- 같은 도면번호: 화면이 완전히 같으면 1장만, 다르면 겹쳐서(pypdf merge_page) 손상 내용을 지우지 않습니다.
- 결과 JSON에 겹친 도면번호, 빠진 번호, 번호를 못 읽은 페이지가 나옵니다(있으면 확인 필요).
- 같은 위치에 서로 다른 표기가 겹쳐 읽을 수 없으면 이 스크립트는 처리하지 않습니다. 합본 후 눈으로 확인하고 손으로 옮기세요(Claude 스킬 bridge-inspection-drawing-merge의 화살표 처리).
- 필요: pypdf, Pillow, poppler(pdftotext, pdftoppm). 회사 도면은 저장소에 올리지 않습니다.
