/* SlopCut: a store-only ZIP writer and reader (with CRC-32) for .slopedit project files.
   SE.zip.write([{ name, data: Uint8Array|Blob }]) → Blob ; SE.zip.read(blob) → Map(name → Blob)
   Footage is large: a Blob goes into the result as it is (never copied into memory; its CRC is read in slices), and
   past 4 GiB (an entry, an offset or the directory) the ZIP64 records are written and read, so the sizes never wrap.
   SE.zip.headers(name, size, crc, off) and SE.zip.end(n, cdSize, cdOff) make the records (tests/node/slopcut-zip). */
(function () {
  'use strict';
  const SE = window.SE;
  const Z = SE.zip = {};
  const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  Z.crc32 = function (u8, crc = 0) {
    let c = ~crc >>> 0;
    for (let i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  };
  const enc = new TextEncoder(), MAX = 0xffffffff, SLICE = 8 << 20;
  const set64 = (dv, p, v) => { dv.setUint32(p, v % 0x100000000, true); dv.setUint32(p + 4, Math.floor(v / 0x100000000), true); };
  const get64 = (dv, p) => dv.getUint32(p, true) + dv.getUint32(p + 4, true) * 0x100000000;
  const isBlob = (d) => !!d && typeof d.arrayBuffer === 'function' && typeof d.size === 'number';   // also another frame's
  async function crcOf(data) {
    if (!isBlob(data)) return Z.crc32(data);
    let crc = 0;
    for (let at = 0; at < data.size; at += SLICE) crc = Z.crc32(new Uint8Array(await data.slice(at, at + SLICE).arrayBuffer()), crc);
    return crc;
  }
  /** The local header and the directory record of one entry (name: UTF-8 bytes); ZIP64 extra fields when the size or
   *  the offset does not fit in 32 bits (or z64 says so). */
  Z.headers = function (name, size, crc, off, z64 = size >= MAX || off >= MAX) {
    const h = new DataView(new ArrayBuffer(30 + name.length + (z64 ? 20 : 0)));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, z64 ? 45 : 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, z64 ? MAX : size, true); h.setUint32(22, z64 ? MAX : size, true); h.setUint16(26, name.length, true);
    new Uint8Array(h.buffer).set(name, 30);
    if (z64) { const x = 30 + name.length; h.setUint16(28, 20, true); h.setUint16(x, 1, true); h.setUint16(x + 2, 16, true); set64(h, x + 4, size); set64(h, x + 12, size); }
    const c = new DataView(new ArrayBuffer(46 + name.length + (z64 ? 28 : 0)));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, z64 ? 45 : 20, true); c.setUint16(6, z64 ? 45 : 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, z64 ? MAX : size, true); c.setUint32(24, z64 ? MAX : size, true); c.setUint16(28, name.length, true); c.setUint32(42, z64 ? MAX : off, true);
    new Uint8Array(c.buffer).set(name, 46);
    if (z64) { const x = 46 + name.length; c.setUint16(30, 28, true); c.setUint16(x, 1, true); c.setUint16(x + 2, 24, true); set64(c, x + 4, size); set64(c, x + 12, size); set64(c, x + 20, off); }
    return { local: h.buffer, central: c.buffer };
  };
  /** The end of the directory: a ZIP64 end record and its locator first when a count, size or offset needs them. */
  Z.end = function (n, cdSize, cdOff, z64 = n >= 0xffff || cdSize >= MAX || cdOff >= MAX) {
    const end = new DataView(new ArrayBuffer(22 + (z64 ? 76 : 0)));
    let p = 0;
    if (z64) {
      end.setUint32(0, 0x06064b50, true); set64(end, 4, 44); end.setUint16(12, 45, true); end.setUint16(14, 45, true);
      set64(end, 24, n); set64(end, 32, n); set64(end, 40, cdSize); set64(end, 48, cdOff);
      end.setUint32(56, 0x07064b50, true); set64(end, 64, cdOff + cdSize); end.setUint32(72, 1, true);
      p = 76;
    }
    end.setUint32(p, 0x06054b50, true); end.setUint16(p + 8, z64 ? 0xffff : n, true); end.setUint16(p + 10, z64 ? 0xffff : n, true);
    end.setUint32(p + 12, z64 ? MAX : cdSize, true); end.setUint32(p + 16, z64 ? MAX : cdOff, true);
    return end.buffer;
  };
  Z.write = async function (entries, { zip64 = false } = {}) {
    const parts = [], central = [];
    let off = 0;
    for (const e of entries) {
      const data = e.data, size = isBlob(data) ? data.size : data.length, name = enc.encode(e.name);
      const r = Z.headers(name, size, await crcOf(data), off, zip64 || undefined);
      parts.push(r.local, data);
      central.push(r.central);
      off += r.local.byteLength + size;
    }
    const csize = central.reduce((s, b) => s + b.byteLength, 0);
    return new Blob([...parts, ...central, Z.end(entries.length, csize, off, zip64 || undefined)], { type: 'application/zip' });
  };
  /** Read a store-only zip (as written above, ZIP64 too; deflated entries are rejected). */
  Z.read = async function (blob) {
    const tailLen = Math.min(blob.size, 65558 + 76), tailAt = blob.size - tailLen, tail = new DataView(await blob.slice(tailAt).arrayBuffer());
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Not a zip file');
    let n = tail.getUint16(eocd + 10, true), cdSize = tail.getUint32(eocd + 12, true), cdOff = tail.getUint32(eocd + 16, true);
    if (eocd >= 20 && tail.getUint32(eocd - 20, true) === 0x07064b50) { // ZIP64: the end record the locator points at
      const at = get64(tail, eocd - 12), z = new DataView(await blob.slice(at, at + 56).arrayBuffer());
      if (z.getUint32(0, true) !== 0x06064b50) throw new Error('Corrupt zip directory');
      n = get64(z, 32); cdSize = get64(z, 40); cdOff = get64(z, 48);
    }
    const cd = new DataView(await blob.slice(cdOff, cdOff + cdSize).arrayBuffer());
    const out = new Map(), dec = new TextDecoder();
    for (let i = 0, p = 0; i < n; i++) {
      if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('Corrupt zip directory');
      const method = cd.getUint16(p + 10, true), nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
      let size = cd.getUint32(p + 20, true), lo = cd.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nl));
      if (method !== 0) throw new Error('Compressed entries are not supported (' + name + ')');
      for (let x = p + 46 + nl; x + 4 <= p + 46 + nl + xl; x += 4 + cd.getUint16(x + 2, true)) {
        if (cd.getUint16(x, true) !== 1) continue;   // the ZIP64 field: the sizes and the offset that did not fit, in order
        let q = x + 4;
        if (size === MAX) { size = get64(cd, q); q += 16; }   // uncompressed, then compressed (the same when stored)
        if (lo === MAX) lo = get64(cd, q);
      }
      const lh = new DataView(await blob.slice(lo, lo + 30).arrayBuffer());
      const start = lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
      out.set(name, blob.slice(start, start + size));
      p += 46 + nl + xl + cl;
    }
    return out;
  };
})();
