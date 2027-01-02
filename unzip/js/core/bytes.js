/* Slop Unzip: the byte helpers every reader shares. Pure, no DOM; a UMD factory (Node tests require it, the page gets
 * window.SlopUnzip.bytes).
 *   at(blob, pos, len) → Promise<Uint8Array>     len bytes of a Blob from pos (fewer at its end), read without the rest
 *   crc32(bytes, crc = 0) → crc                  the ZIP and gzip CRC-32, carried on from an earlier crc for a stream
 *   crcPass() → { stream: TransformStream, value() }   counts and checksums the bytes that pass through, unchanged
 *   u16(b, i) u32(b, i) u64(b, i)                little-endian numbers; u64 as a Number (exact below 2^53)
 *   names(bytes, enc) → text                     a file name: UTF-8, or 'cp437' (the old DOS code page ZIP uses), or any
 *                                                TextDecoder label ('shift_jis', 'gbk', 'ibm866', 'windows-1252'...)
 *   isUtf8(bytes)                                valid UTF-8 with at least one byte over 127
 *   dosDate(date, time) → ms                     a ZIP's DOS date and time (local), toDos(ms) → { date, time }
 *   fail(code, message, more) → Error            an error whose code the page words (unzip.err.<code>) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopUnzip = root.SlopUnzip || {}).bytes = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  async function at(blob, pos, len) {
    const end = Math.min(blob.size, pos + len);
    if (pos >= end) return new Uint8Array(0);
    return new Uint8Array(await blob.slice(pos, end).arrayBuffer());
  }

  // Slicing by eight: eight tables, so the loop takes eight bytes per step (about four times the one-table speed).
  const T = (() => {
    const t = new Uint32Array(256 * 8);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    for (let n = 0; n < 256; n++) for (let k = 1; k < 8; k++) t[k * 256 + n] = (t[(k - 1) * 256 + n] >>> 8) ^ t[t[(k - 1) * 256 + n] & 255];
    return t;
  })();
  function crc32(b, crc = 0) {
    let c = ~crc >>> 0, i = 0;
    const n = b.length, end = n - (n % 8);
    for (; i < end; i += 8) {
      const lo = (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) ^ c;
      c = T[1792 + (lo & 255)] ^ T[1536 + ((lo >>> 8) & 255)] ^ T[1280 + ((lo >>> 16) & 255)] ^ T[1024 + (lo >>> 24)]
        ^ T[768 + b[i + 4]] ^ T[512 + b[i + 5]] ^ T[256 + b[i + 6]] ^ T[b[i + 7]];
    }
    for (; i < n; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  }
  /** One byte into a running CRC (ZIP's old password scheme keeps its keys this way). */
  const crcByte = (crc, b) => (T[(crc ^ b) & 255] ^ (crc >>> 8)) >>> 0;
  function crcPass() {
    let crc = 0, size = 0;
    const stream = new TransformStream({ transform(chunk, ctl) { crc = crc32(chunk, crc); size += chunk.length; ctl.enqueue(chunk); } });
    return { stream, value: () => crc, size: () => size };
  }

  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  const u64 = (b, i) => u32(b, i) + u32(b, i + 4) * 4294967296;

  // IBM PC code page 437, bytes 128 to 255 (ZIP's names without the UTF-8 flag, from DOS and old Windows)
  const CP437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
  const utf8 = new TextDecoder('utf-8', { fatal: true }), loose = new TextDecoder('utf-8');
  function isUtf8(b) {
    let high = false;
    for (let i = 0; i < b.length; i++) if (b[i] > 127) { high = true; break; }
    if (!high) return false;
    try { utf8.decode(b); return true; } catch (e) { return false; }
  }
  const decoders = new Map();
  function names(b, enc = 'utf-8') {
    if (enc === 'cp437') { let s = ''; for (let i = 0; i < b.length; i++) s += b[i] < 128 ? String.fromCharCode(b[i]) : CP437[b[i] - 128]; return s; }
    if (enc === 'utf-8') return loose.decode(b);
    if (!decoders.has(enc)) { try { decoders.set(enc, new TextDecoder(enc)); } catch (e) { decoders.set(enc, loose); } }
    return decoders.get(enc).decode(b);
  }

  function dosDate(date, time) {
    if (!date) return null;
    const d = new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  function toDos(ms) {
    const d = new Date(ms || Date.now()), y = Math.min(2107, Math.max(1980, d.getFullYear()));
    return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
  }
  /** An Error with a code the page turns into words (unzip.err.<code>), and details for its message. */
  function fail(code, msg, more) { const e = new Error(msg || code); e.code = code; e.uz = true; if (more) Object.assign(e, more); return e; }
  return { at, crc32, crcByte, crcPass, u16, u32, u64, names, isUtf8, dosDate, toDos, fail };
});
