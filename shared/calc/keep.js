/* Slopculator per-viewer storage: a versioned envelope { v:1, data } in localStorage. Every access is wrapped, because
 * storage can be blocked or full (private windows). Classic script. Exposes window.SlopCalcKeep: read(key, fallback), write(key, data). */
(function (g) {
  'use strict';
  const read = (key, fallback) => {
    try {
      const env = JSON.parse(g.localStorage.getItem(key) || 'null');
      // The stored data must have the fallback's shape: a list for a list, an object (the Nodes graph,
      // the Calculator's variables) for an object or null.
      const list = Array.isArray(fallback), data = env && env.v === 1 ? env.data : null;
      if (list ? Array.isArray(data) : !!data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch (e) { /* blocked or corrupt: start empty */ }
    return fallback;
  };
  const write = (key, data) => {
    try { g.localStorage.setItem(key, JSON.stringify({ v: 1, data })); return true; } catch (e) { return false; }
  };
  g.SlopCalcKeep = Object.freeze({ read, write });
})(typeof window !== 'undefined' ? window : globalThis);
