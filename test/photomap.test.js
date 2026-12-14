const assert = require('assert'); const P = require('../photomap/match.js');
assert.strictEqual(P.numOf('IMG_0082.JPG'), 82); assert.strictEqual(P.numOf('DSC002324.jpg'), 2324); assert.strictEqual(P.numOf('DSC012345.jpg'), 2345);
assert.strictEqual(P.numOf('P-12'), 12); assert.strictEqual(P.numOf('12'), 12); assert.strictEqual(P.numOf('사진.jpg'), null); assert.strictEqual(P.numOf('IMG_0007 (1).jpg'), 1);
const r = P.match([{ name: 'IMG_0001.JPG' }, { name: 'IMG_0002.JPG' }, { name: 'IMG_0099.JPG' }, { name: 'x/IMG_0002.jpeg' }, { name: 'memo.txt' }], [{ 사진번호: '1' }, { 사진번호: '2' }, { 사진번호: '5' }]);
assert.strictEqual(r.matched, 2); assert.strictEqual(r.recNoPhoto, 1); assert.deepStrictEqual(r.dup, ['x/IMG_0002.jpeg']); assert.strictEqual(r.photoNoRec, 2);
console.log('photomap ok');
