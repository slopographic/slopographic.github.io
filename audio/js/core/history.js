/* Slop Audio: Undo and Redo (pure, Node-tested: tests/node/audio-doc.test.mjs). Classic script: SlopAudio.history; also
 * a CommonJS module. The history keeps whole states (the document, the selection, the playhead): a document is frozen and
 * shares its sources (core/doc.js), so a step costs only the sound an effect made. The oldest steps go when there are more
 * than limit, or when the sound the steps keep alive passes budget bytes (size(states) measures it), so a long session
 * of effects on a big file does not fill the memory; the newest step is always kept.
 *   create({ limit, budget, size }) → { reset(state), push(state, label, before), undo(), redo(), current, canUndo,
 *                                       canRedo, undoLabel, redoLabel, steps }
 *   push's before: the state just before the step, when it moved on since the last push (a selection made between
 *   edits), so Undo goes back to it, selection and all; without it, the state pushed or reset last.
 *   undo() and redo() give { state, label } (the label of the step undone or redone), or null when there is none. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).history = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function create({ limit = 100, budget = 640 * 1024 * 1024, size = null } = {}) {
    let past = [], future = [], cur = null;
    function fit() {
      while (past.length > limit) past.shift();
      if (!size) return;
      while (past.length > 1 && size(past.map((p) => p.state).concat(cur, future.map((f) => f.state))) > budget) past.shift();
      while (future.length > 0 && size(past.map((p) => p.state).concat(cur, future.map((f) => f.state))) > budget) future.shift();
    }
    return {
      reset(state) { past = []; future = []; cur = state; },
      push(state, label, before) {
        past.push({ state: before === undefined ? cur : before, label: String(label || '') });
        cur = state;
        future = [];
        fit();
      },
      undo() {
        const p = past.pop();
        if (!p) return null;
        future.push({ state: cur, label: p.label });
        cur = p.state;
        return { state: cur, label: p.label };
      },
      redo() {
        const f = future.pop();
        if (!f) return null;
        past.push({ state: cur, label: f.label });
        cur = f.state;
        return { state: cur, label: f.label };
      },
      get current() { return cur; },
      get canUndo() { return past.length > 0; },
      get canRedo() { return future.length > 0; },
      get undoLabel() { return past.length ? past[past.length - 1].label : ''; },
      get redoLabel() { return future.length ? future[future.length - 1].label : ''; },
      get steps() { return past.length; },
    };
  }
  return { create };
});
