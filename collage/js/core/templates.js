/* Slop Collage: the layouts. Pure (no DOM); a page gets window.SlopCollage.templates, Node tests load it.
 * A layout has n cells (2 to 9) and a kind: 'grid' (rows and columns of one size), 'mosaic' (cells of different sizes)
 * or 'free' (photos laid loosely on the page, each one moved, sized and turned by hand). The cells of a grid or a mosaic
 * are [x, y, w, h] in 0..1 of the area inside the outer border; the spacing is put between them by core/layout.js.
 *   LIST                       every layout, by number of cells, then grids, mosaics, freeform
 *   byId(id) → layout | null   forCount(n) → the layouts with n cells   first(n, kind) → the one a count starts on
 *   COUNTS                     [2..9]
 *   spots(n, aspect) → [{ x, y, s, rot }]   where a freeform layout puts its photos: centres in 0..1 of the page's width
 *       and height, s the frame's longer side as a share of the page's shorter side, rot in degrees (a seeded scatter, the
 *       same every time for the same count and page shape) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopCollage = root.SlopCollage || {}).templates = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const FULL = [[0, 0, 1, 1]];
  /** rects mapped into the box (x, y, w, h), all in 0..1. */
  const into = (rects, x, y, w, h) => rects.map(([a, b, c, d]) => [x + a * w, y + b * h, c * w, d * h]);
  /** r rows of c equal cells. */
  function grid(r, c) {
    const out = [];
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out.push([j / c, i / r, 1 / c, 1 / r]);
    return out;
  }
  /** rows of equal cells: counts[i] cells in row i; weights: the rows' heights (default equal). */
  function rows(counts, weights) {
    const w = weights || counts.map(() => 1), sum = w.reduce((a, b) => a + b, 0), out = [];
    let y = 0;
    counts.forEach((n, i) => { const h = w[i] / sum; for (let j = 0; j < n; j++) out.push([j / n, y, 1 / n, h]); y += h; });
    return out;
  }
  /** columns of equal cells: counts[i] cells in column i, top to bottom. */
  const cols = (counts, weights) => rows(counts, weights).map(([x, y, w, h]) => [y, x, h, w]);
  /** A beside B ('h': A on the left, ratio of the width) or A over B ('v': A on top). */
  const split = (dir, ratio, A, B) => (dir === 'h'
    ? [...into(A, 0, 0, ratio, 1), ...into(B, ratio, 0, 1 - ratio, 1)]
    : [...into(A, 0, 0, 1, ratio), ...into(B, 0, ratio, 1, 1 - ratio)]);
  const T = (id, kind, cells) => Object.freeze({ id, kind, n: cells.length, cells: Object.freeze(cells.map((c) => Object.freeze(c))) });

  const BIG6 = [[0, 0, 2 / 3, 2 / 3], [2 / 3, 0, 1 / 3, 1 / 3], [2 / 3, 1 / 3, 1 / 3, 1 / 3], [0, 2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 1 / 3, 1 / 3], [2 / 3, 2 / 3, 1 / 3, 1 / 3]];
  const SET = [
    T('g2-cols', 'grid', grid(1, 2)), T('g2-rows', 'grid', grid(2, 1)),
    T('m2-wide', 'mosaic', split('h', 0.62, FULL, FULL)), T('m2-tall', 'mosaic', split('v', 0.62, FULL, FULL)),
    T('g3-cols', 'grid', grid(1, 3)), T('g3-rows', 'grid', grid(3, 1)),
    T('m3-left', 'mosaic', split('h', 0.6, FULL, grid(2, 1))), T('m3-right', 'mosaic', split('h', 0.4, grid(2, 1), FULL)),
    T('m3-top', 'mosaic', split('v', 0.6, FULL, grid(1, 2))), T('m3-bottom', 'mosaic', split('v', 0.4, grid(1, 2), FULL)),
    T('g4-grid', 'grid', grid(2, 2)), T('g4-cols', 'grid', grid(1, 4)), T('g4-rows', 'grid', grid(4, 1)),
    T('m4-left', 'mosaic', split('h', 0.62, FULL, grid(3, 1))), T('m4-top', 'mosaic', split('v', 0.62, FULL, grid(1, 3))),
    T('m4-bottom', 'mosaic', split('v', 0.38, grid(1, 3), FULL)),
    T('m5-rows', 'mosaic', rows([2, 3])), T('m5-rows2', 'mosaic', rows([3, 2])), T('m5-left', 'mosaic', split('h', 0.5, FULL, grid(2, 2))),
    T('m5-top', 'mosaic', split('v', 0.58, FULL, grid(1, 4))), T('m5-cols', 'mosaic', cols([2, 3])),
    T('g6-grid', 'grid', grid(2, 3)), T('g6-tall', 'grid', grid(3, 2)), T('m6-big', 'mosaic', BIG6),
    T('m6-steps', 'mosaic', rows([1, 2, 3], [1.4, 1, 1])), T('m6-left', 'mosaic', split('h', 0.5, grid(2, 1), grid(2, 2))),
    T('m7-rows', 'mosaic', rows([3, 4])), T('m7-band', 'mosaic', rows([3, 1, 3], [1, 1.6, 1])),
    T('m7-left', 'mosaic', split('h', 0.5, FULL, grid(3, 2))), T('m7-cols', 'mosaic', cols([2, 3, 2])),
    T('g8-grid', 'grid', grid(2, 4)), T('g8-tall', 'grid', grid(4, 2)), T('m8-cols', 'mosaic', cols([3, 2, 3])),
    T('m8-top', 'mosaic', split('v', 0.5, grid(1, 2), grid(2, 3))), T('m8-rows', 'mosaic', rows([3, 2, 3])),
    T('g9-grid', 'grid', grid(3, 3)), T('m9-rows', 'mosaic', rows([2, 3, 4])), T('m9-top', 'mosaic', split('v', 0.5, grid(1, 3), grid(2, 3))),
    T('m9-left', 'mosaic', split('h', 0.5, FULL, grid(4, 2))),
  ];
  const COUNTS = [2, 3, 4, 5, 6, 7, 8, 9];
  // a freeform layout per count: its cells are where the photos start (spots() puts them on the page's shape)
  for (const n of COUNTS) SET.push(Object.freeze({ id: 'free-' + n, kind: 'free', n, cells: Object.freeze(grid(1, n)) }));
  const ORDER = { grid: 0, mosaic: 1, free: 2 };
  const LIST = Object.freeze(SET.slice().sort((a, b) => a.n - b.n || ORDER[a.kind] - ORDER[b.kind]));
  const byId = (id) => LIST.find((t) => t.id === id) || null;
  const forCount = (n) => LIST.filter((t) => t.n === n);
  /** The layout a count starts on: the first of that kind with n cells (a grid or a mosaic when kind is not 'free'). */
  function first(n, kind) {
    const k = Math.max(2, Math.min(9, Math.round(n) || 2)), list = forCount(k);
    return (kind === 'free' ? list.find((t) => t.kind === 'free') : list.find((t) => t.kind !== 'free')) || list[0];
  }

  /** A small seeded random 0..1. */
  const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  /** Freeform: the photos on a loose grid that follows the page's shape (aspect = width / height), each nudged and
   *  turned a little, big enough to overlap their neighbours slightly. */
  function spots(n, aspect) {
    const a = aspect > 0 ? aspect : 1, k = Math.max(1, Math.min(12, Math.round(n) || 1)), r = rnd(97 + k * 31);
    let c = Math.max(1, Math.round(Math.sqrt(k * a)));
    while (c * Math.ceil(k / c) < k) c++;
    const rws = Math.ceil(k / c), short = Math.min(a, 1);   // the page's width and height in units of its shorter side
    const cw = (a / short) / c, ch = (1 / short) / rws;      // a grid cell, in shorter sides
    const s = Math.min(cw, ch) * 0.92;
    const out = [];
    for (let i = 0; i < k; i++) {
      const row = Math.floor(i / c), inRow = row === rws - 1 ? k - row * c : c, col = i - row * c;
      const off = (c - inRow) / 2;   // a short last row is centred
      const x = (off + col + 0.5) / c + (r() - 0.5) * 0.06, y = (row + 0.5) / rws + (r() - 0.5) * 0.06;
      out.push({ x: Math.min(0.92, Math.max(0.08, x)), y: Math.min(0.92, Math.max(0.08, y)), s: Math.round(s * 1000) / 1000, rot: Math.round((r() - 0.5) * 14) });
    }
    return out;
  }
  return { LIST, COUNTS, byId, forCount, first, spots };
});
