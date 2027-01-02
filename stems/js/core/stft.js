/* Slop Stems: the short-time Fourier transform the karaoke and the stem model work on. A periodic Hann window of n samples
 * every hop samples; the signal is read as if n − hop zeros came first, so every sample lies under the same number of
 * frames (n / hop), and weighted overlap-add brings it back exactly when the bins are left alone. Frames are made one at a
 * time from the signal itself (zeros outside it), so a long song never needs its whole spectrogram in memory.
 * Pure (no DOM): Node tests load it (module.exports); a page or the worker gets SlopStems.stft. Needs fft.js.
 *   create(n, hop) → { n, hop, bins, pad, window, frames(len), analyse(x, i, re, im), synthesise(re, im, i, out) }
 *     frames(len)                 how many frames cover len samples
 *     analyse(x, i, re, im)       frame i of x → its n/2 + 1 bins (re, im)
 *     synthesise(re, im, i, out)  adds frame i of these bins into out (already weighted: the sum over all frames is the signal)
 *   hann(n)                       the periodic Hann window (0.5 − 0.5·cos(2πj/n)), not the symmetric one */
(function (root, factory) {
  const fft = (root.SlopStems && root.SlopStems.fft) || (typeof module === 'object' && module.exports ? require('./fft.js') : null);
  const api = factory(fft);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).stft = api;
})(typeof window !== 'undefined' ? window : globalThis, function (fft) {
  'use strict';

  function hann(n) {
    const w = new Float64Array(n);
    for (let j = 0; j < n; j++) w[j] = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n);
    return w;
  }

  function create(n, hop) {
    if (n % hop !== 0) throw new Error('The hop must divide the frame size');
    const F = fft.create(n), pad = n - hop, w = hann(n), frame = new Float64Array(n);
    // the synthesis window: the analysis window over the sum of the squared windows that cover a sample (the same for
    // every sample, given its place within a hop)
    const syn = new Float64Array(n), cover = new Float64Array(hop);
    for (let j = 0; j < n; j++) cover[j % hop] += w[j] * w[j];
    for (let j = 0; j < n; j++) syn[j] = cover[j % hop] > 0 ? w[j] / cover[j % hop] : 0;

    const frames = (len) => Math.ceil((pad + len) / hop);
    function analyse(x, i, re, im) {
      const at = i * hop - pad, len = x.length;
      if (at >= 0 && at + n <= len) for (let j = 0; j < n; j++) frame[j] = x[at + j] * w[j];
      else for (let j = 0; j < n; j++) { const s = at + j; frame[j] = s >= 0 && s < len ? x[s] * w[j] : 0; }
      F.forward(frame, re, im);
    }
    function synthesise(re, im, i, out) {
      F.inverse(re, im, frame);
      const at = i * hop - pad, len = out.length, from = Math.max(0, -at), to = Math.min(n, len - at);
      for (let j = from; j < to; j++) out[at + j] += frame[j] * syn[j];
    }
    return { n, hop, bins: F.bins, pad, window: w, frames, analyse, synthesise };
  }
  return { create, hann };
});
