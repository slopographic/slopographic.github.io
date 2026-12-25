/* Slop Stems: the page's side of the worker (engine/worker.js). One worker at a time; it keeps the song, so the page hands
 * it over once (a copy: the page keeps playing its own). cancel() ends the worker at once (a job in the middle of a long
 * loop cannot be asked to stop): every waiting job rejects with an AbortError, and the next job starts a new worker and
 * hands it the song again (and the model, which the caller loads again). Classic script: SlopStems.engine.
 *   setSong(left, right, rate)        the song the next jobs work on
 *   analyse() → { tempo, key, sameness }
 *   karaoke(opts, progress) → { vocals: [l, r], instrumental: [l, r] }
 *   load(files, gpu) → { backend }; loaded() → true while this worker holds the model
 *   separate(progress) → { vocals, drums, bass, other, backend }
 *   encode(channels, rate, o, progress) → Uint8Array      o: { format, kbps, gain }; the channels are copied
 *   cancel(), busy() */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  const URL_ = new URL('worker.js', document.currentScript ? document.currentScript.src : g.location.href).href;
  let worker = null, seq = 0, song = null, sent = false, hasModel = false;
  const pending = new Map();
  const aborted = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' });   // i18n-ignore: the error's name; a cancel shows nothing

  function w() {
    if (worker) return worker;
    worker = new Worker(URL_);
    sent = false; hasModel = false;
    worker.onmessage = (e) => {
      const { id, type, data, message } = e.data || {}, p = pending.get(id);
      if (!p) return;
      if (type === 'progress') { if (p.progress) p.progress(data); return; }
      pending.delete(id);
      if (type === 'done') p.resolve(data); else p.reject(new Error(message || 'The worker failed'));
    };
    worker.onerror = (e) => {
      e.preventDefault();
      fail(new Error((e && e.message) || 'The worker stopped'));
    };
    return worker;
  }
  function fail(err) {
    for (const p of pending.values()) p.reject(err);
    pending.clear();
    if (worker) worker.terminate();
    worker = null; sent = false; hasModel = false;
  }
  function call(type, data, progress, transfer) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, progress });
      w().postMessage({ id, type, data }, transfer || []);
    });
  }
  /** Every job but encode needs the song in the worker first. */
  async function withSong(type, data, progress) {
    if (!song) throw new Error('Open a song first');
    if (!sent || !worker) { w(); sent = true; await call('song', { left: song.left, right: song.right, rate: song.rate }); }
    return call(type, data, progress);
  }

  S.engine = {
    setSong(left, right, rate) { song = { left, right, rate }; sent = false; },
    analyse: () => withSong('analyse', {}),
    karaoke: (opts, progress) => withSong('karaoke', { opts }, progress),
    async load(files, gpu) {
      const r = await call('load', { files, gpu }, null, Object.values(files));
      hasModel = true;
      return r;
    },
    loaded: () => !!worker && hasModel,
    separate: (progress) => withSong('separate', {}, progress),
    encode(channels, rate, o, progress) {
      const copies = channels.map((c) => c.slice());
      return call('encode', Object.assign({ channels: copies, rate }, o), progress, copies.map((c) => c.buffer));
    },
    cancel() { if (pending.size) fail(aborted()); },
    busy: () => pending.size > 0,
  };
})(window);
