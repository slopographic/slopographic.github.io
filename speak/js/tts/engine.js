/* Slop Speak: the page's side of the voice model. The model is installed by the site's one installer (SlopAIManager,
 * aitools/models.js: only after the person agreed, every file checked against its SHA-256) and read from it once; it then
 * runs in workers (js/tts/worker.js): one on a phone, two or three on a computer, each speaking the next phrase, so a long
 * text is made in a fraction of the time one would take. Classic script after js/tts/models.js: SlopSpeak.engine.
 *   support()              '' when this browser can run the model, else the key of the reason (speak.err.*)
 *   status()               'installed' | 'update' | 'needs-download' | 'unknown'
 *   install(onProgress, signal), remove()
 *   synth(pieces, { voice, speed, onProgress(done, total), signal }) → { samples: Float32Array, rate, marks: [{ start, end }] }
 *                          pieces: [{ text, pause }] (core/sentences.js); marks: each piece's place in the audio (seconds)
 *   coverage(text, voice)  → { words, known }
 *   reset()                stops the workers (a cancel; the next synth starts them again) */
(function (g) {
  'use strict';
  const R = (g.SlopSpeak = g.SlopSpeak || {});
  const M = () => g.SlopSpeakModels, AI = () => g.SlopAIManager;
  const PAUSE = { para: 0.6, line: 0.3, '': 0.08 };
  const WORKER = new URL('worker.js', (document.currentScript && document.currentScript.src) || g.location.href).href;
  let blobs = null, pool = [], seq = 0;

  function ios() { const ua = navigator.userAgent || ''; return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); }
  function support() {
    if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return 'speak.err.no_wasm';
    if (!g.indexedDB || !AI()) return 'speak.err.no_storage';
    if (!(g.crypto && g.crypto.subtle)) return 'speak.err.no_https';
    const MEM = g.SlopCutoutMemory;
    if (MEM && MEM.tooOldForEngine({ ios: ios(), ua: navigator.userAgent, modern: MEM.modernEngine() })) return 'speak.err.old_ios';
    return '';
  }
  const status = () => AI().status(M().ID);
  const install = (onProgress, signal) => AI().install(M().ID, onProgress, { signal });
  async function remove() { reset(); blobs = null; await AI().remove(M().ID); }

  /** How many workers: one on a phone or with little memory, else half the cores, at most three. */
  function size() {
    const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 2;
    if (/Android|iPhone|iPad|Mobile/.test(navigator.userAgent || '') || ios() || mem < 4) return 1;
    return Math.max(1, Math.min(mem >= 8 ? 3 : 2, Math.floor(cores / 2)));
  }
  function call(w, type, data, transfer) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      w.wait.set(id, { resolve, reject });
      w.worker.postMessage({ id, type, data }, transfer || []);
    });
  }
  function spawn() {
    const w = { worker: new Worker(WORKER), wait: new Map(), ready: null };
    w.worker.onmessage = (e) => {
      const m = e.data || {}, p = w.wait.get(m.id);
      if (!p) return;
      w.wait.delete(m.id);
      if (m.type === 'done') p.resolve(m.data); else p.reject(new Error(m.message));
    };
    w.worker.onerror = (e) => { for (const p of w.wait.values()) p.reject(new Error(e.message || 'The voice model stopped')); w.wait.clear(); };
    w.ready = call(w, 'load', { files: blobs });
    return w;
  }
  /** The model's files (once per page, checked by the installer) and the workers, loaded. */
  async function start(n) {
    if (!blobs) {
      const files = await AI().readAll(M().ID);
      blobs = {};
      for (const k of Object.keys(files)) blobs[k] = new Blob([files[k]]);
    }
    while (pool.length < n) pool.push(spawn());
    await Promise.all(pool.slice(0, n).map((w) => w.ready));
    return pool.slice(0, n);
  }
  function reset() { for (const w of pool) { w.worker.terminate(); for (const p of w.wait.values()) p.reject(Object.assign(new Error('cancelled'), { name: 'AbortError' })); } pool = []; }   // i18n-ignore: the error name

  async function synth(pieces, o) {
    o = o || {};
    const list = (pieces || []).filter((p) => p && /[\p{L}\p{N}]/u.test(p.text || ''));
    if (!list.length) throw new Error('nothing');
    const abort = () => reset();
    if (o.signal) { if (o.signal.aborted) throw Object.assign(new Error('cancelled'), { name: 'AbortError' }); o.signal.addEventListener('abort', abort, { once: true }); }   // i18n-ignore: the error name
    try {
      const workers = await start(Math.min(size(), list.length)), out = new Array(list.length);
      let next = 0, done = 0;
      if (o.onProgress) o.onProgress(0, list.length);
      await Promise.all(workers.map(async (w) => {
        while (next < list.length) {
          const i = next++;
          out[i] = (await call(w, 'speak', { text: list[i].text, voice: o.voice || M().DEFAULT_VOICE, speed: o.speed || 1 })).samples;
          done++;
          if (o.onProgress) o.onProgress(done, list.length);
        }
      }));
      return join(out, list);
    } finally { if (o.signal) o.signal.removeEventListener('abort', abort); }
  }
  /** The phrases one after another, with a short pause between them (longer after a line, longest after a paragraph). */
  function join(parts, list) {
    const rate = M().RATE, gaps = list.map((p, i) => (i === list.length - 1 ? 0 : Math.round((PAUSE[p.pause || ''] || 0) * rate)));
    const total = parts.reduce((n, p, i) => n + p.length + gaps[i], 0), samples = new Float32Array(total), marks = [];
    let at = 0;
    parts.forEach((p, i) => { samples.set(p, at); marks.push({ start: at / rate, end: (at + p.length) / rate }); at += p.length + gaps[i]; });
    return { samples, rate, marks, pieces: list };
  }
  async function coverage(text, voice) { const [w] = await start(1); return call(w, 'coverage', { text, voice: voice || M().DEFAULT_VOICE }); }

  R.engine = { support, status, install, remove, synth, coverage, reset, size, join };
})(window);
