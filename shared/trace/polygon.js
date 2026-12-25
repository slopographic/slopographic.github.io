/* SlopTrace, step 2: a path of pixel corners becomes the polygon with the fewest sides that stays within half a pixel of
 * every corner, and among those the one that lies closest to them; then each vertex moves (by at most half a pixel) to
 * where the lines that best fit its two sides meet. Pure (no DOM): module.exports in Node, window.SlopTrace.polygon.
 *   polygon(path) → [{ x, y }]           the adjusted vertices of one path from shared/trace/paths.js, in path order
 *   runs(path) → Int32Array R            R[i]: the corners from i on (R[i] of them, wrapping) that one straight line holds
 *   optimal(path, R) → Int32Array        the indices of the corners the polygon keeps (corner 0 is always one)
 * A run of corners is straight when it does not step in all four directions and one line passes within half a pixel
 * (in both x and y) of each of them; a side from corner i to corner j needs i − 1 … j + 1 to be straight, so a side
 * never ends just short of a turn. Among the polygons with the fewest sides the one whose sides are nearest their
 * corners wins (each side weighs its length times the root mean square distance of its corners). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTrace = root.SlopTrace || {}).polygon = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;
  const dirOf = (dx, dy) => (dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3);

  /** Prefix sums of x, y, x², xy and y² over the corners 0 … n (corner n is corner 0 again), relative to corner 0. */
  function sums(path) {
    const n = path.n, P = path.pts, x0 = P[0], y0 = P[1];
    const S = { x0, y0, x: new Float64Array(n + 2), y: new Float64Array(n + 2), xx: new Float64Array(n + 2), xy: new Float64Array(n + 2), yy: new Float64Array(n + 2) };
    for (let k = 0; k <= n; k++) {
      const m = k % n, x = P[2 * m] - x0, y = P[2 * m + 1] - y0;
      S.x[k + 1] = S.x[k] + x; S.y[k + 1] = S.y[k] + y;
      S.xx[k + 1] = S.xx[k] + x * x; S.xy[k + 1] = S.xy[k] + x * y; S.yy[k + 1] = S.yy[k] + y * y;
    }
    return S;
  }
  /** The moments of corners i … j (unwrapped, j ≤ n): count, means and second moments about the origin. */
  function moments(S, i, j) {
    const m = j - i + 1;
    return { m, x: (S.x[j + 1] - S.x[i]) / m, y: (S.y[j + 1] - S.y[i]) / m,
      xx: (S.xx[j + 1] - S.xx[i]) / m, xy: (S.xy[j + 1] - S.xy[i]) / m, yy: (S.yy[j + 1] - S.yy[i]) / m };
  }

  /** The two outermost corners of the 2 × 2 square around (cx, cy), seen from the origin: [most anticlockwise x, y,
   *  most clockwise x, y]; a tie goes to the nearer corner (the narrower bound). */
  function extremes(cx, cy) {
    let aX = 0, aY = 0, aC = -Infinity, aD = 0, bX = 0, bY = 0, bC = Infinity, bD = 0;
    for (let q = 0; q < 4; q++) {
      const px = cx + (q === 0 || q === 3 ? -1 : 1), py = cy + (q < 2 ? -1 : 1), c = cross(cx, cy, px, py), dd = cx * px + cy * py;
      if (c > aC || (c === aC && dd < aD)) { aC = c; aD = dd; aX = px; aY = py; }
      if (c < bC || (c === bC && dd < bD)) { bC = c; bD = dd; bX = px; bY = py; }
    }
    return [aX, aY, bX, bY];
  }
  function runs(path) {
    const n = path.n, P = path.pts, R = new Int32Array(n), dir = new Uint8Array(n), next = new Int32Array(n);
    const X = (k) => P[2 * (k % n)], Y = (k) => P[2 * (k % n) + 1];
    for (let k = 0; k < n; k++) dir[k] = dirOf(X(k + 1) - X(k), Y(k + 1) - Y(k));
    // next[k]: how many steps from k to the first corner off k's row and column (the end of k's straight run, then one)
    for (let k = n - 1, len = 0, pass = 0; pass < 2; k--) {
      if (k < 0) { k = n - 1; pass++; if (pass === 2) break; }
      len = dir[(k + 1) % n] === dir[k] ? len + 1 : 1;
      next[k] = len + 1;
    }
    for (let i = 0; i < n; i++) {
      const seen = [0, 0, 0, 0], x0 = P[2 * i], y0 = P[2 * i + 1];
      let loX = 0, loY = 0, hiX = 0, hiY = 0, k1 = i, last = i;
      for (;;) {
        const d = dir[k1 % n];
        seen[d] = 1;
        if (seen[0] + seen[1] + seen[2] + seen[3] === 4) { last = k1; break; }
        const k = k1 + next[k1 % n];
        // the run k1 + 1 … k − 1 goes straight (D); each bound is linear along it, so the last corner it allows is direct
        const Dx = d === 0 ? 1 : d === 2 ? -1 : 0, Dy = d === 1 ? 1 : d === 3 ? -1 : 0;
        const ux = X(k1) - x0, uy = Y(k1) - y0, a = cross(loX, loY, Dx, Dy), b = cross(hiX, hiY, Dx, Dy);
        let jmax = Infinity;
        if (a < 0) jmax = Math.min(jmax, Math.floor(cross(loX, loY, ux, uy) / -a));
        if (b > 0) jmax = Math.min(jmax, Math.floor(-cross(hiX, hiY, ux, uy) / b));
        const along = k - 1 - k1;
        if (jmax < along) { last = k1 + Math.max(0, jmax); break; }
        if (k - i >= n) { last = i + n - 1; break; }
        seen[dir[(k - 1) % n]] = 1;
        const cx = X(k) - x0, cy = Y(k) - y0;
        if (seen[0] + seen[1] + seen[2] + seen[3] === 4 || cross(loX, loY, cx, cy) < 0 || cross(hiX, hiY, cx, cy) > 0) { last = k - 1; break; }
        last = k1 = k;
        if (Math.abs(cx) <= 1 && Math.abs(cy) <= 1) continue;
        const [aX, aY, bX, bY] = extremes(cx, cy);
        if ((!loX && !loY) || cross(loX, loY, bX, bY) >= 0) { loX = bX; loY = bY; }
        if ((!hiX && !hiY) || cross(hiX, hiY, aX, aY) <= 0) { hiX = aX; hiY = aY; }
      }
      R[i] = Math.max(2, Math.min(n, last - i + 1));
    }
    // a run that starts later reaches at least as far: i … k straight means i + 1 … k is
    for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) R[i] = Math.min(R[i], R[(i + 1) % n] + 1);
    return R;
  }
  /** The weight of a side from corner i to corner j: its length times the RMS distance of corners i … j from it. */
  function penalty(S, P, n, i, j) {
    const ex = P[2 * (j % n)] - P[2 * (i % n)], ey = P[2 * (j % n) + 1] - P[2 * (i % n) + 1], len = Math.hypot(ex, ey);
    if (len < 1e-9) return 1e9;
    const cx = (P[2 * (i % n)] + P[2 * (j % n)]) / 2 - S.x0, cy = (P[2 * (i % n) + 1] + P[2 * (j % n) + 1]) / 2 - S.y0;
    const M = moments(S, i, j), nx = -ey / len, ny = ex / len;
    const vxx = M.xx - 2 * cx * M.x + cx * cx, vxy = M.xy - cx * M.y - cy * M.x + cx * cy, vyy = M.yy - 2 * cy * M.y + cy * cy;
    return len * Math.sqrt(Math.max(0, nx * nx * vxx + 2 * nx * ny * vxy + ny * ny * vyy));
  }
  function optimal(path, R, S = sums(path)) {
    const n = path.n, P = path.pts;
    // the furthest corner a side may reach from corner i (unwrapped): j + 1 within the run from i − 1, at least i + 1
    const reach = new Int32Array(n);
    for (let i = 0; i < n; i++) reach[i] = Math.min(n, Math.max(i + 1, i + R[(i - 1 + n) % n] - 3));
    for (let i = n - 2; i >= 0; i--) if (reach[i] > reach[i + 1]) reach[i] = Math.max(i + 1, reach[i + 1]);
    const segs = new Int32Array(n + 1), pen = new Float64Array(n + 1), prev = new Int32Array(n + 1);
    let lo = 0;
    for (let j = 1; j <= n; j++) {
      while (reach[lo] < j) lo++;
      let bs = Infinity, bp = Infinity, bi = j - 1;
      for (let i = lo; i < j; i++) {
        const s = segs[i] + 1;
        if (s > bs) continue;
        const p = pen[i] + penalty(S, P, n, i, j);
        if (s < bs || p < bp) { bs = s; bp = p; bi = i; }
      }
      segs[j] = bs; pen[j] = bp; prev[j] = bi;
    }
    const keep = [];
    for (let j = prev[n]; j > 0; j = prev[j]) keep.push(j);
    keep.push(0);
    return Int32Array.from(keep.reverse());
  }

  /** The line that best fits corners i … j: (a, b, c) with a x + b y + c = 0, (a, b) a unit normal (relative coords). */
  function fitLine(S, P, n, i, j) {
    const M = moments(S, i, j), vxx = M.xx - M.x * M.x, vxy = M.xy - M.x * M.y, vyy = M.yy - M.y * M.y;
    const lam = (vxx + vyy) / 2 + Math.sqrt(((vxx - vyy) / 2) ** 2 + vxy * vxy);
    let dx = lam - vyy, dy = vxy;
    if (Math.abs(vxy) < 1e-12 && Math.abs(lam - vyy) < 1e-12) { dx = vxy; dy = lam - vxx; }
    if (Math.hypot(dx, dy) < 1e-12) { dx = P[2 * (j % n)] - P[2 * (i % n)]; dy = P[2 * (j % n) + 1] - P[2 * (i % n) + 1]; }
    const len = Math.hypot(dx, dy) || 1, a = -dy / len, b = dx / len;
    return [a, b, -(a * M.x + b * M.y)];
  }
  const quad = (Q, x, y) => Q[0] * x * x + 2 * Q[1] * x * y + Q[3] * y * y + 2 * Q[2] * x + 2 * Q[4] * y + Q[5];
  /** The point of the square |x − sx|, |y − sy| ≤ ½ where the sum of squared distances to two lines (Q) is least. */
  function place(Q, sx, sy) {
    const det = Q[0] * Q[3] - Q[1] * Q[1];
    let px = sx, py = sy;
    if (det > 1e-9) { px = (Q[4] * Q[1] - Q[2] * Q[3]) / det; py = (Q[1] * Q[2] - Q[0] * Q[4]) / det; }
    else {   // the lines are parallel: the nearest point of the middle line
      const [A, B, C] = Math.abs(Q[0]) >= Math.abs(Q[3]) ? [Q[0], Q[1], Q[2]] : [Q[1], Q[3], Q[4]], d = A * A + B * B;
      if (d > 1e-12) { const k = (A * sx + B * sy + C) / d; px = sx - k * A; py = sy - k * B; }
    }
    if (Math.abs(px - sx) <= 0.5 && Math.abs(py - sy) <= 0.5) return [px, py];
    let best = Infinity, bx = sx, by = sy;
    const clamp = (v, c) => Math.max(c - 0.5, Math.min(c + 0.5, v));
    for (const ex of [sx - 0.5, sx + 0.5]) {   // the left and right edges: the best y on each
      const y = Q[3] > 1e-12 ? clamp(-(Q[1] * ex + Q[4]) / Q[3], sy) : sy, f = quad(Q, ex, y);
      if (f < best) { best = f; bx = ex; by = y; }
    }
    for (const ey of [sy - 0.5, sy + 0.5]) {
      const x = Q[0] > 1e-12 ? clamp(-(Q[1] * ey + Q[2]) / Q[0], sx) : sx, f = quad(Q, x, ey);
      if (f < best) { best = f; bx = x; by = ey; }
    }
    return [bx, by];
  }
  /** Where two lines (a, b, c) meet, or null when they are parallel. */
  function meet(L1, L2) {
    const det = L1[0] * L2[1] - L2[0] * L1[1];
    return Math.abs(det) < 1e-9 ? null : [(L1[1] * L2[2] - L2[1] * L1[2]) / det, (L2[0] * L1[2] - L1[0] * L2[2]) / det];
  }
  function polygon(path) {
    const n = path.n, P = path.pts, S = sums(path), idx = optimal(path, runs(path), S), m = idx.length;
    const at = (k) => [P[2 * (idx[(k + m) % m] % n)] - S.x0, P[2 * (idx[(k + m) % m] % n) + 1] - S.y0];
    const lines = [];
    for (let k = 0; k < m; k++) lines.push(fitLine(S, P, n, idx[k], k + 1 < m ? idx[k + 1] : n));
    // a bevel: a side under 3 pixels between two sides that turn by 60° or more is a corner the pixels could not reach
    // with one vertex (the pixel corners there are off both edges); it becomes the point where those two sides meet
    const bevel = new Array(m).fill(null);
    for (let k = 0; m > 4 && k < m; k++) {
      if (bevel[(k - 1 + m) % m] || bevel[(k + 1) % m]) continue;   // a vertex is in one bevel at most
      const a = at(k), b = at(k + 1), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len >= 3) continue;
      const p0 = at(k - 1), p3 = at(k + 2), u = [a[0] - p0[0], a[1] - p0[1]], v = [p3[0] - b[0], p3[1] - b[1]];
      const turn = Math.atan2(Math.abs(cross(u[0], u[1], v[0], v[1])), u[0] * v[0] + u[1] * v[1]);
      if (turn < Math.PI / 3) continue;
      const X = meet(lines[(k - 1 + m) % m], lines[(k + 1) % m]);
      if (X && Math.hypot(X[0] - (a[0] + b[0]) / 2, X[1] - (a[1] + b[1]) / 2) < 2) bevel[k] = X;
    }
    const out = [];
    for (let k = 0; k < m; k++) {
      if (bevel[k]) { out.push({ x: bevel[k][0] + S.x0, y: bevel[k][1] + S.y0 }); continue; }
      if (bevel[(k - 1 + m) % m]) continue;   // the bevel's second vertex: already the meeting point
      const L1 = lines[(k - 1 + m) % m], L2 = lines[k], Q = [0, 0, 0, 0, 0, 0];   // xx, xy, x, yy, y, 1
      for (const [a, b, c] of [L1, L2]) { Q[0] += a * a; Q[1] += a * b; Q[2] += a * c; Q[3] += b * b; Q[4] += b * c; Q[5] += c * c; }
      const [x, y] = place(Q, P[2 * idx[k]] - S.x0, P[2 * idx[k] + 1] - S.y0);
      out.push({ x: x + S.x0, y: y + S.y0 });
    }
    return out;
  }

  return { polygon, runs, optimal, sums, penalty };
});
