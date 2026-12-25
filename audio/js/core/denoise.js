/* Slop Audio: noise reduction (pure, Node-tested: tests/node/audio-dsp.test.mjs). Classic script: SlopAudio.denoise; also
 * a CommonJS module.
 * Spectral subtraction with a floor: the sound is read in frames of about 46 ms (half overlap, a square-root Hann window
 * to read and to write, core/fft.js), each frequency's power is compared with the noise's, and what is no louder than the
 * noise is turned down by up to `amount` dB (the floor keeps a little, so voices do not sound underwater). The gains are
 * smoothed across neighbouring frequencies and from frame to frame, which keeps the "musical" chirps of plain gating away.
 * Stereo goes through one complex transform (left + i·right) with one gain for both, so the picture does not move.
 * The noise comes from a sample the person chose (learn: a stretch with only the hiss or hum) or, without one, from the
 * quietest tenth of the part being cleaned.
 *   DEFAULTS                       { amount: 12, sensitivity: 2 }
 *   clean(o)                       amount 0..36 dB, sensitivity 1..4 (how far above the noise still counts as noise)
 *   learn(ch, rate, tick)          → Promise<profile | null>: { n, rate, power: Float64Array } (null: too short or silent)
 *   reduce(ch, rate, o, tick)      → Promise<channels>: o { amount, sensitivity, profile } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./fft.js'));
  else { const A = (root.SlopAudio = root.SlopAudio || {}); A.denoise = factory(A.fft); }
})(typeof window !== 'undefined' ? window : globalThis, function (F) {
  'use strict';
  const DEFAULTS = Object.freeze({ amount: 12, sensitivity: 2 });
  const sizeFor = (rate) => Math.max(256, Math.min(8192, Math.pow(2, Math.round(Math.log2(rate * 0.046)))));
  function clean(o = {}) {
    const n = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
    return { amount: n(o.amount, 0, 36, DEFAULTS.amount), sensitivity: n(o.sensitivity, 1, 4, DEFAULTS.sensitivity) };
  }

  /** Reads frame f (starting at f·hop - n/2, so the edges are covered) of the channels into re/im, windowed. */
  function load(ch, f, n, hop, win, re, im) {
    const at = f * hop - n / 2, a = ch[0], b = ch[1], len = a.length;
    for (let i = 0; i < n; i++) {
      const j = at + i, w = win[i];
      re[i] = j >= 0 && j < len ? a[j] * w : 0;
      im[i] = b && j >= 0 && j < len ? b[j] * w : 0;
    }
  }
  /** The power at each frequency 0..n/2 of a transformed frame: for stereo the mean of the two channels' powers, which
   *  is (|Z[k]|² + |Z[n-k]|²) / 4 for Z the transform of left + i·right (so a mono profile fits a stereo sound too). */
  function power(re, im, n, stereo, out) {
    for (let k = 0; k <= n / 2; k++) {
      const m = (n - k) % n, p = re[k] * re[k] + im[k] * im[k];
      out[k] = stereo ? (p + re[m] * re[m] + im[m] * im[m]) / 4 : p;
    }
    return out;
  }
  const framesOf = (len, hop) => Math.ceil(len / hop) + 1;

  /** The mean power of the frames listed (all when list is null). */
  async function profileOf(ch, rate, list, tick) {
    const n = sizeFor(rate), hop = n / 2, win = F.hannSqrt(n), re = new Float64Array(n), im = new Float64Array(n), p = new Float64Array(n / 2 + 1);
    const sum = new Float64Array(n / 2 + 1), frames = list || [...Array(framesOf(ch[0].length, hop)).keys()];
    if (!frames.length) return null;
    for (let i = 0; i < frames.length; i++) {
      load(ch, frames[i], n, hop, win, re, im);
      F.forward(re, im);
      power(re, im, n, ch.length > 1, p);
      for (let k = 0; k < p.length; k++) sum[k] += p[k];
      if ((i & 63) === 0) await tick(i / frames.length);
    }
    let total = 0;
    for (let k = 0; k < sum.length; k++) { sum[k] /= frames.length; total += sum[k]; }
    return total > 1e-18 ? { n, rate, power: sum } : null;
  }
  async function learn(ch, rate, tick = async () => {}) {
    if (ch[0].length < sizeFor(rate) / 2) return null;
    return profileOf(ch, rate, null, tick);
  }
  /** Without a sample: the quietest tenth of the frames that are not digital silence. */
  async function guess(ch, rate, tick) {
    const n = sizeFor(rate), hop = n / 2, count = framesOf(ch[0].length, hop), e = [];
    for (let f = 0; f < count; f++) {
      let s = 0;
      for (const c of ch) for (let j = Math.max(0, f * hop - n / 2), end = Math.min(c.length, f * hop + n / 2); j < end; j++) s += c[j] * c[j];
      if (s > 1e-12) e.push([s, f]);
    }
    if (!e.length) return null;
    e.sort((x, y) => x[0] - y[0]);
    return profileOf(ch, rate, e.slice(0, Math.max(1, Math.ceil(e.length / 10))).map((x) => x[1]), tick);
  }

  async function reduce(ch, rate, o = {}, tick = async () => {}) {
    const c = clean(o), len = ch[0].length, n = sizeFor(rate), hop = n / 2;
    let prof = o.profile && o.profile.n === n && o.profile.rate === rate ? o.profile : null;
    if (!prof) prof = await guess(ch, rate, (p) => tick(p * 0.15));
    if (!prof || !c.amount) return ch.map((x) => Float32Array.from(x));
    const floor = Math.pow(10, -c.amount / 20), alpha = c.sensitivity, half = n / 2;
    const win = F.hannSqrt(n), re = new Float64Array(n), im = new Float64Array(n), p = new Float64Array(half + 1);
    const g = new Float64Array(half + 1), prev = new Float64Array(half + 1).fill(1), gs = new Float64Array(half + 1), ps = new Float64Array(half + 1);
    const out = ch.map(() => new Float32Array(len)), count = framesOf(len, hop), stereo = ch.length > 1;
    for (let f = 0; f < count; f++) {
      load(ch, f, n, hop, win, re, im);
      F.forward(re, im);
      power(re, im, n, stereo, p);
      for (let k = 0; k <= half; k++) {   // the power smoothed over 5 frequencies and the frame before: a steadier guess
        let v = 0, w = 0;
        for (let j = -2; j <= 2; j++) { const q = k + j; if (q < 0 || q > half) continue; const wt = 3 - Math.abs(j); v += p[q] * wt; w += wt; }
        ps[k] = f ? 0.6 * (v / w) + 0.4 * ps[k] : v / w;
        const r = ps[k] > 0 ? 1 - (alpha * prof.power[k]) / ps[k] : 0;
        g[k] = Math.max(floor, r > 0 ? Math.sqrt(r) : 0);
      }
      for (let k = 0; k <= half; k++) {   // across frequencies, then a little of the frame before
        const v = 0.25 * g[Math.max(0, k - 1)] + 0.5 * g[k] + 0.25 * g[Math.min(half, k + 1)];
        gs[k] = Math.max(floor, 0.7 * v + 0.3 * prev[k]);
        prev[k] = gs[k];
      }
      for (let k = 0; k < n; k++) { const q = gs[k <= half ? k : n - k]; re[k] *= q; im[k] *= q; }
      F.inverse(re, im);
      const at = f * hop - half;
      for (let i = 0; i < n; i++) {
        const j = at + i;
        if (j < 0 || j >= len) continue;
        out[0][j] += re[i] * win[i];
        if (stereo) out[1][j] += im[i] * win[i];
      }
      if ((f & 31) === 0) await tick(0.15 + 0.85 * (f / count));
    }
    return out;
  }
  return { DEFAULTS, clean, sizeFor, learn, reduce };
});
