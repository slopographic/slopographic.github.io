/* Slop Unzip: gzip (.gz, .tgz, .tar.gz). The header gives the original name and time; the bytes are unpacked by the
 * browser's DecompressionStream('gzip') into a Blob (the browser keeps a big one on disk, not in memory), which the page
 * then reads as a TAR when it is one, or shows as the one file it is. UMD factory: needs bytes.js.
 *   isGzip(head)                         the magic number 1f 8b 08
 *   header(head) → { name, time, comment }   name: the file's own name when the header has it (FNAME)
 *   gunzip(blob, { progress(done, total), signal }) → Promise<Blob>   progress counts the compressed bytes read
 *   innerName(archiveName, header) → the name of the unpacked file ("notes.txt.gz" → "notes.txt", "a.tgz" → "a.tar") */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const U = (root.SlopUnzip = root.SlopUnzip || {}); U.gz = factory(U.bytes); }
})(typeof window !== 'undefined' ? window : globalThis, function (B) {
  'use strict';
  const isGzip = (h) => h.length >= 3 && h[0] === 0x1f && h[1] === 0x8b && h[2] === 8;
  function zstr(b, i) { let e = i; while (e < b.length && b[e]) e++; return { text: B.names(b.subarray(i, e), B.isUtf8(b.subarray(i, e)) ? 'utf-8' : 'windows-1252'), end: e + 1 }; }
  function header(h) {
    const flg = h[3], out = { name: '', time: B.u32(h, 4) * 1000 || null, comment: '' };
    let p = 10;
    if (flg & 4) p += 2 + B.u16(h, p);
    if (flg & 8) { const s = zstr(h, p); out.name = s.text.replace(/^.*[/\\]/, ''); p = s.end; }
    if (flg & 16) { const s = zstr(h, p); out.comment = s.text; p = s.end; }
    return out;
  }
  async function gunzip(blob, { progress, signal } = {}) {
    let done = 0;
    const tap = new TransformStream({ transform(chunk, ctl) {
      if (signal && signal.aborted) { ctl.error(B.fail('abort', 'Stopped')); return; }
      done += chunk.length; if (progress) progress(done, blob.size); ctl.enqueue(chunk);
    } });
    const s = blob.stream().pipeThrough(tap).pipeThrough(new DecompressionStream('gzip'));
    try { return await new Response(s).blob(); } catch (e) {
      if (e && e.uz) throw e;
      throw B.fail('damaged', 'The gzip data is damaged: ' + ((e && e.message) || e));
    }
  }
  function innerName(name, h) {
    if (h && h.name) return h.name;
    const n = String(name || 'file');
    if (/\.tgz$/i.test(n)) return n.replace(/\.tgz$/i, '.tar');
    if (/\.gz$/i.test(n)) return n.replace(/\.gz$/i, '');
    return n + '.out';
  }
  return { isGzip, header, gunzip, innerName };
});
