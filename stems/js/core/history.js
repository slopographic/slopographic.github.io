/* Slop Stems: undo and redo for what the person edits (the mixer's solo, mute and volume, the split's settings). A state is a
 * plain object (copied in and out); a run of edits of one control (a volume slider being dragged) is one step.
 * Pure (no DOM): Node tests load it; a page gets SlopStems.history.
 *   create({ limit = 100, now = Date.now }) → { record(state, key), undo(current), redo(current), canUndo(), canRedo(), clear() }
 *     record(state, key)   the state before an edit; another edit with the same key within a second joins the same step
 *     undo(current)        → the state to go back to (current goes to the redo list), or null
 *     redo(current)        → the state to go forward to, or null */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).history = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const copy = (s) => JSON.parse(JSON.stringify(s));

  function create(o = {}) {
    const limit = o.limit || 100, now = o.now || (() => Date.now());
    let back = [], ahead = [], lastKey = null, lastAt = -Infinity;
    function record(state, key) {
      const at = now();
      if (key && key === lastKey && at - lastAt < 1000) { lastAt = at; return; }
      back.push(copy(state));
      if (back.length > limit) back.shift();
      ahead = [];
      lastKey = key || null; lastAt = at;
    }
    function undo(current) {
      if (!back.length) return null;
      ahead.push(copy(current)); lastKey = null;
      return back.pop();
    }
    function redo(current) {
      if (!ahead.length) return null;
      back.push(copy(current)); lastKey = null;
      return ahead.pop();
    }
    return { record, undo, redo, canUndo: () => back.length > 0, canRedo: () => ahead.length > 0, clear: () => { back = []; ahead = []; lastKey = null; } };
  }
  return { create };
});
