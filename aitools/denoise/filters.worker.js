/* Slop AI Tools denoise worker: runs the filters (filters.js) off the page's main thread, so a big photo never freezes
 * the page. Classic worker; the page starts one per run and terminates it to stop.
 * page → { rgba: ArrayBuffer (transferred), w, h, mode, strength }, worker → { rgba: ArrayBuffer (transferred) } or { error }. */
/* global importScripts, SlopAIFilters */
'use strict';
importScripts('filters.js');
self.onmessage = (e) => {
  const d = e.data;
  try {
    const out = SlopAIFilters.denoise(new Uint8ClampedArray(d.rgba), d.w, d.h, { mode: d.mode, strength: d.strength });
    self.postMessage({ rgba: out.buffer }, [out.buffer]);
  } catch (err) { self.postMessage({ error: err.message || String(err) }); }
};
