/* Slop Compress: the PNG worker. Colour quantisation and the PNG writer run here, away from the page, so the page stays
 * smooth while a big picture is made smaller. The same code runs in the page when a worker cannot start (engine/codecs.js
 * calls run() itself). Messages:
 *   in  { id, op: 'png', rgba (ArrayBuffer), w, h, png: 'lossy' | 'lossless', colours, dither (0–100) }
 *   in  { id, op: 'fit', rgba, w, h, png, dither, target (bytes) }   the most colours that fit the target
 *   out { id, ok: true, bytes (ArrayBuffer), colours, fits } | { id, ok: false, error }
 * A picture that already has no more colours than asked is written losslessly (the same pixels, as a palette).
 * Classic worker script (importScripts); also loaded in the page, where it only sets SlopCompress.work. */
(function (g) {
  'use strict';
  const inWorker = typeof g.importScripts === 'function' && typeof g.document === 'undefined';
  if (inWorker) g.importScripts('../core/png.js', '../core/quant.js', '../core/size.js');
  const S = g.SlopCompress;

  async function lossy(rgba, w, h, colours, dither, hist) {
    const q = S.quant.quantise(rgba, w, h, { colours, dither: dither / 100, hist });
    return S.png.encodeIndexed(q.idx, q.palette, w, h);
  }
  async function png(m, rgba) {
    const info = S.png.analyse(rgba);
    if (m.png === 'lossless' || info.colours <= m.colours) return { bytes: await S.png.encode(rgba, m.w, m.h), colours: Math.min(info.colours, 256), fits: true };
    return { bytes: await lossy(rgba, m.w, m.h, m.colours, m.dither, null), colours: m.colours, fits: true };
  }
  /** The most colours (2–256) whose file fits the target; lossless when that already fits or is asked for. */
  async function fit(m, rgba) {
    const info = S.png.analyse(rgba);
    if (m.png === 'lossless' || info.colours <= 256) {
      const exact = await S.png.encode(rgba, m.w, m.h);
      if (m.png === 'lossless' || exact.length <= m.target) return { bytes: exact, colours: Math.min(info.colours, 256), fits: exact.length <= m.target };
    }
    const hist = S.quant.histogram(rgba);
    const r = await S.size.search(async (n) => { const b = await lossy(rgba, m.w, m.h, n, m.dither, hist); return { size: b.length, bytes: b, n }; }, m.target, { lo: 2, hi: 256, steps: 7 });
    return { bytes: r.out.bytes, colours: r.out.n, fits: r.fits };
  }
  async function run(m) {
    const rgba = new Uint8Array(m.rgba);
    if (m.op === 'png') return png(m, rgba);
    if (m.op === 'fit') return fit(m, rgba);
    throw new Error('Unknown work: ' + m.op);
  }
  S.work = run;

  if (inWorker) {
    g.onmessage = async (e) => {
      const m = e.data;
      try {
        const r = await run(m), buf = r.bytes.buffer.byteLength === r.bytes.length ? r.bytes.buffer : r.bytes.slice().buffer;
        g.postMessage({ id: m.id, ok: true, bytes: buf, colours: r.colours, fits: r.fits }, [buf]);
      } catch (err) {
        g.postMessage({ id: m.id, ok: false, error: (err && err.message) || String(err) });
      }
    };
  }
})(typeof self !== 'undefined' ? self : globalThis);
