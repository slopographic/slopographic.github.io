// SlopTrace, black and white: the bitmap (grey levels, Otsu, resampling), the outlines (nesting, specks, the turn policy),
// the polygon (fewest sides, half a pixel), the curves (corners, joining) and the SVG they make, checked by drawing the SVG
// back into pixels. Run: node --test tests/node/trace-core.test.mjs
// Covers: shared/trace/bitmap.js, shared/trace/paths.js, shared/trace/polygon.js, shared/trace/curve.js, shared/trace/svg.js, shared/trace/trace.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { B, PA, PO, CU, SV, T, bitmapOf, disc, box, ring, rasterize, polygons, iou, paint, WHITE, BLACK } from './trace-env.mjs';

const traceBits = (bm, o) => SV.pathData(T.outlines(bm, o || {}), {});
const match = (bm, d) => { const r = rasterize([{ d }], bm.w, bm.h); return iou(bm.w * bm.h, (i) => bm.data[i] === 1, (i) => r[i] === 0); };

test('grey levels lay transparent pixels on white; Otsu splits two groups of levels', () => {
  const img = { width: 4, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 128]) };
  assert.deepEqual([...B.gray(img)], [0, 255, 255, 127]);
  const g = new Uint8Array(1000).map((v, i) => (i < 600 ? 40 + (i % 20) : 200 + (i % 30)));
  const level = B.otsu(g);
  assert.ok(level > 59 && level <= 200, 'between the groups: ' + level);
  const r = B.threshold({ width: 2, height: 1, data: new Uint8ClampedArray([10, 10, 10, 255, 240, 240, 240, 255]) }, { level: 128 });
  assert.deepEqual([...r.bitmap.data], [1, 0]);
  assert.deepEqual([...B.threshold({ width: 2, height: 1, data: new Uint8ClampedArray([10, 10, 10, 255, 240, 240, 240, 255]) }, { level: 128, invert: true }).bitmap.data], [0, 1]);
});

test('resampling a channel keeps its mean, up (bilinear) and down (box means)', () => {
  const src = new Float32Array(64).map((v, i) => (i % 8 < 4 ? 0 : 255));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const up = B.resample(src, 8, 8, 2), down = B.resample(src, 8, 8, 0.5);
  assert.equal(up.w, 16); assert.equal(down.w, 4);
  assert.ok(Math.abs(mean(up.data) - 127.5) < 1);
  assert.ok(Math.abs(mean(down.data) - 127.5) < 0.01);
  assert.deepEqual([...down.data.slice(0, 4)], [0, 0, 255, 255]);
});

test('a box is one outline: its corners step one pixel at a time and enclose its pixels', () => {
  const bm = bitmapOf(20, 20, box(3, 4, 13, 10));
  const [p, ...rest] = PA.decompose(bm);
  assert.equal(rest.length, 0);
  assert.equal(p.sign, 1); assert.equal(p.area, 60); assert.equal(p.n, 32);
  for (let i = 0; i < p.n; i++) {
    const j = (i + 1) % p.n, dx = Math.abs(p.pts[2 * j] - p.pts[2 * i]), dy = Math.abs(p.pts[2 * j + 1] - p.pts[2 * i + 1]);
    assert.equal(dx + dy, 1, 'a unit step');
  }
  assert.deepEqual([p.pts[0], p.pts[1]], [3, 4], 'starts at the top-left corner of the first ink pixel');
});

test('nesting: a ring is an outline and a hole, an island in the hole a third; even-odd fills exactly the ink', () => {
  const inside = (x, y) => ring(30, 30, 12, 25)(x, y) || disc(30, 30, 6)(x, y);
  const bm = bitmapOf(60, 60, inside), ps = PA.decompose(bm);
  assert.deepEqual(ps.map((p) => p.sign), [1, -1, 1]);
  assert.ok(ps[0].area > ps[1].area && ps[1].area > ps[2].area);
  // against the stair-stepped bitmap itself a smooth outline differs along every edge: 0.95 is all of that
  assert.ok(match(bm, traceBits(bm)) > 0.95);
  const r = rasterize([{ d: traceBits(bm) }], 60, 60);
  assert.equal(r[30 * 60 + 30], 0, 'the island is filled'); assert.equal(r[30 * 60 + 39], -1, 'the hole is not'); assert.equal(r[30 * 60 + 48], 0, 'the ring is');
});

test('specks and pin holes no bigger than turdsize go; bigger ones stay', () => {
  const inside = (x, y) => (box(5, 5, 35, 35)(x, y) && !box(10, 10, 12, 12)(x, y)) || box(40, 40, 42, 42)(x, y);
  const bm = bitmapOf(50, 50, inside);
  assert.equal(PA.decompose(bm, { turdsize: 4 }).length, 1, 'the 2 × 2 speck and the 2 × 2 hole are dropped');
  assert.equal(PA.decompose(bm, { turdsize: 3 }).length, 3);
  assert.equal(PA.decompose(bm, { turdsize: 0 }).length, 3);
});

test('two pixels that touch at a corner: "black" joins them, "white" keeps them apart, minority joins a lone pair', () => {
  const bm = B.create(6, 6);
  bm.data[2 * 6 + 2] = 1; bm.data[3 * 6 + 3] = 1;
  assert.equal(PA.decompose(bm, { turnpolicy: 'black', turdsize: 0 }).length, 1);
  assert.equal(PA.decompose(bm, { turnpolicy: 'white', turdsize: 0 }).length, 2);
  assert.equal(PA.decompose(bm, { turnpolicy: 'minority', turdsize: 0 }).length, 1, 'ink is rare here, so it joins');
  assert.equal(PA.decompose(bm, { turnpolicy: 'majority', turdsize: 0 }).length, 2);
  const one = PA.decompose(bm, { turnpolicy: 'black', turdsize: 0 })[0];
  assert.equal(one.area, 2);
});

test('the polygon of a box has its four corners; of a tilted box, four near its true corners', () => {
  const [p] = PA.decompose(bitmapOf(40, 40, box(5, 8, 30, 33)));
  assert.deepEqual(PO.polygon(p).map((v) => [v.x, v.y]), [[5, 8], [5, 33], [30, 33], [30, 8]]);
  const c = Math.cos(0.5), s = Math.sin(0.5), cx = 50, cy = 50;
  const tilted = (x, y) => { const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c; return Math.abs(u) < 30 && Math.abs(v) < 15; };
  const [q] = PA.decompose(bitmapOf(100, 100, tilted)), V = PO.polygon(q);
  assert.equal(V.length, 4);
  const truth = [[-30, -15], [30, -15], [30, 15], [-30, 15]].map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c]);
  for (const v of V) assert.ok(Math.min(...truth.map(([x, y]) => Math.hypot(v.x - x, v.y - y))) < 1.5, 'near a corner: ' + JSON.stringify(v));
});

test('every side of a disc\'s polygon stays within a pixel of the corners it stands for', () => {
  const [p] = PA.decompose(bitmapOf(90, 90, disc(45, 45, 38)));
  const R = PO.runs(p), idx = PO.optimal(p, R);
  assert.ok(idx.length >= 12 && idx.length < p.n / 3, `${idx.length} sides for ${p.n} corners`);
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k], j = k + 1 < idx.length ? idx[k + 1] : p.n, a = [p.pts[2 * i], p.pts[2 * i + 1]], b = [p.pts[2 * (j % p.n)], p.pts[2 * (j % p.n) + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let m = i; m <= j; m++) {
      const q = [p.pts[2 * (m % p.n)], p.pts[2 * (m % p.n) + 1]], dist = Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / len;
      assert.ok(dist <= 1.01, `corner ${m} is ${dist.toFixed(2)} px off side ${k}`);
    }
  }
});

test('corners: alphamax 0 makes every vertex a corner, 4/3 none; a box keeps its corners at the default', () => {
  const [p] = PA.decompose(bitmapOf(80, 80, disc(40, 40, 30)));
  const V = PO.polygon(p);
  assert.ok(CU.smooth(V, 0).every((s) => s.corner));
  assert.ok(CU.smooth(V, 1.34).every((s) => !s.corner));
  const [b] = PA.decompose(bitmapOf(40, 40, box(5, 5, 35, 35)));
  assert.ok(CU.smooth(PO.polygon(b), 1).every((s) => s.corner));
});

test('joining curves: a circle comes down to a few curves with the same area; tolerance 0 keeps them all', () => {
  const img = paint(240, 240, (x, y) => (disc(120, 120, 100)(x, y) ? BLACK : WHITE), 4);
  const g = B.gray(img), bm = B.cut(B.resample(g, 240, 240, 2), 128, false), [p] = PA.decompose(bm);
  const S = CU.smooth(PO.polygon(p), 1), O = CU.optimize(S, 0.4);
  assert.ok(S.length > 20, 'many pieces before: ' + S.length);
  assert.ok(O.length <= 12, 'few after: ' + O.length);
  assert.ok(CU.optimize(S, 1).length <= O.length);
  assert.ok(Math.abs(CU.area(O) - CU.area(S)) < Math.abs(CU.area(S)) * 0.002, 'the area is kept');
  assert.ok(Math.abs(Math.abs(CU.area(O)) - Math.PI * 200 * 200) < Math.PI * 200 * 200 * 0.005, 'and it is the disc\'s');
  assert.equal(CU.optimize(S, 0), S);
  // a stair-stepped disc (no anti-aliasing) wobbles by half a pixel: it still joins, less
  const [q] = PA.decompose(bitmapOf(260, 260, disc(130, 130, 110))), S2 = CU.smooth(PO.polygon(q), 1);
  assert.ok(CU.optimize(S2, 0.2).length < S2.length * 0.7);
});

test('path data: relative and short, and drawn back it covers the same pixels', () => {
  const d = SV.pathData([[{ corner: true, v: { x: 0, y: 0 }, p: { x: 10, y: 0 } }, { corner: true, v: { x: 10, y: 10.5 }, p: { x: 0.25, y: 10.5 } }]], { decimals: 2 });
  assert.equal(d, 'M.25 10.5l-.25-10.5 10 0 0 10.5-9.75 0z');
  assert.equal(SV.num(-0.001, 2), '0'); assert.equal(SV.num(0.5, 1), '.5'); assert.equal(SV.num(-1.5, 1), '-1.5'); assert.equal(SV.num(12, 2), '12');
  assert.equal(SV.hex([255, 16.4, 0]), '#ff1000');
  const half = SV.pathData([[{ corner: true, v: { x: 0, y: 0 }, p: { x: 20, y: 0 } }, { corner: true, v: { x: 20, y: 20 }, p: { x: 0, y: 20 } }]], { scale: 2 });
  assert.deepEqual(polygons(half)[0], [[0, 10], [0, 0], [10, 0], [10, 10], [0, 10]], 'scale divides');
  const bm = bitmapOf(70, 50, (x, y) => disc(20, 25, 15)(x, y) || box(40, 10, 60, 40)(x, y));
  assert.ok(match(bm, traceBits(bm)) > 0.97);
});

test('the SVG document: size, view box, one even-odd path per layer, and nothing else', () => {
  const svg = SV.document([{ fill: '#123456', d: 'M0 0l1 0 0 1z' }, { fill: '#000000', d: '' }], { width: 64.4, height: 32, title: 'a <b>' });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="64" height="32" viewBox="0 0 64 32">/);
  assert.equal((svg.match(/<path /g) || []).length, 1);
  assert.match(svg, /<path fill="#123456" fill-rule="evenodd" d="M0 0l1 0 0 1z"\/>/);
  assert.match(svg, /<title>a &lt;b&gt;<\/title>/);
  assert.doesNotMatch(svg, /<script|on\w+=/);
});

test('black and white: an anti-aliased drawing traced at 2× sits within a fraction of a pixel of the true shape', () => {
  const shape = (x, y) => ring(50, 40, 12, 30)(x, y) || box(10, 70, 90, 76)(x, y);
  const img = paint(100, 85, (x, y) => (shape(x, y) ? BLACK : WHITE), 4);
  const r = T.run(img, { mode: 'mono' });
  assert.equal(r.scale, 2); assert.equal(r.source, 'light');
  assert.ok(r.threshold > 60 && r.threshold < 200);
  assert.equal(r.layers.length, 1); assert.equal(r.layers[0].fill, '#000000');
  const drawn = rasterize(r.layers, 100, 85), truth = bitmapOf(100, 85, shape);
  assert.ok(iou(100 * 85, (i) => truth.data[i] === 1, (i) => drawn[i] === 0) > 0.985);
  assert.ok(r.stats.nodes < 40, 'few nodes: ' + r.stats.nodes);
  assert.equal(r.stats.bytes, r.svg.length);
  assert.match(r.svg, /width="100" height="85" viewBox="0 0 100 85"/);
});

test('black and white: invert traces the light parts, the fill colour is used, a threshold is kept', () => {
  const img = paint(60, 60, (x, y) => (disc(30, 30, 20)(x, y) ? WHITE : BLACK), 2);
  const inv = T.run(img, { mode: 'mono', invert: true, fill: '#FF0000', threshold: 100 });
  assert.equal(inv.threshold, 100); assert.equal(inv.layers[0].fill, '#ff0000');
  const drawn = rasterize(inv.layers, 60, 60);
  assert.equal(drawn[30 * 60 + 30], 0, 'the light disc is filled');
  assert.equal(drawn[2 * 60 + 2], -1, 'the dark corner is not');
});

test('a cut-out logo (transparent background) is traced from its transparency, whatever its colour', () => {
  const img = paint(60, 60, (x, y) => (disc(30, 30, 20)(x, y) ? [250, 250, 250, 255] : [0, 0, 0, 0]), 2);
  const r = T.run(img, { mode: 'mono' });
  assert.equal(r.source, 'alpha');
  const drawn = rasterize(r.layers, 60, 60);
  assert.equal(drawn[30 * 60 + 30], 0); assert.equal(drawn[3 * 60 + 3], -1);
  assert.equal(T.run(img, { mode: 'mono', source: 'light', threshold: 128 }).layers.length, 0, 'white on white by light: nothing');
});

test('settings: out-of-range values are brought into range, unknown ones fall back', () => {
  const x = T.normalize({ mode: 'paint', colors: 99, detail: -3, smoothing: 4.6, corners: 9, speckle: -1, decimals: 7, fill: 'red', hidden: ['#ABCDEF', 'nope'], turnpolicy: 'up', threshold: '' });
  assert.equal(x.mode, 'mono'); assert.equal(x.colors, 16); assert.equal(x.detail, 1); assert.equal(x.smoothing, 5);
  assert.equal(x.corners, 1.34); assert.equal(x.speckle, 0); assert.equal(x.decimals, 3); assert.equal(x.fill, '#000000');
  assert.deepEqual(x.hidden, ['#abcdef']); assert.equal(x.turnpolicy, 'minority'); assert.equal(x.threshold, null);
  for (const [name, p] of Object.entries(T.PRESETS)) assert.deepEqual(T.normalize(p), T.normalize(Object.assign({}, T.DEFAULTS, p)), name);
  assert.equal(T.scaleFor(4000, 3000, 5), 0.25); assert.equal(T.scaleFor(100, 50, 5), 2); assert.equal(T.scaleFor(100, 50, 10), 3);
  assert.equal(T.tolerance(0), 0); assert.ok(T.tolerance(10) > T.tolerance(2));
  assert.throws(() => T.run(null, {}), /needs/);
});
