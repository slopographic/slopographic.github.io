/* Slop Unzip: the ZIP reader. Reads only the central directory to list an archive (a 4 GB ZIP lists from its last few
 * kilobytes and its directory), and one entry's bytes when it is opened, streamed through the browser's
 * DecompressionStream('deflate-raw') and checked against its CRC-32. ZIP64 (more than 65 535 entries, files or archives
 * over 4 GB), data descriptors, a self-extracting or other prefix before the archive, Info-ZIP's Unicode names,
 * Unix modes and symbolic links, and the extended and NTFS times. Store and Deflate are read here; the old PKWARE
 * password (ZipCrypto) is undone by zip-crypt.js, WinZip AES by zip-aes.js. Other methods (bzip2, LZMA, XZ, Deflate64)
 * are reported in the entry (method) for the page to hand to the engine. UMD factory: needs bytes.js.
 *   list(blob, { encoding }) → { entries, comment, zip64, prefix, guessed }
 *       entry: { name, raw (name bytes), dir, link, size, csize, crc, method, flags, encrypted, aes, time, mode, offset }
 *       encoding: 'auto' (UTF-8 when the flag or the bytes say so, else code page 437) or a TextDecoder label;
 *       guessed: some names had no UTF-8 flag and letters beyond ASCII (the page offers a choice of encoding)
 *   open(blob, entry, { password, crypt, aes }) → Promise<ReadableStream> of the entry's bytes; the stream errors with code
 *       'crc' when they do not match. Codes thrown: notzip, split, damaged, method, aes, password, badpass. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const U = (root.SlopUnzip = root.SlopUnzip || {}); U.zip = factory(U.bytes); }
})(typeof window !== 'undefined' ? window : globalThis, function (B) {
  'use strict';
  const { at, u16, u32, u64, fail } = B;
  const EOCD = 0x06054b50, LOC64 = 0x07064b50, EOCD64 = 0x06064b50, CEN = 0x02014b50, LOC = 0x04034b50;
  const METHODS = { 0: 'Store', 1: 'Shrink', 6: 'Implode', 8: 'Deflate', 9: 'Deflate64', 12: 'BZIP2', 14: 'LZMA', 93: 'Zstandard', 95: 'XZ', 96: 'JPEG', 97: 'WavPack', 98: 'PPMd', 99: 'AES' };

  /** The end record: its place, and the directory's place and size (from the ZIP64 record when there is one). */
  async function findEnd(blob) {
    const len = Math.min(blob.size, 22 + 65535 + 20), base = blob.size - len, tail = await at(blob, base, len);
    let i = -1;
    for (let p = tail.length - 22; p >= 0; p--) {
      if (u32(tail, p) !== EOCD) continue;
      if (p + 22 + u16(tail, p + 20) <= tail.length) { i = p; break; }
    }
    if (i < 0) throw fail('notzip', 'No ZIP end record');
    const end = { pos: base + i, disk: u16(tail, i + 4), cdDisk: u16(tail, i + 6), count: u16(tail, i + 10), size: u32(tail, i + 12), offset: u32(tail, i + 16),
      comment: tail.subarray(i + 22, i + 22 + u16(tail, i + 20)), zip64: false, recPos: base + i };
    if (i >= 20 && u32(tail, i - 20) === LOC64) {
      const want = u64(tail, i - 12), guess = end.pos - 20 - 56;
      let rec = await at(blob, want, 56), recPos = want;
      if (u32(rec, 0) !== EOCD64) { rec = await at(blob, guess, 56); recPos = guess; }
      if (u32(rec, 0) === EOCD64) {
        Object.assign(end, { zip64: true, recPos, disk: u32(rec, 16), cdDisk: u32(rec, 20), count: u64(rec, 32), size: u64(rec, 40), offset: u64(rec, 48) });
      }
    }
    if (end.disk !== 0 || end.cdDisk !== 0) throw fail('split', 'A part of a split ZIP');
    return end;
  }

  function extras(x, e, rawName) {
    for (let p = 0; p + 4 <= x.length;) {
      const id = u16(x, p), n = u16(x, p + 2), d = x.subarray(p + 4, p + 4 + n);
      p += 4 + n;
      if (id === 0x0001) {   // ZIP64: only the fields that were full, in this order
        let q = 0;
        if (e.size === 0xffffffff && q + 8 <= d.length) { e.size = u64(d, q); q += 8; }
        if (e.csize === 0xffffffff && q + 8 <= d.length) { e.csize = u64(d, q); q += 8; }
        if (e.offset === 0xffffffff && q + 8 <= d.length) { e.offset = u64(d, q); q += 8; }
      } else if (id === 0x7075 && d.length > 5 && d[0] === 1 && u32(d, 1) === B.crc32(rawName)) {
        e.unicode = d.subarray(5);   // Info-ZIP Unicode Path: the UTF-8 name, when it belongs to this header's name
      } else if (id === 0x5455 && d.length >= 5 && d[0] & 1) {
        e.time = u32(d, 1) * 1000;
      } else if (id === 0x000a && d.length >= 32 && u16(d, 4) === 1 && u16(d, 6) >= 24) {
        const ft = u64(d, 8);
        if (ft > 0) e.time = Math.round(ft / 10000 - 11644473600000);
      } else if (id === 0x9901 && d.length >= 7) {
        e.aes = { strength: d[4], method: u16(d, 5) };
      }
    }
  }

  async function list(blob, { encoding = 'auto' } = {}) {
    const end = await findEnd(blob);
    const prefix = end.recPos - (end.offset + end.size);   // bytes before the archive (a self-extractor's program)
    if (prefix < 0) throw fail('damaged', 'The directory runs past the end');
    if (end.size > 1024 * 1024 * 1024) throw fail('damaged', 'The directory is too big');
    const cd = await at(blob, end.offset + prefix, end.size);
    const entries = [];
    let p = 0, guessed = false;
    const decode = (raw, utf8flag) => {
      if (utf8flag) return B.names(raw, 'utf-8');
      if (encoding !== 'auto') return B.names(raw, encoding);
      if (B.isUtf8(raw)) return B.names(raw, 'utf-8');
      if (raw.some((c) => c > 127)) guessed = true;
      return B.names(raw, 'cp437');
    };
    while (p + 46 <= cd.length && u32(cd, p) === CEN) {
      const host = cd[p + 5], flags = u16(cd, p + 8), nl = u16(cd, p + 28), xl = u16(cd, p + 30), cl = u16(cd, p + 32);
      const raw = cd.subarray(p + 46, p + 46 + nl), ext = u32(cd, p + 38);
      const e = { raw, flags, method: u16(cd, p + 10), crc: u32(cd, p + 16), csize: u32(cd, p + 20), size: u32(cd, p + 24), offset: u32(cd, p + 42),
        time: B.dosDate(u16(cd, p + 14), u16(cd, p + 12)), mode: host === 3 || host === 19 ? ext >>> 16 : 0, encrypted: !!(flags & 1), aes: null };
      extras(cd.subarray(p + 46 + nl, p + 46 + nl + xl), e, raw);
      e.name = e.unicode && !(flags & 0x800) ? B.names(e.unicode, 'utf-8') : decode(raw, flags & 0x800);
      delete e.unicode;
      e.dir = /[/\\]$/.test(e.name) || (e.mode & 0xf000) === 0x4000 || (!e.mode && !!(ext & 0x10));
      e.link = (e.mode & 0xf000) === 0xa000;
      e.offset += prefix;
      e.methodName = METHODS[e.aes ? e.aes.method : e.method] || 'Method ' + e.method;
      entries.push(e);
      p += 46 + nl + xl + cl;
    }
    if (entries.length < Math.min(end.count, 0xffff) && !end.zip64) throw fail('damaged', 'The directory has fewer entries than the end record says');
    const comment = end.comment.length ? decode(end.comment, false) : '';
    return { entries, comment, zip64: end.zip64, prefix, guessed };
  }

  /** The data's place: after the local header, whose name and extra lengths may differ from the directory's. */
  async function dataStart(blob, e) {
    const h = await at(blob, e.offset, 30);
    if (h.length < 30 || u32(h, 0) !== LOC) throw fail('damaged', 'No local header for ' + e.name);
    return { start: e.offset + 30 + u16(h, 26) + u16(h, 28), time: u16(h, 10) };
  }
  /** A pass that checks the size and CRC-32 at the end. */
  function check(e) {
    let crc = 0, n = 0;
    return new TransformStream({
      transform(chunk, ctl) { crc = B.crc32(chunk, crc); n += chunk.length; ctl.enqueue(chunk); },
      flush(ctl) {
        if (n !== e.size) ctl.error(fail('damaged', `${e.name}: ${n} bytes, the directory says ${e.size}`));
        else if (crc !== e.crc && !(e.aes && e.crc === 0)) ctl.error(fail('crc', `${e.name}: the checksum does not match`));
      },
    });
  }
  async function open(blob, e, { password = '', crypt = null, aes = null } = {}) {
    if (e.dir) return new Blob([]).stream();
    if (e.aes && !aes) throw fail('aes', 'AES-encrypted entry', { file: e.name });
    const method = e.aes ? e.aes.method : e.method;
    if (method !== 0 && method !== 8) throw fail('method', 'Compression method ' + e.methodName, { method: e.methodName, file: e.name });
    const { start, time } = await dataStart(blob, e);
    let s = blob.slice(start, start + e.csize).stream();
    if (e.encrypted) {
      if (!password) throw fail('password', 'Password needed', { file: e.name });
      if (e.aes) s = s.pipeThrough(aes.decrypt(password, e.aes.strength));
      else {
        if (!crypt) throw fail('password', 'No decrypter');
        const check8 = e.flags & 8 ? (time >> 8) & 255 : e.crc >>> 24;
        s = s.pipeThrough(crypt.decrypt(password, check8));
      }
    }
    if (method === 8) s = s.pipeThrough(new DecompressionStream('deflate-raw'));
    return s.pipeThrough(check(e));
  }
  return { list, open, METHODS };
});
