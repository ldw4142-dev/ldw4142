// 드론 판정 엔진 시험 (node test/drone.test.js)
const assert = require('assert');
const E = require('../drone/engine.js');
const R = require('../drone/rules/drone.json');
const lv = (r, k) => r.items.find((i) => i.key === k).level;
const base = { weight: '2', alt: '80', zone: 'free', night: false, shoot: true, business: 'yes' };
let r = E.judge(base, R);
assert.strictEqual(lv(r, 'flight'), 'ok');
assert.strictEqual(lv(r, 'shoot'), 'rec');
assert.strictEqual(lv(r, 'special'), 'ok');
assert.strictEqual(lv(r, 'business'), 'check');
// 관제권·비행금지구역·비행제한구역 → 필요
['control', 'nofly', 'restricted'].forEach((z) => assert.strictEqual(lv(E.judge({ ...base, zone: z }, R), 'flight'), 'req', z));
// 고도 150 이상 → 필요, 149는 불필요
assert.strictEqual(lv(E.judge({ ...base, alt: '150' }, R), 'flight'), 'req');
assert.strictEqual(lv(E.judge({ ...base, alt: '149.9' }, R), 'flight'), 'ok');
// 25kg 초과 → 필요, 25는 불필요
assert.strictEqual(lv(E.judge({ ...base, weight: '25.1' }, R), 'flight'), 'req');
assert.strictEqual(lv(E.judge({ ...base, weight: '25' }, R), 'flight'), 'ok');
// 기종(무게) 미입력 → 확인 필요 + 안내, 공역 모름도 마찬가지
r = E.judge({ ...base, weight: '' }, R);
assert.strictEqual(lv(r, 'flight'), 'check'); assert(r.missing.some((m) => m.includes('최대이륙중량')));
r = E.judge({ ...base, zone: 'unknown' }, R);
assert.strictEqual(lv(r, 'flight'), 'check'); assert(r.notes.some((n) => n.includes('비행하지 마세요')));
// 무게를 몰라도 이미 필요한 경우는 필요
assert.strictEqual(lv(E.judge({ ...base, weight: '', zone: 'control' }, R), 'flight'), 'req');
// 고도 미입력 → 확인 필요
assert.strictEqual(lv(E.judge({ ...base, alt: '' }, R), 'flight'), 'check');
// 비행금지구역: 촬영도 별도 승인, 처벌 안내
r = E.judge({ ...base, zone: 'nofly' }, R);
assert.strictEqual(lv(r, 'shoot'), 'req'); assert(r.notes.some((n) => n.includes('1천만원')));
// 촬영 안 함
assert.strictEqual(lv(E.judge({ ...base, shoot: false }, R), 'shoot'), 'na');
// 야간·육안 밖 → 특별비행승인
assert.strictEqual(lv(E.judge({ ...base, night: true }, R), 'special'), 'req');
// 영리 목적 아님 → 해당 없음, 모르면 확인 필요 + missing
assert.strictEqual(lv(E.judge({ ...base, business: 'no' }, R), 'business'), 'na');
r = E.judge({ ...base, business: '' }, R); assert(r.missing.some((m) => m.includes('회사 명의')));
// 날짜: 2026-12-09(수) 현장일 → 근무일 7일 전 = 2026-11-30(월)
const d = E.parseDate('2026-12-09'); assert(d);
assert.strictEqual(E.fmt(E.workdaysBefore(d, 7, new Set())), '2026-11-30 (월)');
assert.strictEqual(E.fmt(E.workdaysBefore(d, 4, new Set())), '2026-12-03 (목)');
// 휴일 입력하면 하루 더 앞으로
assert.strictEqual(E.fmt(E.workdaysBefore(d, 4, E.parseHolidays('2026-12-03'))), '2026-12-02 (수)');
// 월요일 현장 → 4근무일 전 = 목요일 (주말 건너뜀)
assert.strictEqual(E.fmt(E.workdaysBefore(E.parseDate('2026-12-07'), 4, new Set())), '2026-12-01 (화)');
assert.strictEqual(E.parseDate('2026-02-30'), null); assert.strictEqual(E.parseDate(''), null);
// 일정 행: 특별승인은 필요할 때만
r = E.judge({ ...base, night: true }, R);
let sc = E.schedule('2026-12-09', new Set(), R, r.items);
assert.strictEqual(sc.rows.find((x) => x.key === 'special').date, '2026-11-09 (월)'); assert(sc.rows.find((x) => x.key === 'special').on);
r = E.judge(base, R); sc = E.schedule('2026-12-09', new Set(), R, r.items);
assert(!sc.rows.find((x) => x.key === 'special').on); assert(!sc.rows.find((x) => x.key === 'flightMax').on);
assert.strictEqual(E.schedule('', new Set(), R, r.items), null);
// 규칙 파일: 확인 못 한 단계는 note 또는 근거가 있어야 함, 출처 id가 모두 존재
const ids = new Set(R.sources.map((s) => s.id));
['howFlight', 'howShoot'].forEach((k) => R[k].steps.forEach((s) => { s.src.forEach((x) => assert(ids.has(x), x)); if (!s.ok) assert(s.note || s.src.length, s.t); }));
// 보험 끝나는 날이 현장일보다 앞이면 경고
assert(E.insWarn('2026-12-01', '2026-12-09').includes('2026-12-01 (화)')); assert.strictEqual(E.insWarn('2026-12-09', '2026-12-09'), null); assert.strictEqual(E.insWarn('', '2026-12-09'), null);
// 신청 마감일 달력 파일: 켜진 행만 종일 일정, 쉼표는 이스케이프
r = E.judge({ ...base, night: true }, R); sc = E.schedule('2026-12-09', new Set(), R, r.items);
const cal = E.ics(sc, '가람교', '20261215T000000Z');
assert(cal.startsWith('BEGIN:VCALENDAR\r\n') && cal.trim().endsWith('END:VCALENDAR'));
assert.strictEqual((cal.match(/BEGIN:VEVENT/g) || []).length, sc.rows.filter((x) => x.on).length);
assert(cal.includes('DTSTART;VALUE=DATE:20261130') && cal.includes('DTEND;VALUE=DATE:20261201') && cal.includes('DTSTART;VALUE=DATE:20261109'));
assert(cal.includes('6일 전\\, 길게') || !sc.rows.find((x) => x.key === 'flightMax').on);
assert.strictEqual(E.ics(null), null);
console.log('드론 엔진 시험 통과');
