/* Slop Audio: speed and pitch (pure, Node-tested: tests/node/audio-dsp.test.mjs). Classic script: SlopAudio.stretch; also a
 * CommonJS module.
 * Faster or slower with the same pitch is WSOLA (waveform similarity overlap-add): the sound is cut into overlapping
 * frames of about 46 ms under a Hann window, read at the new pace and laid at the old one; each frame is moved a little
 * (up to a quarter frame) to where it best continues the one before (normalised cross-correlation on the channels mixed,
 * a coarse search on every 8th sample and then a fine one), so the waves join without the warble of a plain overlap.
 * Every channel uses the same frames, so stereo stays where it was. A pitch change is a resample (core/dsp.js) and a
 * stretch back to the length wanted.
 *   frameSize(rate)                  the frame for a sample rate (2048 at 44.1 and 48 kHz)
 *   stretch(ch, tempo, rate, tick)   → Promise: the sound tempo times faster, same pitch (length / tempo)
 *   speedPitch(ch, rate, { speed, keepPitch, semitones }, tick) → Promise: speed 0.25..4 (length / speed); keepPitch false
 *                                    lets the pitch follow the speed as on a tape; semitones -12..12 on top
 *   clean(o)                         those settings checked; same(o) true when they change nothing */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dsp.js'));
  else { const A = (root.SlopAudio = root.SlopAudio || {}); A.stretch = factory(A.dsp); }
})(typeof window !== 'undefined' ? window : globalThis, function (D) {
  'use strict';
  const frameSize = (rate) => Math.max(256, Math.min(8192, Math.pow(2, Math.round(Math.log2(rate * 0.046)))));
  function hann(n) { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); return w; }

  /** The start in [lo, hi] whose run of len samples looks most like ref's run at at (normalised cross-correlation). */
  function best(x, at, lo, hi, len) {
    const n = x.length, score = (p, step) => {
      let xy = 0, yy = 1e-9;
      for (let i = 0; i < len; i += step) {
        const a = at + i < n ? x[at + i] : 0, b = p + i < n ? x[p + i] : 0;
        xy += a * b; yy += b * b;
      }
      return xy / Math.sqrt(yy);
    };
    let pos = lo, top = -Infinity;
    for (let p = lo; p <= hi; p += 8) { const s = score(p, 8); if (s > top) { top = s; pos = p; } }
    const a = Math.max(lo, pos - 7), b = Math.min(hi, pos + 7);
    top = -Infinity;
    for (let p = a; p <= b; p++) { const s = score(p, 2); if (s > top) { top = s; pos = p; } }
    return pos;
  }

  async function stretch(ch, tempo, rate, tick = async () => {}) {
    const T = Math.max(0.1, Math.min(10, Number(tempo) || 1)), n = ch[0].length;
    if (Math.abs(T - 1) < 1e-4) return D.copy(ch);
    const N = frameSize(rate), H = N / 2, tol = N / 4;
    if (n < N * 2) return D.resample(ch, T, rate, tick);   // a piece shorter than two frames: nothing to align
    const win = hann(N), mix = ch.length > 1 ? D.mono(ch)[0] : ch[0];
    const outLen = Math.max(1, Math.round(n / T)), out = ch.map(() => new Float32Array(outLen + N)), wsum = new Float32Array(outLen + N);
    let prev = 0;
    for (let k = 0, op = 0; op < outLen; k++, op += H) {
      const nominal = Math.round(k * H * T);
      let pos = 0;
      if (k > 0) {
        const lo = Math.max(0, nominal - tol), hi = Math.min(n - 1, nominal + tol);
        pos = hi <= lo ? Math.min(n - 1, nominal) : best(mix, prev + H, lo, hi, H);
      }
      for (let c = 0; c < ch.length; c++) {
        const src = ch[c], dst = out[c], m = Math.min(N, n - pos);
        for (let i = 0; i < m; i++) dst[op + i] += src[pos + i] * win[i];
      }
      for (let i = 0; i < N; i++) wsum[op + i] += win[i];
      prev = pos;
      if ((k & 31) === 0) await tick(op / outLen);
    }
    return out.map((o) => {
      const r = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) r[i] = wsum[i] > 1e-3 ? o[i] / wsum[i] : o[i];
      return r;
    });
  }

  function clean(o = {}) {
    const n = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
    return { speed: n(o.speed, 0.25, 4, 1), keepPitch: o.keepPitch !== false && o.keepPitch !== 'false', semitones: Math.round(n(o.semitones, -12, 12, 0) * 10) / 10 };
  }
  const same = (o) => { const c = clean(o); return Math.abs(c.speed - 1) < 1e-4 && !c.semitones; };
  async function speedPitch(ch, rate, o, tick = async () => {}) {
    const c = clean(o), f = Math.pow(2, c.semitones / 12), r = c.keepPitch ? f : c.speed * f, T = c.speed / r;
    let x = ch;
    if (Math.abs(r - 1) > 1e-4) x = await D.resample(x, r, rate, (p) => tick(p * 0.4));
    if (Math.abs(T - 1) > 1e-4) x = await stretch(x, T, rate, (p) => tick(0.4 + p * 0.6));
    return x === ch ? D.copy(ch) : x;
  }
  return { frameSize, stretch, speedPitch, clean, same };
});
