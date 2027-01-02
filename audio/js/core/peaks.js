/* Slop Audio: what the wave draws (pure, Node-tested: tests/node/audio-doc.test.mjs). Classic script: SlopAudio.peaks; also
 * a CommonJS module. For each screen column, the lowest and highest sample and the loudness (RMS) of the frames under it,
 * over every channel. Each source gets a summary of blocks of 256 frames once (sources never change), so drawing a whole
 * song zoomed out reads a few thousand numbers, not millions; zoomed in, the samples themselves are read.
 *   BLOCK                      256 frames
 *   blocks(src)                { min, max, sq } per block (cached for the source)
 *   columns(doc, start, fpp, width) → { min, max, rms } Float32Arrays of width: frames from `start`, fpp frames a column
 *                              (below 1 when zoomed past one sample a pixel) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).peaks = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const BLOCK = 256;
  const cache = new WeakMap();
  function blocks(src) {
    let b = cache.get(src);
    if (b) return b;
    const n = Math.ceil(src.len / BLOCK), min = new Float32Array(n), max = new Float32Array(n), sq = new Float32Array(n), nc = src.data.length;
    for (let k = 0; k < n; k++) {
      let lo = Infinity, hi = -Infinity, s = 0;
      const a = k * BLOCK, z = Math.min(src.len, a + BLOCK);
      for (let c = 0; c < nc; c++) {
        const d = src.data[c];
        for (let i = a; i < z; i++) { const v = d[i]; if (v < lo) lo = v; if (v > hi) hi = v; s += v * v; }
      }
      min[k] = lo; max[k] = hi; sq[k] = s / ((z - a) * nc);
    }
    b = { min, max, sq };
    cache.set(src, b);
    return b;
  }
  function columns(doc, start, fpp, width) {
    const w = Math.max(0, Math.floor(width)), min = new Float32Array(w).fill(Infinity), max = new Float32Array(w).fill(-Infinity);
    const sum = new Float64Array(w), cnt = new Float64Array(w), rms = new Float32Array(w);
    const end = start + fpp * w;
    let pos = 0;
    for (const s of doc.segs) {
      const s0 = pos, s1 = pos + s.len;
      pos = s1;
      if (s1 <= start || s0 >= end) continue;
      const x0 = Math.max(0, Math.floor((s0 - start) / fpp)), x1 = Math.min(w - 1, Math.ceil((s1 - start) / fpp));
      const nc = s.src.data.length;
      let bl = null;
      for (let x = x0; x <= x1; x++) {
        // the frames of column x inside this segment, as positions in its source
        const f0 = Math.max(s0, Math.floor(start + x * fpp)), f1 = Math.min(s1, Math.max(f0 + 1, Math.floor(start + (x + 1) * fpp)));
        if (f1 <= f0) continue;
        const a = s.at + (f0 - s0), z = s.at + (f1 - s0);
        let lo = min[x], hi = max[x];
        if (z - a >= BLOCK * 2) {
          if (!bl) bl = blocks(s.src);
          for (let k = Math.floor(a / BLOCK), e = Math.ceil(z / BLOCK); k < e; k++) {
            if (bl.min[k] < lo) lo = bl.min[k];
            if (bl.max[k] > hi) hi = bl.max[k];
            sum[x] += bl.sq[k] * BLOCK; cnt[x] += BLOCK;
          }
        } else {
          for (let c = 0; c < nc; c++) {
            const d = s.src.data[c];
            for (let i = a; i < z; i++) { const v = d[i]; if (v < lo) lo = v; if (v > hi) hi = v; sum[x] += v * v / nc; }
          }
          cnt[x] += z - a;
        }
        min[x] = lo; max[x] = hi;
      }
    }
    for (let x = 0; x < w; x++) {
      if (cnt[x]) rms[x] = Math.sqrt(sum[x] / cnt[x]);
      else { min[x] = 0; max[x] = 0; }
    }
    return { min, max, rms };
  }
  return { BLOCK, blocks, columns };
});
