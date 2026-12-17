// Receipts: photos of a long thin bright receipt, tilted, on a dark table and on a light one, and of a table with no
// paper, drawn in memory. Slop Scan's crop (scan/js/core/crop.js, the code File convert's "Find the document and crop"
// runs) cuts each receipt out in its own shape and keeps a photo with no paper whole; detect finds receipts on light
// tables too and still finds nothing on bare desks; one PDF name per page (page.js eachNames); Images to PDF's options and
// the Fit width of a cropped page (convert/js/core/images-pdf.js).
// Run: node --test tests/node/receipt-crop.test.mjs
// Covers: scan/js/core/crop.js, scan/js/core/detect.js, scan/js/core/page.js, convert/js/core/images-pdf.js, convert/js/core/pdf-images.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { D, F, P, photo, rnd, cornerError } from './scan-env.mjs';
import { IMAGES_TO_PDF, CROP, LOOK, fitWidth } from '../../convert/js/core/images-pdf.js';
import { PAGE_SIZES } from '../../convert/js/core/pdf-images.js';

const C = createRequire(import.meta.url)('../../scan/js/core/crop.js');

/** A receipt rw × rh in a w × h photo, its centre at (cx, cy), turned deg degrees: the quad of its corners. */
function receipt(cx, cy, rw, rh, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: cx + (x * rw * c - y * rh * s) / 2, y: cy + (x * rw * s + y * rh * c) / 2 }));
}
/** The picture at half its size (each pixel the mean of four), like the small copy the page is looked for in. */
function half(img) {
  const w = img.width >> 1, h = img.height >> 1, d = new Uint8ClampedArray(w * h * 4), s = img.data, W = img.width;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) {
    const p = (2 * y * W + 2 * x) * 4 + k;
    d[(y * w + x) * 4 + k] = (s[p] + s[p + 4] + s[p + W * 4] + s[p + W * 4 + 4]) / 4;
  }
  return { data: d, width: w, height: h };
}
/** A table with no paper: wood-coloured grain and noise. */
function table(w, h, base, seed) {
  const d = new Uint8ClampedArray(w * h * 4), r = rnd(seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = base + 14 * Math.sin(y / 7 + Math.sin(x / 50) * 2) + (r() - 0.5) * 20, p = (y * w + x) * 4;
    d[p] = v * 1.1; d[p + 1] = v * 0.95; d[p + 2] = v * 0.8; d[p + 3] = 255;
  }
  return { data: d, width: w, height: h };
}
const RW = 170, RH = 620;   // a long thin receipt: 0.27 as wide as it is long

test('a long thin receipt, tilted, on a dark table: cut out in its own shape (within 4%), white paper', () => {
  const full = photo(600, 800, receipt(300, 400, RW, RH, 8), { desk: 55, paper: 246, shadow: 0.1, seed: 3 });
  const r = C.cut(full, half(full), { look: 'original' });
  assert.equal(r.found, true);
  const aspect = r.img.width / r.img.height;
  assert.ok(Math.abs(aspect - RW / RH) / (RW / RH) < 0.04, `aspect ${aspect.toFixed(3)} for ${(RW / RH).toFixed(3)}`);
  assert.ok(Math.abs(r.img.height - RH) < RH * 0.04, `long side ${r.img.height} px for ${RH}`);
  const mid = (Math.round(r.img.height * 0.05) * r.img.width + Math.round(r.img.width / 2)) * 4;
  assert.ok(r.img.data[mid] > 200, 'paper at the top, not the table');
  assert.ok(r.quad.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1), 'corners 0..1 of the photo');
});
test('a receipt on a light table (desk 200 to 210, paper 246): found, and the corners within 6 px', () => {
  for (const [desk, deg, seed] of [[200, -6, 4], [210, 5, 8], [185, 12, 2]]) {
    const q = receipt(150, 200, 88, 330, deg), img = photo(300, 400, q, { desk, paper: 246, shadow: 0.1, seed });
    const f = D.find(img);
    assert.ok(f.found, `desk ${desk}, ${deg}°: found`);
    assert.ok(cornerError(f.quad, q) < 6, `desk ${desk}: corners off by ${cornerError(f.quad, q).toFixed(1)} px`);
    const r = C.cut(img, img, { look: 'gray' });
    assert.ok(Math.abs(r.img.width / r.img.height - 88 / 330) < 0.03);
  }
});
test('no paper: nothing found, the whole photo is kept (in the look asked for); bare desks stay bare', () => {
  const img = table(400, 300, 120, 5), r = C.cut(img, half(img), { look: 'gray' });
  assert.equal(r.found, false);
  assert.deepEqual([r.img.width, r.img.height], [400, 300]);
  for (let i = 0; i < r.img.data.length; i += 4000) assert.ok(r.img.data[i] === r.img.data[i + 1] && r.img.data[i + 1] === r.img.data[i + 2], 'grey');
  for (const base of [70, 150, 205]) assert.equal(D.find(table(300, 400, base, 9)).found, false, `a bare table at ${base}`);
});
test('find false keeps the whole picture: only the look (B&W is black and white only); an unknown look is the original', () => {
  const full = photo(240, 320, receipt(120, 160, 70, 260, 4), { desk: 60, seed: 6 });
  const bw = C.cut(full, null, { find: false, look: 'bw' });
  assert.equal(bw.found, false);
  assert.deepEqual([bw.img.width, bw.img.height], [240, 320]);
  assert.ok([...bw.img.data].every((v, i) => i % 4 === 3 || v === 0 || v === 255));
  assert.equal(C.cut(full, null, { find: false, look: 'sepia' }).img, full);
  assert.deepEqual(C.LOOKS, ['original', 'gray', 'bw']);
  assert.ok(C.LOOKS.every((l) => F.STYLES.includes(l)), "the looks are Slop Scan's own");
});
test('one PDF per page: named after each photo, unique, safe', () => {
  assert.deepEqual(P.eachNames(['IMG_1.jpg', 'IMG_2.HEIC', 'IMG_1.png', 'img_1.jpeg', 'a/b:c.jpg', '', '.jpg']),
    ['IMG_1.pdf', 'IMG_2.pdf', 'IMG_1 (2).pdf', 'img_1 (3).pdf', 'a-b-c.pdf', '6.pdf', '7.pdf']);
  assert.equal(new Set(P.eachNames(Array(12).fill('receipt.jpg'))).size, 12);
});
test('Images to PDF: One file first; Find the document and crop is off and sets Fit; the Look; Fit is A4 wide', () => {
  const keys = IMAGES_TO_PDF.options.map((o) => o.key);
  assert.deepEqual(keys, ['output', 'crop', 'look', 'page', 'margin']);
  assert.equal(CROP.type, 'checkbox');
  assert.equal(CROP.value, false, 'off by default for plain pictures');
  assert.deepEqual(CROP.sets, { page: 'fit' });
  assert.equal(CROP.label, 'Find the document and crop');
  assert.deepEqual(LOOK.options.map(([v]) => v), ['original', 'gray', 'bw']);
  assert.deepEqual(LOOK.options.map(([, l]) => l), ['Original', 'Clean (greyscale)', 'Black & white']);
  assert.equal(fitWidth(300, 1100, 0), PAGE_SIZES.a4[0]);
  assert.equal(fitWidth(1100, 300, 0), PAGE_SIZES.a4[1], 'a wide document: A4 turned');
  assert.equal(fitWidth(300, 1100, 18), PAGE_SIZES.a4[0] - 36);
});
