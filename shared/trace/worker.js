/* SlopTrace off the main thread. One file with two roles: loaded by a page (a <script> after the other parts, so the
 * service worker caches it with them), it is the client, SlopTrace.worker(); started as a Worker, it loads the parts next
 * to it and traces. The picture is sent once per worker and kept there, so a new setting sends only the options. A run
 * asked for while one is going stops that one (the worker is ended and a new one started), so dragging a slider never
 * waits for an old trace. Where a worker cannot start, the same work runs on the page.
 *   const tr = SlopTrace.worker();
 *   tr.run(img, opts, onProgress?) → Promise<result>   img: an ImageData or { data, width, height } (SlopTrace.run)
 *     rejects with an Error whose .cancelled is true when a newer run or cancel() replaced it
 *   tr.cancel()   stops the run going, if any;   tr.close()   ends the worker
 * Messages: { type: 'image', img } then { type: 'run', id, opts } → { id, type: 'progress' | 'done' | 'error', … }. */
(function (g) {
  'use strict';
  const PARTS = ['bitmap.js', 'paths.js', 'polygon.js', 'curve.js', 'quantize.js', 'svg.js', 'trace.js'];
  if (typeof g.importScripts === 'function' && typeof g.document === 'undefined') {
    g.importScripts(...PARTS);
    let picture = null;
    g.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'image') { picture = m.img; return; }
      if (m.type !== 'run') return;
      try {
        if (!picture) throw new Error('No picture to trace');
        const result = g.SlopTrace.run(picture, m.opts, (p) => g.postMessage({ id: m.id, type: 'progress', progress: p }));
        g.postMessage({ id: m.id, type: 'done', result });
      } catch (err) { g.postMessage({ id: m.id, type: 'error', message: String((err && err.message) || err) }); }
    };
    return;
  }
  const SRC = (g.document && g.document.currentScript && g.document.currentScript.src) || '';
  const T = (g.SlopTrace = g.SlopTrace || {});
  const cancelled = () => Object.assign(new Error('cancelled'), { cancelled: true });

  T.worker = function () {
    let w = null, has = null, seq = 0, job = null, broken = !SRC || typeof g.Worker !== 'function';
    function start() {
      if (w || broken) return w;
      try { w = new g.Worker(SRC); } catch (e) { broken = true; return null; }
      has = null;
      w.onmessage = (e) => {
        const m = e.data || {};
        if (!job || m.id !== job.id) return;
        if (m.type === 'progress') { if (job.onProgress) job.onProgress(m.progress); return; }
        const j = job;
        job = null;
        if (m.type === 'done') j.resolve(m.result); else j.reject(new Error(m.message));
      };
      w.onerror = (e) => {   // the worker could not load (a file blocked, an old browser): the page traces from now on
        if (e && e.preventDefault) e.preventDefault();
        broken = true;
        const j = job;
        stop();
        if (j) local(j);
      };
      return w;
    }
    function stop() { if (w) { w.terminate(); w = null; has = null; } }
    function local(j) {
      job = j;
      setTimeout(() => {
        if (job !== j) return;
        try { const r = T.run(j.img, j.opts, j.onProgress); job = null; j.resolve(r); } catch (e) { job = null; j.reject(e); }
      }, 0);
    }
    function cancel() {
      if (!job) return;
      const j = job;
      job = null;
      if (w) stop();
      j.reject(cancelled());
    }
    function run(img, opts, onProgress) {
      cancel();
      return new Promise((resolve, reject) => {
        const j = { id: ++seq, img, opts: opts || {}, onProgress, resolve, reject };
        const wk = start();
        if (!wk) { local(j); return; }
        job = j;
        if (has !== img) {
          const data = new Uint8ClampedArray(img.data);   // a copy the worker keeps: the page's picture stays usable
          wk.postMessage({ type: 'image', img: { data, width: img.width, height: img.height } }, [data.buffer]);
          has = img;
        }
        wk.postMessage({ type: 'run', id: j.id, opts: j.opts });
      });
    }
    return { run, cancel, close: () => { cancel(); stop(); } };
  };
})(typeof self !== 'undefined' ? self : this);
