/* Slop Audio: MP3 files out, with lamejs (vendor/lamejs, loaded on first use by js/export.js). Pure apart from the encoder
 * it is handed; Node-tested with the real lamejs (tests/node/audio-files.test.mjs). Classic script: SlopAudio.mp3; also a
 * CommonJS module. The encoder runs on the page in slices (core/pace.js): a long song keeps the page answering, shows how
 * far it is and can be cancelled.
 *   RATES, KBPS             the sample rates an MP3 can have; the bit rates offered (192 kbps first)
 *   rateFor(rate)           the MP3 rate to write for a document's rate (the same when it is one; else 48 or 44.1 kHz)
 *   kbpsFor(kbps, rate)     the bit rate, lowered where a low sample rate cannot carry it (MPEG 2: 160, MPEG 2.5: 64)
 *   encode(lame, ch, rate, kbps, tick) → Promise<Uint8Array[]>  the file's parts (ch at a rate from RATES, 1 or 2 channels) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).mp3 = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
  const KBPS = [320, 256, 192, 160, 128, 96, 64];
  const rateFor = (rate) => (RATES.includes(rate) ? rate : rate % 11025 === 0 ? 44100 : rate % 8000 === 0 || rate > 46000 ? 48000 : 44100);
  function kbpsFor(kbps, rate) {
    const k = Math.max(8, Math.min(320, Math.round(Number(kbps) || 192)));
    return rate < 16000 ? Math.min(64, k) : rate < 32000 ? Math.min(160, k) : k;
  }
  const BLOCK = 1152;
  async function encode(lame, ch, rate, kbps, tick = async () => {}) {
    if (!RATES.includes(rate)) throw new Error('MP3 cannot have a sample rate of ' + rate + ' Hz.');   // i18n-ignore: for code
    const nc = Math.min(2, ch.length), enc = new lame.Mp3Encoder(nc, rate, kbpsFor(kbps, rate));
    const parts = [], n = ch[0].length, l = new Int16Array(BLOCK), r = new Int16Array(BLOCK);
    const put = (chunk) => { if (chunk && chunk.length) parts.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.length).slice()); };
    for (let i = 0, k = 0; i < n; i += BLOCK, k++) {
      const m = Math.min(BLOCK, n - i);
      for (let c = 0; c < nc; c++) {
        const src = ch[c], dst = c ? r : l;
        for (let j = 0; j < m; j++) { const s = src[i + j]; dst[j] = s >= 1 ? 32767 : s <= -1 ? -32768 : s < 0 ? s * 32768 : s * 32767; }
      }
      put(nc === 2 ? enc.encodeBuffer(l.subarray(0, m), r.subarray(0, m)) : enc.encodeBuffer(l.subarray(0, m)));
      if ((k & 63) === 0) await tick(i / n);
    }
    put(enc.flush());
    return parts;
  }
  return { RATES, KBPS, rateFor, kbpsFor, encode };
});
