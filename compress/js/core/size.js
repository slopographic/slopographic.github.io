/* Slop Compress core: sizes. The output size in pixels (resize on the way, never bigger than the picture), file sizes in
 * words, the saving, and the search that makes a picture fit a file size: the best quality (or the most colours) that
 * fits, then, when even the lowest does not, smaller in pixels a step at a time. Pure; Node tests:
 * tests/node/compress-core.test.mjs. Classic script; sets SlopCompress.size:
 *   dims(w, h, s) -> { w, h }               s: the settings (resize, long, width, scale)
 *   bytes(n, num?) -> "1.4 MB"              num(x, digits): the number in the reader's language (SlopI18n.num)
 *   saving(before, after) -> 0.73           the part saved (negative: bigger)
 *   search(make, target, { lo, hi, steps }) -> Promise<{ out, q, fits }>   make(q) -> Promise<{ size }>, bigger q bigger
 *   fit(make, target, o) -> Promise<{ out, q, scale, fits }>              search, then smaller in pixels (make(q, scale)) */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const MAX_SIDE = 16384, MAX_PIXELS = 120e6;

  function dims(w, h, s) {
    let k = 1;
    if (s && s.resize === 'long') k = Math.min(1, s.long / Math.max(w, h));
    else if (s && s.resize === 'width') k = Math.min(1, s.width / w);
    else if (s && s.resize === 'scale') k = Math.min(1, s.scale / 100);
    k = Math.min(k, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    return k >= 1 ? { w, h } : { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }

  const plain = (x, d) => x.toFixed(d);
  /** "96 B", "480 KB", "1.42 MB", "12.3 MB": the units of the file's own size (1 KB = 1024 bytes, as the file managers say). */
  function bytes(n, num = plain) {
    if (!Number.isFinite(n) || n < 0) return '';
    if (n < 1024) return num(n, 0) + ' B';
    if (n < 1048576) return num(n / 1024, n < 10240 ? 1 : 0) + ' KB';
    return num(n / 1048576, n < 10485760 ? 2 : 1) + ' MB';
  }
  const saving = (before, after) => (before > 0 ? 1 - after / before : 0);

  /** Binary search on whole numbers q in [lo, hi] for the largest q whose result fits the target. */
  async function search(make, target, o = {}) {
    const lo = o.lo == null ? 5 : o.lo, hi = o.hi == null ? 95 : o.hi, steps = o.steps || 7;
    const top = await make(hi);
    if (top.size <= target) return { out: top, q: hi, fits: true };
    const bottom = await make(lo);
    if (bottom.size > target) return { out: bottom, q: lo, fits: false };
    let a = lo, b = hi, best = bottom;
    for (let i = 0; i < steps && b - a > 1; i++) {
      const m = Math.round((a + b) / 2), r = await make(m);
      if (r.size <= target) { best = r; a = m; } else b = m;
    }
    return { out: best, q: a, fits: true };
  }
  /** search() at full size, then at smaller scales (0.85 a step, down to minScale) when even the lowest does not fit.
   *  make(q, scale). o.shrink false: no smaller scales. */
  async function fit(make, target, o = {}) {
    let scale = 1, r = await search((q) => make(q, scale), target, o);
    const min = o.minScale || 0.05;
    while (!r.fits && o.shrink !== false && scale * 0.85 >= min) {
      // the lowest setting decides whether a scale fits: try it first, and search only once one does
      scale *= 0.85;
      const low = await make(o.lo == null ? 5 : o.lo, scale);
      if (low.size > target) { r = { out: low, q: o.lo == null ? 5 : o.lo, fits: false }; continue; }
      r = await search((q) => make(q, scale), target, o);
    }
    return Object.assign(r, { scale });
  }

  S.size = { dims, bytes, saving, search, fit, MAX_SIDE, MAX_PIXELS };
})(typeof window !== 'undefined' ? window : globalThis);
