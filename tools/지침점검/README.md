# 비파괴 수량산출 — 지침 개정 때 고치는 방법

수량 규칙은 `nde/rules/2026.json` 한 파일에 있고, 계산 프로그램(`nde/engine.js`)은 개정과 상관없이 거의 바뀌지 않습니다.

## 개정 때 순서
1. 새 hwpx·pdf를 지침 폴더에 넣는다 (파일 번호 01, 02, … 가 앞에 붙은 이름 그대로).
2. 확인: `python tools/지침점검/drift_check.py nde/rules/2026.json <지침 폴더> --pages`
   - **파일 바뀜**: 원본 파일이 규칙을 만들 때와 다르다는 뜻.
   - **원문 구절 바뀜**: 그 규칙이 근거로 삼은 구절이 새 지침에 없다 → 해당 규칙의 숫자·산식을 새 지침과 대조해 고친다.
   - 아무것도 안 뜨면 규칙에 쓴 표는 그대로다.
3. 규칙 고치기: `rules/2026.json`에서 해당 id(R0xx)의 `calc`(산식)와 `cite.quotes`(근거 구절)를 고친다.
   - 개정이 크면 `rules/2027.json`처럼 새 판 파일을 만들고 `app.js`의 불러오는 이름만 바꾼다(옛 판은 보관).
4. 쪽수 갱신: `drift_check.py ... --pages --write` (pdftotext 필요)
5. 시험: `node test/nde.test.js` 와 `python3 test/nde_e2e.py`
6. `git push` → 배포 주소의 `/nde/`에 반영.

## 계산 노드 (calc)
`num`(고정값) · `input`(지침이 정하지 않음→직접 입력) · `var` · `ceil_div`(⌈입력÷기준⌉×배수) · `prod`(곱, 최소값) · `round`(반올림) · `tier`(미만/이상 갈림) · `sum` · `max`.
`when`에는 구조형식·점검자 선택·입력값 조건을 넣는다.

## 시설물을 새로 등록하려면
1. `facilities`에 시설물·입력칸·구조형식을 추가하고 `registered: true`
2. `rules`에 규칙을 추가(근거 구절은 hwpx 표의 글자를 그대로)
3. drift_check로 구절이 원문에 있는지 확인 → 시험 추가
