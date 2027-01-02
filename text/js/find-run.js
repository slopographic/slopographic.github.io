/* Slop Text: find and replace run in a worker, so a regular expression that takes too long ((a+)+$ on a long line) is
 * stopped after a while and the page never freezes. The worker is core/find.js itself (its factory's source in a Blob),
 * so nothing more is downloaded and it works offline. Where a worker cannot start, the same code runs on the page.
 *   TX.findRun.ask({ op, text, query, opts, by, cap, at }, ms?) → Promise of core/find.js run()'s answer, or
 *   { error: 'slow' } when it took longer than ms (default 2.5 s; the worker is then stopped and a new one made).
 * Classic script, after core/find.js. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const WAIT = 2500;
  let worker = null, broken = false, seq = 0;
  const pending = new Map();

  function make() {
    const F = g.SlopText.findFactory;
    const src = `const F = (${F.toString()})();\nonmessage = (e) => { let r; try { r = F.run(e.data); } catch (err) { r = { error: 'other', detail: String((err && err.message) || err) }; } postMessage({ id: e.data.id, r }); };`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    try {
      const w = new Worker(url);
      w.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); clearTimeout(p.timer); p.res(e.data.r); };
      w.onerror = (e) => { e.preventDefault(); stop({ error: 'other', detail: e.message || '' }); broken = true; };
      return w;
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  /** Ends the worker and answers every open question with r. */
  function stop(r) {
    if (worker) worker.terminate();
    worker = null;
    for (const [id, p] of pending) { clearTimeout(p.timer); p.res(r); pending.delete(id); }
  }
  /** The answer on the page itself (no worker): as the worker would give it. */
  function here(msg) {
    try { return g.SlopText.find.run(msg); } catch (e) { return { error: 'other', detail: e.message }; }
  }
  function ask(msg, ms = WAIT) {
    if (!broken && !worker) { try { worker = make(); } catch (e) { broken = true; } }
    if (broken || !worker) return Promise.resolve(here(msg));
    return new Promise((res) => {
      const id = ++seq;
      const timer = setTimeout(() => stop({ error: 'slow' }), ms);
      pending.set(id, { res, timer });
      worker.postMessage(Object.assign({}, msg, { id }));
    });
  }
  TX.findRun = { ask, stop: () => stop({ error: 'cancelled' }), get usesWorker() { return !broken; } };
})(window);
