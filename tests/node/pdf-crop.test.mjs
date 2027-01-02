// The Slop PDF crop box as arithmetic (pdf/js/core/crop-math.js): the box drawn in the view at each rotation maps to the
// unrotated page and back, clamping, margins, the box other pages get, moving annotations with the crop's corner, and
// finding the inked part of a render (Auto-crop).
// Run with: node --test tests/node/pdf-crop.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ctx = { console, Uint32Array };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(path.join(ROOT, 'pdf', 'js', 'core', 'crop-math.js'), 'utf8'), ctx, { filename: 'crop-math.js' });
const C = ctx.SlopPdfCrop;
const plain = (o) => JSON.parse(JSON.stringify(o));
const near = (a, b, eps = 1e-6) => { for (const k of Object.keys(b)) assert.ok(Math.abs(a[k] - b[k]) <= eps, `${k}: ${a[k]} != ${b[k]}`); };

// A 600 × 400 page (unrotated). The view at 90 and 270 is 400 × 600.
const W = 600, H = 400;

test('the view size follows the rotation', () => {
  assert.deepEqual(plain(C.viewSize(0, W, H)), { w: 600, h: 400 });
  assert.deepEqual(plain(C.viewSize(90, W, H)), { w: 400, h: 600 });
  assert.deepEqual(plain(C.viewSize(180, W, H)), { w: 600, h: 400 });
  assert.deepEqual(plain(C.viewSize(270, W, H)), { w: 400, h: 600 });
  assert.deepEqual(plain(C.viewSize(-90, W, H)), { w: 400, h: 600 });
});

test('a box in the view maps to the unrotated page the way the page is turned, at 0, 90, 180 and 270', () => {
  // the top-left 100 × 50 of what is seen
  const r = { x: 0, y: 0, w: 100, h: 50 };
  near(C.viewToBase(0, W, H, r), { x: 0, y: 0, w: 100, h: 50 });
  // turned clockwise: the seen top-left corner is the page's bottom-left corner; seen width runs along the page's height
  near(C.viewToBase(90, W, H, r), { x: 0, y: 300, w: 50, h: 100 });
  near(C.viewToBase(180, W, H, r), { x: 500, y: 350, w: 100, h: 50 });
  near(C.viewToBase(270, W, H, r), { x: 550, y: 0, w: 50, h: 100 });
});

test('view to page and back is the same box at every rotation', () => {
  const r = { x: 37.5, y: 12.25, w: 210, h: 140.5 };
  for (const R of [0, 90, 180, 270]) {
    const vs = C.viewSize(R, W, H), b = C.viewToBase(R, W, H, r);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= W + 1e-9 && b.y + b.h <= H + 1e-9, `inside at ${R}`);
    near(C.baseToView(R, W, H, b), r);
    assert.ok(r.x + r.w <= vs.w && r.y + r.h <= vs.h);
  }
});

test('points map with the same rules as the page model (E.toView / E.toPage)', () => {
  for (const R of [0, 90, 180, 270]) {
    for (const [u, v] of [[0, 0], [600, 400], [123, 45]]) {
      const [x, y] = C.toView(R, W, H, u, v), back = C.toPage(R, W, H, x, y);
      assert.deepEqual(plain(back), [u, v]);
    }
  }
});

test('clamping keeps the box on the page and at least 9 pt a side', () => {
  near(C.clamp({ x: -20, y: -5, w: 700, h: 500 }, W, H), { x: 0, y: 0, w: 600, h: 400 });
  near(C.clamp({ x: 100, y: 100, w: -50, h: -30 }, W, H), { x: 50, y: 70, w: 50, h: 30 });
  near(C.clamp({ x: 595, y: 10, w: 1, h: 1 }, W, H), { x: 591, y: 10, w: 9, h: 9 });
  near(C.clamp({ x: 0, y: 0, w: 2, h: 2 }, 5, 5), { x: 0, y: 0, w: 5, h: 5 });
});

test('margins and boxes are two ways of saying the same', () => {
  const r = C.fromMargins({ top: 10, right: 20, bottom: 30, left: 40 }, W, H);
  near(r, { x: 40, y: 10, w: 540, h: 360 });
  near(C.margins(r, W, H), { top: 10, right: 20, bottom: 30, left: 40 });
  near(C.fromMargins({ top: 300, bottom: 300 }, W, H), { x: 0, y: 300, w: 600, h: 9 });
  assert.equal(C.isFull({ x: 0, y: 0, w: 600, h: 400 }, W, H), true);
  assert.equal(C.isFull({ x: 1, y: 0, w: 599, h: 400 }, W, H), false);
  near(C.pad({ x: 5, y: 100, w: 10, h: 10 }, 6, W, H), { x: 0, y: 94, w: 21, h: 22 });
});

test('units: mm, in and pt', () => {
  assert.equal(C.fromUnit(1, 'in'), 72);
  assert.ok(Math.abs(C.fromUnit(25.4, 'mm') - 72) < 1e-9);
  assert.equal(C.toUnit(36, 'pt'), 36);
  assert.ok(Math.abs(C.toUnit(72, 'mm') - 25.4) < 1e-9);
});

test('all pages: the same box from the corner, or the same margins on pages of other sizes', () => {
  const src = { w: 600, h: 400 }, small = { w: 300, h: 200 }, r = { x: 50, y: 40, w: 500, h: 300 };
  near(C.forPage('box', r, src, src), r);
  near(C.forPage('box', r, src, small), { x: 50, y: 40, w: 250, h: 160 });          // cut at the smaller page's edges
  near(C.forPage('margins', r, src, small), { x: 50, y: 40, w: 200, h: 100 });      // 50 / 40 / 50 / 60 from each edge
  near(C.forPage('margins', r, src, { w: 400, h: 600 }), { x: 50, y: 40, w: 300, h: 500 });
});

test('setCrop moves annotations with the crop corner, and taking the crop off puts them back', () => {
  const p = { id: 'p', annots: [{ type: 'rect', cx: 100, cy: 80, w: 20, h: 10 }, { type: 'pen', pts: [[10, 20], [30, 40]] }, { type: 'callout', cx: 200, cy: 100, w: 50, h: 20, tip: [150, 150] }] };
  C.setCrop(p, { x: 40, y: 30, w: 400, h: 300 }, W, H);
  assert.deepEqual(plain(p.crop), { x: 40, y: 30, w: 400, h: 300 });
  assert.deepEqual([p.annots[0].cx, p.annots[0].cy], [60, 50]);
  assert.deepEqual(plain(p.annots[1].pts), [[-30, -10], [-10, 10]]);
  assert.deepEqual(plain(p.annots[2].tip), [110, 120]);
  C.setCrop(p, { x: 0, y: 10, w: 600, h: 300 }, W, H);   // a second crop: moved by the change of the corner
  assert.deepEqual([p.annots[0].cx, p.annots[0].cy], [100, 70]);
  C.setCrop(p, null, W, H);
  assert.equal(p.crop, undefined);
  assert.deepEqual([p.annots[0].cx, p.annots[0].cy], [100, 80]);
  assert.deepEqual(plain(p.annots[1].pts), [[10, 20], [30, 40]]);
  C.setCrop(p, { x: 0, y: 0, w: 600, h: 400 }, W, H);   // the whole page is no crop
  assert.equal(p.crop, undefined);
});

test('contentBox finds the inked rows and columns of an RGBA image; a blank image has none', () => {
  const w = 40, h = 30, data = new Uint8ClampedArray(w * h * 4).fill(255);
  assert.equal(C.contentBox(data, w, h), null);
  const ink = (x, y) => { const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; };
  ink(5, 7); ink(30, 20); ink(12, 12);
  assert.deepEqual(plain(C.contentBox(data, w, h)), { x: 5, y: 7, w: 26, h: 14 });
  // near-white paper noise does not count
  const i = (2 * w + 2) * 4; data[i] = data[i + 1] = data[i + 2] = 250;
  assert.deepEqual(plain(C.contentBox(data, w, h)), { x: 5, y: 7, w: 26, h: 14 });
});

test('dragging the box: a new box from the press, a move kept on the page, an edge or a corner with the smallest side kept', () => {
  const vs = { w: 300, h: 200 }, r0 = { x: 50, y: 40, w: 100, h: 60 };
  near(C.dragRect('new', r0, { x: 120, y: 90 }, { x: 20, y: 10 }, vs), { x: 20, y: 10, w: 100, h: 80 });
  near(C.dragRect('move', r0, { x: 60, y: 50 }, { x: 400, y: -50 }, vs), { x: 200, y: 0, w: 100, h: 60 });
  near(C.dragRect('se', r0, { x: 150, y: 100 }, { x: 170, y: 130 }, vs), { x: 50, y: 40, w: 120, h: 90 });
  near(C.dragRect('w', r0, { x: 50, y: 70 }, { x: 400, y: 70 }, vs), { x: 150 - C.MIN, y: 40, w: C.MIN, h: 60 });
  near(C.dragRect('n', r0, { x: 80, y: 40 }, { x: 80, y: 90 }, vs, 2), { x: 50, y: 90, w: 100, h: 10 });
});
