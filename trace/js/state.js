/* Slop Trace: the state. The picture (its pixels, its name, how it was scaled to fit), the trace settings (the options of
 * shared/trace, SlopTrace.normalize keeps them in range), the preset they came from (or 'custom' once one is changed),
 * the last result, and undo and redo for the settings: every change is a step, except the steps of one slider drag,
 * which are one. The settings are remembered on this device for the next picture and the next visit (localStorage, a
 * convenience: without it the defaults are used). Classic script; window.SlopTraceApp.state:
 *   pic, opts, preset, result, error, busy, progress   (read them; change them through the calls below)
 *   setPicture(pic, preset?), set(patch, { step }), usePreset(id), reset(), undo(), redo(), canUndo(), canRedo(),
 *   setResult(r), setError(msg), setBusy(on, progress), on(fn(kind)) kinds: 'picture' 'opts' 'result' 'busy'
 *   PRESETS: ['logo', 'lineart', 'icon', 'photo'];  KEYS: the settings that are undone and remembered */
(function (g) {
  'use strict';
  const A = (g.SlopTraceApp = g.SlopTraceApp || {}), T = g.SlopTrace;
  const KEYS = ['mode', 'threshold', 'invert', 'fill', 'colors', 'background', 'hidden', 'detail', 'smoothing', 'corners', 'speckle', 'decimals'];
  const PRESETS = ['logo', 'lineart', 'icon', 'photo'];
  const STORE = 'slop-trace:settings';
  const pick = (o) => { const out = {}; for (const k of KEYS) out[k] = Array.isArray(o[k]) ? o[k].slice() : o[k]; return out; };
  const same = (a, b) => JSON.stringify(pick(a)) === JSON.stringify(pick(b));
  /** The settings a preset sets (not the fill colour, the decimals or the colours left out). */
  const shape = (o) => { const p = pick(o); delete p.fill; delete p.decimals; delete p.hidden; return JSON.stringify(p); };
  const fresh = (id) => pick(T.normalize(Object.assign({}, T.DEFAULTS, T.PRESETS[id])));
  const listeners = [];
  const S = { pic: null, opts: fresh('logo'), preset: 'logo', result: null, error: '', busy: false, progress: null };
  let past = [], future = [], stepKey = null, stepAt = 0;

  function load() {
    try {
      const v = JSON.parse(g.localStorage.getItem(STORE) || 'null');
      if (v && v.opts) { S.opts = pick(T.normalize(Object.assign({}, T.DEFAULTS, v.opts))); S.preset = PRESETS.includes(v.preset) ? v.preset : 'custom'; S.opts.hidden = []; }
    } catch (e) { /* private window or blocked storage: the defaults */ }
  }
  function save() { try { g.localStorage.setItem(STORE, JSON.stringify({ opts: S.opts, preset: S.preset })); } catch (e) { /* not kept */ } }
  function emit(kind) { for (const fn of listeners) { try { fn(kind); } catch (e) { console.error(e); } } }
  const snap = () => ({ opts: pick(S.opts), preset: S.preset });
  function apply(s) { S.opts = pick(s.opts); S.preset = s.preset; save(); emit('opts'); }
  /** Changes some settings. o.step: a key that joins changes of the same control within a second into one undo step
   *  (a slider being dragged); without it each change is a step of its own. */
  function set(patch, o = {}) {
    const next = pick(T.normalize(Object.assign({}, S.opts, patch)));
    if (same(next, S.opts)) return false;
    const now = Date.now();
    if (!(o.step && o.step === stepKey && now - stepAt < 1000)) { past.push(snap()); if (past.length > 100) past.shift(); }
    stepKey = o.step || null; stepAt = now;
    future = [];
    const preset = o.preset || PRESETS.find((id) => shape(next) === shape(fresh(id))) || 'custom';
    apply({ opts: next, preset });
    return true;
  }
  /** A preset over the current settings (a colour mode keeps the colours left out; the fill colour stays). */
  function usePreset(id) {
    if (!PRESETS.includes(id)) return false;
    const next = Object.assign(fresh(id), { fill: S.opts.fill, decimals: S.opts.decimals });
    stepKey = null;
    return set(next, { preset: id });
  }
  function reset() { stepKey = null; return set(fresh('logo'), { preset: 'logo' }); }
  function undo() { if (!past.length) return false; future.push(snap()); stepKey = null; apply(past.pop()); return true; }
  function redo() { if (!future.length) return false; past.push(snap()); stepKey = null; apply(future.pop()); return true; }

  /** A new picture: the colours left out belong to the last one, so they go. With id, settings that are a preset's
   *  become preset id's (a step to undo), so a colourful picture traces in colour; settings of one's own stay. */
  function setPicture(pic, id) {
    S.pic = pic; S.result = null; S.error = '';
    if (S.opts.hidden.length) S.opts = Object.assign(pick(S.opts), { hidden: [] });
    let changed = false;
    if (id && PRESETS.includes(id) && S.preset !== 'custom' && S.preset !== id) {
      past.push(snap()); future = []; stepKey = null;
      S.opts = Object.assign(fresh(id), { fill: S.opts.fill, decimals: S.opts.decimals }); S.preset = id;
      save(); changed = true;
    }
    if (changed) emit('opts');
    emit('picture');
  }
  function setResult(r) { S.result = r; S.error = ''; emit('result'); }
  function setError(msg) { S.error = msg || ''; emit('result'); }
  function setBusy(on, progress) { S.busy = !!on; S.progress = on ? progress || null : null; emit('busy'); }

  load();
  A.state = Object.assign(S, {
    KEYS, PRESETS, set, usePreset, reset, undo, redo, setPicture, setResult, setError, setBusy, fresh,
    canUndo: () => past.length > 0, canRedo: () => future.length > 0,
    on: (fn) => { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
  });
})(window);
