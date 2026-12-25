/* SlopTrace, step 3: a polygon becomes a closed outline of Bézier curves and corners. Each vertex owns the piece between
 * the midpoints of its two sides: a corner (two straight lines through the vertex) when it is sharp, else one cubic
 * curve whose handles point at the vertex. Then runs of curves that bend the same way are joined into single curves
 * where one stays within the tolerance of them all, so a circle needs a handful of nodes, not dozens. Pure (no DOM):
 * module.exports in Node, window.SlopTrace.curve in a page or a worker.
 *   smooth(vertices, alphamax = 1) → [segment]   vertices: [{ x, y }] (shared/trace/polygon.js). The sharpness of a
 *     vertex (alpha) is how far the curve may reach towards it before leaving the half-pixel square around it, ×4/3;
 *     above alphamax it is a corner: 0 makes every vertex a corner, 4/3 none.
 *   optimize(segments, tolerance = 0.2) → [segment]   tolerance in pixels; 0 keeps every piece
 *   segment: { corner: true, v: { x, y }, p } | { corner: false, c1, c2, p }; p is where it ends (it starts where the one
 *     before ends, the last one's end for the first). area(segments) → the signed area enclosed (y down). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTrace = root.SlopTrace || {}).curve = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const P = (x, y) => ({ x, y });
  const lerp = (a, b, k) => P(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
  const sub = (a, b) => P(a.x - b.x, a.y - b.y);
  const cr = (a, b) => a.x * b.y - a.y * b.x;
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const COS179 = Math.cos(179 * Math.PI / 180);

  function smooth(V, alphamax = 1) {
    const m = V.length, out = [];
    for (let k = 0; k < m; k++) {
      const a = V[(k - 1 + m) % m], v = V[k], b = V[(k + 1) % m], end = lerp(v, b, 0.5);
      const dx = b.x - a.x, dy = b.y - a.y, den = Math.abs(dx) + Math.abs(dy);
      const dd = den > 1e-12 ? Math.abs(cr(sub(v, a), sub(b, a))) / den : 0;
      let alpha = dd > 1 ? (1 - 1 / dd) / 0.75 : 0;
      const seg = { v, p: end, alpha, turn: Math.sign(cr(sub(v, a), sub(b, v))) };
      if (alpha > alphamax || m < 3) seg.corner = true;
      else {
        alpha = Math.max(0.55, Math.min(1, alpha));
        seg.corner = false;
        seg.a = alpha;
        seg.c1 = lerp(a, v, 0.5 + 0.5 * alpha);
        seg.c2 = lerp(b, v, 0.5 + 0.5 * alpha);
      }
      out.push(seg);
    }
    return out;
  }

  /** The signed area a cubic from p0 adds to a closed outline, relative to the origin o. */
  function cubicArea(o, p0, p1, p2, p3) {
    const a = sub(p0, o), b = sub(p1, o), c = sub(p2, o), d = sub(p3, o);
    return (6 * cr(a, b) + 3 * cr(a, c) + cr(a, d) + 3 * cr(b, c) + 3 * cr(b, d) + 6 * cr(c, d)) / 20;
  }
  function segArea(o, from, s) {
    if (s.corner) return (cr(sub(from, o), sub(s.v, o)) + cr(sub(s.v, o), sub(s.p, o))) / 2;
    return cubicArea(o, from, s.c1, s.c2, s.p);
  }
  function area(segs) {
    const o = P(0, 0);
    let a = 0;
    segs.forEach((s, k) => { a += segArea(o, segs[(k - 1 + segs.length) % segs.length].p, s); });
    return a;
  }
  const at = (p0, p1, p2, p3, u) => {
    const v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, D = u * u * u;
    return P(A * p0.x + B * p1.x + C * p2.x + D * p3.x, A * p0.y + B * p1.y + C * p2.y + D * p3.y);
  };
  /** The parameter (0 … 1) where the cubic runs parallel to e, or -1 when it nowhere does. */
  function parallel(p0, p1, p2, p3, e) {
    const a = cr(sub(p1, p0), e), b = cr(sub(p2, p1), e), c = cr(sub(p3, p2), e);
    const A = a - 2 * b + c, Bq = 2 * (b - a), roots = [];
    if (Math.abs(A) < 1e-12) { if (Math.abs(Bq) > 1e-12) roots.push(-a / Bq); }
    else {
      const disc = Bq * Bq - 4 * A * a;
      if (disc >= 0) { const sq = Math.sqrt(disc); roots.push((-Bq + sq) / (2 * A), (-Bq - sq) / (2 * A)); }
    }
    const ok = roots.filter((u) => u >= 0 && u <= 1);
    return ok.length ? ok[0] : -1;
  }
  /** One cubic in place of the curves i … j (indices into segs, all curves bending the same way), or null when it does
   *  not fit: its handles lie on the first and last tangents, as far along as keeps the area under the curves. It fits
   *  when it touches each side of the polygon inside the run within tol (where it runs parallel to that side) and
   *  nowhere cuts inside an old curve by more than tol. pen: the sum of the squared misses. */
  function join(segs, i, j, tol) {
    const m = segs.length, start = segs[(i - 1 + m) % m].p, end = segs[j].p;
    const d0 = sub(segs[i].c1, start), d3 = sub(segs[j].c2, end), den = cr(d0, d3);
    if (Math.abs(den) < 1e-12) return null;
    const chord = sub(end, start), s = cr(chord, d3) / den, u = cr(chord, d0) / den;
    if (!(s > 0) || !(u > 0)) return null;
    const O = P(start.x + d0.x * s, start.y + d0.y * s), tri = cr(sub(O, start), chord) / 2;
    let orig = 0;
    for (let k = i; k <= j; k++) orig += segArea(start, segs[(k - 1 + m) % m].p, segs[k]);
    const r = tri !== 0 ? orig / tri : -1;
    if (!(r > 0) || r > 1.2) return null;
    const lam = 2 - Math.sqrt(4 - r / 0.3), c1 = lerp(start, O, lam), c2 = lerp(end, O, lam);
    let pen = 0;
    for (let k = i; k < j; k++) {   // each side of the polygon inside the run: touched within tol, between its ends
      const a = segs[k].v, b = segs[k + 1].v, e = sub(b, a), len = Math.hypot(e.x, e.y), w = parallel(start, c1, c2, end, e);
      if (w < 0 || len < 1e-12) return null;
      const q = at(start, c1, c2, end, w), off = cr(e, sub(q, a)) / len;
      if (Math.abs(off) > tol || dot(sub(q, a), e) < 0 || dot(sub(q, b), e) > 0) return null;
      pen += off * off;
    }
    for (let k = i; k <= j; k++) {   // each old curve: the new one may bulge more, but not less by over tol
      const a = segs[(k - 1 + m) % m].p, b = segs[k].p, e = sub(b, a), len = Math.hypot(e.x, e.y), w = parallel(start, c1, c2, end, e);
      if (w < 0 || len < 1e-12) return null;
      let d1 = cr(e, sub(at(start, c1, c2, end, w), a)) / len, d2 = 0.75 * segs[k].a * cr(e, sub(segs[k].v, a)) / len;
      if (d2 < 0) { d1 = -d1; d2 = -d2; }
      if (d1 < d2 - tol) return null;
      if (d1 < d2) pen += (d1 - d2) * (d1 - d2);
    }
    return { c1, c2, pen };
  }
  /** True while the curves i … j turn one way and the direction has not swung round by 179° or more. */
  function bends(segs, i, j) {
    const m = segs.length, first = segs[i];
    if (first.corner || !first.turn) return false;
    const e0 = sub(first.v, segs[(i - 1 + m) % m].v), l0 = Math.hypot(e0.x, e0.y);
    for (let k = i; k <= j; k++) {
      const s = segs[k];
      if (s.corner || s.turn !== first.turn) return false;
      const e = sub(segs[(k + 1) % m].v, s.v);
      if (Math.sign(cr(e0, e)) !== first.turn || dot(e0, e) < l0 * Math.hypot(e.x, e.y) * COS179) return false;
    }
    return true;
  }
  function optimize(segs, tol = 0.2) {
    const m = segs.length;
    if (!(tol > 0) || m < 3) return segs;
    // fewest pieces from the start (a joint) to the end of the outline, then the least squared distance
    const cnt = new Int32Array(m + 1).fill(1 << 30), pen = new Float64Array(m + 1), from = new Int32Array(m + 1), fit = new Array(m + 1);
    cnt[0] = 0;
    for (let i = 0; i < m; i++) {
      if (cnt[i] + 1 < cnt[i + 1] || (cnt[i] + 1 === cnt[i + 1] && pen[i] < pen[i + 1])) { cnt[i + 1] = cnt[i] + 1; pen[i + 1] = pen[i]; from[i + 1] = i; fit[i + 1] = null; }
      for (let j = i + 1; j < m; j++) {
        if (!bends(segs, i, j)) break;
        const f = join(segs, i, j, tol);
        if (!f) break;
        const c = cnt[i] + 1, p = pen[i] + f.pen;
        if (c < cnt[j + 1] || (c === cnt[j + 1] && p < pen[j + 1])) { cnt[j + 1] = c; pen[j + 1] = p; from[j + 1] = i; fit[j + 1] = f; }
      }
    }
    const out = [];
    for (let j = m; j > 0; j = from[j]) {
      const i = from[j], f = fit[j];
      out.push(f ? { corner: false, c1: f.c1, c2: f.c2, p: segs[j - 1].p } : segs[i]);
    }
    return out.reverse();
  }

  return { smooth, optimize, area, cubicArea };
});
