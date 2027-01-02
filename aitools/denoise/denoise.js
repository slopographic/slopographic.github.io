/* Denoise page: a photo in, a filtered copy out. The filters need no model; they run in a worker (filters.worker.js), so
 * the page stays responsive, on a copy reduced to 2048 px on its long side. While they run, Apply is Stop. The before
 * and after slider clips the filtered canvas over the original. */
(function () {
  'use strict';
  const T = window.SlopAITools, F = window.SlopAIFilters, $ = (id) => document.getElementById(id);
  const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);
  const MAX = 2048;
  let src = null, outCanvas = null, worker = null;   // worker: the filter running now
  const WORKER_URL = new URL('filters.worker.js', document.currentScript.src).href;

  /** Draws the image at most MAX px on its long side; returns the RGBA data and size. */
  function load(bitmap) {
    const k = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height)), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bitmap, 0, 0, w, h);
    return { w, h, rgba: g.getImageData(0, 0, w, h).data };
  }
  function paint(canvas, rgba, w, h) {
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  }
  /** The main button: Apply, or Stop while a filter runs. */
  function running(on) { $('run').textContent = on ? t('aitools.denoise.stop') : t('ui.apply'); }
  /** Stops the running filter (nothing changes on the page). */
  function stop() { if (worker) { worker.terminate(); worker = null; running(false); } }
  function finish(rgba, shot, t0) {
    paint($('after'), rgba, shot.w, shot.h);
    outCanvas = $('after');
    $('msg').textContent = t('aitools.denoise.done', { s: ((performance.now() - t0) / 1000).toFixed(1) });
    $('compare').hidden = false; $('dl').disabled = false; $('run').disabled = false;
  }
  function apply() {
    if (!src) return;
    if (worker) { stop(); $('msg').textContent = t('aitools.denoise.stopped'); return; }
    const opts = { mode: $('mode').value, strength: +$('strength').value }, t0 = performance.now(), shot = src;
    $('msg').textContent = t('aitools.denoise.filtering');
    let w = null;
    try { w = new Worker(WORKER_URL); } catch (e) { w = null; }
    if (!w) {   // no workers here: on the page, after one yield so the message shows first
      $('run').disabled = true;
      setTimeout(() => finish(F.denoise(shot.rgba, shot.w, shot.h, opts), shot, t0), 30);
      return;
    }
    worker = w; running(true);
    const copy = shot.rgba.slice();   // the worker takes the copy; the picture stays for the next run
    w.onmessage = (e) => {
      if (worker !== w) return;
      stop();
      if (e.data.error) { $('msg').textContent = t('aitools.denoise.failed', { error: e.data.error }); return; }
      finish(new Uint8ClampedArray(e.data.rgba), shot, t0);
    };
    w.onerror = (e) => { if (worker !== w) return; stop(); $('msg').textContent = t('aitools.denoise.failed', { error: e.message || String(e) }); };
    w.postMessage({ rgba: copy.buffer, w: shot.w, h: shot.h, mode: opts.mode, strength: opts.strength }, [copy.buffer]);
  }
  function pick(f) {
    if (!f || !/^image\//.test(f.type)) { $('msg').textContent = t('aitools.page.choose_image'); return; }
    stop();   // a filter still running was for the last photo
    createImageBitmap(f).then((bmp) => {
      src = load(bmp);
      paint($('before'), src.rgba, src.w, src.h);
      paint($('after'), src.rgba, src.w, src.h);
      $('run').disabled = false; $('msg').textContent = t('aitools.denoise.loaded', { name: f.name, w: src.w, h: src.h });
      $('compare').hidden = false; $('dl').disabled = true;
      applySplit();
    }).catch(() => { $('msg').textContent = t('aitools.page.unreadable'); });
  }
  function applySplit() { $('after').style.clipPath = `inset(0 ${100 - +$('split').value}% 0 0)`; }
  // the one way in (aitools/intake.js): a drop on the box, choose a file, a paste, a launch
  const intake = T.intake('ai-denoise', { accept: { types: ['image/*'], exts: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif'], noun: 'aitools.page.an_image' }, read: (f) => pick(f) });
  $('strength').addEventListener('input', (e) => { $('sv').textContent = e.target.value; });
  $('run').addEventListener('click', apply);
  $('split').addEventListener('input', applySplit);
  $('dl').addEventListener('click', () => { if (outCanvas) outCanvas.toBlob((b) => T.download('denoised.png', b, 'image/png')); });
  T.gate('denoise', () => { $('ui').hidden = false; intake.launch(); });
})();
