/* Slop Audio: the plain effects on channels of sound (pure, Node-tested: tests/node/audio-dsp.test.mjs). Classic script:
 * SlopAudio.dsp; also a CommonJS module. Every function takes Float32Arrays (one per channel) and gives new ones; the
 * document (core/doc.js) puts the result back over the range it came from.
 *   gain(ch, db), peak(ch), toDb(x), normalise(ch, db)  louder or softer; normalise brings the loudest peak to db (-1)
 *   fade(ch, dir, curve)       'in' or 'out' over the whole range; curve 'linear', 'smooth' (equal power) or 'slow'
 *   fadeEnds(ch, frames)       short fades at both ends (export: no click where a cut starts or stops)
 *   reverse(ch), silence(n, chs), mono(ch), clip(ch)    clip: how many samples are past full scale
 *   crossfade(tail, head, curve)   the two overlapped, one fading out while the other fades in (a join)
 *   resample(ch, ratio, rate, tick)  → Promise: the sound ratio times faster (ratio 2: half as long, an octave up), cubic
 *                              interpolation, a 4th-order low pass first when it gets faster so nothing folds back */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./eq.js'));
  else { const A = (root.SlopAudio = root.SlopAudio || {}); A.dsp = factory(A.eq); }
})(typeof window !== 'undefined' ? window : globalThis, function (EQ) {
  'use strict';
  const copy = (ch) => ch.map((c) => Float32Array.from(c));
  const fromDb = (db) => Math.pow(10, db / 20);
  const toDb = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  function gain(ch, db) {
    const k = fromDb(Number(db) || 0);
    return ch.map((c) => { const o = new Float32Array(c.length); for (let i = 0; i < c.length; i++) o[i] = c[i] * k; return o; });
  }
  function peak(ch) {
    let p = 0;
    for (const c of ch) for (let i = 0; i < c.length; i++) { const v = c[i] < 0 ? -c[i] : c[i]; if (v > p) p = v; }
    return p;
  }
  /** Brings the loudest sample to db (dBFS). Silence stays silence. */
  function normalise(ch, db = -1) {
    const p = peak(ch);
    if (!p) return copy(ch);
    return gain(ch, (Number(db) || 0) - toDb(p));
  }
  const CURVES = {
    linear: (x) => x,
    smooth: (x) => Math.sin(x * Math.PI / 2),   // equal power: the loudness changes evenly
    slow: (x) => x * x,                         // starts slowly: a gentle fade in, a long tail on a fade out
  };
  function fade(ch, dir = 'in', curve = 'smooth') {
    const f = CURVES[curve] || CURVES.smooth;
    return ch.map((c) => {
      const o = Float32Array.from(c), n = o.length;
      for (let i = 0; i < n; i++) {
        const x = n > 1 ? i / (n - 1) : 1;
        o[i] *= dir === 'out' ? f(1 - x) : f(x);
      }
      return o;
    });
  }
  function fadeEnds(ch, frames) {
    return ch.map((c) => {
      const o = Float32Array.from(c), n = Math.min(Math.max(0, Math.round(frames)), Math.floor(o.length / 2));
      for (let i = 0; i < n; i++) { const k = CURVES.smooth(i / n); o[i] *= k; o[o.length - 1 - i] *= k; }
      return o;
    });
  }
  const reverse = (ch) => ch.map((c) => Float32Array.from(c).reverse());
  const silence = (n, chs = 1) => Array.from({ length: Math.max(1, chs) }, () => new Float32Array(Math.max(0, Math.round(n))));
  function mono(ch) {
    if (ch.length < 2) return [Float32Array.from(ch[0])];
    const a = ch[0], b = ch[1], o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) o[i] = (a[i] + b[i]) / 2;
    return [o];
  }
  function clip(ch) {
    let n = 0;
    for (const c of ch) for (let i = 0; i < c.length; i++) if (c[i] > 1 || c[i] < -1) n++;
    return n;
  }
  /** tail fades out while head fades in, over the shorter of the two (equal power by default). */
  function crossfade(tail, head, curve = 'smooth') {
    const f = CURVES[curve] || CURVES.smooth, chs = Math.max(tail.length, head.length);
    const n = Math.min(tail[0].length, head[0].length), out = [];
    for (let c = 0; c < chs; c++) {
      const a = tail[Math.min(c, tail.length - 1)], b = head[Math.min(c, head.length - 1)], o = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = n > 1 ? i / (n - 1) : 1; o[i] = a[a.length - n + i] * f(1 - x) + b[i] * f(x); }
      out.push(o);
    }
    return out;
  }
  async function resample(ch, ratio, rate, tick = async () => {}) {
    const r = Math.max(0.05, Math.min(20, Number(ratio) || 1));
    if (Math.abs(r - 1) < 1e-6) return copy(ch);
    const out = [];
    for (let c = 0; c < ch.length; c++) {
      let x = ch[c];
      if (r > 1) {   // a 4th-order Butterworth low pass under the new Nyquist frequency (two biquads, Q in dB)
        const cut = Math.min(rate * 0.45, (rate / 2) * 0.9 / r);
        x = EQ.run(x, [{ type: 'lowpass', freq: cut, q: -5.333 }, { type: 'lowpass', freq: cut, q: 2.322 }], rate);
      }
      const n = Math.max(1, Math.round(x.length / r)), o = new Float32Array(n), last = x.length - 1;
      for (let i = 0; i < n; i++) {
        const p = i * r, k = Math.floor(p), t = p - k;
        const x0 = x[Math.max(0, k - 1)], x1 = x[Math.min(last, k)], x2 = x[Math.min(last, k + 1)], x3 = x[Math.min(last, k + 2)];
        // Catmull-Rom: through x1 at t = 0 and x2 at t = 1
        o[i] = x1 + 0.5 * t * (x2 - x0 + t * (2 * x0 - 5 * x1 + 4 * x2 - x3 + t * (3 * (x1 - x2) + x3 - x0)));
        if ((i & 65535) === 0) await tick((c + i / n) / ch.length);
      }
      out.push(o);
    }
    return out;
  }
  return { copy, fromDb, toDb, gain, peak, normalise, CURVES, fade, fadeEnds, reverse, silence, mono, clip, crossfade, resample };
});
