/* Slop Compress: the work. Pictures are compressed one at a time as soon as they are added and again whenever a setting
 * changes (the picture on show first, so the before and after follows the slider), each with the settings of that
 * moment; a result made for settings that changed since is kept in the picture's cache (undo brings it back at once).
 * A change while a picture is being made stops that picture and starts it again with the new settings. Cancel stops the
 * run; Compress starts it again. The last picture decoded is kept, so a change on the picture on show does not read the
 * file again. Classic script; sets SlopCompress.queue:
 *   settings() set(s) start() cancel() busy() idle() -> Promise   current() -> item | null   can() -> what the browser writes */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const I = () => S.items, t = (k, v) => S.t(k, v);
  let settings = S.settings.normalize({}), can = { webp: false, avif: false }, ready = null, running = null, ctl = null, paused = false, current = null;
  let kept = null;   // { id, src }: the last picture decoded
  const waiters = [];

  function refresh() { for (const x of I().all()) I().want(x, settings, can); }
  /** New settings: every picture's result follows (from its cache or a new run); the picture being made starts again. */
  function set(s) {
    settings = S.settings.normalize(s);
    refresh();
    if (current && current.status !== 'working' && ctl) ctl.abort();
    I().emit('settings');
    if (!paused) start();
  }
  const next = () => { const sel = I().selected(); return sel && sel.status === 'waiting' ? sel : I().all().find((x) => x.status === 'waiting'); };
  async function decoded(item) {
    if (kept && kept.id === item.id) return kept.src;
    if (kept) kept.src.close();
    kept = null;
    const src = await S.decode.load(item.file, item.type);
    kept = { id: item.id, src };
    return src;
  }
  /** Plain words for what went wrong (our own messages are already plain; the browser's get a sentence around them). */
  const plain = (e) => (e && e.plain) || t('compress.err.failed', { msg: (e && e.message) || String(e) });

  async function loop() {
    await ready;
    while (!paused) {
      const item = next();
      if (!item) break;
      const sig = item.sig;
      current = item; item.status = 'working'; item.step = t('compress.step.reading'); item.err = '';
      I().emit('item');
      ctl = new AbortController();
      try {
        const src = await decoded(item);
        const out = await S.run.compress(item, src, settings, { signal: ctl.signal, step: (txt) => { item.step = txt; I().emit('step'); } });
        I().setOut(item, sig, out);
      } catch (e) {
        if (e && e.name === 'AbortError') { if (item.status === 'working') item.status = 'waiting'; }
        else if (item.sig === sig) { item.status = 'error'; item.err = plain(e); item.step = ''; }
        else item.status = 'waiting';
      } finally {
        ctl = null; current = null;
        I().emit('item');
      }
    }
    running = null;
    if (!I().all().some((x) => x.status === 'working')) { I().emit('idle'); waiters.splice(0).forEach((fn) => fn()); }
  }
  function start() {
    paused = false;
    for (const x of I().all()) if (x.status === 'error' && !x.err) x.status = 'waiting';
    if (!running) running = loop();
    return running;
  }
  function cancel() {
    paused = true;
    if (ctl) ctl.abort();
    S.codecs.stop();
    I().emit('item');
  }
  /** Resolves when nothing is being made (now, or once the run ends). */
  const idle = () => (running ? new Promise((res) => waiters.push(res)) : Promise.resolve());
  /** A picture removed from the list: its decoded copy goes, and a run on it stops. */
  function dropped(id) {
    if (kept && kept.id === id) { kept.src.close(); kept = null; }
    if (current && current.id === id && ctl) ctl.abort();
  }

  ready = S.codecs.can().then((c) => { can = c; refresh(); I().emit('settings'); }, () => {});
  S.queue = {
    settings: () => settings, set, start, cancel, idle, dropped, refresh, ready: () => ready,
    busy: () => !!running && !paused, paused: () => paused, current: () => current, can: () => can,
    waiting: () => I().all().filter((x) => x.status === 'waiting' || x.status === 'working').length,
  };
})(window);
