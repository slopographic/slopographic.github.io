// Slop Reminders row actions: dismiss (Undo in the toast and Ctrl+Z), restore a dismissed reminder, snooze, edit or delete
// a custom reminder (Undo puts it back), and open the event in Calendar or the task in To-do. menuFor(it) is the row
// menu (SlopCtx, bound by app.js). Exposes window.SlopRemindersUI.actions.
(function (g) {
  'use strict';
  const S = g.SlopData, T = g.SlopTime, NR = g.SlopReminders, E = g.SlopReminderEngine, UI = g.SlopUI, el = UI.el;
  const NS = (g.SlopRemindersUI = g.SlopRemindersUI || {});
  const tr = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const history = g.SlopUndo.create();
  const zone = () => (NS.state || {}).zone || T.deviceZone();
  const SNOOZE = { '5m': 'reminders.row.snooze_5m', '1h': 'reminders.row.snooze_1h', tomorrow: 'reminders.row.snooze_tomorrow' };
  const name = (it) => it.title || tr('reminders.row.untitled');

  /** Keeps an undo step and says what was done, with Undo in the toast. */
  function step(label, undoFn) {
    history.push(label, undoFn);
    g.SlopUndo.toast(label, undo);
  }

  async function undo() {
    const r = await history.undo();
    UI.toast(r.ok ? tr('reminders.toast.undone', { what: r.label }) : r.message);
    return r.ok;
  }

  async function dismiss(it) {
    const r = await E.dismiss(it);
    if (!r.ok) { UI.toast(r.message || tr('reminders.row.dismiss_failed')); return false; }
    step(tr('reminders.toast.dismissed', { title: name(it) }), () => E.restore(it, it));
    return true;
  }

  async function restore(it) {
    const r = await E.restore(it);
    UI.toast(r.ok ? tr('reminders.toast.restored', { title: name(it) }) : r.message);
    return r.ok;
  }

  async function snooze(it, choice) {
    const r = await E.snooze(it, choice);
    UI.toast(r.ok ? tr('reminders.row.snoozed_until', { when: T.dateTimeText(NR.snoozeUntil(choice, NR.now(), zone()), zone(), NS.loc ? NS.loc() : undefined) }) : r.message);
    return r.ok;
  }

  /** Deletes a custom reminder; Undo puts the record back as it was. */
  async function remove(it) {
    const r = await E.removeCustom(it);
    if (!r.ok) { UI.toast(r.message); return false; }
    step(tr('reminders.toast.deleted', { title: name(it) }), () => S.store.put('reminders', r.value));
    return true;
  }

  let editing = null;   // the open edit dialog: one at a time, so a second open does not stack a copy over it
  /** The edit dialog for a custom reminder: its name, day and time (in this device's zone). */
  function edit(it) {
    if (editing) return editing;
    const p = T.parts(it.at, zone());
    const pad = (n) => String(n).padStart(2, '0');
    const title = el('input', { id: 'reTitle', type: 'text', class: 'sui-input', maxlength: 200, value: it.title || '' });
    const day = el('input', { id: 'reDate', type: 'date', class: 'sui-input', value: p.day });
    const time = el('input', { id: 'reTime', type: 'time', class: 'sui-input', value: `${pad(p.h)}:${pad(p.mi)}` });
    const body = el('div', { class: 'rm-edit' }, UI.field(tr('reminders.app.custom'), title), UI.field(tr('reminders.app.date'), day), UI.field(tr('reminders.app.time'), time));
    const save = async () => {
      const text = title.value.trim();
      if (!text) { UI.toast(tr('reminders.toast.need_name')); return false; }
      if (!T.parseDay(day.value) || !/^\d{2}:\d{2}$/.test(time.value)) { UI.toast(tr('reminders.toast.need_when')); return false; }
      const r = await E.editCustom(it, text, T.dayTimeToUtc(day.value, time.value, zone()));
      if (!r.ok) { UI.toast(r.message); return false; }
      UI.toast(tr('reminders.toast.saved'));
      return undefined;
    };
    editing = UI.dialog({ title: tr('reminders.dlg.edit'), body, onClose: () => { editing = null; }, buttons: [{ label: tr('menu.cancel') }, { label: tr('menu.save'), primary: true, act: save }] });
    return editing;
  }

  /** Where a reminder comes from: the Calendar for an event, To-do for a task (it opens that task). */
  function openSource(it) {
    if (it.source === 'task') location.href = `../todo/?task=${encodeURIComponent(it.refId)}`;
    else if (it.source === 'event') location.href = `../calendar/?event=${encodeURIComponent(it.refId)}`;
  }

  /** The row menu. */
  function menuFor(it) {
    const items = it.dismissed ? [{ label: tr('reminders.row.restore'), act: () => restore(it) }]
      : [{ label: tr('reminders.row.dismiss'), act: () => dismiss(it) },
        { label: tr('reminders.row.snooze'), sub: NR.SNOOZES.map((s) => ({ label: SNOOZE[s.id] ? tr(SNOOZE[s.id]) : s.label, act: () => snooze(it, s.id) })) }];
    if (it.source === 'custom') items.push('-', { label: tr('menu.edit'), act: () => edit(it) }, { label: tr('ui.delete'), act: () => remove(it) });
    if (it.source === 'event') items.push('-', { label: tr('reminders.row.open_cal'), act: () => openSource(it) });
    if (it.source === 'task') items.push('-', { label: tr('reminders.row.open_todo'), act: () => openSource(it) });
    return items;
  }

  NS.actions = { history, undo, dismiss, restore, snooze, remove, edit, openSource, menuFor };
})(typeof window !== 'undefined' ? window : globalThis);
