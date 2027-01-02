/* Slop Stems: everything around the stem model's network (Spleeter 4 stems, see js/model.js and HANDOFF.md). The network
 * takes magnitudes and gives each stem's magnitudes; this file does the rest the way the model was trained: a periodic
 * Hann STFT of 4096 samples every 1024 at 44.1 kHz (stft.js, padded in front), the first 1024 of the 2049 bins of 512
 * frames at a time (one "split", the network's input [2, 1, 512, 1024]), the four estimates turned into soft masks that add
 * up to one (e² / Σe²), each mask above bin 1024 set to its frame's average over the bins below (Spleeter's "average"
 * extension, so nothing above 11 kHz is lost), and each mask applied to the song's own spectrum, its phase kept. So the
 * four stems add up to the song. Pure (no DOM, no ONNX): the network comes in as infer(), so Node tests run it with fakes.
 *   STEMS, N, HOP, T, F, RATE
 *   separate(left, right, infer, o) → Promise<{ vocals: [l, r], drums: [l, r], bass: [l, r], other: [l, r] }>
 *     infer(stem, x) → Promise<Float32Array>: the network for one stem on one split (x and the answer: 2 × 512 × 1024)
 *     o: { progress(done 0..1), stems (default STEMS) }
 *   masks(est, count) → the soft masks in place of the estimates (est: one Float32Array per stem, count values each)
 *   splits(len) → how many 512-frame splits cover len samples */
(function (root, factory) {
  const S = root.SlopStems || {}, node = typeof module === 'object' && module.exports;
  const api = factory(S.stft || (node ? require('./stft.js') : null));
  if (node) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).spleeter = api;
})(typeof window !== 'undefined' ? window : globalThis, function (stft) {
  'use strict';
  const STEMS = ['vocals', 'drums', 'bass', 'other'];
  const N = 4096, HOP = 1024, T = 512, F = 1024, RATE = 44100, EPS = 1e-10;

  const splits = (len) => Math.ceil(stft.create(N, HOP).frames(len) / T);

  /** Soft masks: for each value, e² + EPS / k over the sum of every stem's e² + EPS (they add up to one). */
  function masks(est, count) {
    const k = est.length;
    for (let i = 0; i < count; i++) {
      let sum = EPS;
      for (let s = 0; s < k; s++) { const e = est[s][i]; sum += e * e; }
      for (let s = 0; s < k; s++) { const e = est[s][i]; est[s][i] = (e * e + EPS / k) / sum; }
    }
    return est;
  }

  async function separate(left, right, infer, o = {}) {
    const names = o.stems || STEMS, len = left.length, st = stft.create(N, HOP), bins = st.bins;
    const total = st.frames(len), blocks = Math.ceil(total / T);
    const out = {};
    for (const s of names) out[s] = [new Float32Array(len), new Float32Array(len)];
    const chans = [left, right];
    // the block's spectrum (both channels, every bin), the network's input and a frame's bins to synthesise
    const sre = new Float32Array(2 * T * bins), sim = new Float32Array(2 * T * bins);
    const re = new Float64Array(bins), im = new Float64Array(bins), yr = new Float64Array(bins), yi = new Float64Array(bins);
    for (let b = 0; b < blocks; b++) {
      const first = b * T, count = Math.min(T, total - first);
      const x = new Float32Array(2 * T * F);
      for (let c = 0; c < 2; c++) {
        for (let f = 0; f < count; f++) {
          st.analyse(chans[c], first + f, re, im);
          const at = (c * T + f) * bins, xi = (c * T + f) * F;
          for (let k = 0; k < bins; k++) { sre[at + k] = re[k]; sim[at + k] = im[k]; }
          for (let k = 0; k < F; k++) x[xi + k] = Math.hypot(re[k], im[k]);
        }
      }
      const est = [];
      for (let s = 0; s < names.length; s++) {
        const y = await infer(names[s], x);
        if (!y || y.length !== x.length) throw new Error('The stem model gave an answer of the wrong size');
        est.push(y);
        if (o.progress) o.progress((b + (s + 1) / (names.length + 1)) / blocks);
      }
      masks(est, x.length);
      for (let s = 0; s < names.length; s++) {
        const m = est[s];
        for (let c = 0; c < 2; c++) {
          const dest = out[names[s]][c];
          for (let f = 0; f < count; f++) {
            const at = (c * T + f) * bins, mi = (c * T + f) * F;
            let mean = 0;
            for (let k = 0; k < F; k++) { const g = m[mi + k]; mean += g; yr[k] = sre[at + k] * g; yi[k] = sim[at + k] * g; }
            mean /= F;
            for (let k = F; k < bins; k++) { yr[k] = sre[at + k] * mean; yi[k] = sim[at + k] * mean; }
            st.synthesise(yr, yi, first + f, dest);
          }
        }
      }
      if (o.progress) o.progress((b + 1) / blocks);
    }
    return out;
  }
  return { STEMS, N, HOP, T, F, RATE, separate, masks, splits };
});
