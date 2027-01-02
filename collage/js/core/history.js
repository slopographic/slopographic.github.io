/* Slop Collage: undo and redo. Pure (no DOM); a page gets window.SlopCollage.history, Node tests load it.
 * The app records the document as it was before each change (a JSON copy: the photos themselves are only ids), with
 * the change's name. Changes with the same key close together (a slider dragged, a photo zoomed with the wheel, the
 * arrow keys held down) are one step.
 *   const h = create({ limit, mergeMs, now })
 *   h.record(before, label, key?) → true for a new step, false when it joined the last one
 *   h.undo(current) → { snap, label } | null   the state to go back to; current is kept for redo
 *   h.redo(current) → { snap, label } | null   h.canUndo, h.canRedo, h.undoLabel, h.redoLabel, h.clear() */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopCollage = root.SlopCollage || {}).history = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function create(o) {
    const opt = o || {}, limit = opt.limit || 100, mergeMs = opt.mergeMs == null ? 1200 : opt.mergeMs, now = opt.now || (() => Date.now());
    let past = [], future = [];
    return {
      record(before, label, key) {
        const t = now(), last = past[past.length - 1];
        future = [];
        if (key && last && last.key === key && t - last.t <= mergeMs) { last.t = t; return false; }
        past.push({ snap: before, label: label || '', key: key || null, t });
        if (past.length > limit) past.shift();
        return true;
      },
      undo(current) {
        const s = past.pop();
        if (!s) return null;
        future.push({ snap: current, label: s.label });
        return { snap: s.snap, label: s.label };
      },
      redo(current) {
        const s = future.pop();
        if (!s) return null;
        past.push({ snap: current, label: s.label, key: null, t: 0 });   // never joined by the next change
        return { snap: s.snap, label: s.label };
      },
      get canUndo() { return past.length > 0; },
      get canRedo() { return future.length > 0; },
      get undoLabel() { return past.length ? past[past.length - 1].label : ''; },
      get redoLabel() { return future.length ? future[future.length - 1].label : ''; },
      get size() { return past.length; },
      clear() { past = []; future = []; },
    };
  }
  return { create };
});
