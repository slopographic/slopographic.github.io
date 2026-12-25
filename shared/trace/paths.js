/* SlopTrace, step 1: a bitmap's outlines. Every boundary between ink and paper becomes a closed path of pixel corners,
 * walked with the ink on its left. After each path the bitmap is inverted inside it (an XOR), so the next scan finds the
 * holes, then the islands in the holes: the paths come out nested, outer before inner, and drawn together with the
 * even-odd rule they fill exactly the ink. Paths enclosing no more than turdsize pixels are dropped (specks and pin
 * holes). Where two ink pixels touch only at a corner the turn policy decides whether they are one shape. Pure (no DOM):
 * module.exports in Node, window.SlopTrace.paths in a page or a worker.
 *   decompose(bitmap, { turdsize = 2, turnpolicy = 'minority' }) → [{ pts: Int32Array [x0, y0, x1, y1, …], n, area, sign }]
 *     bitmap: { w, h, data: Uint8Array, 1 = ink } (shared/trace/bitmap.js; not changed). pts: n corners, each one step
 *     from the last (and the last from the first); area: the pixels enclosed; sign: 1 for an outline, -1 for a hole.
 *   turnpolicy: 'minority' (join the colour that is rarer around the corner: keeps thin lines and dots),
 *     'majority', 'black' (ink always joins), 'white', 'left', 'right'
 *   POLICIES   the policy names */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTrace = root.SlopTrace || {}).paths = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const POLICIES = ['minority', 'majority', 'black', 'white', 'left', 'right'];
  const at = (bm, x, y) => (x >= 0 && y >= 0 && x < bm.w && y < bm.h ? bm.data[y * bm.w + x] : 0);

  /** True when ink outnumbers paper around the corner (x, y): the rings of 4 × 4, 6 × 6 and 8 × 8 pixels, the first
   *  ring that is not a tie decides; a tie everywhere reads as paper. */
  function inkAround(bm, x, y) {
    for (let r = 2; r <= 4; r++) {
      let ct = 0;
      for (let a = -r; a < r; a++) {
        ct += at(bm, x + a, y - r) ? 1 : -1;            // the top row of the ring
        ct += at(bm, x + a, y + r - 1) ? 1 : -1;        // the bottom row
        if (a > -r && a < r - 1) {                      // the sides, without the corners counted above
          ct += at(bm, x - r, y + a) ? 1 : -1;
          ct += at(bm, x + r - 1, y + a) ? 1 : -1;
        }
      }
      if (ct > 0) return true;
      if (ct < 0) return false;
    }
    return false;
  }
  /** At a corner where ink meets ink only diagonally: true to turn right (the two inks become one shape). */
  function joinInk(bm, x, y, sign, policy) {
    switch (policy) {
      case 'right': return true;
      case 'left': return false;
      case 'black': return sign > 0;
      case 'white': return sign < 0;
      case 'majority': return inkAround(bm, x, y);
      default: return !inkAround(bm, x, y);   // minority
    }
  }
  /** The closed boundary that starts at the top-left corner of pixel (x0, y0), going down its left edge: the ink is
   *  always on the left of the walk (y down: east of a step down, north of a step east). Returns the corners. */
  function walk(bm, x0, y0, sign, policy) {
    const pts = [];
    let x = x0, y = y0, dx = 0, dy = 1;
    for (let guard = 4 * (bm.w + 1) * (bm.h + 1); guard > 0; guard--) {
      pts.push(x, y);
      x += dx; y += dy;
      if (x === x0 && y === y0) break;
      const left = at(bm, x + (dx + dy - 1) / 2, y + (dy - dx - 1) / 2), right = at(bm, x + (dx - dy - 1) / 2, y + (dy + dx - 1) / 2);
      let turn = 0;   // 1: right, -1: left
      if (right && !left) turn = joinInk(bm, x, y, sign, policy) ? 1 : -1;
      else if (right) turn = 1;
      else if (!left) turn = -1;
      if (turn > 0) { const t0 = dx; dx = -dy; dy = t0; } else if (turn < 0) { const t0 = dx; dx = dy; dy = -t0; }
    }
    return Int32Array.from(pts);
  }
  /** The pixels enclosed by a path (the shoelace sum of its corners, always ≥ 0). */
  function areaOf(pts) {
    let a = 0;
    const n = pts.length;
    for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; a += pts[i] * pts[j + 1] - pts[j] * pts[i + 1]; }
    return Math.abs(a) / 2;
  }
  /** Inverts the bitmap inside the path: each vertical step flips its row between it and the start column, so a pixel
   *  is flipped once for each edge on one side of it, an odd number of times exactly when it is inside. */
  function xorInside(bm, pts) {
    const n = pts.length, xa = pts[0], d = bm.data, w = bm.w;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, x = pts[i];
      if (pts[j + 1] === pts[i + 1]) continue;
      const row = Math.min(pts[i + 1], pts[j + 1]) * w, a = Math.min(x, xa), b = Math.max(x, xa);
      for (let k = a; k < b; k++) d[row + k] ^= 1;
    }
  }
  function decompose(bitmap, o = {}) {
    const turdsize = o.turdsize == null ? 2 : o.turdsize, policy = POLICIES.includes(o.turnpolicy) ? o.turnpolicy : 'minority';
    const work = { w: bitmap.w, h: bitmap.h, data: new Uint8Array(bitmap.data) }, d = work.data, out = [];
    let i = 0;
    for (;;) {
      while (i < d.length && !d[i]) i++;
      if (i >= d.length) break;
      const x = i % work.w, y = (i - x) / work.w, sign = bitmap.data[i] ? 1 : -1;
      const pts = walk(work, x, y, sign, policy), area = areaOf(pts);
      xorInside(work, pts);
      if (area > turdsize) out.push({ pts, n: pts.length / 2, area, sign });
    }
    return out;
  }

  return { decompose, walk, areaOf, POLICIES };
});
