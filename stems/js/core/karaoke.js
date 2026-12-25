/* Slop Stems: instant karaoke. What sits in the middle of a stereo mix (the voice, in most songs) is found bin by bin and
 * taken out. For each bin of each frame, c = 2·Re(L·R̄) / (|L|² + |R|²) says how much the two channels agree: 1 when the
 * bin is the same on both sides (a centred, in-phase sound), near 0 for a sound on one side only or a wide stereo one, and
 * below 0 out of phase. The centre is c^focus of the mid M = (L + R) / 2, so only clearly centred bins go, and
 * L' = L − strength·centre, R' = R − strength·centre. Below `low` Hz and above `high` Hz nothing is taken (the bass and
 * the kick drum are in the middle too), with a soft edge a third of an octave wide. What was taken is the vocals stem,
 * so vocals + instrumental is the song exactly. Pure (no DOM): Node tests load it; a page or the worker gets
 * SlopStems.karaoke. Needs fft.js and stft.js.
 *   DEFAULTS, clean(opts)            { strength 0..1, low Hz, high Hz, focus 1..8 }, checked
 *   split(left, right, rate, opts, progress) → { vocals: [l, r], instrumental: [l, r] }
 *   bandWeight(f, low, high) → 0..1  how much of a bin at f Hz may be taken
 *   sameness(left, right) → 0..1     how alike the channels are (1: a mono song, where the middle is everything) */
(function (root, factory) {
  const S = root.SlopStems || {}, node = typeof module === 'object' && module.exports;
  const api = factory(S.stft || (node ? require('./stft.js') : null));
  if (node) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).karaoke = api;
})(typeof window !== 'undefined' ? window : globalThis, function (stft) {
  'use strict';
  const DEFAULTS = { strength: 1, low: 120, high: 16000, focus: 3 };
  const EDGE = Math.pow(2, 1 / 6);   // half of the third-octave edge on each side of a cut-off

  const num = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  function clean(o = {}) {
    const low = num(o.low, 0, 1000, DEFAULTS.low), high = num(o.high, 1000, 22050, DEFAULTS.high);
    return { strength: num(o.strength, 0, 1, DEFAULTS.strength), low, high: Math.max(high, low * 2), focus: num(o.focus, 1, 8, DEFAULTS.focus) };
  }

  /** A smooth step from 0 (outside the band) to 1 (well inside), in log frequency. */
  function bandWeight(f, low, high) {
    const step = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const up = low > 0 ? step(Math.log(f / (low / EDGE)) / Math.log(EDGE * EDGE)) : 1;
    const down = step(Math.log((high * EDGE) / f) / Math.log(EDGE * EDGE));
    return f <= 0 ? (low > 0 ? 0 : down) : Math.min(up, down);
  }

  /** The correlation of the two channels, 0..1 (sampled: every 7th sample is enough); 1 for silence, 0 with one side silent. */
  function sameness(left, right) {
    let lr = 0, ll = 0, rr = 0;
    for (let i = 0; i < left.length; i += 7) { const a = left[i], b = right[i]; lr += a * b; ll += a * a; rr += b * b; }
    if (ll + rr === 0) return 1;
    if (ll === 0 || rr === 0) return 0;
    return Math.max(0, Math.min(1, lr / Math.sqrt(ll * rr)));
  }

  function split(left, right, rate, opts, progress) {
    const o = clean(opts), n = rate > 32000 ? 4096 : 2048, st = stft.create(n, n / 4), bins = st.bins, len = left.length;
    const band = new Float64Array(bins);
    for (let k = 0; k < bins; k++) band[k] = bandWeight((k * rate) / n, o.low, o.high) * o.strength;
    const vl = new Float32Array(len), vr = new Float32Array(len);
    const lr = new Float64Array(bins), li = new Float64Array(bins), rr = new Float64Array(bins), ri = new Float64Array(bins);
    const cr = new Float64Array(bins), ci = new Float64Array(bins);
    const frames = st.frames(len), every = Math.max(1, Math.floor(frames / 50));
    const whole = Number.isInteger(o.focus), power = (c) => { let p = c; for (let k = 1; k < o.focus; k++) p *= c; return p; };
    for (let i = 0; i < frames; i++) {
      st.analyse(left, i, lr, li);
      st.analyse(right, i, rr, ri);
      for (let k = 0; k < bins; k++) {
        const g = band[k];
        if (g <= 0) { cr[k] = 0; ci[k] = 0; continue; }
        const e = lr[k] * lr[k] + li[k] * li[k] + rr[k] * rr[k] + ri[k] * ri[k];
        const dot = lr[k] * rr[k] + li[k] * ri[k];
        const c = e > 1e-20 ? (2 * dot) / e : 0;
        const w = c <= 0 ? 0 : whole ? g * power(c) : g * Math.pow(c, o.focus);
        cr[k] = (w * (lr[k] + rr[k])) / 2; ci[k] = (w * (li[k] + ri[k])) / 2;
      }
      st.synthesise(cr, ci, i, vl);
      if (progress && i % every === 0) progress(i / frames);
    }
    vr.set(vl);   // the centre is the same on both sides
    const il = new Float32Array(len), ir = new Float32Array(len);
    for (let i = 0; i < len; i++) { il[i] = left[i] - vl[i]; ir[i] = right[i] - vr[i]; }
    if (progress) progress(1);
    return { vocals: [vl, vr], instrumental: [il, ir] };
  }
  return { DEFAULTS, clean, split, bandWeight, sameness };
});
