/* Slop Stems: what the panel's Tempo and key section shows, from the song itself. The two channels are averaged to mono and
 * brought down to about 22 kHz (every two or four samples averaged: tempo and key need nothing higher), then tempo.js and
 * key.js read it. Pure (no DOM): Node tests load it; a page or the worker gets SlopStems.analysis. Needs fft.js, stft.js,
 * tempo.js and key.js.
 *   mono(left, right, rate) → { x: Float32Array, rate }      (right may be null for a mono song)
 *   analyse(left, right, rate) → { tempo: tempo.estimate(…) | null, key: key.estimate(…) | null, seconds }
 *   confidence(v) → 'high' | 'medium' | 'low'               the words the panel uses for 0..1 */
(function (root, factory) {
  const S = root.SlopStems || {}, node = typeof module === 'object' && module.exports;
  const api = factory(S.tempo || (node ? require('./tempo.js') : null), S.key || (node ? require('./key.js') : null));
  if (node) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).analysis = api;
})(typeof window !== 'undefined' ? window : globalThis, function (tempo, key) {
  'use strict';

  function mono(left, right, rate) {
    const f = Math.max(1, Math.floor(rate / 20000)), n = Math.floor(left.length / f), x = new Float32Array(n);
    const r = right || left, g = 1 / (2 * f);
    for (let i = 0, j = 0; i < n; i++) {
      let s = 0;
      for (let q = 0; q < f; q++, j++) s += left[j] + r[j];
      x[i] = s * g;
    }
    return { x, rate: rate / f };
  }

  function analyse(left, right, rate) {
    const m = mono(left, right, rate);
    return { tempo: tempo.detect(m.x, m.rate), key: key.detect(m.x, m.rate), seconds: left.length / rate };
  }
  const confidence = (v) => (v >= 0.6 ? 'high' : v >= 0.3 ? 'medium' : 'low');
  return { mono, analyse, confidence };
});
