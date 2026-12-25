/* Slop Trace: tracing. Every change of the picture or the settings traces again, in a worker (shared/trace/worker.js),
 * a moment after the last change (a slider being dragged traces when it rests, or every few tenths of a second while it
 * moves); a newer trace stops the one going. The result, the progress (colour by colour) and a failure in plain words
 * go to the state. Classic script; window.SlopTraceApp.run: start(), now() → Promise (the trace of the current settings,
 * resolved when it is in the state), pending().
 * The options sent are the state's settings; a picture with few pixels in a colour still traces (speckles go). */
(function (g) {
  'use strict';
  const A = g.SlopTraceApp, S = () => A.state;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const WAIT = 160, MOST = 600;   // ms after the last change; at most this long while changes keep coming
  let tracer = null, timer = 0, first = 0, seq = 0, waiting = [];

  const key = () => (S().pic ? JSON.stringify(S().opts) : '');
  let doneKey = '', donePic = null;
  function settle(ok, err) { const w = waiting; waiting = []; for (const p of w) (ok ? p.resolve : p.reject)(err); }
  /** Plain words for what went wrong (the worker's own message stays in the console). */
  function words(e) {
    const m = String((e && e.message) || e || '');
    if (/memory|allocation|Invalid array length|RangeError/i.test(m)) return t('trace.run.too_big');
    return t('trace.run.failed');
  }
  async function trace() {
    timer = 0; first = 0;
    const st = S(), pic = st.pic;
    if (!pic) { settle(true); return; }
    const me = ++seq, k = key();
    st.setBusy(true, null);
    try {
      const r = await tracer.run(pic.img, Object.assign({}, st.opts), (p) => { if (me === seq) st.setBusy(true, p); });
      if (me !== seq) return;
      doneKey = k; donePic = pic;
      st.setBusy(false);
      st.setResult(r);
      settle(true);
    } catch (e) {
      if (e && e.cancelled) return;
      if (me !== seq) return;
      console.error(e);
      st.setBusy(false);
      st.setError(words(e));
      settle(false, e);
    }
  }
  /** Traces a moment after the last change; with now, at once. */
  function schedule(now) {
    if (!S().pic) return;
    const at = Date.now();
    if (!first) first = at;
    clearTimeout(timer);
    timer = setTimeout(trace, now ? 0 : Math.max(0, Math.min(WAIT, first + MOST - at)));
  }
  function start() {
    tracer = g.SlopTrace.worker();
    S().on((kind) => {
      if (kind === 'picture') { donePic = null; schedule(true); }
      if (kind === 'opts' && (S().pic !== donePic || key() !== doneKey)) schedule(false);
    });
  }
  /** The trace of the settings as they are now: resolves once the state has it (at once when it already does). */
  function now() {
    if (!S().pic) return Promise.reject(new Error(t('trace.io.no_picture')));
    if (!timer && !S().busy && donePic === S().pic && key() === doneKey && S().result) return Promise.resolve(S().result);
    return new Promise((resolve, reject) => {
      waiting.push({ resolve: () => resolve(S().result), reject });
      if (!S().busy || timer) schedule(true);
    });
  }
  A.run = { start, now, pending: () => !!timer || S().busy };
})(window);
