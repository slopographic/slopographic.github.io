// The actions for one customer, as a SlopUI menu. Used by right-click and keyboard menus on the board and the list,
// and by the Move button on each card. Stage moves save at once; the store change redraws the open view.
(function (g) {
  'use strict';
  const NS = (g.SlopCrm = g.SlopCrm || {});
  const UI = g.SlopUI;
  const tr = (k, v) => NS.tr(k, v);   // the string tables (crm/i18n)

  /** Saves one stage move and tells the person what happened. */
  async function moveTo(id, stage) {
    const r = await NS.customers.moveStage(id, stage);
    UI.toast(r.ok ? tr('crm.mn.moved', { stage: NS.stageLabel(stage) }) : NS.util.refusal(r));
    return r;
  }

  /** Soft-deletes after a confirmation in a SlopUI dialog that names what the customer still owes. The documents keep
   *  the customer's name (marked deleted). The toast after it offers Undo, which brings the customer back as it was. */
  async function removeCustomer(c) {
    const owed = await NS.history.owed(c.id), cur = await NS.util.settings();
    const due = owed.ok ? owed.value.map((x) => NS.util.money(x.due, x.currency || cur.currency, cur.locale)).join(' + ') : '';
    const body = due ? tr('crm.mn.del_owed_undo', { name: c.name, amount: due }) : tr('crm.mn.del_undo');
    return UI.confirm(tr('crm.mn.del_q', { name: c.name }), body, tr('ui.delete'), { danger: true })
      .then(async (yes) => {
        if (!yes) return;
        const r = await NS.customers.remove(c.id);
        if (!r.ok) { UI.toast(NS.util.refusal(r)); return; }
        UI.toast(tr('crm.mn.deleted', { name: c.name }), 6000, { label: tr('ui.undo'), run: () => undoRemove([c.id], tr('crm.mn.restored', { name: c.name })) });
        if (NS.state.current === c.id) NS.app.close();
      });
  }

  /** The Undo of a delete (one customer here, several from the bulk bar): restores them and says so, or why not. */
  async function undoRemove(ids, said) {
    const r = await NS.customers.restore(ids);
    UI.toast(r.ok ? said : NS.util.refusal(r));
    return r;
  }

  /** Menu items for one customer record. */
  function items(c) {
    return [
      { label: tr('crm.mn.open'), act: () => NS.app.show('customer', c.id) },
      { label: tr('crm.mn.edit'), act: () => NS.form.open(c.id) },
      '-',
      ...NS.STAGES.filter((s) => s !== c.stage).map((s) => ({ label: tr('crm.mn.move_to', { stage: NS.stageLabel(s) }), act: () => moveTo(c.id, s) })),
      '-',
      { label: tr('crm.mn.delete'), act: () => removeCustomer(c) },
    ];
  }

  NS.menu = { items, moveTo, removeCustomer, undoRemove };
})(typeof window !== 'undefined' ? window : globalThis);
