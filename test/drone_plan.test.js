// 드론 촬영 계획·사진 이름 시험 (node test/drone_plan.test.js)
const assert = require('assert');
const P = require('../drone/plan.js');
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} != ${b}`);
const cam = { sensorW: '13.2', sensorH: '8.8', focal: '8.8', imgW: '5472', imgH: '3648' };
// 카메라 기하: 1픽셀 크기 = 센서 가로 × 거리 / (초점 × 픽셀)
near(P.gsd(cam, 5), 13.2 * 5000 / (8.8 * 5472));
near(P.distFor(cam, P.gsd(cam, 5)), 5);
const fp = P.footprint(cam, 5); near(fp.w, 7.5); near(fp.h, 5);
assert.strictEqual(P.gsd({ ...cam, focal: '' }, 5), null);
// 장수: 첫 장 + 남은 길이 / 간격 올림
assert.strictEqual(P.countAlong(7, 7.5, 1.5), 1);
assert.strictEqual(P.countAlong(30, 7.5, 1.5), 16);
assert.strictEqual(P.countAlong(9, 7.5, 1.5), 2);
const base = { cam, mode: 'dist', dist: '5', front: '80', side: '60', secPerPhoto: '4', batMin: '2', surfaces: [{ name: '하면', len: '30', band: '10', count: '1' }] };
let r = P.plan(base);
assert.strictEqual(r.rows[0].per, 16); assert.strictEqual(r.rows[0].lines, 4); assert.strictEqual(r.total, 64);
near(r.minutes, 64 * 4 / 60); assert.strictEqual(r.batteries, 3); assert.deepStrictEqual(r.need, []);
// 개수 2 → 두 배, 빈 개수는 1
r = P.plan({ ...base, surfaces: [{ name: '측면', len: '30', band: '10', count: '2' }, { name: 'x', len: '30', band: '10', count: '' }] });
assert.strictEqual(r.total, 64 * 3);
// 기본값 없음: 중복률·카메라·시간을 안 넣으면 계산하지 않고 무엇이 필요한지 알려 줌
r = P.plan({ ...base, front: '', side: '' });
assert.strictEqual(r.total, null); assert(r.need.includes('진행 방향 중복률') && r.need.includes('옆줄 중복률'));
r = P.plan({ ...base, cam: {} }); assert.strictEqual(r.total, null); assert(r.need.includes('센서 가로') && r.need.includes('초점거리'));
r = P.plan({ ...base, secPerPhoto: '', batMin: '' }); assert.strictEqual(r.total, 64); assert.strictEqual(r.minutes, null); assert.strictEqual(r.batteries, null);
assert(r.need.includes('사진 한 장당 걸리는 시간'));
r = P.plan({ ...base, front: '100' }); assert.strictEqual(r.total, null); assert(r.warn.length);
r = P.plan({ ...base, surfaces: [] }); assert(r.need.includes('촬영 면(길이·폭)'));
// 원하는 1픽셀 크기로 계산하면 거리를 거꾸로 구함
r = P.plan({ ...base, mode: 'gsd', gsd: String(P.gsd(cam, 5)) }); near(r.dist, 5); assert.strictEqual(r.total, 64);
// 교량 제원 줄: 넣은 값만, 하부구조 = 경간 수 + 1
let rows = P.bridgeRows({ length: '60', width: '12', depth: '2', spans: '3', subW: '10', subH: '8' });
assert.deepStrictEqual(rows.map((x) => [x.name, x.len, x.band, x.count]), [['상부 하면', '60', '12', '1'], ['상부 측면(좌·우)', '60', '2', '2'], ['하부구조 전면', '10', '8', '4']]);
assert.deepStrictEqual(P.bridgeRows({ length: '60' }), []);
// 사진 이름: 도면번호_경간_부재_번호 (공통편 7.3.1 p.53: 파일명에 망도 도면번호)
const files = [{ name: 'DJI_0001.JPG', size: 8e6 }, { name: 'DJI_0002.jpeg', size: 8e6 }, { name: 'a.png', size: 1 }, { name: 'b.tif', size: 60 * 1024 * 1024 }];
let n = P.names({ sheet: '망도 03', span: 'S2', member: '바닥판/하면', start: '9' }, files);
assert.deepStrictEqual(n.need, []);
assert.deepStrictEqual(n.list.map((x) => x.to), ['망도-03_S2_바닥판-하면_009.jpg', '망도-03_S2_바닥판-하면_010.jpg', '망도-03_S2_바닥판-하면_011.png', '망도-03_S2_바닥판-하면_012.tiff']);
assert(n.list[2].issues.some((x) => x.includes('형식'))); assert(n.list[3].issues.includes('50MB 초과')); assert.deepStrictEqual(n.list[0].issues, []);
n = P.names({ sheet: '', span: 'S1', member: '거더' }, files); assert(n.need.includes('외관조사망도 도면번호')); assert.strictEqual(n.list[0].to, '');
assert.strictEqual(P.names({ sheet: 'D1', span: 'S1', member: 'G' }, files).list[0].to, 'D1_S1_G_001.jpg');
// CSV(엑셀용 BOM, 원래 이름 보존)와 .bat(이미 있으면 건너뜀)
const csv = P.csv([{ sheet: 'D1', span: 'S1', member: 'G', no: 1, to: 'D1_S1_G_001.jpg', from: 'DJI "1".JPG' }]);
assert(csv.startsWith('﻿"외관조사망도 도면번호"')); assert(csv.includes('"001","D1_S1_G_001.jpg","DJI ""1"".JPG"'));
const bat = P.bat({ list: [{ from: 'DJI_0001.JPG', to: 'D1_S1_G_001.jpg' }, { from: 'x.jpg', to: '' }, { from: '100%.jpg', to: 'D1_S1_G_002.jpg' }] });
assert(bat.includes('chcp 65001') && bat.includes('if exist "DJI_0001.JPG" if not exist "D1_S1_G_001.jpg" ren "DJI_0001.JPG" "D1_S1_G_001.jpg"'));
assert(bat.includes('"100%%.jpg"')); assert(!bat.includes('"x.jpg"'));
// 오프라인: 새 파일이 저장본 목록에 있고 캐시 이름을 올림
const fs = require('fs'); const sw = fs.readFileSync(__dirname + '/../drone/sw.js', 'utf8');
assert(sw.includes("'./plan.js'") && sw.includes("'./planui.js'") && !sw.includes("'dr-v6'"));
console.log('드론 촬영 계획 시험 통과');
