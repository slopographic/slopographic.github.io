/* Slop Unzip: the TAR reader. A TAR is 512-byte headers, each followed by its file's bytes, so listing reads only the
 * headers (through a 1 MB window, so a TAR of many small files is read in few slices) and jumps over the data; an
 * entry opens as a slice of the blob, with no copy. POSIX ustar (with its 155-byte prefix), GNU long names and links
 * ('L', 'K'), PAX extended headers ('x': path, linkpath, size, mtime; 'g' is read and ignored), base-256 sizes, symbolic
 * and hard links (a hard link opens as the file it names). Devices and FIFOs are skipped; GNU sparse files are listed
 * but report 'sparse'. UMD factory: needs bytes.js.
 *   isTar(head) → true when the first 512 bytes are a TAR header (its checksum adds up)
 *   list(blob, { encoding }) → { entries, guessed }   entry: { name, dir, link, linkName, size, time, mode, offset, sparse }
 *   open(blob, entry, entries) → ReadableStream */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const U = (root.SlopUnzip = root.SlopUnzip || {}); U.tar = factory(U.bytes); }
})(typeof window !== 'undefined' ? window : globalThis, function (B) {
  'use strict';
  const WINDOW = 1 << 20;
  const zstr = (b, i, n) => { let e = i; while (e < i + n && b[e]) e++; return b.subarray(i, e); };
  const latin = (b) => String.fromCharCode.apply(null, b);
  function num(b, i, n) {
    if (b[i] & 0x80) {   // base-256 (GNU): a big-endian number after the marker bit
      let v = b[i] & 0x3f;
      for (let k = 1; k < n; k++) v = v * 256 + b[i + k];
      return v;
    }
    const s = latin(zstr(b, i, n)).trim();
    return s ? parseInt(s, 8) || 0 : 0;
  }
  function sumOk(h) {
    let s = 0;
    for (let i = 0; i < 512; i++) s += i >= 148 && i < 156 ? 32 : h[i];
    return s === num(h, 148, 8) && s > 256;
  }
  const isTar = (head) => head.length >= 512 && sumOk(head.subarray(0, 512));
  const empty = (h) => { for (let i = 0; i < 512; i++) if (h[i]) return false; return true; };

  /** PAX records: "<len> key=value\n", the values UTF-8. */
  function pax(b) {
    const out = {}, dec = new TextDecoder();
    for (let p = 0; p < b.length;) {
      let sp = p;
      while (sp < b.length && b[sp] !== 32) sp++;
      const len = parseInt(latin(b.subarray(p, sp)), 10);
      if (!len || len <= 0) break;
      const rec = dec.decode(b.subarray(sp + 1, p + len - 1)), eq = rec.indexOf('=');
      if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1);
      p += len;
    }
    return out;
  }

  async function list(blob, { encoding = 'auto' } = {}) {
    const entries = [];
    let win = new Uint8Array(0), winAt = 0, guessed = false;
    const read = async (pos, len) => {
      if (pos >= winAt && pos + len <= winAt + win.length) return win.subarray(pos - winAt, pos - winAt + len);
      if (len > WINDOW) return B.at(blob, pos, len);
      win = await B.at(blob, pos, WINDOW); winAt = pos;
      return win.subarray(0, Math.min(len, win.length));
    };
    const decode = (raw) => {
      if (encoding !== 'auto') return B.names(raw, encoding);
      if (B.isUtf8(raw) || !raw.some((c) => c > 127)) return B.names(raw, 'utf-8');
      guessed = true;
      return B.names(raw, 'windows-1252');
    };
    let pos = 0, longName = null, longLink = null, ext = {};
    while (pos + 512 <= blob.size) {
      const h = await read(pos, 512);
      if (h.length < 512 || empty(h)) break;
      if (!sumOk(h)) { if (!entries.length && pos === 0) throw B.fail('nottar', 'Not a TAR'); throw B.fail('damaged', 'A TAR header does not add up at ' + pos); }
      const type = String.fromCharCode(h[156] || 48), size = 'size' in ext ? Number(ext.size) : num(h, 124, 12), data = pos + 512;
      const next = data + Math.ceil(size / 512) * 512;
      if (type === 'L' || type === 'K' || type === 'x' || type === 'g') {
        const body = await read(data, size);
        if (type === 'L') longName = decode(zstr(body, 0, body.length));
        else if (type === 'K') longLink = decode(zstr(body, 0, body.length));
        else if (type === 'x') ext = Object.assign(ext, pax(body));
        pos = next;
        continue;
      }
      const ustar = latin(h.subarray(257, 263)) === 'ustar\0', prefix = ustar ? zstr(h, 345, 155) : new Uint8Array(0);
      let name = longName || ext.path || (prefix.length ? decode(prefix) + '/' : '') + decode(zstr(h, 0, 100));
      const linkName = longLink || ext.linkpath || decode(zstr(h, 157, 100));
      const time = ext.mtime ? Math.round(Number(ext.mtime) * 1000) : num(h, 136, 12) * 1000;
      longName = longLink = null; ext = {};
      pos = next;
      if ('346V'.includes(type)) continue;   // devices, FIFOs, a volume label: nothing to extract
      const dir = type === '5' || type === 'D' || (type === '0' && name.endsWith('/'));
      if (dir && !name.endsWith('/')) name += '/';
      entries.push({ name, dir, link: type === '2', hard: type === '1', linkName, size: dir || type === '1' || type === '2' ? 0 : size, time: time || null,
        mode: num(h, 100, 8), offset: data, sparse: type === 'S' });
    }
    return { entries, guessed };
  }
  function open(blob, e, entries) {
    if (e.sparse) throw B.fail('sparse', 'A sparse file', { file: e.name });
    if (e.hard && entries) {
      const target = entries.find((x) => x !== e && !x.hard && x.name === e.linkName);
      if (target) return blob.slice(target.offset, target.offset + target.size).stream();
    }
    return blob.slice(e.offset, e.offset + e.size).stream();
  }
  return { list, open, isTar };
});
