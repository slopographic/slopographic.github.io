/* Slop Diagram: undo and redo. Pure, no DOM; a UMD module (window.SlopDiagram.history, or require() in Node).
 * The history keeps whole copies of the diagram (its .json text: small, and a step can never be half undone).
 *   const h = create({ limit: 200 })
 *   h.record(before, label, tag, now)   before a change: the diagram as it was. Changes with the same tag less than
 *                                       `merge` ms apart are one step (typing a label, nudging with the arrow keys)
 *   h.undo(current) → { doc, label } | null   the diagram before the newest step (current goes to the redo list)
 *   h.redo(current) → { doc, label } | null   h.canUndo, h.canRedo, h.nextUndo, h.nextRedo (labels), h.clear()
 * A new change clears the redo list. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).history = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function create({ limit = 200, merge = 900 } = {}) {
    let undo = [], redo = [], lastTag = null, lastAt = 0;
    const snap = (doc) => JSON.stringify(doc);
    return {
      record(before, label = '', tag = null, now = Date.now()) {
        if (tag && tag === lastTag && now - lastAt < merge && undo.length) { lastAt = now; redo = []; return false; }
        undo.push({ doc: snap(before), label });
        if (undo.length > limit) undo.shift();
        redo = []; lastTag = tag; lastAt = now;
        return true;
      },
      undo(current) {
        const s = undo.pop();
        if (!s) return null;
        redo.push({ doc: snap(current), label: s.label });
        lastTag = null;
        return { doc: JSON.parse(s.doc), label: s.label };
      },
      redo(current) {
        const s = redo.pop();
        if (!s) return null;
        undo.push({ doc: snap(current), label: s.label });
        lastTag = null;
        return { doc: JSON.parse(s.doc), label: s.label };
      },
      /** Ends the current merge: the next change is a step of its own even with the same tag. */
      cut() { lastTag = null; },
      clear() { undo = []; redo = []; lastTag = null; },
      get canUndo() { return undo.length > 0; },
      get canRedo() { return redo.length > 0; },
      get nextUndo() { return undo.length ? undo[undo.length - 1].label : ''; },
      get nextRedo() { return redo.length ? redo[redo.length - 1].label : ''; },
      get size() { return undo.length; },
    };
  }
  return { create };
});
