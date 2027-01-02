/* Slop Translate: one translation run over a document's units with any engine. The protected parts are masked
 * (protect.js), the lines are sent in the engine's batches, each answer is unmasked and kept in a cache (a line already
 * translated with the same engine, languages and glossary is not sent again, so translating as you type only sends the
 * lines that changed), and progress is reported as it goes. Pure (the engine is given), Node-tested
 * (tests/node/translate-core.test.mjs). Classic script: SlopTranslate.run; also a CommonJS module.
 *   createCache(max)  a small LRU: get(key), set(key, value), size, clear()
 *   run(model, { engine, from, to, glossary, cache, signal, onUnit(u, out, info), onProgress(done, total) })
 *       → Promise<{ outs, flags (unit index → marks the engine dropped), done, total, lost, cached, stopped }>
 *       engine: { id, batch (lines per request, default 1), translate(texts, { from, to, signal }) → Promise<string[]> }
 *   LONG: a line longer than this is cut at sentence ends and sent in pieces (joined with a space) */
(function (root, factory) {
  const P = typeof module === 'object' && module.exports ? require('./protect.js') : (root.SlopTranslate || {}).protect;
  const api = factory(P);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).run = api;
})(typeof window !== 'undefined' ? window : globalThis, function (P) {
  'use strict';
  const LONG = 1500;
  function createCache(max = 4000) {
    const m = new Map();
    return {
      get(k) { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
      set(k, v) { m.delete(k); m.set(k, v); if (m.size > max) m.delete(m.keys().next().value); },
      get size() { return m.size; },
      clear() { m.clear(); },
    };
  }
  /** A long line cut at sentence ends into pieces of at most about LONG characters. */
  function pieces(s) {
    if (s.length <= LONG) return [s];
    const parts = s.match(/[^.!?。！？]+(?:[.!?。！？]+["'”’)\]]*\s*|$)/g) || [s];
    const out = [];
    let cur = '';
    for (const p of parts) {
      if (cur && (cur + p).length > LONG) { out.push(cur.trim()); cur = ''; }
      cur += p;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  const aborted = () => Object.assign(new Error('Stopped'), { name: 'AbortError' });   // i18n-ignore: an error name
  async function run(model, o) {
    const { engine, from = '', to, glossary = [], cache = null, signal = null, onUnit = null, onProgress = null } = o;
    const units = model.units.filter((u) => !u.skip);
    const outs = new Array(model.units.length).fill(null), flags = {};
    const gkey = glossary.map((g) => g.from + '=' + (g.to || '')).join('|');
    const key = (s) => `${engine.id}|${from}>${to}|${gkey}|${s}`;
    let done = 0, lost = 0, cached = 0;
    const total = units.length;
    // every piece to send: { u, k (its place in the unit), masked, slots }
    const jobs = [];
    const plan = units.map((u) => {
      const parts = pieces(u.body).map((text, k) => { const m = P.mask(text, glossary); return { u, k, masked: m.text, slots: m.slots, text }; });
      return { u, parts, outs: new Array(parts.length).fill(null), left: parts.length, lost: 0 };
    });
    const finish = (p) => {
      const out = p.outs.join(' ');
      outs[p.u.i] = out;
      if (p.lost) flags[p.u.i] = p.lost;
      done++;
      if (onUnit) onUnit(p.u, out, { done, total, lost: p.lost });
      if (onProgress) onProgress(done, total);
    };
    const settle = (p, part, text) => {
      const r = P.unmask(text, part.slots);
      lost += r.lost; p.lost += r.lost;
      p.outs[part.k] = r.text;
      if (--p.left === 0) finish(p);
    };
    for (const p of plan) for (const part of p.parts) {
      if (P.onlyMarks(part.masked)) { settle(p, part, part.masked); continue; }
      const hit = cache ? cache.get(key(part.masked)) : undefined;
      if (hit !== undefined) { cached++; settle(p, part, hit); continue; }
      jobs.push({ p, part });
    }
    const size = Math.max(1, engine.batch || 1);
    for (let i = 0; i < jobs.length; i += size) {
      if (signal && signal.aborted) return { outs, flags, done, total, lost, cached, stopped: true };
      const group = jobs.slice(i, i + size);
      let got;
      try { got = await engine.translate(group.map((j) => j.part.masked), { from, to, signal }); }
      catch (e) { if (signal && signal.aborted) return { outs, flags, done, total, lost, cached, stopped: true }; throw e; }
      if (signal && signal.aborted) return { outs, flags, done, total, lost, cached, stopped: true };
      group.forEach((j, n) => {
        const text = got && got[n] != null ? String(got[n]) : j.part.masked;
        if (cache && got && got[n] != null) cache.set(key(j.part.masked), text);
        settle(j.p, j.part, text);
      });
    }
    return { outs, flags, done, total, lost, cached, stopped: false };
  }
  return { run, createCache, pieces, LONG, aborted };
});
