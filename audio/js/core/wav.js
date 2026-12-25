/* Slop Audio: WAV files out, and the sample rate of files in (pure, Node-tested: tests/node/audio-files.test.mjs).
 * Classic script: SlopAudio.wav; also a CommonJS module.
 *   DEPTHS                      16-bit and 24-bit PCM, 32-bit float
 *   encode(ch, rate, depth)     a RIFF WAVE file (Uint8Array), the channels interleaved; float files carry a fact chunk
 *   sniff(bytes)                { kind, rate, channels } read from the first bytes of a WAV, FLAC, MP3 (after its ID3 tag),
 *                               Ogg (Vorbis or Opus) or AIFF file, or null. The first file opened sets the document's rate,
 *                               so a 48 kHz recording stays 48 kHz (the browser's decoder would bring it to its own). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).wav = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const DEPTHS = [16, 24, 32];
  function encode(ch, rate, depth = 16) {
    const bits = DEPTHS.includes(Number(depth)) ? Number(depth) : 16, float = bits === 32, nc = ch.length, frames = ch[0].length;
    const bps = bits / 8, data = frames * nc * bps, fmtLen = float ? 18 : 16, head = 12 + 8 + fmtLen + (float ? 12 : 0) + 8;
    const buf = new ArrayBuffer(head + data + (data & 1)), v = new DataView(buf), u = new Uint8Array(buf);
    const tag = (at, s) => { for (let i = 0; i < 4; i++) u[at + i] = s.charCodeAt(i); };
    tag(0, 'RIFF'); v.setUint32(4, buf.byteLength - 8, true); tag(8, 'WAVE');
    tag(12, 'fmt '); v.setUint32(16, fmtLen, true); v.setUint16(20, float ? 3 : 1, true); v.setUint16(22, nc, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * nc * bps, true); v.setUint16(32, nc * bps, true); v.setUint16(34, bits, true);
    let at = 36;
    if (float) { v.setUint16(at, 0, true); at += 2; tag(at, 'fact'); v.setUint32(at + 4, 4, true); v.setUint32(at + 8, frames, true); at += 12; }
    tag(at, 'data'); v.setUint32(at + 4, data, true); at += 8;
    for (let i = 0; i < frames; i++) {
      for (let c = 0; c < nc; c++) {
        let s = ch[c][i];
        s = s > 1 ? 1 : s < -1 ? -1 : s || 0;
        if (float) { v.setFloat32(at, s, true); at += 4; }
        else if (bits === 16) { v.setInt16(at, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true); at += 2; }
        else {
          const x = s < 0 ? Math.round(s * 8388608) : Math.round(s * 8388607);
          u[at] = x & 255; u[at + 1] = (x >> 8) & 255; u[at + 2] = (x >> 16) & 255; at += 3;
        }
      }
    }
    return u;
  }

  const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  /** The rate of the first MPEG audio frame from `at` (MPEG 1, 2 or 2.5, layer III or II), or null. */
  function mp3At(b, at, reach) {
    for (let i = at; i < Math.min(b.length - 4, at + reach); i++) {
      if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue;
      const ver = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3, br = b[i + 2] >> 4, sr = (b[i + 2] >> 2) & 3;
      if (ver === 1 || layer === 0 || br === 15 || br === 0 || sr === 3) continue;
      return { kind: 'mp3', rate: MP3_RATES[ver][sr], channels: (b[i + 3] >> 6) === 3 ? 1 : 2 };
    }
    return null;
  }
  const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
  function sniff(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 12) return null;
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') {
      for (let at = 12; at + 8 <= b.length;) {
        const id = ascii(b, at, 4), len = v.getUint32(at + 4, true);
        if (id === 'fmt ' && at + 16 <= b.length) return { kind: 'wav', rate: v.getUint32(at + 12, true), channels: v.getUint16(at + 10, true) };
        at += 8 + len + (len & 1);
      }
      return null;
    }
    if (ascii(b, 0, 4) === 'fLaC' && b.length >= 26) {   // STREAMINFO: 20 bits of rate, 3 bits of channels - 1
      const rate = (b[18] << 12) | (b[19] << 4) | (b[20] >> 4);
      return { kind: 'flac', rate, channels: ((b[20] >> 1) & 7) + 1 };
    }
    if (ascii(b, 0, 4) === 'OggS') {
      const at = 28;
      if (ascii(b, at, 8) === 'OpusHead') return { kind: 'opus', rate: 48000, channels: b[at + 9] };
      if (b[at] === 1 && ascii(b, at + 1, 6) === 'vorbis') return { kind: 'vorbis', rate: v.getUint32(at + 12, true), channels: b[at + 11] };
      return null;
    }
    if (ascii(b, 0, 4) === 'FORM' && /^AIF[FC]$/.test(ascii(b, 8, 4))) {
      for (let at = 12; at + 26 <= b.length;) {
        const id = ascii(b, at, 4), len = v.getUint32(at + 4);
        if (id === 'COMM') {   // the rate is an 80-bit extended float
          const e = v.getUint16(at + 16) & 0x7fff, m = v.getUint32(at + 18);
          return { kind: 'aiff', rate: Math.round(m * Math.pow(2, e - 16383 - 31)), channels: v.getUint16(at + 8) };
        }
        at += 8 + len + (len & 1);
      }
      return null;
    }
    if (ascii(b, 4, 4) === 'ftyp' || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3)) return null;   // MP4, WebM: the decoder's rate
    let at = 0, reach = 4096;
    if (ascii(b, 0, 3) === 'ID3' && b.length > 10) { at = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)); reach = 65536; }
    return at < b.length ? mp3At(b, at, reach) : null;
  }
  return { DEPTHS, encode, sniff };
});
