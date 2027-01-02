// Slop To-do selection and row menu. Select (the button, or Ctrl/Cmd+click on a task) shows a box on every row; Shift+click
// on a box ticks every row between it and the last one ticked. The bar over the list completes, moves, dates or deletes the
// selected tasks at once (SlopTodo.actions: one undo step each). A right-click on a row, the Menu key or Shift+F10 opens
// the row menu (SlopCtx, shared/ctxmenu.js), which acts on every selected task when the row is one of them.
// Exposes window.SlopTodo.select.
(function (g) {
  'use strict';
  const T = g.SlopTime, TK = g.SlopTasks, UI = g.SlopUI, el = UI.el;
  const NS = (g.SlopTodo = g.SlopTodo || {});
  const $ = (id) => document.getElementById(id);
  const tr = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const A = () => NS.actions;
  const S = { on: false, ids: new Set(), anchor: null, tasks: [] };

  const rowIds = () => [...$('tList').querySelectorAll('.t-row')].map((r) => r.dataset.id);
  const taskOf = (id) => S.tasks.find((x) => x.id === id) || null;
  const picked = () => [...S.ids].map(taskOf).filter(Boolean);
  const today = () => T.todayIn((NS.state || {}).zone || T.deviceZone());

  /** Turns the row boxes on or off; off clears the selection. */
  function setOn(on) {
    S.on = !!on;
    if (!S.on) { S.ids.clear(); S.anchor = null; }
    NS.app.render();
  }

  /**
   * Picks or unpicks a task (on: the box's new state). With Shift, every row between the last one picked and this one
   * takes the same state.
   */
  function pick(id, on, shift) {
    const ids = rowIds();
    const a = shift && S.anchor ? ids.indexOf(S.anchor) : -1, b = ids.indexOf(id);
    const span = a >= 0 && b >= 0 ? ids.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
    for (const k of span) { if (on) S.ids.add(k); else S.ids.delete(k); }
    S.anchor = id;
    if (!S.on) { S.on = true; NS.app.render(); return; }
    for (const row of $('tList').querySelectorAll('.t-row')) { const box = row.querySelector('.t-pick'); if (box) box.checked = S.ids.has(row.dataset.id); }
    bar();
  }

  /** After a redraw: forgets tasks that are gone, and draws the bar. */
  function sync(all) {
    S.tasks = all;
    for (const id of [...S.ids]) if (!all.some((x) => x.id === id)) S.ids.delete(id);
    bar();
  }

  /** Runs an action on some tasks; when they were the selection, it is cleared after (the rows stay selectable). */
  async function run(list, fn) {
    if (!list.length) return;
    const ok = await fn(list);
    if (ok && list.some((x) => S.ids.has(x.id))) { S.ids.clear(); S.anchor = null; bar(); }
  }

  /** The lists a task can move to, as menu rows. */
  const listMenu = (list, except) => TK.listsOf(S.tasks).filter((name) => name !== except)
    .map((name) => ({ label: name, act: () => run(list, (l) => A().moveTo(l, name)) }));

  /** The bar over the list: how many are selected and what can be done to them. */
  function bar() {
    const root = $('tBulk');
    if (!root) return;
    $('tSelect').setAttribute('aria-pressed', String(S.on));
    root.hidden = !S.on;
    if (!S.on) { root.replaceChildren(); return; }
    const n = S.ids.size, none = !n;
    const btn = (label, act, cls = 'btn small') => el('button', { type: 'button', class: cls, disabled: none, onclick: act }, label);
    const move = btn(tr('todo.ctx.move'), () => { const r = move.getBoundingClientRect(); UI.menu(listMenu(picked()), r.left, r.bottom + 4); });
    move.setAttribute('aria-haspopup', 'menu');
    root.replaceChildren(
      el('span', { class: 'bulk-n', role: 'status' }, tr('todo.sel.count', { n })),
      btn(tr('todo.ctx.complete'), () => run(picked().filter((x) => !x.done), (l) => A().toggle(l))),
      move,
      btn(tr('todo.ctx.due_today'), () => run(picked(), (l) => A().dueOn(l, today()))),
      btn(tr('todo.ctx.due_tomorrow'), () => run(picked(), (l) => A().dueOn(l, T.addDays(today(), 1)))),
      btn(tr('ui.delete'), () => run(picked(), (l) => A().remove(l)), 'btn small danger'),   // i18n-ignore: class names
      el('button', { type: 'button', class: 'btn small', onclick: () => setOn(false) }, tr('todo.sel.done')));   // i18n-ignore: class names
  }

  /** The row menu: for the row's task, or for every selected task when it is one of them. */
  function menuFor(task) {
    const many = S.ids.has(task.id) && S.ids.size > 1, list = many ? picked() : [task];
    return [
      { label: tr(task.done && !many ? 'todo.ctx.reopen' : 'todo.ctx.complete'), act: () => run(many ? list.filter((x) => !x.done) : list, (l) => A().toggle(l)) },
      { label: tr('menu.edit'), disabled: many, act: () => NS.app.edit(task) },
      '-',
      { label: tr('todo.ctx.move'), sub: many ? listMenu(list) : listMenu(list, task.list || 'Inbox') },   // i18n-ignore: the stored name of the default list
      { label: tr('todo.ctx.due_today'), act: () => run(list, (l) => A().dueOn(l, today())) },
      { label: tr('todo.ctx.due_tomorrow'), act: () => run(list, (l) => A().dueOn(l, T.addDays(today(), 1))) },
      { label: tr('todo.ctx.no_date'), act: () => run(list, (l) => A().dueOn(l, null)) },
      '-',
      { label: tr('ui.delete'), act: () => run(list, (l) => A().remove(l)) },
    ];
  }

  /** The Select button and the row menu. */
  function mount() {
    $('tSelect').addEventListener('click', () => setOn(!S.on));
    if (g.SlopCtx) g.SlopCtx.bind($('tList'), (target) => {
      const row = target && target.closest && target.closest('.t-row');
      const task = row && taskOf(row.dataset.id);
      return task ? menuFor(task) : null;
    });
  }

  NS.select = { mount, pick, sync, setOn, menuFor, get on() { return S.on; }, has: (id) => S.ids.has(id), ids: () => [...S.ids] };
})(typeof window !== 'undefined' ? window : globalThis);
