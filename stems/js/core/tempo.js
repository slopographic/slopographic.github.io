/* Slop Stems: the tempo (BPM) of a song and where its beats fall, by pure signal processing (no model).
 *   1. The onset strength: the song in mono at about 22 kHz (analysis.js), frames of 1024 every 256 samples (~86 a second),
 *      the rise of the log spectrum from one frame to the next (spectral flux, bins up to 11 kHz), less its local mean.
 *   2. Its autocorrelation; each tempo from 60 to 200 BPM is scored by the autocorrelation at its beat period and at 2, 3
 *      and 4 times that (a pulse train: a real tempo repeats), weighted by a log-normal preference around 120 BPM (one octave
 *      wide), so the half and double tempo lose unless the song really says so.
 *   3. The tempo refined over the whole song: around the best, the tempo and phase whose comb of beats takes the most onset
 *      strength (0.02 BPM steps); a tempo within 0.12 of a whole number is that number (most music is played to a click).
 * Pure (no DOM): Node tests load it; a page or the worker gets SlopStems.tempo. Needs fft.js and stft.js.
 *   envelope(mono, rate) → { env: Float32Array, fps }
 *   estimate(env, fps) → { bpm, confidence 0..1, beat (s, the first beat), half, double } or null for silence
 *   detect(mono, rate) → estimate(envelope(mono, rate)) */
(function (root, factory) {
  const S = root.SlopStems || {}, node = typeof module === 'object' && module.exports;
  const api = factory(S.stft || (node ? require('./stft.js') : null));
  if (node) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).tempo = api;
})(typeof window !== 'undefined' ? window : globalThis, function (stft) {
  'use strict';
  const N = 1024, HOP = 256, MIN = 60, MAX = 200, CENTRE = 120;

  function envelope(mono, rate) {
    const st = stft.create(N, HOP), bins = st.bins, top = Math.min(bins, Math.round((11000 * N) / rate));
    const frames = st.frames(mono.length), env = new Float32Array(frames);
    const re = new Float64Array(bins), im = new Float64Array(bins), prev = new Float64Array(top), cur = new Float64Array(top);
    for (let i = 0; i < frames; i++) {
      st.analyse(mono, i, re, im);
      let flux = 0;
      for (let k = 1; k < top; k++) {
        cur[k] = Math.log1p(1000 * Math.hypot(re[k], im[k]));
        const d = cur[k] - prev[k];
        if (d > 0 && i > 0) flux += d;
        prev[k] = cur[k];
      }
      env[i] = flux;
    }
    // less the local mean (a second around), never below zero, scaled to unit spread
    const fps = rate / HOP, half = Math.round(fps / 2), out = new Float32Array(frames);
    let sum = 0, lo = 0, hi = -1;
    for (let i = 0; i < frames; i++) {
      while (hi < Math.min(frames - 1, i + half)) sum += env[++hi];
      while (lo < i - half) sum -= env[lo++];
      out[i] = Math.max(0, env[i] - sum / (hi - lo + 1));
    }
    let sq = 0;
    for (let i = 0; i < frames; i++) sq += out[i] * out[i];
    const sd = Math.sqrt(sq / Math.max(1, frames));
    if (sd > 0) for (let i = 0; i < frames; i++) out[i] /= sd;
    return { env: out, fps };
  }

  /** The value of a at a fractional index (linear between neighbours; 0 outside). */
  const at = (a, x) => { const i = Math.floor(x), f = x - i; return i < 0 || i + 1 >= a.length ? 0 : a[i] * (1 - f) + a[i + 1] * f; };

  /** The most onset strength a comb of beats at this period takes (over every phase), per beat. */
  function comb(env, period, phases) {
    let best = 0, bestPhase = 0;
    const step = period / phases;
    for (let p = 0; p < phases; p++) {
      let s = 0, k = 0;
      for (let x = p * step; x < env.length - 1; x += period, k++) s += at(env, x);
      if (k && s / k > best) { best = s / k; bestPhase = p * step; }
    }
    return { value: best, phase: bestPhase };
  }

  function estimate(env, fps) {
    const len = env.length, maxLag = Math.ceil((4 * 60 * fps) / MIN) + 2;
    let energy = 0;
    for (let i = 0; i < len; i++) energy += env[i];
    if (!(energy > 0) || len < fps * 2) return null;
    const ac = new Float64Array(Math.min(maxLag, len));
    for (let l = 1; l < ac.length; l++) {
      let s = 0;
      for (let i = 0; i + l < len; i++) s += env[i] * env[i + l];
      ac[l] = s / (len - l);
    }
    const score = (bpm) => {
      const lag = (60 * fps) / bpm;
      let s = 0;
      for (let k = 1; k <= 4; k++) s += at(ac, k * lag) / k;
      const oct = Math.log2(bpm / CENTRE);
      return s * Math.exp(-0.5 * oct * oct);
    };
    let best = MIN, top = -Infinity;
    const all = [];
    for (let b = MIN; b <= MAX; b += 0.25) { const s = score(b); all.push(s); if (s > top) { top = s; best = b; } }
    if (!(top > 0)) return null;
    // the whole song's beats: tempo and phase together, near the best
    let bpm = best, fit = { value: -1, phase: 0 };
    for (let b = best - 1.5; b <= best + 1.5; b += 0.02) {
      const c = comb(env, (60 * fps) / b, 24);
      if (c.value > fit.value) { fit = c; bpm = b; }
    }
    if (Math.abs(bpm - Math.round(bpm)) < 0.12) bpm = Math.round(bpm);
    else bpm = Math.round(bpm * 10) / 10;
    fit = comb(env, (60 * fps) / bpm, 48);
    const sorted = all.slice().sort((a, b) => a - b), median = sorted[sorted.length >> 1] || 1e-9;
    const confidence = Math.max(0, Math.min(1, (top / Math.max(median, 1e-9) - 1.5) / 4));
    return { bpm, confidence, beat: fit.phase / fps, half: bpm / 2, double: bpm * 2 };
  }

  const detect = (mono, rate) => { const e = envelope(mono, rate); return estimate(e.env, e.fps); };

  /** Tap tempo: the taps' times in ms → BPM to a tenth, from the median gap of the last 8 (null until 3 taps; a pause of
   *  over 2 seconds starts again). */
  function fromTaps(times) {
    let from = 0;
    for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > 2000) from = i;
    const list = times.slice(Math.max(from, times.length - 9));
    if (list.length < 3) return null;
    const gaps = list.slice(1).map((v, i) => v - list[i]).sort((a, b) => a - b), mid = gaps[gaps.length >> 1];
    return mid > 0 ? Math.round(600000 / mid) / 10 : null;
  }
  return { envelope, estimate, detect, fromTaps, MIN, MAX };
});
