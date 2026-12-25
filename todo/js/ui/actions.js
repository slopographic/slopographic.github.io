// Slop To-do actions: complete or reopen, delete, move to a list and set the due date, for one task or for the selected
// ones. Each is one store transaction and one undo step (SlopUndo, shared/ui/undo.js): the toast says what was done and
// offers Undo, and Ctrl+Z undoes too. Ticking a repeating task moves its due date on, and Undo moves it back; Undo after a
// delete puts the tasks and their subtasks back. Exposes window.SlopTodo.actions.
(function (g) {
  'use strict';
  const S = g.SlopData, T = g.SlopTime, TK = g.SlopTasks, UI = g.SlopUI;
  const NS = (g.SlopTodo = g.SlopTodo || {});
  const tr = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const history = g.SlopUndo.create();
  /** Dates in the language the page is read in; in English, the company's locale (Admin) decides the format. */
  const loc = () => { const l = g.SlopI18n ? g.SlopI18n.get() : 'en'; return l !== 'en' ? l : (NS.state || {}).locale; };
  const day = (d) => T.dayText(d, loc(), { weekday: 'short', day: 'numeric', month: 'short' });

  /**
   * Writes change(task) into each task in one transaction (a null change skips the task). Resolves to the old values of
   * the changed fields, [{ id, old }], so the same call with those values undoes it.
   */
  async function patchAll(ids, change) {
    const undo = [];
    const r = await S.store.transact(async (api) => {
      for (const id of ids) {
        const cur = await api.get('tasks', id);
        if (!cur.ok) return cur;
        const ch = cur.value ? change(cur.value) : null;
        if (!ch) continue;
        undo.push({ id, old: Object.fromEntries(Object.keys(ch).map((k) => [k, cur.value[k]])) });
        const w = await api.put('tasks', { ...cur.value, ...ch });
        if (!w.ok) return w;
      }
      return { ok: true, value: undo.length };
    });
    return r.ok ? { ok: true, value: undo } : r;
  }
  const unpatch = (undo) => () => patchAll(undo.map((u) => u.id), (cur) => (undo.find((u) => u.id === cur.id) || {}).old);

  /** Keeps the undo step, says what was done (with Undo in the toast), or says why nothing was. */
  function done(r, label, undoFn) {
    if (!r.ok) { UI.toast(r.message || tr('todo.toast.update_failed')); return false; }
    history.push(label, undoFn);
    g.SlopUndo.toast(label, undo);
    return true;
  }

  /** Undoes the newest step and says so. */
  async function undo() {
    const r = await history.undo();
    UI.toast(r.ok ? tr('todo.act.undone', { what: r.label }) : r.message);
    return r.ok;
  }

  /**
   * Ticks or unticks tasks. One done task reopens; open tasks complete, and a repeating one moves to its next due date
   * (the toast says which date, and Undo moves it back). Done tasks among several are left as they are.
   */
  async function toggle(tasks) {
    const list = [].concat(tasks), one = list.length === 1 ? list[0] : null, now = Date.now(), made = new Map();
    const r = await patchAll(list.map((x) => x.id), (cur) => {
      const ch = cur.done ? (one ? TK.reopen() : null) : TK.complete(cur, now);
      if (ch) made.set(cur.id, ch);
      return ch;
    });
    if (!r.ok) return done(r);
    if (!r.value.length) return false;
    const ch = one ? made.get(one.id) : null;
    const label = !one ? tr('todo.act.done_n', { n: r.value.length })
      : !ch.done && ch.due ? tr('todo.act.next', { title: one.title, date: day(ch.due) })
        : ch.done ? tr('todo.act.done', { title: one.title }) : tr('todo.act.reopened', { title: one.title });
    return done(r, label, unpatch(r.value));
  }

  /** Moves tasks to another list. */
  async function moveTo(tasks, list) {
    const r = await patchAll(tasks.map((x) => x.id), (cur) => (cur.list === list ? null : { list }));
    if (!r.ok || !r.value.length) return r.ok ? false : done(r);
    return done(r, tasks.length === 1 ? tr('todo.act.moved', { title: tasks[0].title, list }) : tr('todo.act.moved_n', { n: tasks.length, list }), unpatch(r.value));
  }

  /** Sets the due date of tasks (null takes it off, with its time, repeat and zone, which need a date). */
  async function dueOn(tasks, due) {
    const r = await patchAll(tasks.map((x) => x.id), (cur) => {
      if ((cur.due || null) === (due || null)) return null;
      if (!due) return { due: undefined, dueTime: undefined, freq: 'none', until: undefined, tz: undefined };
      return cur.tz ? { due } : { due, tz: T.deviceZone() };
    });
    if (!r.ok || !r.value.length) return r.ok ? false : done(r);
    const what = due ? day(due) : tr('todo.act.no_date');
    return done(r, tasks.length === 1 ? tr('todo.act.due', { title: tasks[0].title, date: what }) : tr('todo.act.due_n', { n: tasks.length, date: what }), unpatch(r.value));
  }

  /** Deletes tasks and their subtasks in one transaction; Undo puts every record back as it was. */
  async function remove(tasks) {
    const all = await S.store.list('tasks');
    if (!all.ok) return done(all);
    const ids = tasks.map((x) => x.id);
    for (let i = 0; i < ids.length; i++) for (const k of all.value) if (k.parentId === ids[i] && !ids.includes(k.id)) ids.push(k.id);
    const gone = ids.map((id) => all.value.find((x) => x.id === id)).filter(Boolean);
    const r = await S.store.transact(async (api) => {
      for (const id of ids) { const w = await api.remove('tasks', id); if (!w.ok) return w; }
      return { ok: true, value: ids.length };
    });
    const back = () => S.store.transact(async (api) => {
      for (const rec of gone) { const w = await api.put('tasks', rec); if (!w.ok) return w; }   // parents first, then subtasks
      return { ok: true, value: gone.length };
    });
    return done(r, tasks.length === 1 ? tr('todo.act.deleted', { title: tasks[0].title }) : tr('todo.act.deleted_n', { n: tasks.length }), back);
  }

  NS.actions = { history, undo, toggle, moveTo, dueOn, remove, patchAll };
})(typeof window !== 'undefined' ? window : globalThis);
