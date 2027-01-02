/* Slop Stems: the fast Fourier transform of a real signal. Pure (no DOM), so Node tests load it (module.exports); a page or
 * the worker gets SlopStems.fft. The n real samples are packed as n/2 complex ones, transformed by an iterative radix-2
 * FFT and unpacked into the n/2 + 1 bins from DC to Nyquist (the usual half-size trick). Each size's tables are made once.
 *   create(n) → { n, bins, forward(x, re, im), inverse(re, im, out) }     n: a power of two, at least 4
 *     forward(x, re, im)   x: n samples (any array) → re, im: n/2 + 1 bins each (X[k] = Σ x[j]·e^(−2πijk/n))
 *     inverse(re, im, out) the n/2 + 1 bins → out: n samples, so inverse(forward(x)) is x again */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).fft = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const made = new Map();

  function create(n) {
    if (made.has(n)) return made.get(n);
    if (!(n >= 4) || (n & (n - 1)) !== 0) throw new Error('The FFT size must be a power of two, at least 4');
    const m = n >> 1, bits = Math.round(Math.log2(m));
    const rev = new Uint32Array(m);
    for (let i = 0; i < m; i++) {
      let r = 0;
      for (let b = 0, x = i; b < bits; b++, x >>= 1) r = (r << 1) | (x & 1);
      rev[i] = r;
    }
    // e^(∓2πik/m) for the half-size complex transform (forward and backward sines), and e^(−2πik/n) for the unpacking
    const q = Math.max(1, m >> 1), cm = new Float64Array(q), fwd = new Float64Array(q), back = new Float64Array(q);
    for (let k = 0; k < m >> 1; k++) { cm[k] = Math.cos((2 * Math.PI * k) / m); back[k] = Math.sin((2 * Math.PI * k) / m); fwd[k] = -back[k]; }
    const cn = new Float64Array(m + 1), sn = new Float64Array(m + 1);
    for (let k = 0; k <= m; k++) { cn[k] = Math.cos((2 * Math.PI * k) / n); sn[k] = Math.sin((2 * Math.PI * k) / n); }
    const zr = new Float64Array(m), zi = new Float64Array(m);

    /** The m-point complex FFT in place, with the forward or the backward sines (not scaled). */
    function complex(re, im, sm) {
      for (let i = 0; i < m; i++) {
        const j = rev[i];
        if (j > i) { let x = re[i]; re[i] = re[j]; re[j] = x; x = im[i]; im[i] = im[j]; im[j] = x; }
      }
      for (let a = 0; a < m; a += 2) {   // the first stage needs no multiplications
        const ar = re[a], ai = im[a], br = re[a + 1], bi = im[a + 1];
        re[a] = ar + br; im[a] = ai + bi; re[a + 1] = ar - br; im[a + 1] = ai - bi;
      }
      for (let size = 4; size <= m; size <<= 1) {
        const half = size >> 1, step = m / size;
        for (let j = 0; j < half; j++) {
          const wr = cm[j * step], wi = sm[j * step];
          for (let a = j; a < m; a += size) {
            const b = a + half, xr = re[b], xi = im[b];
            const br = xr * wr - xi * wi, bi = xr * wi + xi * wr;
            re[b] = re[a] - br; im[b] = im[a] - bi;
            re[a] += br; im[a] += bi;
          }
        }
      }
    }

    function forward(x, re, im) {
      for (let j = 0; j < m; j++) { zr[j] = x[2 * j]; zi[j] = x[2 * j + 1]; }
      complex(zr, zi, fwd);
      for (let k = 0; k <= m; k++) {
        const a = k === m ? 0 : k, b = k === 0 ? 0 : m - k;
        const ar = zr[a], ai = zi[a], br = zr[b], bi = zi[b];
        // E = (Z[k] + conj Z[m−k]) / 2 (the even samples' spectrum), O = (Z[k] − conj Z[m−k]) / 2i (the odd ones')
        const er = (ar + br) / 2, ei = (ai - bi) / 2, or = (ai + bi) / 2, oi = -(ar - br) / 2;
        const c = cn[k], s = sn[k];
        re[k] = er + c * or + s * oi;
        im[k] = ei + c * oi - s * or;
      }
    }

    function inverse(re, im, out) {
      for (let k = 0; k < m; k++) {
        const ar = re[k], ai = im[k], br = re[m - k], bi = im[m - k];
        const er = (ar + br) / 2, ei = (ai - bi) / 2, dr = (ar - br) / 2, di = (ai + bi) / 2;
        const c = cn[k], s = sn[k];
        const or = dr * c - di * s, oi = dr * s + di * c;   // (X[k] − conj X[m−k]) / 2, divided by e^(−2πik/n)
        zr[k] = er - oi; zi[k] = ei + or;                    // Z = E + i·O
      }
      complex(zr, zi, back);
      for (let j = 0; j < m; j++) { out[2 * j] = zr[j] / m; out[2 * j + 1] = zi[j] / m; }
    }

    const api = { n, bins: m + 1, forward, inverse };
    made.set(n, api);
    return api;
  }
  return { create };
});
