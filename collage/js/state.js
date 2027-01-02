/* Slop Collage: the state. One document (core/doc.js), the selected cell, a pending swap, and the undo history
 * (core/history.js): every change goes through change(), which keeps a copy of the document before it, so Undo puts
 * it back. A drag shows its moves with live() and becomes one step with commit(). The look (layout, size, spacing,
 * colours, captions, the file's format) is remembered in this browser; the photos are not (they stay on the page only).
 * Classic script; window.CL.state:
 *   get() sel() select(i) swapFrom() armSwap(i | -1)
 *   change(label, fn(doc) → doc, key?)   live(fn)   snapshot()   commit(label, before, key?)
 *   undo() redo() canUndo() canRedo() on(fn(kind)) → off   prefs() setPrefs(patch)   aspect() */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const KEY = 'slop-collage';
  const LOOK = ['tpl', 'size', 'gap', 'margin', 'radius', 'border', 'borderColor', 'bg', 'cap'];
  const fns = new Set();
  const read = () => { try { return JSON.parse(g.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = (v) => { try { g.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* not kept: storage is off in this browser */ } };
  let stored = read();
  const aspectOf = (d) => C.sizes.aspect(d.size);
  const startDoc = () => { const s = stored.look || {}, over = {}; for (const k of LOOK) if (k in s) over[k] = s[k]; return C.doc.create(over, C.templates, C.sizes); };
  let doc = startDoc(), sel = -1, swapFrom = -1;
  const history = C.history.create({ limit: 100 });

  const emit = (kind) => fns.forEach((fn) => { try { fn(kind); } catch (e) { console.error(e); } });
  const normal = (d) => C.doc.normal(d, C.templates, C.sizes, aspectOf(d));
  function keep() {
    const look = {};
    for (const k of LOOK) look[k] = doc[k];
    stored = Object.assign({}, stored, { look });
    write(stored);
  }
  function setDoc(next) {
    doc = normal(next);
    if (sel >= doc.cells.length) sel = -1;
    if (swapFrom >= doc.cells.length) swapFrom = -1;
  }
  /** One change, one undo step (steps with the same key close together join: a slider being dragged). */
  function change(label, fn, key) {
    const before = JSON.stringify(doc), next = fn(C.doc.clone(doc));
    if (!next) return false;
    setDoc(next);
    if (JSON.stringify(doc) === before) return false;
    history.record(before, label, key);
    keep();
    emit('doc');
    return true;
  }
  /** A drag's moves: shown at once, recorded when it ends (commit). */
  function live(fn) { const next = fn(C.doc.clone(doc)); if (next) { setDoc(next); emit('live'); } }
  const snapshot = () => JSON.stringify(doc);
  function commit(label, before, key) {
    if (before === JSON.stringify(doc)) { emit('doc'); return false; }
    history.record(before, label, key);
    keep();
    emit('doc');
    return true;
  }
  function jump(step) {
    if (!step) return null;
    setDoc(JSON.parse(step.snap));
    swapFrom = -1;
    keep();
    emit('doc');
    return step.label;
  }
  const undo = () => jump(history.undo(JSON.stringify(doc)));
  const redo = () => jump(history.redo(JSON.stringify(doc)));
  function select(i) {
    const n = i >= 0 && i < doc.cells.length ? i : -1;
    if (n === sel) return;
    sel = n;
    emit('sel');
  }
  function armSwap(i) { swapFrom = i >= 0 && i < doc.cells.length ? i : -1; emit('sel'); }
  /** Settings that are not the collage (the file's format and quality, its name): remembered, no undo step. */
  const prefs = () => Object.assign({ format: 'png', quality: 0.92, name: '' }, stored.prefs || {});
  function setPrefs(patch) { stored = Object.assign({}, stored, { prefs: Object.assign(prefs(), patch) }); write(stored); emit('prefs'); }
  function on(fn) { fns.add(fn); return () => fns.delete(fn); }

  CL.state = {
    get: () => doc, sel: () => sel, select, swapFrom: () => swapFrom, armSwap, change, live, snapshot, commit, undo, redo,
    canUndo: () => history.canUndo, canRedo: () => history.canRedo, undoLabel: () => history.undoLabel, redoLabel: () => history.redoLabel,
    on, prefs, setPrefs, aspect: () => aspectOf(doc),
    /** For tests and the assistant's "undo all": the document as it is, and back to one. */
    restore(snap) { setDoc(JSON.parse(snap)); keep(); emit('doc'); },
    /** A new collage: no photos, the same look (one undo step back to the photos). */
    clear(label) { return change(label, (d) => { const over = {}; for (const k of LOOK) over[k] = d[k]; return C.doc.create(over, C.templates, C.sizes); }); },
  };
})(window);
