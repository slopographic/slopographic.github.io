// SlopTrace, colour: the palette (median cut, k-means, anti-aliased edges not taken for colours), the background found
// and taken away, the soft layer masks, and the stacked layers drawn back into pixels: each pixel shows its own colour,
// with no gaps between layers. Run: node --test tests/node/trace-color.test.mjs
// Covers: shared/trace/quantize.js, shared/trace/trace.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QU, T, paint, disc, box, rasterize, rnd, WHITE } from './trace-env.mjs';

const RED = [220, 30, 40], BLUE = [20, 60, 200], GOLD = [240, 190, 20];
/** A logo: a red disc with a white bar through it, a blue square and a gold dot, on white (anti-aliased). */
const logo = (x, y) => (disc(100, 80, 50)(x, y) ? (box(70, 72, 130, 88)(x, y) ? WHITE : RED) : box(12, 12, 42, 42)(x, y) ? BLUE : disc(170, 30, 12)(x, y) ? GOLD : WHITE);
const LOGO = paint(200, 160, logo, 4);
const hexOf = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Of the pixels whose centre is clearly inside one colour (not within a pixel of an edge), the share drawn in it. */
function fidelity(res, w, h, fn) {
  const top = rasterize(res.layers, w, h);
  let ok = 0, all = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const c = fn(x + 0.5, y + 0.5);
    if ([[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => fn(x + 0.5 + dx, y + 0.5 + dy) !== c)) continue;
    all++;
    const l = res.layers[top[y * w + x]];
    if (c === null ? !l : l && QU.distance(rgbOf(l.fill), c) < 600) ok++;
  }
  return ok / all;
}

test('the palette of a logo is its four colours; the anti-aliased edges between them are not colours of their own', () => {
  const Q = QU.quantize(LOGO, 8);
  assert.equal(Q.colors.length, 4, 'found: ' + Q.colors.map(hexOf).join(' '));
  for (const want of [WHITE, RED, BLUE, GOLD]) assert.ok(Q.colors.some((c) => QU.distance(c, want) < 60), 'has ' + hexOf(want));
  assert.equal(QU.distance(Q.colors[0], WHITE) < 60, true, 'sorted by pixels: white first');
  assert.ok(Q.counts[0] > Q.counts[1] && Q.counts[1] > Q.counts[2]);
  assert.equal(Q.labels.length, 200 * 160);
  assert.equal(QU.border(Q.labels, 200, 160), 0, 'the background is the colour along the edge');
});

test('asked for fewer colours than the picture has, it keeps the biggest groups; the result is the same every time', () => {
  const a = QU.quantize(LOGO, 2), b = QU.quantize(LOGO, 2);
  assert.equal(a.colors.length, 2);
  assert.deepEqual(a.colors, b.colors);
  assert.deepEqual([...a.labels], [...b.labels]);
});

test('transparent pixels have no colour; a lone pixel takes its neighbours\' colour', () => {
  const img = paint(20, 20, (x) => (x < 10 ? [0, 0, 0, 0] : BLUE), 1);
  img.data.set(RED, (5 * 20 + 15) * 4);
  const Q = QU.quantize(img, 3);
  assert.equal(Q.labels[0], QU.CLEAR);
  assert.equal(Q.colors.length, 1, 'the one red pixel is folded into blue');
  assert.equal(Q.labels[5 * 20 + 15], Q.labels[5 * 20 + 16]);
});

test('the outer background is what reaches the edge; the same colour enclosed by a shape is not', () => {
  const Q = QU.quantize(LOGO, 4), bg = QU.border(Q.labels, 200, 160), out = QU.outside(Q.labels, 200, 160, bg);
  assert.equal(out[0], 1);
  assert.equal(out[80 * 200 + 100], 0, 'the white bar inside the disc');
  assert.equal(out[80 * 200 + 160], 1);
  const g = QU.grow(new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 0]), 3, 3);
  assert.deepEqual([...g], [1, 1, 1, 1, 1, 1, 1, 1, 1]);
});

test('a layer mask is soft at edges: a pixel blended half and half reads about half', () => {
  const img = { width: 3, height: 1, data: new Uint8ClampedArray([...RED, 255, 238, 142, 148, 255, ...WHITE, 255]) };
  const m = QU.membership(img, [WHITE, RED], (i) => i === 1);
  assert.ok(m[0] > 240, 'red: ' + m[0]); assert.ok(m[2] < 15, 'white: ' + m[2]);
  assert.ok(m[1] > 90 && m[1] < 165, 'the blend: ' + m[1]);
  const half = { width: 1, height: 1, data: new Uint8ClampedArray([...RED, 128]) };
  assert.ok(Math.abs(QU.membership(half, [WHITE, RED], (i) => i === 1)[0] - 128) < 8, 'and half opacity reads half');
});

test('colour: the stacked layers show each pixel in its own colour, and leave no gap anywhere', () => {
  const res = T.run(LOGO, { mode: 'color', colors: 6 });
  assert.equal(res.mode, 'color'); assert.equal(res.source, 'color');
  assert.equal(res.layers.length, 4);
  assert.equal(res.layers[0].fill, '#ffffff', 'the background at the bottom');
  assert.ok(fidelity(res, 200, 160, logo) > 0.998);
  const top = rasterize(res.layers, 200, 160);
  assert.equal(top.filter((l) => l < 0).length, 0, 'every pixel is covered');
  assert.equal(res.palette.length, 4);
  assert.ok(res.palette[0].background && !res.palette[1].background);
  assert.ok(Math.abs(res.palette.reduce((a, p) => a + p.share, 0) - 1) < 1e-9);
  assert.equal((res.svg.match(/<path /g) || []).length, 4);
  assert.ok(res.stats.nodes < 80, 'nodes: ' + res.stats.nodes);
});

test('colour: taking the background away leaves it clear, but keeps the same colour where a shape encloses it', () => {
  const res = T.run(LOGO, { mode: 'color', colors: 4, background: 'remove' });
  const top = rasterize(res.layers, 200, 160), fill = (x, y) => (top[y * 200 + x] < 0 ? null : res.layers[top[y * 200 + x]].fill);
  assert.equal(fill(2, 2), null); assert.equal(fill(160, 120), null);
  assert.equal(fill(100, 80), '#ffffff', 'the white bar inside the disc stays');
  assert.equal(res.layers[res.layers.length - 1].fill, '#ffffff', 'on top, holding only what the shapes enclose');
  assert.ok(fidelity(res, 200, 160, (x, y) => { const c = logo(x, y); return c === WHITE && !disc(100, 80, 50)(x, y) ? null : c; }) > 0.997);
});

test('colour: a colour hidden is left out, and its pixels are clear', () => {
  const res = T.run(LOGO, { mode: 'color', colors: 4, hidden: ['#' + 'x'.repeat(6), hexOf(QU.quantize(LOGO, 4).colors.find((c) => QU.distance(c, BLUE) < 60))] });
  assert.equal(res.layers.length, 3);
  const top = rasterize(res.layers, 200, 160);
  assert.equal(top[27 * 200 + 27], -1, 'clear where blue was');
  assert.equal(res.layers[top[80 * 200 + 75]].fill, '#ffffff', 'the rest is drawn');
  assert.ok(res.palette.some((p) => p.hidden));
});

test('speckle removal: dust smaller than the setting goes, the shapes stay', () => {
  const r0 = rnd(3), dots = [];
  for (let k = 0; k < 40; k++) dots.push([5 + r0() * 190, 5 + r0() * 150]);
  const dusty = (x, y) => (dots.some(([a, b]) => Math.abs(x - a) < 1 && Math.abs(y - b) < 1) ? RED : logo(x, y));
  const img = paint(200, 160, dusty, 2);
  const clean = T.run(img, { mode: 'color', colors: 4, speckle: 8 }), dirty = T.run(img, { mode: 'color', colors: 4, speckle: 0 });
  assert.ok(dirty.stats.paths > clean.stats.paths + 20, `${dirty.stats.paths} paths with the dust, ${clean.stats.paths} without`);
  const f = fidelity(clean, 200, 160, logo);
  assert.ok(f > 0.985, 'the dust that touches no shape is gone: ' + f);
});

test('a photo-like picture with many colours traces to at most the colours asked for, in reasonable time', () => {
  const r0 = rnd(9);
  const img = paint(160, 120, (x, y) => [Math.min(255, x * 1.6 + r0() * 20), Math.min(255, y * 2 + r0() * 20), 128 + 60 * Math.sin(x / 9)], 1);
  const t0 = Date.now(), res = T.run(img, { mode: 'color', colors: 8, speckle: 20, detail: 4 });
  assert.ok(res.layers.length <= 8 && res.layers.length >= 4, res.layers.length + ' layers');
  assert.ok(Date.now() - t0 < 20000);
  assert.equal(rasterize(res.layers, 160, 120).filter((l) => l < 0).length, 0, 'no gaps');
});
