/* Slop Unzip: the page's side of the archive engine (unzip/js/engine/worker.js, libarchive in WebAssembly). One worker,
 * started the first time an archive needs it (a RAR, a 7z, an XZ...). Each entry's bytes come as a ReadableStream that
 * asks the worker for the next megabyte only when the reader wants it, so a slow save never piles data up in memory.
 * Classic script; sets window.SlopUnzip.engine.
 *   list(file, { raw, pass, progress(n) }) → { format, filters, entries }
 *   stream(file, i, { raw, pass }) → Promise<ReadableStream>    entry i's bytes (one pass from the start: a solid 7z or
 *                                                                RAR unpacks what comes before it)
 *   each(file, wanted: Set<i>, fn(entry, stream) → Promise, { raw, pass, signal })   one pass, wanted entries in order;
 *                                                                fn reads the stream to its end before the next one
 *   warm()           loads the worker and its WebAssembly now (the page calls it when idle, so it is cached for offline)
 *   available()      the browser has workers and WebAssembly */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {});
  let worker = null, seq = 0, broken = null;
  const waiting = new Map();
  const available = () => typeof g.Worker === 'function' && typeof g.WebAssembly === 'object';
  function start() {
    if (worker) return worker;
    if (broken) throw broken;
    worker = new g.Worker(new URL('js/engine/worker.js', g.document.baseURI));
    worker.onmessage = (ev) => {
      const m = ev.data, w = waiting.get(m.id);
      if (!w) return;
      if (m.progress != null) { if (w.progress) w.progress(m.progress); return; }
      waiting.delete(m.id);
      if (m.ok) w.res(m); else w.rej(Object.assign(new Error(m.error.message), { code: m.error.code, uz: true }));
    };
    worker.onerror = (e) => {
      broken = Object.assign(new Error((e && e.message) || 'The archive engine did not start'), { code: 'engine', uz: true });
      for (const w of waiting.values()) w.rej(broken);
      waiting.clear(); worker = null;
    };
    return worker;
  }
  function ask(msg, progress) {
    return new Promise((res, rej) => {
      const id = ++seq;
      try { start(); } catch (e) { rej(e); return; }
      waiting.set(id, { res, rej, progress });
      worker.postMessage(Object.assign({ id }, msg));
    });
  }
  async function list(file, { raw = false, pass = '', progress } = {}) {
    const r = await ask({ op: 'list', file, raw, pass }, progress);
    return { format: r.format, filters: r.filters, entries: r.entries };
  }
  /** A stream over the current entry of handle h: each pull asks for the next piece; cancel closes the handle. */
  function body(h, done) {
    return new ReadableStream({
      async pull(ctl) {
        try {
          const r = await ask({ op: 'read', h, max: 1 << 20 });
          if (r.eof) { ctl.close(); if (done) done(); } else ctl.enqueue(r.chunk);
        } catch (e) { ctl.error(e); if (done) done(e); }
      },
      cancel() { if (done) done(); },
    }, { highWaterMark: 2 });
  }
  async function stream(file, i, { raw = false, pass = '' } = {}) {
    const { h } = await ask({ op: 'open', file, raw, pass });
    try {
      for (;;) {
        const r = await ask({ op: 'next', h });
        if (r.end) throw Object.assign(new Error('No entry ' + i), { code: 'damaged', uz: true });
        if (r.entry.i === i) return body(h, () => ask({ op: 'close', h }).catch(() => null));
        await ask({ op: 'skip', h });
      }
    } catch (e) { ask({ op: 'close', h }).catch(() => null); throw e; }
  }
  async function each(file, wanted, fn, { raw = false, pass = '', signal } = {}) {
    const { h } = await ask({ op: 'open', file, raw, pass });
    try {
      let left = wanted.size;
      while (left > 0) {
        if (signal && signal.aborted) throw Object.assign(new Error('Stopped'), { code: 'abort', uz: true });
        const r = await ask({ op: 'next', h });
        if (r.end) break;
        if (!wanted.has(r.entry.i)) { await ask({ op: 'skip', h }); continue; }
        left--;
        await fn(r.entry, body(h, null));
      }
    } finally { ask({ op: 'close', h }).catch(() => null); }
  }
  function warm() { if (!available()) return Promise.resolve(null); return ask({ op: 'version' }).then((r) => r.version, () => null); }
  U.engine = { list, stream, each, warm, available };
})(window);
