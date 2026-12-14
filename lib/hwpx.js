/* 한글(HWPX) 문서 만들기: 제목·문단·표를 담아 .hwpx(zip) 바이트로 돌려줌.
   틀은 lib/hwpx-skel.js(python-hwpx Skeleton, Apache-2.0)를 쓰고, 표 구조는 OWPML 공개 스키마대로 직접 씀.
   한글 프로그램에서 열어 확인하기 전까지는 "확인 필요". 필요: lib/zip.js(FieldLib.zip), lib/hwpx-skel.js */
(function (root) {
  const W = 42520; // A4 본문 폭(59528 - 좌우 여백 8504×2), HWPUNIT
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  function doc() {
    let pid = 100, tid = 2000; const body = [], plain = [];
    const P = (text, o = {}) => {
      const lines = String(text == null ? '' : text).split('\n');
      for (const ln of lines) {
        body.push(`<hp:p id="${pid++}" paraPrIDRef="${o.para || 0}" styleIDRef="0" pageBreak="${o.pageBreak ? 1 : 0}" columnBreak="0" merged="0"><hp:run charPrIDRef="${o.ch || 0}"><hp:t>${esc(ln)}</hp:t></hp:run></hp:p>`);
        plain.push(ln); o = Object.assign({}, o, { pageBreak: 0 });
      }
    };
    const cellP = (text, ch, para) => String(text == null ? '' : text).split('\n').map(ln =>
      `<hp:p id="${pid++}" paraPrIDRef="${para}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${ch}"><hp:t>${esc(ln)}</hp:t></hp:run></hp:p>`).join('');
    function table(rows, o = {}) {
      rows = rows.filter(r => r && r.length); if (!rows.length) return;
      const cols = Math.max(...rows.map(r => r.length));
      const wts = o.widths && o.widths.length === cols ? o.widths : Array(cols).fill(1);
      const sum = wts.reduce((a, b) => a + b, 0);
      const cw = wts.map(w => Math.floor(W * w / sum)); cw[cols - 1] += W - cw.reduce((a, b) => a + b, 0);
      const head = o.head == null ? 1 : o.head, H = 282;
      let x = `<hp:tbl id="${tid++}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="${head ? 1 : 0}" rowCnt="${rows.length}" colCnt="${cols}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">`
        + `<hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H * rows.length}" heightRelTo="ABSOLUTE" protect="0"/>`
        + `<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>`
        + `<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>`;
      rows.forEach((r, ri) => {
        x += '<hp:tr>';
        for (let ci = 0; ci < cols; ci++) {
          const v = r[ci] == null ? '' : r[ci], isH = ri < head;
          const num = typeof v === 'number' || /^[-+]?[\d,.]+(\s?[%㎡m㎜]*)?$/.test(String(v));
          x += `<hp:tc name="" header="${isH ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${isH ? 4 : 3}">`
            + `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">`
            + cellP(typeof v === 'number' ? fmt(v) : v, isH ? 7 : 9, isH || num ? 20 : 21) + '</hp:subList>'
            + `<hp:cellAddr colAddr="${ci}" rowAddr="${ri}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${cw[ci]}" height="${H}"/><hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>`;
        }
        x += '</hp:tr>'; plain.push(r.join('\t'));
      });
      x += '</hp:tbl>';
      body.push(`<hp:p id="${pid++}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">${x}<hp:t/></hp:run></hp:p>`);
      if (o.caption !== false) P('');
    }
    function fmt(n) { return Number.isInteger(n) ? n.toLocaleString('ko-KR') : String(Math.round(n * 1000) / 1000); }
    const api = {
      title: t => P(t, { ch: 8, para: 20 }),
      h: t => P(t, { ch: 7 }),
      p: (t, o) => P(t, o || {}),
      small: t => P(t, { ch: 9 }),
      table, pageBreak: () => P('', { pageBreak: 1 }),
      xml: () => (root.HwpxSkel || require('./hwpx-skel.js')).sec.head + (root.HwpxSkel || require('./hwpx-skel.js')).sec.tail + body.join('') + '</hs:sec>',
      build() {
        const S = root.HwpxSkel || require('./hwpx-skel.js'), Z = root.FieldLib && root.FieldLib.zip ? root.FieldLib : require('./zip.js');
        const sec = S.sec.head + S.sec.tail + body.join('') + '</hs:sec>';
        const en = new TextEncoder(), F = S.files;
        const png = typeof atob === 'function' ? Uint8Array.from(atob(S.png), c => c.charCodeAt(0)) : new Uint8Array(Buffer.from(S.png, 'base64'));
        const list = [['mimetype', F.mimetype], ['version.xml', F['version.xml']], ['Contents/header.xml', F['Contents/header.xml']], ['Contents/section0.xml', sec],
          ['settings.xml', F['settings.xml']], ['Preview/PrvText.txt', plain.join('\r\n').slice(0, 1000)], ['Preview/PrvImage.png', png],
          ['META-INF/container.xml', F['META-INF/container.xml']], ['Contents/content.hpf', F['Contents/content.hpf']],
          ['META-INF/container.rdf', F['META-INF/container.rdf']], ['META-INF/manifest.xml', F['META-INF/manifest.xml']]];
        return Z.zip(list.map(([name, d]) => ({ name, data: typeof d === 'string' ? en.encode(d) : d })));
      }
    };
    return api;
  }
  const api = { doc, esc };
  root.HWPX = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
