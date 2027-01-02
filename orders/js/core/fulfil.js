// Fulfilling a confirmed order takes its stock out through SlopData.stock (one 'sale' movement per stock line, from
// the main location) and marks the order fulfilled, all in one transaction. Stock is checked first, per product (two
// lines of one product need their sum), and any refusal aborts the transaction, so nothing is written.
(function (g) {
  'use strict';
  const S = g.SlopData;
  const NS = (g.SlopOrders = g.SlopOrders || {});
  const { fail } = S.result;
  const LOCATION = 'main';
  const say = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);

  /** Pure: the quantity each product needs, in line order: [{ productId, name, qty }]. */
  function needs(lines) {
    const out = new Map();
    for (const l of lines || []) {
      if (!l.productId) continue;
      const n = out.get(l.productId) || { productId: l.productId, name: l.description || l.sku || '', qty: 0 };
      n.qty += l.qty;
      out.set(l.productId, n);
    }
    return [...out.values()];
  }

  function fulfil(id) {
    return S.store.transact(async (tx) => {
      const got = await tx.get('orders', id);
      if (!got.ok) return got;
      const order = got.value;
      if (!order) return fail('not_found', say('orders.core.gone'));
      if (order.status !== 'open') return fail('invalid_transition', say('orders.core.only_confirmed'));
      for (const n of needs(order.lines)) {
        const rows = await tx.list('stockMovements', { index: 'productId', value: n.productId });
        if (!rows.ok) return rows;
        const have = S.stock.onHandOf(rows.value, n.productId, LOCATION);
        if (have < n.qty) return fail('insufficient_stock', say('orders.core.short', { name: n.name, have, need: n.qty }));
      }
      const day = S.ledger.today();
      for (const l of order.lines.filter((x) => x.productId)) {
        const m = await S.stock.moveIn(tx, { productId: l.productId, location: LOCATION, qty: -l.qty, reason: 'sale', ref: order.number, date: day });
        if (!m.ok) return m;
      }
      return tx.put('orders', { ...order, status: 'fulfilled' });
    });
  }

  NS.fulfil = { fulfil, needs, LOCATION };
})(typeof window !== 'undefined' ? window : globalThis);
