// The All pages tool's arithmetic (pdf/js/core/bulk-math.js): an area drawn on one page lands on pages of other sizes the
// way the person means it (a header strip stretches, a centred page number stays centred, a corner logo stays in its
// corner), the presets, which pages a scope means, the area in PDF user space at every turn and with a crop, the ink and
// paper colour read from a render, the text in an area line by line, and CSV.
// Run with: node --test tests/node/pdf-bulk.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ctx = { console, Uint32Array, Map, Set };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['crop-math.js', 'bulk-math.js']) vm.runInContext(readFileSync(path.join(ROOT, 'pdf', 'js', 'core', f), 'utf8'), ctx, { filename: f });
const B = ctx.SlopPdfBulk;
const plain = (o) => JSON.parse(JSON.stringify(o));
const near = (a, b, eps = 1e-6) => { for (const k of Object.keys(b)) assert.ok(Math.abs(a[k] - b[k]) <= eps, `${k}: ${a[k]} != ${b[k]}`); };

const A4 = { w: 595, h: 842 }, A3L = { w: 1191, h: 842 }, SMALL = { w: 300, h: 400 };

test('each axis of an area reads as stretch, centre, start or end', () => {
  assert.deepEqual(plain(B.axes({ x: 0, y: 0, w: 595, h: 60 }, A4)), { x: 'stretch', y: 'start' });
  assert.deepEqual(plain(B.axes({ x: 270, y: 790, w: 55, h: 30 }, A4)), { x: 'centre', y: 'end' });
  assert.deepEqual(plain(B.axes({ x: 480, y: 20, w: 90, h: 40 }, A4)), { x: 'end', y: 'start' });
  assert.deepEqual(plain(B.axes({ x: 30, y: 30, w: 535, h: 782 }, A4)), { x: 'stretch', y: 'stretch' });
});

test('an area lands on a page of another size as meant: strips stretch, the centre stays centred, corners stay corners', () => {
  // the same size: exactly the same rectangle
  near(B.place({ x: 10, y: 20, w: 30, h: 40 }, A4, { w: 595, h: 842 }), { x: 10, y: 20, w: 30, h: 40 });
  // a header strip on a wider page: full width, same height, at the top
  near(B.place({ x: 0, y: 0, w: 595, h: 60 }, A4, A3L), { x: 0, y: 0, w: 1191, h: 60 });
  // a strip with margins keeps its margins
  near(B.place({ x: 36, y: 0, w: 523, h: 60 }, A4, A3L), { x: 36, y: 0, w: 1119, h: 60 });
  // a centred page number at the foot: centred on the wider page, the same distance from the foot of a shorter one
  near(B.place({ x: 270, y: 790, w: 55, h: 30 }, A4, A3L), { x: 568, y: 790, w: 55, h: 30 });
  near(B.place({ x: 270, y: 790, w: 55, h: 30 }, A4, SMALL), { x: 122.5, y: 348, w: 55, h: 30 });
  // a logo at the top right stays at the top right
  near(B.place({ x: 480, y: 20, w: 90, h: 40 }, A4, SMALL), { x: 185, y: 20, w: 90, h: 40 });
  // an area bigger than the page it lands on is cut to the page
  near(B.place({ x: 400, y: 100, w: 150, h: 300 }, A4, SMALL), { x: 105, y: 100, w: 150, h: 300 });
  const r = B.place({ x: 100, y: 100, w: 400, h: 600 }, A3L, SMALL);
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 300 + 1e-9 && r.y + r.h <= 400 + 1e-9);
  // keep (an annotation): a full-width box keeps its size and is centred instead of stretched
  near(B.place({ x: 0, y: 0, w: 595, h: 60 }, A4, A3L, true), { x: 298, y: 0, w: 595, h: 60 });
  near(B.place({ x: 500, y: 20, w: 90, h: 40 }, A4, SMALL, true), { x: 205, y: 20, w: 90, h: 40 });
});

test('presets: a top and a bottom strip an inch high, and four margin strips', () => {
  assert.deepEqual(plain(B.presets('top', 595, 842)), [{ x: 0, y: 0, w: 595, h: 72 }]);
  assert.deepEqual(plain(B.presets('bottom', 595, 842)), [{ x: 0, y: 770, w: 595, h: 72 }]);
  assert.deepEqual(plain(B.presets('top', 300, 200)), [{ x: 0, y: 0, w: 300, h: 20 }]);   // a tenth of a small page
  const m = plain(B.presets('margins', 595, 842));
  assert.equal(m.length, 4);
  assert.deepEqual(m[0], { x: 0, y: 0, w: 595, h: 29.75 });
  assert.deepEqual(m[3], { x: 565.25, y: 29.75, w: 29.75, h: 842 - 59.5 });
  assert.deepEqual(plain(B.presets('nope', 1, 1)), []);
});

test('which pages a scope means, with the first page or picked pages left out', () => {
  assert.deepEqual(plain(B.pages('all', 5)), [0, 1, 2, 3, 4]);
  assert.deepEqual(plain(B.pages('odd', 5)), [0, 2, 4]);     // pages 1, 3, 5 as people count
  assert.deepEqual(plain(B.pages('even', 5)), [1, 3]);
  assert.deepEqual(plain(B.pages('page', 5, { cur: 3 })), [3]);
  assert.deepEqual(plain(B.pages('page', 5, {})), []);
  assert.deepEqual(plain(B.pages('range', 5, { range: [4, 1, 1, 2, 9] })), [1, 2, 4]);   // sorted, once each, on the document
  assert.deepEqual(plain(B.pages('picked', 5, { picked: [3, 0] })), [0, 3]);
  assert.deepEqual(plain(B.pages('all', 5, { skipFirst: true, skip: [3] })), [1, 2, 4]);
  assert.deepEqual(plain(B.pages('odd', 5, { skipFirst: true })), [2, 4]);
});

test('the area in PDF user space: the bottom-left origin, every turn, and a crop', () => {
  const g = { W: 600, H: 400, x0: 0, y0: 0 };
  assert.deepEqual(plain(B.toUser({ x: 10, y: 20, w: 100, h: 50 }, g, 0)), [10, 330, 110, 380]);
  // turned 90°: what is seen at the top-left is the page's bottom-left
  assert.deepEqual(plain(B.toUser({ x: 0, y: 0, w: 100, h: 50 }, g, 90)), [0, 0, 50, 100]);
  assert.deepEqual(plain(B.toUser({ x: 0, y: 0, w: 100, h: 50 }, g, 180)), [500, 0, 600, 50]);
  assert.deepEqual(plain(B.toUser({ x: 0, y: 0, w: 100, h: 50 }, g, 270)), [550, 300, 600, 400]);
  // a cropped page (E.geom: its shown box's origin) and a page whose box does not start at 0
  assert.deepEqual(plain(B.toUser({ x: 0, y: 0, w: 10, h: 10 }, { W: 200, H: 100, x0: 50, y0: 30 }, 0)), [50, 120, 60, 130]);
});

test('rectangle tests: centre in, and wholly within (with a little slack), on both shapes', () => {
  assert.equal(B.centreIn({ x: 0, y: 0, w: 4, h: 4 }, { x: 4, y: 4, w: 2, h: 2 }), false);
  assert.equal(B.centreIn({ x: 4, y: 4, w: 2, h: 2 }, { x: 0, y: 0, w: 10, h: 10 }), true);
  assert.equal(B.centreIn([0, 0, 20, 20], [5, 5, 15, 15]), true);
  assert.equal(B.within([1, 1, 9, 9], [0, 0, 10, 10]), true);
  assert.equal(B.within([-0.4, 1, 9, 10.4], [0, 0, 10, 10]), true);
  assert.equal(B.within([-1, 1, 9, 9], [0, 0, 10, 10]), false);
  assert.equal(B.within({ x: 0, y: 0, w: 5, h: 5 }, { x: 0, y: 0, w: 10, h: 10 }, 0), true);
});

/** A w×h RGBA image of one colour with rectangles painted on it: [[x, y, w, h, [r, g, b]]]. */
function img(w, h, bg, rects) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([bg[0], bg[1], bg[2], 255], i * 4);
  for (const [x, y, rw, rh, c] of rects || []) for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) px.set([c[0], c[1], c[2], 255], (yy * w + xx) * 4);
  return px;
}

test('ink: the share of an area that is not the paper, a pixel in from its edge', () => {
  const px = img(100, 100, [255, 255, 255], [[10, 10, 10, 10, [0, 0, 0]]]);
  assert.equal(B.ink(px, 100, 100, { x: 50, y: 50, w: 20, h: 20 }, [255, 255, 255]), 0);
  assert.equal(B.ink(px, 100, 100, { x: 9, y: 9, w: 12, h: 12 }, [255, 255, 255]), 1);   // the square fills the inside
  near({ v: B.ink(px, 100, 100, { x: 0, y: 0, w: 40, h: 40 }, [255, 255, 255]) }, { v: 100 / (38 * 38) });
  // a light grey within the tolerance is paper; the area's edge pixel does not count (antialiasing)
  const grey = img(40, 40, [250, 250, 250], [[0, 0, 40, 1, [0, 0, 0]]]);
  assert.equal(B.ink(grey, 40, 40, { x: 0, y: 0, w: 40, h: 20 }, [255, 255, 255]), 0);
  assert.equal(B.ink(px, 100, 100, { x: 200, y: 200, w: 5, h: 5 }, [255, 255, 255]), 0);   // off the image
});

test('ring: the paper colour around an area is its commonest colour there', () => {
  const px = img(60, 60, [250, 240, 200], [[20, 20, 20, 20, [0, 0, 0]], [17, 30, 3, 1, [255, 0, 0]]]);
  assert.deepEqual(plain(B.ring(px, 60, 60, { x: 20, y: 20, w: 20, h: 20 }, 3)), [250, 240, 200]);
  assert.equal(B.hex([250, 240, 200]), '#faf0c8');
  assert.equal(B.hex([-3, 300, 15.6]), '#00ff10');
  assert.deepEqual(plain(B.ring(img(10, 10, [0, 0, 0]), 10, 10, { x: 0, y: 0, w: 10, h: 10 }, 2)), [255, 255, 255]);   // nothing around it
});

test('lines: the text in an area, line by line from the top, words spaced as they are set', () => {
  const items = [
    { str: 'Invoice', x: 50, y: 700, w: 40, h: 10 }, { str: 'no.', x: 93, y: 700, w: 15, h: 10 }, { str: '4711', x: 112, y: 700.2, w: 20, h: 10 },
    { str: 'Total', x: 50, y: 680, w: 25, h: 10 }, { str: '12,50', x: 75, y: 680, w: 25, h: 10 },
    { str: 'Outside', x: 300, y: 700, w: 30, h: 10 }, { str: '   ', x: 60, y: 690, w: 5, h: 10 }];
  assert.equal(B.lines(items, [40, 670, 200, 720]), 'Invoice no. 4711\nTotal12,50');
  assert.equal(B.lines(items, [40, 695, 200, 720]), 'Invoice no. 4711');
  assert.equal(B.lines(items, [0, 0, 10, 10]), '');
});

test('csv: quotes where a field needs them, CRLF line ends', () => {
  assert.equal(B.csv([['Page', 'Text'], [1, 'a, b'], [2, 'say "hi"'], [3, 'two\nlines'], [4, null]]),
    'Page,Text\r\n1,"a, b"\r\n2,"say ""hi"""\r\n3,"two\nlines"\r\n4,\r\n');
});
