/* Slop Unzip: one archive, whatever its format. open(file) reads its first bytes (core/detect.js) and lists it with the
 * reader that fits: ZIP, TAR and gzip in JavaScript (core/zip-read.js, tar.js, gz.js), the rest with the engine
 * (engine/client.js: RAR, 7z, XZ, BZIP2, CAB, ISO...). A ZIP whose entries use a method the browser cannot unpack (bzip2,
 * LZMA, XZ inside a ZIP) is read by the engine too. Every reader gives the same entries, so the page never asks which.
 * Classic script; sets window.SlopUnzip.archive.
 *   open(file, { encoding, progress(fraction | null), signal }) → archive
 *     archive: { name, size, file, id, label, reader, entries, comment, guessed, pass, read(entry) → Promise<ReadableStream>,
 *                each(entries, fn(entry, stream), { signal }), raw(entry) → the compressed bytes for a copy, or null }
 *     entry: { i, name, dir, link, linkName, size (-1: not known before unpacking), csize, time, encrypted, method }
 *   blob(archive, entry, type) → Promise<Blob>   the entry's bytes in one Blob
 *   Errors carry a code (unzip.err.<code>): notzip, split, damaged, method, aes, password, badpass, encrypted, unknown,
 *   zstd, dmg, crc, engine, sparse, abort. */
(function (g) {
  'use strict';
  const U = g.SlopUnzip, B = U.bytes;
  const SINGLE = { xz: /\.xz$/i, bz2: /\.(bz2|bzip2)$/i, lzma: /\.lzma$/i, lzip: /\.lz$/i, z: /\.z$/i };
  const fail = (code, msg) => B.fail(code, msg);

  function base(file, id, reader, extra) {
    return Object.assign({ name: file.name || 'archive', size: file.size, file, id, label: U.detect.LABELS[id] || id, reader, comment: '', guessed: false, pass: '' }, extra);
  }
  /** Reads entries one after another (the JavaScript readers can jump to any entry). */
  async function eachOne(a, list, fn, signal) {
    for (const e of list) {
      if (signal && signal.aborted) throw fail('abort', 'Stopped');
      await fn(e, await a.read(e));
    }
  }

  async function asZip(file, encoding) {
    const r = await U.zip.list(file, { encoding });
    const odd = r.entries.some((e) => !e.dir && !e.aes && e.method !== 0 && e.method !== 8);
    if (odd && U.engine.available()) return asEngine(file, 'zip', false);
    const entries = r.entries.map((e, i) => ({ i, name: e.name, dir: e.dir, link: e.link, linkName: '', size: e.size, csize: e.csize, time: e.time,
      encrypted: e.encrypted, method: e.methodName, aes: !!e.aes, z: e }));
    const a = base(file, 'zip', 'zip', { entries, comment: r.comment, guessed: r.guessed, zip64: r.zip64 });
    a.read = (e) => U.zip.open(file, e.z, { password: a.pass, crypt: U.zipCrypt, aes: U.zipAes });
    a.each = (list, fn, o = {}) => eachOne(a, list, fn, o.signal);
    a.raw = async (e) => {
      if (e.dir || e.encrypted || (e.z.method !== 0 && e.z.method !== 8)) return null;
      const h = await B.at(file, e.z.offset, 30), start = e.z.offset + 30 + B.u16(h, 26) + B.u16(h, 28);
      return { method: e.z.method, crc: e.z.crc, size: e.z.size, csize: e.z.csize, blob: file.slice(start, start + e.z.csize) };
    };
    return a;
  }
  async function asTar(blob, file, id, encoding) {
    const r = await U.tar.list(blob, { encoding });
    const entries = r.entries.map((e, i) => ({ i, name: e.name, dir: e.dir, link: e.link, linkName: e.linkName, size: e.size, csize: e.size, time: e.time, encrypted: false, method: '', t: e }));
    const a = base(file, id, 'tar', { entries, guessed: r.guessed, inner: blob });
    a.read = async (e) => U.tar.open(blob, e.t, r.entries);
    a.each = (list, fn, o = {}) => eachOne(a, list, fn, o.signal);
    a.raw = async () => null;
    return a;
  }
  async function asGzip(file, head, progress, signal) {
    const h = U.gz.header(head), inner = await U.gz.gunzip(file, { signal, progress: (done, total) => progress && progress(total ? done / total : null) });
    const ih = await B.at(inner, 0, 1024);
    if (U.tar.isTar(ih)) return asTar(inner, file, 'tgz');
    const e = { i: 0, name: U.gz.innerName(file.name, h), dir: false, link: false, linkName: '', size: inner.size, csize: file.size, time: h.time, encrypted: false, method: 'Deflate' };
    const a = base(file, 'gzip', 'gzip', { entries: [e], comment: h.comment || '', inner });
    a.read = async () => inner.stream();
    a.each = (list, fn, o = {}) => eachOne(a, list, fn, o.signal);
    a.raw = async () => null;
    return a;
  }
  async function asEngine(file, id, raw, progress) {
    if (!U.engine.available()) throw fail('engine', 'No workers or WebAssembly here');
    const r = await U.engine.list(file, { raw, progress: progress ? () => progress(null) : null });
    if (r.format === 'raw' && !r.filters.length) throw fail('unknown', 'Not an archive');
    let entries = r.entries.filter((e) => e.type !== 'other').map((e) => ({ i: e.i, name: e.path, dir: e.type === 'dir', link: e.type === 'link', linkName: e.link,
      size: e.type === 'dir' ? 0 : e.size, csize: -1, time: e.time, encrypted: e.encrypted, method: '' }));
    if (r.format === 'raw' && entries.length === 1) {
      const re = SINGLE[id] || /\.[^.]+$/;
      entries[0].name = re.test(file.name) ? file.name.replace(re, '') : file.name + '.out';
      entries[0].time = file.lastModified || null;
    }
    const tarLike = /tar/i.test(r.format), f = r.filters[0];
    const label = tarLike && f ? 'TAR.' + (f === 'bzip2' ? 'BZ2' : f.toUpperCase()) : U.detect.LABELS[id] || r.format;
    const a = base(file, id, 'engine', { entries, label, engineFormat: r.format });
    if (id === 'zip') a.label = 'ZIP';
    a.read = (e) => U.engine.stream(file, e.i, { raw, pass: a.pass });
    a.each = (list, fn, o = {}) => U.engine.each(file, new Set(list.map((e) => e.i)), (info, s) => fn(list.find((x) => x.i === info.i), s), { raw, pass: a.pass, signal: o.signal });
    a.raw = async () => null;
    return a;
  }

  async function open(file, { encoding = 'auto', progress, signal } = {}) {
    if (!file || !file.size) throw fail('empty', 'An empty file');
    const head = await B.at(file, 0, 65536), s = U.detect.sniff(head, file.name);
    if (s.reader === 'zip') return asZip(file, encoding);
    if (s.reader === 'gzip') return asGzip(file, head, progress, signal);
    if (s.reader === 'tar') return asTar(file, file, 'tar', encoding);
    if (s.reader === 'engine') return asEngine(file, s.id, !!SINGLE[s.id], progress);
    if (s.reader === 'none') throw fail(s.id === 'zst' ? 'zstd' : s.id === 'split' ? 'split' : s.id === 'dmg' ? 'dmg' : 'unknown', s.label);
    try { return await asZip(file, encoding); } catch (e) { if (e.code !== 'notzip') throw e; }   // bytes before a ZIP, any name
    if (!U.engine.available()) throw fail('unknown', 'Not an archive');
    return asEngine(file, 'unknown', false, progress);
  }
  async function blob(a, e, type) {
    const b = await new Response(await a.read(e)).blob();
    return type && b.type !== type ? new Blob([b], { type }) : b;
  }
  U.archive = { open, blob };
})(window);
