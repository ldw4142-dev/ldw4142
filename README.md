# ldw4142 — 현장 손상 기록 (폰 어플) + 가져오기 도구

배포 주소: https://ldw4142-ten.vercel.app/ — 첫 화면이 '안전진단 작업대'이고, 프로그램별 폴더가 그대로 배포됩니다.

## 구성
- `index.html`, `home.js`, `home.css`, `tiles.json` — 작업대(첫 화면). 새 프로그램은 `tiles.json`에 추가.
- `field/` — ① 현장 손상기록(폰 어플, PWA)
- `nde/` — ② 비파괴 · 수량산출 (규칙은 `nde/rules/*.json`)
- `log/` — ② 비파괴 · 데이터 정리 (수량산출 결과에 맞춰 위치·값 기록, 엑셀 내보내기)
- `roadblock/` — ③ 도로차단계획 (규칙은 `roadblock/rules/*.json`)
- `drone/` — ④ 드론 촬영 (비행 전 판정·신청 방법·일정, 규칙은 `drone/rules/drone.json`)
- `gps/` — ⑤ GPS 측량 (옹벽 측점 가이드·계획표·기록표, 규칙은 `gps/rules/gps.json`)
- `report/` — 보고서 구성·원본 자료(종류별 목차·원본 자료·e-보고서 폴더 틀, 규칙은 `report/rules/report.json`: 세부지침 공통편 7.1~7.3·부록 3·5, 성능평가 편 공통편 7.1~7.3·부록 4)
- `scope/` — 과업·수량 확인(세부지침 공통편 3.8.2·3.8.3 기본·선택과업 대비표, 규칙은 `scope/rules/scope.json`)
- `job/`, `jobs.js` — 과업 관리(공정 6단계 체크·현장 준비물·검수·차기 점검 시기·백업). 단계·준비물·검수·주기는 `tiles.json`의 stages, kit, review, cycles에서 고칩니다.
- `updates/` — 업데이트 기록 전체(홈에는 최근 3개만)
- 내 자동화 도구 — `tiles.json`의 myTools(type: exe·py·bat·xlsm·lisp·web), 빈 자리 수는 mySlots
- `lib/` — 공용(zip·xlsx)
- `site.js` — 도구 화면 공용 '오늘 현장' 도우미(칸 채우기·다른 값 알림·오늘 과업 링크·비파괴 화면의 과업별 저장 칸)
- `sw.js`(맨 위) — 예전에 맨 위에 설치된 현장 어플 서비스워커를 정리하는 용도. 지우지 말 것.

## 구성
- `field/` 안의 `index.html`, `app.js`, `style.css`, `sw.js`, `manifest.webmanifest`, 아이콘, `config.sample.json` — 폰 어플(PWA). 서버·계정 없이 폰에 저장.
- `tools/가져오기/` — PC용. 어플이 내보낸 zip(엑셀+사진)을 검증해 작성기 04 금회 현장조사 칸 형태로 정리.
- `test/e2e.py` — 헤드리스 크롬으로 어플을 조작하고 내보내기→가져오기까지 확인 (playwright, Pillow, openpyxl 필요).
- `.vercelignore` — `tools`, `test`는 배포하지 않음.

## 규칙
- **회사 내부자료·실제 시설물 목록·점검표 항목은 이 저장소에 올리지 않습니다.** 실제 목록은 폰의 설정 탭에서 `가져오기설정.json`을 불러옵니다. `config.sample.json`은 예시입니다.
- 어플을 고쳐 올릴 때는 `sw.js`의 `V = 'field-v1'`을 올려야 폰이 새 판을 받습니다.
- 고친 뒤에는 `python test/e2e.py`, 가져오기를 고쳤으면 `python tools/가져오기/시험.py`를 통과시킵니다.

## 폰에서 쓰는 법
인터넷이 될 때 주소를 한 번 열고 "홈 화면에 추가". 이후 오프라인으로 동작합니다. 현장 후 바로 [내보내기]로 zip을 받으세요(브라우저가 공간 부족 시 지울 수 있음).
- 근거 표시(v3): tiles.json의 공정(stages)·준비물(kit)·검수(review)·업무별 확인(tasks[].check) 항목마다 `lv`(law 법령 확인 / doc 지침·자료 기준 / case 평가 사례 참고 / prac 근거 없음(실무))와 `b`(조항·근거 문구)를 적습니다. 출처는 `sources`. 새 항목을 넣을 때도 근거를 같이 적어 주세요(test/jobs.test.js가 빠진 근거를 잡습니다).
- 쪽수 표기(v4): 세부지침 근거는 `세부지침 공통편 3.9.2 가 (p.34)`처럼 편·조항·쪽을 적습니다. 쪽수는 2026.1판 PDF 하단 쪽번호(교량편은 1-22 형식)입니다.

작업 인계: 다른 Claude 세션이 홈페이지에 반영할 일은 `HANDOFF.md` 요청 목록에 적습니다.
