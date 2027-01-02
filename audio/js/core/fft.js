/* Slop Audio: the fast Fourier transform for the noise reduction (pure, Node-tested: tests/node/audio-dsp.test.mjs).
 * Classic script: SlopAudio.fft; also a CommonJS module. Radix 2, in place, on Float64Arrays; the bit-reversal table and
 * the twiddle factors are made once per size.
 *   forward(re, im)   the spectrum of re + i·im (length a power of two)
 *   inverse(re, im)   back again, divided by the length
 *   hannSqrt(n)       the square root of a periodic Hann window: used to read and to write, it adds up to 1 at half overlap */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).fft = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const plans = new Map();
  function plan(n) {
    let p = plans.get(n);
    if (p) return p;
    if (n < 2 || (n & (n - 1))) throw new Error('The FFT length must be a power of two.');   // i18n-ignore: for code
    const bits = Math.round(Math.log2(n)), rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
    p = { n, rev, cos, sin };
    plans.set(n, p);
    return p;
  }
  function transform(re, im, inv) {
    const n = re.length, { rev, cos, sin } = plan(n), sg = inv ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half, c = cos[k], s = sg * sin[k];
          const tr = re[l] * c - im[l] * s, ti = re[l] * s + im[l] * c;
          re[l] = re[j] - tr; im[l] = im[j] - ti;
          re[j] += tr; im[j] += ti;
        }
      }
    }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  const forward = (re, im) => transform(re, im, false);
  const inverse = (re, im) => transform(re, im, true);
  function hannSqrt(n) { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); return w; }
  return { forward, inverse, hannSqrt, plan };
});
