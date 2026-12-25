/* Slop Unzip: the ZIP writer, for a new ZIP made from dropped files and for a selection saved as one ZIP. Each file is
 * read once as a stream: its CRC-32 counted on the way and, when it is worth it, compressed with the browser's
 * CompressionStream('deflate-raw'); a file that would not shrink, or one already compressed (a photo, a video, another
 * archive: compressible() says), is stored as it is, and its bytes are never copied. An entry from a ZIP being read can
 * be copied as it is (raw), without unpacking and packing again. ZIP64 records are written only when the archive needs
 * them (a file or the archive over 4 GB, more than 65 535 entries), so small ZIPs open everywhere. UTF-8 names (flag
 * 11), the modified time as DOS time and as a Unix time (extra 0x5455), Unix modes. UMD factory: needs bytes.js.
 *   const w = create();
 *   await w.add({ name: 'a/b.txt', data: Blob | Uint8Array | string, time, compress: true | false | 'auto', signal, progress(bytes) })
 *   await w.add({ name: 'pics/', dir: true })
 *   await w.add({ name, raw: { method, crc, size, csize, blob } })   compressed bytes copied as they are
 *   w.finish(comment) → Blob (application/zip)            w.count, w.bytes: entries and bytes so far
 *   compressible(name) → false for names whose data is already compressed */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const U = (root.SlopUnzip = root.SlopUnzip || {}); U.zipWrite = factory(U.bytes); }
})(typeof window !== 'undefined' ? window : globalThis, function (B) {
  'use strict';
  const enc = new TextEncoder(), MAX32 = 0xffffffff;
  const PACKED = /\.(jpe?g|png|gif|webp|avif|heic|heif|jxl|mp3|m4a|aac|ogg|oga|opus|flac|mp4|m4v|mov|webm|mkv|avi|zip|gz|tgz|bz2|xz|7z|rar|zst|lz4|docx|xlsx|pptx|odt|ods|odp|epub|jar|apk|ipa|woff2?)$/i;
  const compressible = (name) => !PACKED.test(name);
  const isBlob = (d) => d && typeof d === 'object' && typeof d.stream === 'function' && typeof d.size === 'number';
  const toBlob = (d) => (isBlob(d) ? d : new Blob([d == null ? '' : d]));

  function create() {
    const parts = [], central = [];
    let offset = 0, count = 0;
    /** The local header (with a ZIP64 extra when the sizes need it) and the directory record for one entry. */
    function record(o) {
      const name = enc.encode(o.name), { date, time } = B.toDos(o.time), big = o.size >= MAX32 || o.csize >= MAX32, far = offset >= MAX32;
      const unix = Math.max(0, Math.min(MAX32, Math.floor((o.time || Date.now()) / 1000)));
      const ts = new Uint8Array(9), tv = new DataView(ts.buffer);
      tv.setUint16(0, 0x5455, true); tv.setUint16(2, 5, true); ts[4] = 1; tv.setUint32(5, unix, true);
      const z64 = (fields) => { const x = new Uint8Array(4 + fields.length * 8), v = new DataView(x.buffer); v.setUint16(0, 1, true); v.setUint16(2, fields.length * 8, true); fields.forEach((f, i) => v.setBigUint64(4 + i * 8, BigInt(f), true)); return x; };
      const lx = big ? z64([o.size, o.csize]) : new Uint8Array(0);
      const cfields = [];
      if (o.size >= MAX32) cfields.push(o.size);
      if (o.csize >= MAX32) cfields.push(o.csize);
      if (far) cfields.push(offset);
      const cx = cfields.length ? z64(cfields) : new Uint8Array(0);
      const need = big || far ? 45 : o.method === 8 || o.dir ? 20 : 10, flags = 0x0800;
      const lh = new Uint8Array(30 + name.length + lx.length + ts.length), l = new DataView(lh.buffer);
      l.setUint32(0, 0x04034b50, true); l.setUint16(4, need, true); l.setUint16(6, flags, true); l.setUint16(8, o.method, true);
      l.setUint16(10, time, true); l.setUint16(12, date, true); l.setUint32(14, o.crc, true);
      l.setUint32(18, big ? MAX32 : o.csize, true); l.setUint32(22, big ? MAX32 : o.size, true);
      l.setUint16(26, name.length, true); l.setUint16(28, lx.length + ts.length, true);
      lh.set(name, 30); lh.set(lx, 30 + name.length); lh.set(ts, 30 + name.length + lx.length);
      const ch = new Uint8Array(46 + name.length + cx.length + ts.length), c = new DataView(ch.buffer);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, (3 << 8) | 45, true); c.setUint16(6, need, true); c.setUint16(8, flags, true);
      c.setUint16(10, o.method, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, o.crc, true);
      c.setUint32(20, o.csize >= MAX32 ? MAX32 : o.csize, true); c.setUint32(24, o.size >= MAX32 ? MAX32 : o.size, true);
      c.setUint16(28, name.length, true); c.setUint16(30, cx.length + ts.length, true);
      c.setUint32(38, (o.dir ? 0o40755 : 0o100644) * 65536 + (o.dir ? 0x10 : 0), true); c.setUint32(42, far ? MAX32 : offset, true);
      ch.set(name, 46); ch.set(cx, 46 + name.length); ch.set(ts, 46 + name.length + cx.length);
      parts.push(lh, o.body);
      central.push(ch);
      offset += lh.length + o.csize;
      count++;
    }
    /** Reads a blob once: its CRC, and its deflated bytes (or null when they would not be smaller). */
    async function pack(blob, deflate, signal, progress) {
      let crc = 0, read = 0;
      const tap = new TransformStream({ transform(chunk, ctl) {
        if (signal && signal.aborted) { ctl.error(B.fail('abort', 'Stopped')); return; }
        crc = B.crc32(chunk, crc); read += chunk.length; if (progress) progress(read); ctl.enqueue(chunk);
      } });
      let s = blob.stream().pipeThrough(tap);
      if (!deflate) { await s.pipeTo(new WritableStream()); return { crc, packed: null }; }
      s = s.pipeThrough(new CompressionStream('deflate-raw'));
      const packed = await new Response(s).blob();
      return { crc, packed: packed.size < blob.size ? packed : null };
    }
    async function add(o) {
      const name = String(o.name).replace(/^\/+/, '');
      if (o.dir) { record({ name: name.endsWith('/') ? name : name + '/', dir: true, method: 0, crc: 0, size: 0, csize: 0, time: o.time, body: new Uint8Array(0) }); return; }
      if (o.raw) { const r = o.raw; record({ name, method: r.method, crc: r.crc, size: r.size, csize: r.csize, time: o.time, body: r.blob }); return; }
      const blob = toBlob(o.data), want = o.compress === 'auto' || o.compress == null ? compressible(name) && blob.size > 64 : !!o.compress && blob.size > 0;
      const { crc, packed } = await pack(blob, want, o.signal, o.progress);
      record(packed ? { name, method: 8, crc, size: blob.size, csize: packed.size, time: o.time, body: packed }
        : { name, method: 0, crc, size: blob.size, csize: blob.size, time: o.time, body: blob });
    }
    function finish(comment = '') {
      const note = enc.encode(comment).subarray(0, 65535), cdSize = central.reduce((n, x) => n + x.length, 0), tail = [];
      const z64 = count > 0xffff || offset >= MAX32 || cdSize >= MAX32;
      if (z64) {
        const r = new Uint8Array(56 + 20), v = new DataView(r.buffer);
        v.setUint32(0, 0x06064b50, true); v.setBigUint64(4, 44n, true); v.setUint16(12, (3 << 8) | 45, true); v.setUint16(14, 45, true);
        v.setBigUint64(24, BigInt(count), true); v.setBigUint64(32, BigInt(count), true); v.setBigUint64(40, BigInt(cdSize), true); v.setBigUint64(48, BigInt(offset), true);
        v.setUint32(56, 0x07064b50, true); v.setBigUint64(64, BigInt(offset + cdSize), true); v.setUint32(72, 1, true);
        tail.push(r);
      }
      const e = new Uint8Array(22 + note.length), d = new DataView(e.buffer);
      d.setUint32(0, 0x06054b50, true); d.setUint16(8, Math.min(count, 0xffff), true); d.setUint16(10, Math.min(count, 0xffff), true);
      d.setUint32(12, Math.min(cdSize, MAX32), true); d.setUint32(16, Math.min(offset, MAX32), true); d.setUint16(20, note.length, true); e.set(note, 22);
      tail.push(e);
      return new Blob([...parts, ...central, ...tail], { type: 'application/zip' });
    }
    return { add, finish, get count() { return count; }, get bytes() { return offset; } };
  }
  return { create, compressible };
});
