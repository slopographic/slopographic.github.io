/* Slop Stems: a WAV file (RIFF, 16-bit PCM, the channels interleaved) from Float32 channels, and an MP3 through lamejs
 * (vendor/lamejs, loaded by the worker) the way File convert writes one. Pure apart from the encoder it is handed: Node
 * tests load it; the worker gets SlopStems.wav.
 *   wav(channels, rate, gain = 1) → Uint8Array
 *   mp3(lamejs, channels, rate, kbps, gain = 1, progress) → Uint8Array */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).wav = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const to16 = (x) => { const s = x < -1 ? -1 : x > 1 ? 1 : x; return s < 0 ? s * 0x8000 : s * 0x7fff; };

  function wav(channels, rate, gain = 1) {
    const ch = channels.length, frames = channels[0].length, size = frames * ch * 2;
    const buf = new ArrayBuffer(44 + size), v = new DataView(buf), out = new Int16Array(buf, 44);
    const put = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
    put(0, 'RIFF'); v.setUint32(4, 36 + size, true); put(8, 'WAVE');
    put(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
    put(36, 'data'); v.setUint32(40, size, true);
    for (let i = 0, j = 0; i < frames; i++) for (let c = 0; c < ch; c++) out[j++] = to16(channels[c][i] * gain);   // little-endian hosts (all of them)
    return new Uint8Array(buf);
  }

  function mp3(lamejs, channels, rate, kbps, gain = 1, progress) {
    const ch = Math.min(2, channels.length), enc = new lamejs.Mp3Encoder(ch, rate, kbps), block = 1152, frames = channels[0].length;
    const parts = [], l = new Int16Array(block), r = new Int16Array(block);
    let total = 0;
    for (let i = 0; i < frames; i += block) {
      const n = Math.min(block, frames - i);
      for (let k = 0; k < n; k++) { l[k] = to16(channels[0][i + k] * gain); if (ch === 2) r[k] = to16(channels[1][i + k] * gain); }
      const a = l.subarray(0, n), chunk = ch === 2 ? enc.encodeBuffer(a, r.subarray(0, n)) : enc.encodeBuffer(a);
      if (chunk.length) { parts.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.length).slice()); total += chunk.length; }
      if (progress && (i / block) % 200 === 0) progress(i / frames);
    }
    const end = enc.flush();
    if (end.length) { parts.push(new Uint8Array(end.buffer, end.byteOffset, end.length).slice()); total += end.length; }
    const out = new Uint8Array(total);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
  return { wav, mp3 };
});
