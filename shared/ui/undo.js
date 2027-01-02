// SlopUndo: undo and redo for an app's edits. Two kinds of history, both in memory for this visit, newest last:
//   create({ limit })  steps: push(label, undo, redo?) records how to reverse one step (and, optionally, do it again);
//                      undo() runs the newest, redo() the one undo() last reversed (when it gave a redo).
//   history({ snapshot, restore, limit = 200, coalesce = 800 })  snapshots: push(label, key) BEFORE a change keeps the
//                      state as snapshot() gives it; undo() and redo() restore(state). Changes with the same key within
//                      coalesce ms are one step (a drag, a slider, typing). The editors' stack, in one place.
// keys(history, run, { when, redo }) makes Ctrl+Z (Cmd+Z on a Mac) call run(), and Ctrl+Shift+Z, Cmd+Shift+Z and Ctrl+Y
// call redo (default history.redo), unless a text field, a dialog or a menu has the focus. toast(what, run) says what was
// done and offers Undo in a SlopUI toast. Classic script, no dependencies.
// Exposes window.SlopUndo = { create, history, keys, toast }.
(function (g) {
  'use strict';
  /** A word from the shared tables (shared/i18n/ui/en.js), or the English given when SlopI18n or the key is absent. */
  function tr(key, en, vars) { const I = globalThis.SlopI18n; if (I && I.has && I.has(key)) return I.t(key, vars); return vars ? String(en).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : en; }

  /** A history of undo steps. undo is an async function that reverses one step and resolves to a Result. */
  function create({ limit = 50 } = {}) {
    const steps = [], again = [];
    /** Runs one step's undo or redo: { ok, label } or { ok: false, message }. */
    async function run(step, fn, failed) {
      let r;
      try { r = await fn(); } catch (e) { r = { ok: false, message: e && e.message }; }
      if (!r || !r.ok) return { ok: false, message: (r && r.message) || failed };
      return { ok: true, label: step.label };
    }
    return {
      push(label, undo, redo) {
        steps.push({ label, undo, redo });
        if (steps.length > limit) steps.shift();
        again.length = 0;   // a new edit: what was undone before cannot be redone
      },
      /** Runs the newest step's undo and removes it. Resolves to { ok, label } or { ok: false, message }. */
      async undo() {
        const step = steps.pop();
        if (!step) return { ok: false, message: tr('ui.undo.nothing', 'Nothing to undo.') };
        const r = await run(step, step.undo, tr('ui.undo.failed', 'Could not undo that.'));
        if (r.ok && step.redo) again.push(step);
        return r;
      },
      /** Does again the step undo() last reversed (one pushed with a redo). Resolves like undo(). */
      async redo() {
        const step = again.pop();
        if (!step) return { ok: false, message: tr('ui.undo.nothing_redo', 'Nothing to redo.') };
        const r = await run(step, step.redo, tr('ui.undo.redo_failed', 'Could not redo that.'));
        if (r.ok) steps.push(step);
        return r;
      },
      get redoNext() { return again.length ? again[again.length - 1].label : ''; },
      get redoSize() { return again.length; },
      /** The label of the step undo() would reverse, or ''. */
      get next() { return steps.length ? steps[steps.length - 1].label : ''; },
      get size() { return steps.length; },
      clear() { steps.length = 0; again.length = 0; },
    };
  }

  /** Snapshot undo and redo (see the header). on(fn) runs fn after every change of the stacks (a menu's Undo and Redo
   *  rows read canUndo() and canRedo(); label('undo' | 'redo') names the step). */
  function history({ snapshot, restore, limit = 200, coalesce = 800 } = {}) {
    const undo = [], redo = [], listeners = [];
    let lastKey = null, lastT = 0;
    const emit = () => { for (const fn of listeners.slice()) { try { fn(); } catch (e) { console.error(e); } } };
    function step(from, to) {
      if (!from.length) return false;
      const e = from.pop();
      to.push({ s: snapshot(), label: e.label });
      restore(e.s);
      lastKey = null; emit();
      return e.label || true;
    }
    return {
      /** Call BEFORE the change. key: changes with the same key within coalesce ms are one step. */
      push(label, key) {
        const now = Date.now();
        if (key && key === lastKey && now - lastT < coalesce) { lastT = now; return; }
        undo.push({ s: snapshot(), label: label || '' });
        if (undo.length > limit) undo.shift();
        redo.length = 0; lastKey = key || null; lastT = now;
        emit();
      },
      undo: () => step(undo, redo),
      redo: () => step(redo, undo),
      canUndo: () => undo.length > 0,
      canRedo: () => redo.length > 0,
      label: (which) => { const a = which === 'redo' ? redo : undo; return a.length ? a[a.length - 1].label : ''; },
      get size() { return undo.length; },
      get redoSize() { return redo.length; },
      /** Forgets the newest undo step (a change that turned out to change nothing). */
      drop() { undo.pop(); lastKey = null; emit(); },
      clear() { undo.length = 0; redo.length = 0; lastKey = null; emit(); },
      breakCoalesce() { lastKey = null; },
      on(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    };
  }

  /** Ctrl+Z / Cmd+Z runs run() while the history has a step; Ctrl+Shift+Z, Cmd+Shift+Z and Ctrl+Y run redo while it has
   *  one to redo. Text fields keep their own undo. Returns an off function. */
  function keys(history, run, { when = () => true, redo = history.redo ? () => history.redo() : null } = {}) {
    const doc = g.document;
    const onKey = (e) => {
      const k = (e.key || '').toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
      const again = k === 'y' ? !e.shiftKey && e.ctrlKey : e.shiftKey;
      if (again ? !redo || !history.redoSize : k !== 'z') return;
      if (!!g.SlopTyping && g.SlopTyping.isTyping(e, { controls: true })) return;   // shared/input/typing.js
      if (doc.querySelector('.sui-dlg, .sui-menu') || (!again && !history.size) || !when()) return;
      e.preventDefault();
      if (again) redo(); else run();
    };
    doc.addEventListener('keydown', onKey);
    return () => doc.removeEventListener('keydown', onKey);
  }

  /** Says what was done ("Moved Design to Doing.") with an Undo button in the toast. */
  function toast(what, run) {
    if (g.SlopUI) g.SlopUI.toast(`${what}.`, 6000, { label: tr('ui.undo', 'Undo'), run });
  }

  g.SlopUndo = { create, history, keys, toast };
})(typeof window !== 'undefined' ? window : globalThis);
