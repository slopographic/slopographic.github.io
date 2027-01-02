/* Slop Stems: the jobs on a song, through the worker (engine/engine.js): the tempo and key (once per song), the instant
 * karaoke (again when its settings change) and the AI split (the model fetched once through Get more, then loaded into
 * the worker, then the song separated). One job at a time shows in the view's progress bar with what it is doing; Cancel
 * (the panel's foot, Escape) ends it and leaves the song as it was. Each split ends as stems for the mixer:
 * [{ id, buffer }] (AudioBuffers, so the player plays them and the export reads them).
 *   analyse() → { tempo, key, sameness }
 *   karaoke(opts) → stems (vocals, instrumental)
 *   ai() → { stems (vocals, drums, bass, other), backend } or null when the person closed Get more
 *   job() → { kind, progress } | null;  cancel();  on(fn) → off (fn() whenever the job or its progress changes)
 * Classic script: SlopStems.split. */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const $ = (id) => document.getElementById(id);
  let current = null, gpu = true;
  const fns = new Set();
  const tell = () => fns.forEach((f) => f(current));

  function show() {
    const box = $('st-progress');
    if (!box) return;
    box.hidden = !current || current.quiet;
    if (!current) return;
    const pct = Math.round((current.progress || 0) * 100);
    $('st-progress-fill').style.width = pct + '%';
    $('st-progress-bar').setAttribute('aria-valuenow', String(pct));
    $('st-progress-text').textContent = t('stems.job.' + current.kind, { pct });
  }
  /** Runs one job: its progress shown, the busy mark on the view (the mascot and the tests read aria-busy). One at a time:
   *  a karaoke with newer settings ends the one in hand; any other job waits for the one in hand to end. */
  async function run(kind, work, quiet) {
    while (current) {
      if (kind === 'karaoke' && current.kind === 'karaoke') { S.engine.cancel(); break; }
      await current.done.catch(() => {});
    }
    const me = current = { kind, progress: 0, quiet: !!quiet, done: null };
    const view = $('st-view');
    if (view) view.setAttribute('aria-busy', 'true');
    show(); tell();
    const progress = (p) => { if (current === me) { me.progress = Math.max(0, Math.min(1, p)); show(); tell(); } };
    me.done = Promise.resolve().then(() => work(progress));
    try { return await me.done; }
    finally { if (current === me) { current = null; if (view) view.removeAttribute('aria-busy'); show(); tell(); } }
  }
  const stems = (obj, ids) => ids.map((id) => ({ id, buffer: S.audio.toBuffer(obj[id]) }));

  const analyse = () => run('analyse', () => S.engine.analyse(), true);
  const karaoke = (opts) => run('karaoke', async (p) => stems(await S.engine.karaoke(opts, p), S.mixer.SETS.instant));

  async function ai() {
    const M = S.model;
    if ((await M.status()) === 'unavailable') throw new Error(t('stems.err.no_store'));
    if ((await M.status()) !== 'installed' && !(await M.get())) return null;
    return run('ai', async (p) => {
      if (!S.engine.loaded()) {
        p(0.01);
        const files = await M.files(), named = {};
        for (const s of S.mixer.SETS.ai) named[s] = files[M.FILES[s]];
        try { await S.engine.load(named, gpu); }
        catch (e) { if (e && e.name === 'AbortError') throw e; gpu = false; await S.engine.load(await refetch(), false); }
      }
      const r = await S.engine.separate((x) => p(0.03 + x * 0.97));
      return { stems: stems(r, S.mixer.SETS.ai), backend: r.backend };
    });
  }
  /** The files again (a failed load took them): read from this device once more, for WebAssembly. */
  async function refetch() {
    const files = await S.model.files(), named = {};
    for (const s of S.mixer.SETS.ai) named[s] = files[S.model.FILES[s]];
    return named;
  }
  function cancel() { if (current) S.engine.cancel(); }
  S.split = { analyse, karaoke, ai, cancel, job: () => current, on: (fn) => { fns.add(fn); return () => fns.delete(fn); } };
})(window);
