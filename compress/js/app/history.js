/* Slop Compress: undo and redo. A step is the settings and the list as they were before a change: a setting (a run of
 * moves of one slider within a second and a half is one step), removing pictures, clearing the list. The pictures keep
 * their results by settings (items.js), so undoing a change shows the result it had at once, without compressing again.
 * Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y (commands.js). Classic script; sets SlopCompress.history:
 *   push(key) undo() redo() canUndo() canRedo() clear() */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const MAX = 60, SAME = 1500;
  const past = [], future = [];
  let last = { key: '', at: 0 };

  const snap = () => ({ settings: S.queue.settings(), items: S.items.all(), sel: (S.items.selected() || {}).id || '' });
  function push(key) {
    const now = Date.now();
    if (key && key === last.key && now - last.at < SAME && past.length) { last.at = now; return; }
    past.push(snap());
    if (past.length > MAX) past.shift();
    future.length = 0;
    last = { key: key || '', at: now };
  }
  function restore(st) {
    const gone = S.items.clear();
    st.items.forEach((x, i) => S.items.put(x, i));
    for (const x of gone) if (!st.items.includes(x)) S.queue.dropped(x.id);
    if (st.sel) S.items.select(st.sel);
    S.store.save(st.settings);
    S.queue.set(st.settings);
    S.items.emit('list');
    last = { key: '', at: 0 };
  }
  function undo() { if (!past.length) return false; future.push(snap()); restore(past.pop()); return true; }
  function redo() { if (!future.length) return false; past.push(snap()); restore(future.pop()); return true; }

  S.history = { push, undo, redo, canUndo: () => past.length > 0, canRedo: () => future.length > 0, clear: () => { past.length = future.length = 0; } };
})(window);
