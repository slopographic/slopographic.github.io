/* Slop Compress: the encoders. JPEG and WebP (and AVIF where the canvas writes it) are the browser's own canvas
 * encoders, as File convert uses them (convert/js/core/image.js); a type the browser cannot write comes back as PNG
 * there, so the type that comes back is checked. AVIF from a browser whose canvas cannot write it is made with the
 * browser's AV1 video encoder (engine/av1.js, core/avif.js). PNG is written here (core/png.js, core/quant.js) in a
 * worker (engine/worker.js), or in the page when a worker cannot start. Classic script; sets SlopCompress.codecs:
 *   can() -> Promise<{ webp, avif, avifCanvas, av1 }>   what this browser writes (probed once)
 *   canvas(cv, fmt, quality 0–1) -> Promise<Blob>
 *   png(rgba, w, h, opts, signal) -> Promise<{ bytes, colours, fits }>   opts: { op: 'png' | 'fit', png, colours, dither, target }
 *   stop()                                    ends the worker (a cancelled run) */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const HERE = (document.currentScript && document.currentScript.src) || g.location.href;
  const MIME = { jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', png: 'image/png' };
  let probed = null, worker = null, broken = false, seq = 0;
  const pending = new Map();

  function canvasWrites(mime) {
    try { const c = document.createElement('canvas'); c.width = c.height = 2; return c.toDataURL(mime).startsWith('data:' + mime); } catch (e) { return false; }
  }
  function can() {
    if (!probed) probed = (async () => {
      const out = { webp: canvasWrites(MIME.webp), avifCanvas: canvasWrites(MIME.avif), av1: false };
      if (!out.avifCanvas && S.av1) out.av1 = await S.av1.supported().catch(() => false);
      out.avif = out.avifCanvas || out.av1;
      return out;
    })();
    return probed;
  }

  function canvas(cv, fmt, quality) {
    const mime = MIME[fmt];
    return new Promise((res, rej) => cv.toBlob((b) => (b && b.type === mime ? res(b) : rej(new Error(S.t('compress.err.cannot_write', { format: fmt.toUpperCase() })))), mime, quality));
  }

  function start() {
    if (worker || broken) return worker;
    try {
      worker = new Worker(new URL('worker.js', HERE).href);
      worker.onmessage = (e) => {
        const p = pending.get(e.data.id);
        if (!p) return;
        pending.delete(e.data.id);
        if (e.data.ok) p.resolve({ bytes: new Uint8Array(e.data.bytes), colours: e.data.colours, fits: e.data.fits });
        else p.reject(new Error(e.data.error));
      };
      // the worker file could not run (an offline copy without it, a blocked script): the page does the work itself
      worker.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); broken = true; stop(); };
    } catch (e) { broken = true; worker = null; }
    return worker;
  }
  function stop() {
    if (worker) { worker.terminate(); worker = null; }
    const was = [...pending.values()];
    pending.clear();
    was.forEach((p) => p.retry());
  }

  /** PNG bytes from RGBA pixels (a Uint8ClampedArray from getImageData). The worker gets a copy, so the page can do the
   *  work itself when the worker fails part way. */
  function png(rgba, w, h, opts, signal) {
    const msg = Object.assign({ op: 'png', w, h }, opts);
    const local = () => S.work(Object.assign({ rgba: rgba.buffer }, msg));
    if (!start()) return local();
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const abort = () => { if (pending.has(id)) { pending.delete(id); stop(); reject(new DOMException('Stopped', 'AbortError')); } };
      pending.set(id, {
        resolve: (r) => { if (signal) signal.removeEventListener('abort', abort); resolve(r); },
        reject: (e) => { if (signal) signal.removeEventListener('abort', abort); reject(e); },
        retry: () => { if (signal && signal.aborted) return; local().then(resolve, reject); },
      });
      if (signal) signal.addEventListener('abort', abort, { once: true });
      worker.postMessage(Object.assign({ id, rgba: rgba.buffer }, msg));
    });
  }

  S.codecs = { can, canvas, png, stop, MIME, reset: () => { probed = null; } };
})(window);
