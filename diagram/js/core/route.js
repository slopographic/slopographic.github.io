/* Slop Diagram: links that go around the boxes. Pure, no DOM; a UMD module (window.SlopDiagram.route, or require()).
 * An orthogonal route (only horizontal and vertical runs) from a port on one box to a port on another:
 *   1. a short stub leaves each box straight out of its side (gap units past the box's rectangle);
 *   2. the runs between the stubs travel on a sparse grid made of the lines along every nearby box's edges (each box
 *      grown by the gap), the stubs and the line halfway between them, never through a box;
 *   3. the cheapest path on that grid wins (A*, its length plus a cost for each bend), so routes are short and have few
 *      corners. Boxes far from the two ends are left out first; when no path is found the search widens, and at the end
 *      falls back to a plain elbow (elbow()).
 *   route(pa, sa, pb, sb, ra, rb, rects, { gap, bend, maxCells }) → [points]   pa, pb the ports; sa, sb their sides;
 *       ra, rb the two boxes' rectangles; rects every box that is in the way (the two ends may be among them)
 *   elbow(pa, sa, pb, sb, ra, rb, gap) → [points]   simplify(points) → points without repeats or straight-through corners */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).route = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const DIR = { right: 0, left: 1, bottom: 2, top: 3 };   // direction of travel: 0 +x, 1 -x, 2 +y, 3 -y
  const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const OPP = [1, 0, 3, 2];
  const EPS = 0.5;

  /** The end of the stub out of a side: gap past the box's rectangle, in line with the port. */
  function stub(p, side, r, gap) {
    if (side === 'top') return { x: p.x, y: r.y - gap };
    if (side === 'bottom') return { x: p.x, y: r.y + r.h + gap };
    if (side === 'left') return { x: r.x - gap, y: p.y };
    return { x: r.x + r.w + gap, y: p.y };
  }
  function simplify(pts) {
    const out = [];
    for (const p of pts) {
      const q = out[out.length - 1];
      if (q && Math.abs(q.x - p.x) < 0.01 && Math.abs(q.y - p.y) < 0.01) continue;
      out.push({ x: p.x, y: p.y });
      while (out.length >= 3) {
        const a = out[out.length - 3], b = out[out.length - 2], c = out[out.length - 1];
        const line = (Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01);
        if (!line) break;
        out.splice(out.length - 2, 1);
      }
    }
    return out;
  }
  function elbow(pa, sa, pb, sb, ra, rb, gap = 16) {
    const s = stub(pa, sa, ra, gap), e = stub(pb, sb, rb, gap);
    const va = sa === 'top' || sa === 'bottom', vb = sb === 'top' || sb === 'bottom';
    let mid;
    if (va && vb) { const my = (s.y + e.y) / 2; mid = [{ x: s.x, y: my }, { x: e.x, y: my }]; }
    else if (!va && !vb) { const mx = (s.x + e.x) / 2; mid = [{ x: mx, y: s.y }, { x: mx, y: e.y }]; }
    else if (va) mid = [{ x: s.x, y: e.y }];
    else mid = [{ x: e.x, y: s.y }];
    return simplify([pa, s, ...mid, e, pb]);
  }
  const inside = (o, x, y) => x > o.x + EPS && x < o.x + o.w - EPS && y > o.y + EPS && y < o.y + o.h - EPS;
  const uniq = (list) => [...new Set(list.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);

  /** A* on the grid of the obstacles' lines. Returns the corner points from s to e, or null. */
  function search(s, e, d0, dEnd, obs, bend, maxCells) {
    const xs = uniq([s.x, e.x, (s.x + e.x) / 2, ...obs.flatMap((o) => [o.x, o.x + o.w])]);
    const ys = uniq([s.y, e.y, (s.y + e.y) / 2, ...obs.flatMap((o) => [o.y, o.y + o.h])]);
    const nx = xs.length, ny = ys.length;
    if (nx * ny > maxCells) return null;
    const ix = (v) => xs.indexOf(Math.round(v * 100) / 100), iy = (v) => ys.indexOf(Math.round(v * 100) / 100);
    const si = ix(s.x), sj = iy(s.y), ei = ix(e.x), ej = iy(e.y);
    const blocked = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (obs.some((o) => inside(o, xs[i], ys[j]))) blocked[j * nx + i] = 1;
    if (blocked[sj * nx + si] || blocked[ej * nx + ei]) return null;
    const N = nx * ny * 4, cost = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
    const heap = [];   // [f, state]
    const push = (f, st) => { heap.push([f, st]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const h = (i, j) => Math.abs(xs[i] - e.x) + Math.abs(ys[j] - e.y);
    const start = (sj * nx + si) * 4 + d0;
    cost[start] = 0; push(h(si, sj), start);
    let goal = -1, goalCost = Infinity;
    while (heap.length) {
      const [f, st] = pop();
      if (f >= goalCost) break;
      const d = st & 3, cell = st >> 2, i = cell % nx, j = (cell - i) / nx, g = cost[st];
      if (f > g + h(i, j) + 1e-6) continue;
      if (i === ei && j === ej) {   // arriving: the last run must point into the box (a turn costs a bend, a U-turn two)
        const total = g + (d === dEnd ? 0 : d === OPP[dEnd] ? 2 * bend : bend);
        if (total < goalCost) { goalCost = total; goal = st; }
        continue;
      }
      for (let nd = 0; nd < 4; nd++) {
        if (nd === OPP[d]) continue;
        const ni = i + STEP[nd][0], nj = j + STEP[nd][1];
        if (ni < 0 || nj < 0 || ni >= nx || nj >= ny || blocked[nj * nx + ni]) continue;
        const mx = (xs[i] + xs[ni]) / 2, my = (ys[j] + ys[nj]) / 2;
        if (obs.some((o) => inside(o, mx, my))) continue;
        const ng = g + Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]) + (nd === d ? 0 : bend), ns = (nj * nx + ni) * 4 + nd;
        if (ng < cost[ns] - 1e-9) { cost[ns] = ng; prev[ns] = st; push(ng + h(ni, nj), ns); }
      }
    }
    if (goal < 0) return null;
    const pts = [];
    for (let st = goal; st >= 0; st = prev[st]) { const cell = st >> 2, i = cell % nx; pts.push({ x: xs[i], y: ys[(cell - i) / nx] }); }
    return pts.reverse();
  }

  function route(pa, sa, pb, sb, ra, rb, rects, opts = {}) {
    const gap = opts.gap == null ? 16 : opts.gap, bend = opts.bend == null ? 40 : opts.bend, maxCells = opts.maxCells || 40000;
    const s = stub(pa, sa, ra, gap), e = stub(pb, sb, rb, gap);
    const grown = rects.map((r) => ({ x: r.x - gap + 1, y: r.y - gap + 1, w: r.w + 2 * gap - 2, h: r.h + 2 * gap - 2 }));
    const x0 = Math.min(s.x, e.x), x1 = Math.max(s.x, e.x), y0 = Math.min(s.y, e.y), y1 = Math.max(s.y, e.y);
    for (const m of [gap * 6, 400, Infinity]) {
      const near = grown.filter((o) => o.x < x1 + m && o.x + o.w > x0 - m && o.y < y1 + m && o.y + o.h > y0 - m);
      const mid = search(s, e, DIR[sa], OPP[DIR[sb]], near, bend, maxCells);
      if (mid) return simplify([pa, ...mid, pb]);
      if (near.length === grown.length) break;
    }
    return elbow(pa, sa, pb, sb, ra, rb, gap);
  }
  /** Does a route cross a rectangle's inside? (tests and the look check) */
  function crosses(pts, r) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (let k = 1; k < 8; k++) { const x = a.x + ((b.x - a.x) * k) / 8, y = a.y + ((b.y - a.y) * k) / 8; if (inside(r, x, y)) return true; }
    }
    return false;
  }
  return { route, elbow, simplify, stub, crosses };
});
