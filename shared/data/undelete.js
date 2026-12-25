// The undo of a soft delete (customers, invoices): restore(name, ids) brings the records back exactly as they were before
// store.remove, in one transaction, with a new updatedAt and version. Only a soft-deleted record can be restored; any other
// id refuses the whole call and nothing is written. The store stamps deletedAt, and only this module clears it.
(function (g) {
  'use strict';
  const ns = (g.SlopData = g.SlopData || {});
  const say = (k, v) => { const I = g.SlopI18n; return I && I.t ? I.t(k, v) : k; };   // words: shared/i18n/ui/<code>/data.js
  const { ok, fail } = ns.result;

  /** Restores one soft-deleted record inside a transaction (tx from store.transact). */
  async function restoreIn(tx, name, id) {
    const d = ns.schema.def(name);
    if (!d) return fail('unknown_collection', say('ui.data.err.collection', { name }));
    const cur = await tx.get(name, id);
    if (!cur.ok) return cur;
    const prev = cur.value;
    if (!d.softDelete || !prev || !prev.deletedAt) return fail('not_found', say('ui.data.err.no_record', { name, id: String(id) }));
    const { deletedAt, ...rec } = prev;
    const w = await tx.rawPut(name, { ...rec, updatedAt: Date.now(), version: prev.version + 1 });
    if (!w.ok) return w;
    tx.note(name, id, 'put');
    return ok(w.value);
  }

  /** Restores soft-deleted records, all or none. Resolves to the restored records. */
  function restore(name, ids) {
    return ns.store.transact(async (tx) => {
      const out = [];
      for (const id of ids || []) {
        const r = await restoreIn(tx, name, id);
        if (!r.ok) return r;
        out.push(r.value);
      }
      return ok(out);
    });
  }

  ns.undelete = { restore, restoreIn };
})(typeof window !== 'undefined' ? window : globalThis);
