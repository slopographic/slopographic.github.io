/* Slop Diagram: the diagram inside an exported PNG. Pure, no DOM; a UMD module (window.SlopDiagram.pngmeta).
 * A PNG may carry text in iTXt chunks (UTF-8, PNG specification 1.2, section 4.2.3.3); the export puts the diagram's .json
 * in one with the keyword "slop-diagram", so a picture you exported opens again as an editable diagram. Viewers ignore it.
 *   add(bytes, keyword, text) → Uint8Array   the PNG with the chunk before IEND (an old chunk of that keyword replaced)
 *   read(bytes, keyword) → text | null       isPng(bytes) → boolean */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).pngmeta = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  let TABLE = null;
  function crc32(bytes) {
    if (!TABLE) { TABLE = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; TABLE[n] = c >>> 0; } }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const isPng = (b) => b && b.length > 8 && SIG.every((v, i) => b[i] === v);
  const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const type = (b, i) => String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
  /** The chunks: [{ at, len, type }] (at: the offset of the length field). */
  function chunks(b) {
    const out = [];
    for (let i = 8; i + 12 <= b.length;) { const len = u32(b, i); out.push({ at: i, len, type: type(b, i) }); i += 12 + len; }
    return out;
  }
  const enc = (s) => new TextEncoder().encode(s);
  function keywordOf(b, c) {
    const d = b.subarray(c.at + 8, c.at + 8 + c.len), z = d.indexOf(0);
    return z < 0 ? null : String.fromCharCode(...d.subarray(0, z));
  }
  function add(bytes, keyword, text) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!isPng(b)) throw new Error('not a PNG');
    const kw = enc(keyword), body = enc(text), data = new Uint8Array(kw.length + 5 + body.length);
    data.set(kw, 0); data.set([0, 0, 0, 0, 0], kw.length); data.set(body, kw.length + 5);   // \0, no compression, method 0, no language, no translation
    const chunk = new Uint8Array(12 + data.length), dv = new DataView(chunk.buffer);
    dv.setUint32(0, data.length); chunk.set(enc('iTXt'), 4); chunk.set(data, 8);
    dv.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
    const parts = [b.subarray(0, 8)];
    for (const c of chunks(b)) {
      if (c.type === 'iTXt' && keywordOf(b, c) === keyword) continue;
      if (c.type === 'IEND') parts.push(chunk);
      parts.push(b.subarray(c.at, c.at + 12 + c.len));
    }
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  function read(bytes, keyword) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!isPng(b)) return null;
    for (const c of chunks(b)) {
      if (c.type !== 'iTXt' || keywordOf(b, c) !== keyword) continue;
      const d = b.subarray(c.at + 8, c.at + 8 + c.len), z = d.indexOf(0);
      if (d[z + 1] !== 0) return null;   // compressed: not ours
      let k = z + 3;
      k = d.indexOf(0, k) + 1;   // the language tag
      k = d.indexOf(0, k) + 1;   // the translated keyword
      return new TextDecoder().decode(d.subarray(k));
    }
    return null;
  }
  return { add, read, isPng, crc32 };
});
