/* Slop Stems: the musical key of a song, by pure signal processing (no model).
 *   1. A chromagram: the song in mono at about 22 kHz (analysis.js), frames of 8192 every 4096 samples, the bins from 65 Hz
 *      to 2.1 kHz log-compressed, each bin's energy shared between its two nearest semitones; the tuning found first (where
 *      the spectrum's peaks sit between semitones, as a circular mean), so a song a little off A = 440 Hz still reads
 *      right. Each frame is scaled to the same total, then they are added up: twelve numbers, C to B.
 *   2. The Pearson correlation of those twelve with the Krumhansl–Kessler major and minor profiles turned to each of the 12
 *      tonics. The best of the 24 is the key; the gap to the next best says how sure it is.
 * Pure (no DOM): Node tests load it; a page or the worker gets SlopStems.key. Needs fft.js and stft.js.
 *   chroma(mono, rate) → Float64Array(12)          C, C♯, D … B
 *   estimate(chroma) → { tonic 0..11, mode 'major' | 'minor', note 'A', camelot '8A', confidence 0..1,
 *                        relative: { tonic, mode, note }, ranked: [{ tonic, mode, r }] } or null when there is no pitch
 *   detect(mono, rate), noteName(tonic, mode), camelot(tonic, mode), MAJOR, MINOR */
(function (root, factory) {
  const S = root.SlopStems || {}, node = typeof module === 'object' && module.exports;
  const api = factory(S.stft || (node ? require('./stft.js') : null));
  if (node) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).key = api;
})(typeof window !== 'undefined' ? window : globalThis, function (stft) {
  'use strict';
  const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  // the usual spelling of each tonic: flats for the major keys on the flat side, sharps for C♯, F♯ and G♯ minor
  const MAJOR_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const MINOR_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
  const N = 8192, HOP = 4096, LOW = 65, HIGH = 2100;

  const noteName = (tonic, mode) => (mode === 'minor' ? MINOR_NAMES : MAJOR_NAMES)[((tonic % 12) + 12) % 12];
  /** The Camelot wheel: C major 8B, A minor 8A; a fifth up is one more. */
  function camelot(tonic, mode) {
    const major = mode === 'minor' ? (tonic + 3) % 12 : tonic;
    return (((major * 7) % 12) + 7) % 12 + 1 + (mode === 'minor' ? 'A' : 'B');
  }

  function chroma(mono, rate) {
    const st = stft.create(N, HOP), bins = st.bins, re = new Float64Array(bins), im = new Float64Array(bins);
    const lo = Math.max(1, Math.floor((LOW * N) / rate)), hi = Math.min(bins - 2, Math.ceil((HIGH * N) / rate));
    const pitch = new Float64Array(bins);
    for (let k = lo; k <= hi; k++) pitch[k] = 12 * Math.log2((k * rate) / N / 440) + 69;
    const frames = st.frames(mono.length), mags = [];
    // the tuning: the circular mean of where the peaks sit between semitones, weighted by their size
    let cs = 0, sn = 0;
    for (let i = 0; i < frames; i++) {
      st.analyse(mono, i, re, im);
      const m = new Float32Array(hi + 2);
      for (let k = lo - 1; k <= hi + 1; k++) m[k] = Math.hypot(re[k], im[k]);
      for (let k = lo; k <= hi; k++) {
        if (m[k] > m[k - 1] && m[k] >= m[k + 1] && m[k] > 1e-6) {
          // the peak's true place between bins (parabolic), then its distance from the nearest semitone
          const a = m[k - 1], b = m[k], c = m[k + 1], d = (a - c) / (2 * (a - 2 * b + c) || 1);
          const p = 12 * Math.log2(((k + d) * rate) / N / 440) + 69, dev = p - Math.round(p);
          cs += b * Math.cos(2 * Math.PI * dev); sn += b * Math.sin(2 * Math.PI * dev);
        }
      }
      mags.push(m);
    }
    const tune = cs || sn ? Math.atan2(sn, cs) / (2 * Math.PI) : 0;
    const total = new Float64Array(12);
    for (const m of mags) {
      const fr = new Float64Array(12);
      for (let k = lo; k <= hi; k++) {
        const e = Math.log1p(100 * m[k]), p = pitch[k] - tune, base = Math.floor(p), f = p - base;
        fr[((base % 12) + 12) % 12] += e * (1 - f);
        fr[(((base + 1) % 12) + 12) % 12] += e * f;
      }
      let s = 0;
      for (let q = 0; q < 12; q++) s += fr[q];
      if (s > 0) for (let q = 0; q < 12; q++) total[q] += fr[q] / s;
    }
    return total;
  }

  function pearson(a, b, shift) {
    let ma = 0, mb = 0;
    for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; }
    ma /= 12; mb /= 12;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < 12; i++) {
      const x = a[(i + shift) % 12] - ma, y = b[i] - mb;
      num += x * y; da += x * x; db += y * y;
    }
    return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
  }

  function estimate(c) {
    let sum = 0, spread = 0;
    for (let i = 0; i < 12; i++) sum += c[i];
    for (let i = 0; i < 12; i++) spread += Math.abs(c[i] - sum / 12);
    if (!(sum > 0) || spread / sum < 0.02) return null;   // silence, noise or every note at once: no key to tell
    const ranked = [];
    for (let tonic = 0; tonic < 12; tonic++) {
      ranked.push({ tonic, mode: 'major', r: pearson(c, MAJOR, tonic) });
      ranked.push({ tonic, mode: 'minor', r: pearson(c, MINOR, tonic) });
    }
    ranked.sort((a, b) => b.r - a.r);
    const best = ranked[0], gap = best.r - ranked[1].r;
    const rel = best.mode === 'minor' ? { tonic: (best.tonic + 3) % 12, mode: 'major' } : { tonic: (best.tonic + 9) % 12, mode: 'minor' };
    rel.note = noteName(rel.tonic, rel.mode);
    return {
      tonic: best.tonic, mode: best.mode, note: noteName(best.tonic, best.mode), camelot: camelot(best.tonic, best.mode),
      confidence: Math.max(0, Math.min(1, best.r * 0.6 + gap * 4)), relative: rel, ranked: ranked.slice(0, 5),
    };
  }

  const detect = (mono, rate) => estimate(chroma(mono, rate));
  return { MAJOR, MINOR, chroma, estimate, detect, noteName, camelot, pearson };
});
