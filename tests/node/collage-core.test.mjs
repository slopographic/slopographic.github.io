// Slop Collage: the pure parts. The layouts (every cell inside the page, no overlaps, the area covered), the spacing
// between cells, a photo covering its cell however it is zoomed or moved, the page sizes, the document's changes
// (photos in, swaps, layouts with more or fewer cells, freeform) and undo with steps that join.
// Covers: collage/js/core/templates.js, collage/js/core/layout.js, collage/js/core/sizes.js, collage/js/core/doc.js, collage/js/core/history.js
// Run: node --test tests/node/collage-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const T = require('../../collage/js/core/templates.js');
const L = require('../../collage/js/core/layout.js');
const S = require('../../collage/js/core/sizes.js');
const D = require('../../collage/js/core/doc.js');
const H = require('../../collage/js/core/history.js');
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test('layouts: 2 to 9 cells, each count has grids or mosaics and a freeform one, ids unique', () => {
  assert.deepEqual(T.COUNTS, [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(new Set(T.LIST.map((t) => t.id)).size, T.LIST.length);
  for (const n of T.COUNTS) {
    const list = T.forCount(n);
    assert.ok(list.filter((t) => t.kind !== 'free').length >= 2, `${n}: at least two layouts`);
    assert.equal(list.filter((t) => t.kind === 'free').length, 1, `${n}: one freeform`);
    assert.ok(list.every((t) => t.cells.length === n));
    assert.notEqual(T.first(n).kind, 'free');
    assert.equal(T.first(n, 'free').id, 'free-' + n);
  }
  assert.equal(T.first(1).n, 2); assert.equal(T.first(40).n, 9);
});

test('every grid and mosaic covers its page exactly: cells inside, no overlap, the areas add up to one', () => {
  for (const t of T.LIST.filter((x) => x.kind !== 'free')) {
    let area = 0;
    t.cells.forEach(([x, y, w, h]) => {
      assert.ok(x >= -1e-9 && y >= -1e-9 && x + w <= 1 + 1e-9 && y + h <= 1 + 1e-9, `${t.id} inside`);
      area += w * h;
    });
    close(area, 1, 1e-9);
    for (let i = 0; i < t.n; i++) for (let j = i + 1; j < t.n; j++) {
      const [a, b] = [t.cells[i], t.cells[j]];
      const ox = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), oy = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
      assert.ok(ox <= 1e-9 || oy <= 1e-9, `${t.id}: cells ${i} and ${j} overlap`);
    }
  }
});

test('the spacing: the outer border at the page edge, the gap between neighbours, the same on every side', () => {
  const r = L.rects(T.byId('g4-grid').cells, 1000, 1000, { gap: 20, margin: 30 });
  assert.deepEqual(r[0], { x: 30, y: 30, w: 460, h: 460 });
  assert.deepEqual(r[3], { x: 510, y: 510, w: 460, h: 460 });
  close(r[1].x - (r[0].x + r[0].w), 20);
  const m = L.rects(T.byId('m3-left').cells, 1200, 800, { gap: 10, margin: 0 });
  close(m[0].x + m[0].w + 10, m[1].x); close(m[1].y + m[1].h + 10, m[2].y); close(m[2].y + m[2].h, 800);
  assert.deepEqual(L.lengths({ gap: 10, margin: 20, radius: 30, border: 5 }, 2000, 1000), { gap: 10, margin: 20, radius: 30, border: 5 });
  assert.deepEqual(L.lengths({ gap: 10, margin: 20, radius: 30, border: 5 }, 4000, 2000), { gap: 20, margin: 40, radius: 60, border: 10 });
});

test('a photo always covers its cell: zoom 1 just covers, a drag past the edge stops there, zoom keeps the point', () => {
  const box = { x: 0, y: 0, w: 400, h: 200 }, img = { w: 1000, h: 1000 };
  const f = L.fit(box, img, { zoom: 1, cx: 0.5, cy: 0.5 });
  assert.equal(f.w, 400); assert.equal(f.h, 400); assert.equal(f.y, -100);
  const far = L.fit(box, img, { zoom: 1, cx: 0.5, cy: 0 });
  assert.equal(far.y, 0, 'moved in: no gap above');
  const p = L.panBy(box, img, { zoom: 1, cx: 0.5, cy: 0.5 }, 0, 1000);
  close(p.cy, 0.25); close(p.cx, 0.5);
  const z = L.zoomAt(box, img, { zoom: 1, cx: 0.5, cy: 0.5 }, 2, 300, 100);
  const g = L.fit(box, img, z), before = L.fit(box, img, { zoom: 1 });
  close((300 - g.x) / g.w, (300 - before.x) / before.w);   // the photo's point under (300, 100) is still there
  assert.equal(L.zoomAt(box, img, {}, 99).zoom, 5);
  assert.deepEqual(L.turned({ w: 30, h: 20 }, 1), { w: 20, h: 30 });
  assert.deepEqual(L.turned({ w: 30, h: 20 }, -2), { w: 30, h: 20 });
});

test('hit and near: the frame under a point (the top one first, turned frames too), and the neighbour in a direction', () => {
  const r = L.rects(T.byId('g4-grid').cells, 100, 100, { gap: 0, margin: 0 });
  assert.equal(L.hit(r, 75, 25), 1); assert.equal(L.hit(r, 25, 75), 2); assert.equal(L.hit(r, 120, 5), -1);
  assert.equal(L.near(r, 0, 'right'), 1); assert.equal(L.near(r, 0, 'down'), 2); assert.equal(L.near(r, 3, 'left'), 2);
  assert.equal(L.near(r, 0, 'left'), -1); assert.equal(L.near(r, 0, 'up'), -1);
  const turned = [{ x: 0, y: 40, w: 100, h: 20, rot: 90 }];
  assert.equal(L.hit(turned, 50, 5), 0); assert.equal(L.hit(turned, 5, 50), -1);
  const a = L.frame({ x: 0.5, y: 0.5, s: 0.5, rot: 10 }, 2, 1000, 800);
  assert.deepEqual([a.w, a.h, a.cx, a.cy, a.rot], [400, 200, 500, 400, 10]);
  const tall = L.frame({ x: 0.5, y: 0.5, s: 0.5, rot: 0 }, 0.5, 1000, 800);
  assert.deepEqual([tall.w, tall.h], [200, 400]);
});

test('freeform spots: one per photo, inside the page, the same every time, turned a little', () => {
  for (const n of T.COUNTS) for (const a of [1, 9 / 16, 3]) {
    const s = T.spots(n, a);
    assert.equal(s.length, n);
    assert.deepEqual(s, T.spots(n, a));
    for (const p of s) { assert.ok(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1); assert.ok(Math.abs(p.rot) <= 7); assert.ok(p.s > 0.1 && p.s < 1.6); }
  }
});

test('sizes: social sizes in pixels, print at 300 dpi and turned, PDF pages in points, custom sizes kept in range', () => {
  assert.deepEqual(S.pixels({ id: 'story' }), { w: 1080, h: 1920, scaled: false });
  assert.deepEqual(S.pixels({ id: 'a4' }), { w: 2480, h: 3508, scaled: false });
  assert.deepEqual(S.pixels({ id: 'a4', land: true }), { w: 3508, h: 2480, scaled: false });
  assert.deepEqual(S.pixels({ id: 'p10x15' }), { w: 1200, h: 1800, scaled: false });
  assert.deepEqual(S.pixels({ id: 'letter' }), { w: 2550, h: 3300, scaled: false });
  const a4 = S.points({ id: 'a4' }); close(a4.w, 595.28, 0.01); close(a4.h, 841.89, 0.01);
  assert.deepEqual(S.points({ id: 'square' }), { w: 810, h: 810 });
  assert.deepEqual(S.normal({ id: 'square', land: true }), { id: 'square', land: false }, 'a social size is not turned');
  assert.deepEqual(S.normal({ id: 'custom', w: 50, h: 99999 }), { id: 'custom', land: false, w: 200, h: 8000 });
  const big = S.pixels({ id: 'custom', w: 8000, h: 8000 });
  assert.ok(big.scaled && big.w * big.h <= S.MAX_PIXELS && big.w === big.h);
  assert.equal(S.normal({ id: 'nope' }).id, 'square');
  close(S.aspect({ id: 'banner' }), 3);
});

const doc = (over) => D.create(over, T, S);

test('a new document: checked fields, as many cells as the layout, colours as #rrggbb', () => {
  const d = doc({ tpl: 'g6-grid', gap: -5, bg: 'red', cap: { size: 'x', font: 'hand' }, cells: [{ photo: 'a', zoom: 9, turn: 5 }, { photo: 'a' }] });
  assert.equal(d.cells.length, 6);
  assert.equal(d.gap, 0); assert.equal(d.bg, '#ffffff'); assert.equal(d.cap.size, 'm'); assert.equal(d.cap.font, 'hand');
  assert.deepEqual([d.cells[0].zoom, d.cells[0].turn], [5, 1]);
  assert.equal(d.cells[1].photo, null, 'a photo shows once');
  assert.equal(doc({ tpl: 'nope' }).tpl, 'g4-grid');
  const f = doc({ tpl: 'free-3' });
  assert.equal(f.spots.length, 3);
});

test('photos in: the first ones choose the layout, then empty cells fill, the rest wait in extra; a drop on a cell goes there', () => {
  let d = doc();
  d = D.add(d, ['a', 'b', 'c'], null, T, 1);
  assert.equal(d.tpl, 'g3-cols', 'three photos: a three-cell layout');
  assert.deepEqual(D.photos(d), ['a', 'b', 'c']);
  d = D.add(d, ['d', 'e'], null, T, 1);
  assert.deepEqual(d.extra, ['d', 'e']);
  d = D.add(d, ['f'], 1, T, 1);
  assert.deepEqual(D.photos(d), ['a', 'f', 'c']); assert.deepEqual(d.extra, ['d', 'e', 'b']);
  assert.deepEqual(D.add(d, ['a'], null, T, 1), d, 'a photo already in is not added twice');
  d = D.setTemplate(d, 'g6-grid', T, 1);
  assert.deepEqual(D.photos(d), ['a', 'f', 'c', 'd', 'e', 'b']); assert.deepEqual(d.extra, []);
  d = D.setTemplate(d, 'g2-cols', T, 1);
  assert.deepEqual(D.photos(d), ['a', 'f']); assert.deepEqual(d.extra, ['c', 'd', 'e', 'b']);
  assert.equal(D.add(doc({ tpl: 'g9-grid' }), ['x', 'y'], 4, T, 1).tpl, 'g9-grid', 'a drop on a cell keeps the layout');
  assert.equal(D.add(doc({ tpl: 'free-4' }), ['x', 'y', 'z'], null, T, 1).tpl, 'free-3', 'freeform stays freeform');
});

test('swap, place, remove, forget: the whole content moves (zoom, turn, caption), nothing is lost', () => {
  let d = D.add(doc(), ['a', 'b', 'c', 'd', 'e'], null, T, 1);   // five photos: a 5-cell layout
  d = D.setTemplate(d, 'g4-grid', T, 1);
  d = D.set(d, 0, { zoom: 2, caption: 'Hi', turn: 1 });
  d = D.swap(d, 0, 3);
  assert.deepEqual([d.cells[3].photo, d.cells[3].zoom, d.cells[3].caption, d.cells[3].turn], ['a', 2, 'Hi', 1]);
  assert.equal(d.cells[0].photo, 'd');
  d = D.place(d, 0, 'e');
  assert.equal(d.cells[0].photo, 'e'); assert.deepEqual(d.extra, ['d']);
  d = D.place(d, 1, 'e');
  assert.deepEqual([d.cells[0].photo, d.cells[1].photo], ['b', 'e'], 'a photo from another cell swaps');
  d = D.remove(d, 1);
  assert.equal(d.cells[1].photo, null); assert.deepEqual(d.extra, ['e', 'd']);
  d = D.forget(d, 'e');
  assert.deepEqual(d.extra, ['d']);
  d = D.forget(d, 'a');
  assert.equal(d.cells[3].photo, null);
  assert.equal(D.filled(d), 2);
});

test('freeform: spots move and stay in range, the front one is drawn last, a new freeform count keeps the places it had', () => {
  let d = D.add(doc({ tpl: 'free-3' }), ['a', 'b', 'c'], null, T, 1);
  d = D.spot(d, 0, { x: 5, rot: 400, s: 0.01 });
  assert.deepEqual([d.spots[0].x, d.spots[0].rot, d.spots[0].s], [1.2, 180, 0.08]);
  const moved = d.spots[0];
  d = D.front(d, 0);
  assert.equal(d.cells[2].photo, 'a'); assert.deepEqual(d.spots[2], moved);
  const kept = d.spots.slice();
  d = D.setTemplate(d, 'free-4', T, 1);
  assert.deepEqual(d.spots.slice(0, 3), kept); assert.equal(d.spots.length, 4);
  assert.deepEqual(D.setTemplate(d, 'g4-grid', T, 1).spots, []);
});

test('shuffle keeps every photo with its caption; look changes only the look', () => {
  let d = D.add(doc(), ['a', 'b', 'c', 'd'], null, T, 1);
  d = D.set(d, 2, { caption: 'C' });
  let r = 0.3;
  const s = D.shuffle(d, () => { r = (r * 7.3) % 1; return r; });
  assert.deepEqual(D.photos(s).slice().sort(), ['a', 'b', 'c', 'd']);
  assert.equal(s.cells.find((c) => c.photo === 'c').caption, 'C');
  const l = D.look(d, { gap: 40, cap: { color: '#000000' }, size: { id: 'a4', land: true } }, T, S, 1);
  assert.deepEqual([l.gap, l.cap.color, l.cap.size, l.size.land], [40, '#000000', 'm', true]);
  assert.deepEqual(D.photos(l), D.photos(d));
});

test('history: undo and redo, steps with one key close together join, a new change clears redo', () => {
  let t = 0;
  const h = H.create({ now: () => t, mergeMs: 1000 });
  assert.equal(h.undo('x'), null);
  h.record('s0', 'Add'); t = 10;
  h.record('s1', 'Spacing', 'gap'); t = 500;
  assert.equal(h.record('s2', 'Spacing', 'gap'), false, 'joined');
  t = 3000;
  assert.equal(h.record('s3', 'Spacing', 'gap'), true, 'too late to join');
  assert.equal(h.size, 3); assert.equal(h.undoLabel, 'Spacing');
  assert.deepEqual(h.undo('s4'), { snap: 's3', label: 'Spacing' });
  assert.deepEqual(h.undo('s3'), { snap: 's1', label: 'Spacing' });
  assert.ok(h.canRedo); assert.equal(h.redoLabel, 'Spacing');
  assert.deepEqual(h.redo('s1'), { snap: 's3', label: 'Spacing' });
  h.record('s3', 'Swap');
  assert.ok(!h.canRedo);
  const small = H.create({ limit: 2 });
  small.record(1, 'a'); small.record(2, 'b'); small.record(3, 'c');
  assert.equal(small.size, 2);
});
