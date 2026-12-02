/* 어플의 순수 로직: 사진번호, 시각, 입력 점검, 내보내기 묶음. 화면·저장소와 분리해 두어 node에서도 시험합니다. */
(function (root) {
  const L = root.FieldLib && root.FieldLib.xlsx ? root.FieldLib : { ...require('./zip.js'), ...require('./xlsx.js') };
  const SCHEMA = 1;
  const COLS = ['사진번호', '구조물명', '조사일시', '부재', '경간', '세부위치', '손상종류', '균열폭_mm', '길이_m', '면적_m2', '신규기존', '전차사진번호', 'GPS(참고)', '파일명'];
  const p2 = (n) => String(n).padStart(2, '0');
  const dateText = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  const stamp = (d) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}`;

  /* 다음 사진번호: 같은 구조물의 숫자 번호 중 가장 큰 값 + 1. 시작 번호를 사람이 정했으면 그보다 작아지지 않게 합니다. */
  function nextNo(records, facility, start) {
    let max = 0;
    for (const r of records) if (r.구조물명 === facility && /^\d+$/.test(String(r.사진번호))) max = Math.max(max, parseInt(r.사진번호, 10));
    const n = Math.max(max + 1, start || 1);
    return String(n);
  }
  function num(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(',', '.'));
    return isFinite(n) ? n : null;
  }
  /* 저장을 막지는 않고 경고만 만듭니다(현장에서는 일단 남기는 것이 먼저). */
  function warnings(f, cfg, records) {
    const w = [];
    const fc = (cfg.시설물 || {})[f.구조물명] || {};
    if (!f.구조물명) w.push('시설물을 고르세요');
    if (!f.부재) w.push('부재가 비어 있습니다');
    if (!f.손상종류) w.push('손상종류가 비어 있습니다');
    if (!f.신규기존) w.push('신규/기존을 고르세요');
    if (f.신규기존 === '기존' && !String(f.전차사진번호 || '').trim()) w.push('기존 손상은 전차 사진번호가 필요합니다');
    if (f.신규기존 === '신규' && String(f.전차사진번호 || '').trim()) w.push('신규 손상인데 전차 사진번호가 있습니다');
    const cw = num(f.균열폭_mm);
    const [lo, hi] = cfg.균열폭_허용범위_mm || [0.05, 10];
    if (cw !== null && (cw < lo || cw > hi)) w.push(`균열폭 ${cw}㎜은(는) ${lo}~${hi}㎜ 밖입니다`);
    if (cw !== null && f.손상종류 && !/균열/.test(f.손상종류)) w.push('균열폭이 있는데 손상종류가 균열이 아닙니다');
    for (const k of ['균열폭_mm', '길이_m', '면적_m2']) if (String(f[k] ?? '').trim() !== '' && num(f[k]) === null) w.push(`${k}을(를) 숫자로 읽을 수 없습니다`);
    if (!f.hasPhoto) w.push('사진이 없습니다');
    if (records.some((r) => r.id !== f.id && r.구조물명 === f.구조물명 && String(r.사진번호) === String(f.사진번호))) w.push(`사진번호 ${f.사진번호}이(가) 이미 있습니다`);
    return w;
  }
  const safe = (t) => String(t).replace(/[\\/:*?"<>|\s()]+/g, '_').replace(/^_+|_+$/g, '');
  const photoName = (r) => `${safe(r.구조물명)}_${r.사진번호}.jpg`;
  function rowsOf(records) {
    const sorted = [...records].sort((a, b) => String(a.조사일시).localeCompare(String(b.조사일시)) || Number(a.사진번호) - Number(b.사진번호));
    return [COLS, ...sorted.map((r) => [String(r.사진번호), r.구조물명, r.조사일시, r.부재, r.경간, r.세부위치, r.손상종류, num(r.균열폭_mm), num(r.길이_m), num(r.면적_m2), r.신규기존, r.전차사진번호 ? String(r.전차사진번호) : '', r.GPS || '', r.photo || r.hasPhoto ? photoName(r) : ''])];
  }
  /* records: 저장된 기록(사진 제외), photos: {사진번호키: Uint8Array}. 반환: {name, bytes} */
  function buildExport(records, photos, appVer, now) {
    now = now || new Date();
    const enc = new TextEncoder();
    const files = [
      { name: '현장기록.xlsx', data: L.xlsx([{ name: '손상', rows: rowsOf(records) }, { name: '메타', rows: [['스키마', SCHEMA], ['어플판', appVer], ['내보낸시각', dateText(now)], ['기록수', records.length]] }]) }
    ];
    for (const r of records) {
      const key = `${r.구조물명}|${r.사진번호}`;
      if (photos[key]) files.push({ name: `사진/${photoName(r)}`, data: photos[key] });
    }
    files.push({ name: '읽어보기.txt', data: enc.encode('현장기록.xlsx와 사진 폴더를 풀어서 현장기록가져오기.py에 넣으세요.\n') });
    return { name: `현장기록_${stamp(now)}.zip`, bytes: L.zip(files) };
  }
  const api = { SCHEMA, COLS, dateText, stamp, nextNo, num, warnings, rowsOf, buildExport, photoName };
  root.FieldLib = Object.assign(root.FieldLib || {}, api);
  if (typeof module !== 'undefined') module.exports = Object.assign(module.exports || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
