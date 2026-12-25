/* Slop Audio: what is open and what is chosen. Classic script, after the core scripts: SlopAudio.state.
 *   doc               the document (core/doc.js), null before a file is opened
 *   sel               the selection { a, b } in frames (a < b), or null: edits then work on the whole file
 *   cursor            where the playhead rests and pasting goes (frames)
 *   name              the first file's name, without its extension (the name the export starts from)
 *   clip              what Cut and Copy kept: { segs, ch } (pasted into any document of the same sample rate)
 *   noise             a noise sample learned from a selection: { profile, a, b } (core/denoise.js), or null
 *   on(fn) → off      fn(what) after a change: 'doc' (a new document or an edit), 'sel', 'cursor', 'noise'
 *   load(doc, name)   a new document: the history starts again
 *   commit(next, label)   an edit: next { doc, sel?, cursor? } becomes the state, one Undo step named label
 *   setSel(a, b), setCursor(x), range() ([a, b]: the selection, else the whole document), hasSel()
 *   undo(), redo()    → the label of the step undone or redone, or '' when there is none
 *   secs(frames), frames(sec)   in the document's sample rate */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), D = A.doc;
  const fns = new Set();
  const emit = (what) => fns.forEach((fn) => { try { fn(what); } catch (e) { console.error(e); } });
  // The sound the Undo steps may keep alive: more on a device with more memory (navigator.deviceMemory, in GB, where told)
  const BUDGET = Math.max(192, Math.min(768, ((g.navigator && g.navigator.deviceMemory) || 4) * 96)) * 1024 * 1024;
  const hist = A.history.create({ limit: 100, budget: BUDGET, size: (states) => D.bytes(states.map((s) => s && s.doc)) });
  const S = {
    doc: null, sel: null, cursor: 0, name: '', clip: null, noise: null,
    on(fn) { fns.add(fn); return () => fns.delete(fn); },
    load(doc, name) {
      S.doc = doc; S.sel = null; S.cursor = 0; S.noise = null;
      if (name != null) S.name = name;
      hist.reset(snap());
      emit('doc');
    },
    commit(next, label) {
      const before = snap();
      S.doc = next.doc;
      S.sel = next.sel === undefined ? fit(S.sel) : fit(next.sel);
      S.cursor = clampX(next.cursor === undefined ? S.cursor : next.cursor);
      hist.push(snap(), label, before);
      emit('doc');
    },
    setSel(a, b) {
      const next = a == null ? null : fit({ a: Math.min(a, b), b: Math.max(a, b) });
      if (same(next, S.sel)) return;
      S.sel = next;
      emit('sel');
    },
    setCursor(x) { const c = clampX(x); if (c === S.cursor) return; S.cursor = c; emit('cursor'); },
    setNoise(n) { S.noise = n; emit('noise'); },
    hasSel: () => !!S.sel,
    range: () => (S.sel ? [S.sel.a, S.sel.b] : [0, S.doc ? S.doc.len : 0]),
    undo() { const r = hist.undo(); if (!r) return ''; restore(r.state); return r.label; },
    redo() { const r = hist.redo(); if (!r) return ''; restore(r.state); return r.label; },
    get canUndo() { return hist.canUndo; },
    get canRedo() { return hist.canRedo; },
    get undoLabel() { return hist.undoLabel; },
    get redoLabel() { return hist.redoLabel; },
    secs: (f) => (S.doc ? f / S.doc.rate : 0),
    frames: (s) => (S.doc ? Math.round(s * S.doc.rate) : 0),
    duration: () => (S.doc ? S.doc.len / S.doc.rate : 0),
  };
  function snap() { return { doc: S.doc, sel: S.sel, cursor: S.cursor }; }
  function restore(st) { S.doc = st.doc; S.sel = fit(st.sel); S.cursor = clampX(st.cursor); emit('doc'); }
  function clampX(x) { return Math.max(0, Math.min(S.doc ? S.doc.len : 0, Math.round(Number(x) || 0))); }
  /** A selection inside the document, at least one frame long, or null. */
  function fit(s) {
    if (!s || !S.doc) return null;
    const a = clampX(s.a), b = clampX(s.b);
    return b - a >= 1 ? { a, b } : null;
  }
  const same = (x, y) => (!x && !y) || (!!x && !!y && x.a === y.a && x.b === y.b);
  A.state = S;
})(typeof window !== 'undefined' ? window : globalThis);
