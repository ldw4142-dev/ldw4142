// 드론 비행 전 판정·신청 일정 계산 (브라우저와 node 모두에서 사용)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.DroneEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = (v) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(',', '.').trim());
    return Number.isFinite(n) ? n : null;
  };

  // inp: { weight(kg), alt(m), zone, night, shoot, business('yes'|'no'|'') }
  function judge(inp, R) {
    const L = R.limits;
    const w = num(inp.weight), alt = num(inp.alt), zone = inp.zone || 'unknown';
    const items = [], missing = [], notes = [];

    // 1) 비행승인
    const why = [];
    if (zone === 'control') why.push('관제권 안');
    if (zone === 'nofly') why.push('비행금지구역');
    if (zone === 'restricted') why.push('비행제한구역');
    if (alt !== null && alt >= L.altM) why.push(`고도 ${L.altM} m 이상`);
    if (w !== null && w > L.weightKg) why.push(`최대이륙중량 ${L.weightKg} kg 초과`);
    const need = [];
    if (zone === 'unknown') need.push('공역(드론원스톱 지도로 확인)');
    if (alt === null) need.push('최대 비행고도');
    if (w === null) need.push('기체 최대이륙중량(기종·조종자 칸)');
    if (why.length) {
      items.push({ key: 'flight', title: '비행승인', level: 'req', text: `필요합니다: ${why.join(', ')}.`, src: ['s1', 's4'] });
    } else if (need.length) {
      items.push({ key: 'flight', title: '비행승인', level: 'check', text: `판정하려면 ${need.join(', ')} 입력이 필요합니다.`, src: ['s4'] });
      missing.push(...need);
    } else {
      items.push({ key: 'flight', title: '비행승인', level: 'ok', text: `${L.weightKg} kg 이하이고 고도 ${L.altM} m 미만이며 관제권·비행금지·비행제한 구역이 아니면 승인 없이 비행할 수 있습니다. 비행 직전에도 공역을 지도로 다시 확인하세요.`, src: ['s4'] });
    }

    // 2) 항공촬영 확인 신청
    if (!inp.shoot) {
      items.push({ key: 'shoot', title: '항공촬영 확인 신청', level: 'na', text: '촬영하지 않으면 해당 없습니다.', src: [] });
    } else if (zone === 'nofly') {
      items.push({ key: 'shoot', title: '항공촬영 확인 신청', level: 'req', text: '비행금지구역에서 촬영하면 공역 관리기관(합참·수방사·공군 등)의 별도 승인이 필요합니다. 비행승인을 먼저 받으세요.', src: ['s2', 's6'] });
    } else {
      items.push({ key: 'shoot', title: '항공촬영 확인 신청', level: 'rec', text: `촬영금지시설이 명백히 없는 곳은 신청이 필요 없지만, 업무용은 촬영금지시설 포함 여부를 확인받는 신청을 권장합니다. 촬영 ${L.shootDays}일 전(근무일)까지.`, src: ['s2', 's4'] });
    }

    // 3) 특별비행승인
    if (inp.night) {
      items.push({ key: 'special', title: '특별비행승인', level: 'req', text: `야간·육안 밖 비행은 특별비행승인이 필요하고 검토에 ${L.specialDays}일(특별 사정 시 90일)이 걸립니다. 승인 범위 밖 비행은 과태료 대상입니다.`, src: ['s3'] });
    } else {
      items.push({ key: 'special', title: '특별비행승인', level: 'ok', text: '주간·육안 거리 안 비행이면 해당 없습니다.', src: ['s3'] });
    }

    // 4) 사업용(영리) — 공식 문서에서 이 프로그램이 확정하지 못하는 부분
    if (inp.business === 'no') {
      items.push({ key: 'business', title: '사용사업 등록·보험', level: 'na', text: '영리 목적이 아니라고 입력했습니다.', src: [] });
    } else {
      items.push({ key: 'business', title: '사용사업 등록·보험', level: 'check', text: '회사 용역 점검처럼 영리 목적이면 사용사업등록증·보험가입증명서 등이 필요할 수 있습니다. 회사 명의 여부를 입력하고 드론원스톱에서 확인하세요.', src: ['s6'] });
      if (inp.business !== 'yes') missing.push('회사 명의(영리) 여부');
    }

    // 5) 장치 신고
    items.push({ key: 'device', title: '장치 신고', level: 'check', text: '신고 대상 기준이 안내마다 다릅니다(2kg 초과·영리 목적, 250g 초과 등). 기종 입력 뒤 드론원스톱에서 확인하세요.', src: ['s4', 's5'] });

    if (zone === 'nofly') notes.push(R.penalty);
    if (zone === 'unknown') notes.push('공역을 모르면 먼저 드론원스톱 ‘지도로 확인하기’에서 현장 좌표를 확인하세요. 공역을 확인하기 전에는 비행하지 마세요.');
    return { items, missing: [...new Set(missing)], notes };
  }

  // ---- 날짜 ----
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const fmt = (d) => `${ymd(d)} (${DOW[d.getDay()]})`;
  function parseDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
  }
  const parseHolidays = (s) => new Set(String(s || '').split(/[\s,;]+/).filter((x) => parseDate(x)));
  const isWork = (d, hol) => d.getDay() !== 0 && d.getDay() !== 6 && !hol.has(ymd(d));
  function workdaysBefore(d, n, hol) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); let c = 0;
    while (c < n) { x.setDate(x.getDate() - 1); if (isWork(x, hol)) c++; }
    return x;
  }
  // 현장일 → 접수일들. 주말은 쉬는 날로 보고, 공휴일은 입력한 것만 뺍니다.
  function schedule(dateStr, hol, R, items) {
    const d = parseDate(dateStr); if (!d) return null;
    const L = R.limits, lv = (k) => (items.find((i) => i.key === k) || {}).level;
    const cal = new Date(d.getFullYear(), d.getMonth(), d.getDate() - L.specialDays);
    return {
      siteDay: fmt(d),
      rows: [
        { key: 'lead', label: `접수 권장일 (근무일 ${L.leadDays}일 전)`, date: fmt(workdaysBefore(d, L.leadDays, hol)), on: true },
        { key: 'flightMax', label: `비행승인 늦어도 (근무일 ${L.approvalDaysMax}일 전, 길게 걸릴 때)`, date: fmt(workdaysBefore(d, L.approvalDaysMax, hol)), on: lv('flight') === 'req' || lv('flight') === 'check' },
        { key: 'shoot', label: `촬영 확인 신청 마감 (근무일 ${L.shootDays}일 전)`, date: fmt(workdaysBefore(d, L.shootDays, hol)), on: lv('shoot') === 'req' || lv('shoot') === 'rec' },
        { key: 'special', label: `특별비행승인 (달력 ${L.specialDays}일 전)`, date: fmt(cal), on: lv('special') === 'req' }
      ]
    };
  }
  // 보험 끝나는 날이 현장일보다 앞이면 경고 (날짜 비교만, 보험 요건 자체는 근거 확인 필요)
  function insWarn(until, site) {
    const u = parseDate(until), d = parseDate(site); if (!u || !d) return null;
    return u < d ? `보험이 ${fmt(u)}에 끝나 현장일 ${fmt(d)}보다 앞섭니다. 갱신 여부를 확인하세요.` : null;
  }
  // 신청 마감일 달력 파일(iCalendar, 종일 일정). rows = schedule().rows 중 켜진 것
  function ics(sc, name, stamp) {
    if (!sc) return null;
    const esc = (t) => String(t).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, ' ');
    const day = (s) => s.slice(0, 10).replace(/-/g, '');
    const next = (s) => { const d = parseDate(s.slice(0, 10)); d.setDate(d.getDate() + 1); return ymd(d).replace(/-/g, ''); };
    const st = stamp || '20000101T000000Z';
    const ev = sc.rows.filter((r) => r.on).map((r, i) => ['BEGIN:VEVENT', `UID:drone-${day(sc.siteDay)}-${r.key}-${i}@ldw4142`, 'DTSTAMP:' + st,
      'DTSTART;VALUE=DATE:' + day(r.date), 'DTEND;VALUE=DATE:' + next(r.date), 'SUMMARY:' + esc(`드론 ${r.label}${name ? ' · ' + name : ''}`),
      'DESCRIPTION:' + esc(`현장일 ${sc.siteDay}. 신청은 드론원스톱에서 직접 합니다.`), 'END:VEVENT'].join('\r\n'));
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ldw4142//drone//KO', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR', ''].join('\r\n');
  }
  return { judge, schedule, parseDate, parseHolidays, workdaysBefore, fmt, num, insWarn, ics };
});
