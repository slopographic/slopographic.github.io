/* Slop Unzip's archive engine, in a worker: libarchive built to WebAssembly (vendor/libarchive/libarchive.js and
 * .wasm, made by tools/libarchive/build.sh from tools/libarchive/wrapper.c) for RAR, 7z, XZ, BZIP2, CAB, ISO, CPIO, AR,
 * LHA and the rest. libarchive asks for the archive's bytes as it needs them and this worker reads them from the File
 * with FileReaderSync, so nothing is copied whole and a big archive opens in little memory. Classic worker script.
 * Messages in, each with an id; the answer carries the same id (and ok, or error: { code, message }):
 *   { op: 'list', file, raw, pass }          → { format, filters, entries: [{ i, path, size, time, type, encrypted, link }] }
 *                                             (progress messages { id, progress: n } on the way)
 *   { op: 'open', file, raw, pass }          → { h }   a handle for one pass over the archive
 *   { op: 'next', h }                        → { entry } or { end: true }
 *   { op: 'read', h, max }                   → { chunk } (transferred) or { eof: true }
 *   { op: 'skip', h } { op: 'close', h }     → {}
 * The page side is unzip/js/engine/client.js. */
'use strict';
importScripts('../../../vendor/libarchive/libarchive.js');
const files = [], handles = new Map(), reader = new FileReaderSync();
let nextHandle = 1, M = null;
const ready = self.SlopLibarchive({
  locateFile: (p) => new URL('../../../vendor/libarchive/' + p, self.location.href).href,
  uzRead: (src, pos, len) => { const f = files[src]; return f ? new Uint8Array(reader.readAsArrayBuffer(f.slice(pos, pos + len))) : null; },
}).then((m) => { M = m; return m; });

const TYPES = { 0o100000: 'file', 0o040000: 'dir', 0o120000: 'link' };
/** libarchive's words to the page's error codes (unzip.err.<code>). */
function codeOf(msg, h) {
  const s = String(msg || '');
  if (/passphrase required/i.test(s)) return 'password';
  if (/incorrect passphrase/i.test(s)) return 'badpass';
  if (/encrypt|crypto|decryption/i.test(s)) return 'encrypted';
  if (/unrecognized archive format/i.test(s)) return 'unknown';
  if (/multi-?volume|next volume|span/i.test(s)) return 'split';
  if (/unsupported|not supported|can't handle/i.test(s)) return 'method';
  if (/out of memory|can't allocate|no memory/i.test(s)) return 'memory';
  return 'damaged';
}
function fail(h, fallback) { const message = (h && M.UTF8ToString(M._uz_error(h))) || fallback || 'The archive could not be read'; const e = new Error(message); e.code = codeOf(message); return e; }

function open(file, raw, pass) {
  files.push(file);
  const src = files.length - 1, p = M.stringToNewUTF8(pass || '');
  const h = M._uz_open(src, file.size, raw ? 1 : 0, p);
  M._free(p);
  if (!h) throw Object.assign(new Error('Out of memory'), { code: 'memory' });
  if (M._uz_status(h) < -20) { const e = fail(h); M._uz_close(h); files[src] = null; throw e; }
  const id = nextHandle++;
  handles.set(id, { h, src, buf: 0 });
  return id;
}
function info(h, i) {
  const type = TYPES[M._uz_type(h) & 0o170000] || 'other', t = M._uz_mtime(h), size = M._uz_size(h);
  return { i, path: M.UTF8ToString(M._uz_path(h)), size, time: t >= 0 ? t : null, type, encrypted: !!M._uz_encrypted(h), link: type === 'link' ? M.UTF8ToString(M._uz_link(h)) : '' };
}
function next(x) {
  const r = M._uz_next(x.h);
  if (r === 0) return null;
  if (r < 0) throw fail(x.h);
  x.i = (x.i == null ? -1 : x.i) + 1;
  return info(x.h, x.i);
}
function close(id) {
  const x = handles.get(id);
  if (!x) return;
  if (x.buf) M._free(x.buf);
  M._uz_close(x.h);
  files[x.src] = null;
  handles.delete(id);
}
function format(x) {
  const filters = [];
  for (let k = 0, n = M._uz_filter_count(x.h); k < n; k++) { const f = M.UTF8ToString(M._uz_filter(x.h, k)); if (f && f !== 'none') filters.push(f); }
  return { format: M.UTF8ToString(M._uz_format(x.h)), filters };
}

const ops = {
  list(m, post) {
    const id = open(m.file, m.raw, m.pass), x = handles.get(id), entries = [];
    try {
      for (let e; (e = next(x));) {
        entries.push(e);   // a compressed single file (.xz) has no size until it is unpacked: -1
        if (M._uz_skip(x.h) < -20) throw fail(x.h);
        if (entries.length % 500 === 0) post({ id: m.id, progress: entries.length });
      }
      return Object.assign(format(x), { entries });
    } finally { close(id); }
  },
  open(m) { const h = open(m.file, m.raw, m.pass); return { h }; },
  next(m) { const x = handles.get(m.h); const e = x && next(x); return e ? { entry: e, format: format(x).format } : { end: true }; },
  read(m) {
    const x = handles.get(m.h), max = Math.min(m.max || 1 << 20, 1 << 22);
    if (!x) return { eof: true };
    if (!x.buf || x.cap < max) { if (x.buf) M._free(x.buf); x.buf = M._malloc(max); x.cap = max; }
    const n = M._uz_read(x.h, x.buf, max);
    if (n < 0) throw fail(x.h);
    if (n === 0) return { eof: true };
    return { chunk: M.HEAPU8.slice(x.buf, x.buf + n) };
  },
  skip(m) { const x = handles.get(m.h); if (x && M._uz_skip(x.h) < -20) throw fail(x.h); return {}; },
  close(m) { close(m.h); return {}; },
  version() { return { version: M.UTF8ToString(M._uz_version()) }; },
};

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    await ready;
    const out = ops[m.op](m, (msg) => self.postMessage(msg));
    self.postMessage(Object.assign({ id: m.id, ok: true }, out), out && out.chunk ? [out.chunk.buffer] : []);
  } catch (e) {
    self.postMessage({ id: m.id, ok: false, error: { code: e.code || 'damaged', message: e.message || String(e) } });
  }
};
