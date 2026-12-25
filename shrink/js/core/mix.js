/* Slop Shrink: sound between the decoder and the encoder, as planar float channels. Pure, Node-tested
 * (tests/node/shrink-media.test.mjs). Classic script: SlopShrink.mix; also a CommonJS module.
 *   downmix(planes, out)          planes (Float32Array per channel) → out channels: 1 (the average) or 2 (5.1 and more
 *                                 folded in: centre and surrounds at -3 dB, the LFE left out; 3 or 4 channels keep the
 *                                 front pair with the rest folded in)
 *   resampler(from, to, channels) → { push(planes) → planes }: linear, keeps its place across blocks, so a stream of
 *                                 blocks comes out as one continuous stream at the new rate (the very last sample is left)
 *   interleave(audio, video)      two lists of { ts } in time order → one list in time order (the muxers want them mixed) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopShrink = root.SlopShrink || {}).mix = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const H = Math.SQRT1_2;

  function downmix(planes, out) {
    const n = planes.length, len = n ? planes[0].length : 0;
    if (!n || n === out) return planes;
    if (out === 1) {
      const m = new Float32Array(len);
      for (const p of planes) for (let i = 0; i < len; i++) m[i] += p[i] / n;
      return [m];
    }
    if (n === 1) return [planes[0], planes[0].slice()];
    const L = new Float32Array(len), R = new Float32Array(len);
    // 5.1 order (WebCodecs, Vorbis and AAC differ; the common one): FL FR C LFE SL SR, then any back channels
    const six = n >= 6, c = six ? planes[2] : null, sl = six ? planes[4] : planes[2], sr = six ? planes[5] : planes[3] || planes[2];
    const k = 1 / (1 + (c ? H : 0) + H);
    for (let i = 0; i < len; i++) {
      const mid = c ? c[i] * H : 0;
      L[i] = (planes[0][i] + mid + sl[i] * H) * k;
      R[i] = (planes[1][i] + mid + sr[i] * H) * k;
    }
    return [L, R];
  }

  function resampler(from, to, channels) {
    const step = from / to;
    let pos = 0;   // where the next output sample falls, in input samples, counted from the start of the kept tail
    let tail = Array.from({ length: channels }, () => new Float32Array(0));
    function push(planes) {
      if (from === to) return planes;
      const src = planes.map((p, c) => { const t = tail[c], a = new Float32Array(t.length + p.length); a.set(t); a.set(p, t.length); return a; });
      // every output sample lies before the last input one, so it has a neighbour on each side; the last stays for the next block
      const len = src[0].length, outLen = Math.max(0, Math.ceil((len - 1 - pos) / step));
      const out = src.map(() => new Float32Array(outLen));
      for (let j = 0; j < outLen; j++) {
        const x = pos + j * step, i = Math.floor(x), f = x - i;
        for (let c = 0; c < src.length; c++) { const s = src[c]; out[c][j] = s[i] + (s[i + 1] - s[i]) * f; }
      }
      const next = pos + outLen * step, keep = Math.min(len, Math.floor(next));
      tail = src.map((s) => s.slice(keep));
      pos = next - keep;
      return out;
    }
    return { push, ratio: to / from };
  }

  function interleave(audio, video) {
    const out = [];
    let i = 0, j = 0;
    while (i < audio.length || j < video.length) {
      if (j >= video.length || (i < audio.length && audio[i].ts <= video[j].ts)) out.push(audio[i++]); else out.push(video[j++]);
    }
    return out;
  }
  return { downmix, resampler, interleave };
});
