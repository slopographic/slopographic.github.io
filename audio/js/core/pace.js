/* Slop Audio: long work that keeps the page alive. The effects and the MP3 encoder run on the page (no worker to load, so
 * they work offline from the first visit) in slices: every few milliseconds they give the browser a turn, report how far
 * they are and stop when the person cancels. Pure; Node-tested with the effects (tests/node/audio-dsp.test.mjs).
 * Classic script: SlopAudio.pace; also a CommonJS module.
 *   pace({ progress, signal, every })  → tick(fraction): await it inside a loop. It resolves at once while the slice lasts
 *                                        (every ms, default 24), else reports progress(0..1) and waits one task; it throws an
 *                                        AbortError when signal is aborted. tick.done() reports 1.
 *   aborted()                          the error a cancelled job throws (name 'AbortError') */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).pace = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  /** The error of a cancelled job: a DOMException where there is one, else an Error with the same name. */
  function aborted() {
    if (typeof DOMException === 'function') return new DOMException('Cancelled', 'AbortError');   // i18n-ignore: for code
    const e = new Error('Cancelled'); e.name = 'AbortError'; return e;   // i18n-ignore: for code
  }
  const turn = () => new Promise((res) => setTimeout(res, 0));
  function pace({ progress = null, signal = null, every = 24 } = {}) {
    let last = now();
    const tick = async (f) => {
      if (signal && signal.aborted) throw aborted();
      if (now() - last < every) return;
      if (progress) progress(Math.max(0, Math.min(1, f || 0)));
      await turn();
      if (signal && signal.aborted) throw aborted();
      last = now();
    };
    tick.done = () => { if (progress) progress(1); };
    return tick;
  }
  return { pace, aborted };
});
